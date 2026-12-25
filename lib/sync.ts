import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { db, shahkar } from "./db";
import type { Status, Ticket } from "./types";

/*
 * Two-way sync with Shahkar Prep's question_flags and feedback tables. Apex does all of it, so Shahkar Prep has no Apex code.
 *   In:  every board load (at most every 10 s) pulls new and changed reports.
 *   Out: moving a ticket writes to Shahkar Prep first, and to Apex only if that worked.
 * tickets.source_status holds the last Shahkar status we saw. A different one means it changed over there, and that wins.
 */
type Source = "flag" | "feedback";
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const SOURCES = {
  flag: { table: "question_flags", select: "*, questions(*, subjects(key)), profiles!question_flags_user_id_fkey(full_name)", open: ["open", "under_review"] },
  feedback: { table: "feedback", select: "*, profiles(full_name)", open: ["new", "in_progress"] },
};
const TO_APEX: Record<string, Status> = {
  open: "todo", under_review: "in_progress", fixed: "done", no_change: "done",
  new: "todo", in_progress: "in_progress", resolved: "done",
};
const REASONS: Record<string, string> = {
  wrong_key: "Wrong answer key", two_correct: "Two correct options", typo: "Typo or unclear wording",
  explanation_wrong: "Explanation is wrong", rendering: "Image or maths not showing", other: "Other problem",
};

const questionCode = (q: Row | null) => (q?.number ? `${q.subjects?.key === "maths" ? "M" : "E"}-${String(q.number).padStart(4, "0")}` : "Question");
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function toTicket(source: Source, r: Row) {
  const student = r.profiles?.full_name || "Student";
  const base = {
    source, source_id: r.id, source_status: r.status, source_created_at: r.created_at,
    status: TO_APEX[r.status], reply: r.admin_reply,
  };
  if (source === "feedback") {
    return {
      ...base,
      title: short(r.message.trim().replace(/\s+/g, " "), 120),
      description: r.message + (r.screenshot_path ? "\n\n(Has a screenshot: see the feedback inbox in Shahkar Prep.)" : ""),
      type: r.category === "bug" ? "bug" : r.category === "feature" ? "story" : "task",
      priority: r.category === "payment" ? "high" : "medium",
      source_label: `Feedback · ${student}`,
    };
  }
  const q: Row | null = r.questions;
  const code = questionCode(q);
  return {
    ...base,
    title: `${code}: ${REASONS[r.reason] ?? r.reason}`,
    description: [
      r.comment && `Student wrote: ${r.comment}`,
      r.suggested_option && `Student thinks the answer is ${r.suggested_option}.`,
      q && `Question: ${q.stem}`,
      q && `Current key: ${q.correct_option}`,
    ].filter(Boolean).join("\n\n"),
    type: "bug",
    priority: r.reason === "wrong_key" || r.reason === "two_correct" ? "high" : "medium",
    source_label: `Flag · ${student}`,
  };
}

/** Reads every page, past the API's 1000-row limit. */
async function all(page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>) {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...data!);
    if (data!.length < 1000) return rows;
  }
}

async function pull(source: Source, apex: SupabaseClient, prep: SupabaseClient) {
  const { table, select, open } = SOURCES[source];
  // Tickets first, reports second: a change made in between is then seen as new, never undone.
  const known = await all((a, b) =>
    apex.from("tickets").select("id, source_id, source_status, source_created_at").eq("source", source).order("source_created_at", { ascending: false }).order("id").range(a, b));
  const byId = new Map(known.map((t) => [t.source_id as string, t]));

  // Everything still open, plus anything new since last time (it may already have been closed over there).
  const since = known[0] ? new Date(Date.parse(known[0].source_created_at) - 3_600_000).toISOString() : "1970-01-01T00:00:00Z";
  const rows = await all((a, b) =>
    prep.from(table).select(select).or(`status.in.(${open.join(",")}),created_at.gte.${since}`).order("created_at").order("id").range(a, b) as never);

  // Tickets we think are open but weren't returned: closed or deleted in Shahkar Prep.
  const seen = new Set(rows.map((r) => r.id));
  const missing = known.filter((t) => open.includes(t.source_status) && !seen.has(t.source_id));
  for (let i = 0; i < missing.length; i += 100) {
    const batch = missing.slice(i, i + 100);
    const { data, error } = await prep.from(table).select("id, status, admin_reply").in("id", batch.map((t) => t.source_id));
    if (error) throw new Error(error.message);
    rows.push(...data);
    const found = new Set(data.map((r) => r.id));
    const gone = batch.filter((t) => !found.has(t.source_id)).map((t) => t.id);
    if (gone.length) await must(apex.from("tickets").update({ status: "done", source_status: "deleted" }).in("id", gone));
  }

  const fresh = rows.filter((r) => !byId.has(r.id)).map((r) => toTicket(source, r));
  if (fresh.length) await must(apex.from("tickets").upsert(fresh, { onConflict: "source,source_id", ignoreDuplicates: true }));
  const changed = rows.filter((r) => byId.has(r.id) && byId.get(r.id)!.source_status !== r.status);
  for (let i = 0; i < changed.length; i += 20) {
    await Promise.all(changed.slice(i, i + 20).map((r) => {
      const t = byId.get(r.id)!;
      return must(apex.from("tickets").update({ status: TO_APEX[r.status], source_status: r.status, reply: r.admin_reply }).eq("id", t.id).eq("source_status", t.source_status));
    }));
  }
}

async function must(query: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await query;
  if (error) throw new Error(error.message);
}

let last: { at: number; result: Promise<string | null> } | null = null;

/** Returns null when in sync, otherwise what went wrong. The board still loads either way. */
export function syncFromShahkar(): Promise<string | null> {
  if (last && Date.now() - last.at < 10_000) return last.result;
  const prep = shahkar();
  if (!prep) return Promise.resolve("Shahkar Prep isn't connected. Add its keys to .env.local.");
  const apex = db();
  const result = Promise.all([pull("flag", apex, prep), pull("feedback", apex, prep)]).then(
    () => null,
    (e: Error) => {
      console.error("Shahkar sync failed:", e.message);
      return `Couldn't sync with Shahkar Prep: ${e.message}`;
    },
  );
  last = { at: Date.now(), result };
  return result;
}

/** Applies a ticket move (and optional reply) to Shahkar Prep, then to the tickets it affects. */
export async function pushToShahkar(t: Ticket, status: Status, outcome: "fixed" | "no_change", reply: string | null) {
  const prep = shahkar();
  if (!prep) throw new Error("Shahkar Prep isn't connected, so this ticket can't be moved.");
  const apex = db();
  const source = t.source!;
  const next = source === "flag"
    ? { backlog: "open", todo: "open", in_progress: "under_review", done: outcome }[status]
    : { backlog: "new", todo: "new", in_progress: "in_progress", done: "resolved" }[status];
  // Backlog <-> To do means nothing in Shahkar Prep.
  if (next === t.source_status && !reply) return must(apex.from("tickets").update({ status }).eq("id", t.id));

  let ids = [t.source_id!];
  if (source === "feedback") {
    const { data, error } = await prep.from("feedback").update({ status: next, ...(reply && { admin_reply: reply }) }).eq("id", t.source_id!).select("user_id");
    if (error) throw new Error(error.message);
    if (!data.length) throw new Error("This feedback no longer exists in Shahkar Prep.");
    if (reply) await notify(prep, [{ user_id: data[0].user_id, type: "feedback_reply", payload: { reply } }]);
  } else {
    // Like Shahkar Prep's own flags queue, one decision covers every open report on the question.
    const { data: flag, error } = await prep.from("question_flags").select("question_id, questions(*, subjects(key))").eq("id", t.source_id!).maybeSingle();
    if (error) throw new Error(error.message);
    if (!flag) throw new Error("This report no longer exists in Shahkar Prep.");
    const closed = status === "done";
    const { data, error: failed } = await prep.from("question_flags")
      .update({ status: next, resolved_by: null, resolved_at: closed ? new Date().toISOString() : null, ...(reply && { admin_reply: reply }) })
      .eq("question_id", flag.question_id).or(`id.eq.${t.source_id},status.in.(open,under_review)`).select("id, user_id");
    if (failed) throw new Error(failed.message);
    ids = data.map((r) => r.id);
    if (closed) {
      const payload = { code: questionCode(flag.questions as Row), reply, status: next };
      await notify(prep, [...new Set(data.map((r) => r.user_id))].map((user_id) => ({ user_id, type: "flag_resolved", payload })));
    }
  }
  await must(apex.from("tickets").update({ status, source_status: next, ...(reply && { reply }) }).eq("source", source).in("source_id", ids));
}

/** The report is already updated by now, so a failed notification is logged, not thrown. */
async function notify(prep: SupabaseClient, rows: Row[]) {
  const { error } = await prep.from("notifications").insert(rows);
  if (error) console.error("Couldn't notify students:", error.message);
}
