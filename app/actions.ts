"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { authClient, db, requireMember } from "@/lib/db";
import { cleanLogin, loginEmail, setupLink } from "@/lib/login.mjs";
import { pushToShahkar } from "@/lib/sync";
import { PRIORITIES, STATUSES, TYPES, type Comment, type Priority, type Result, type Status, type Ticket, type TicketType } from "@/lib/types";

const fail = (e: unknown): Result => ({ error: e instanceof Error ? e.message : "Something went wrong. Try again." });
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isStatus = (s: string): s is Status => STATUSES.some((x) => x.value === s);

/* ---------- login ---------- */
export async function signIn(_: Result, form: FormData): Promise<Result> {
  const { error } = await (await authClient()).auth.signInWithPassword({ email: loginEmail(cleanLogin(form.get("login"))), password: String(form.get("password") ?? "") });
  if (error) return { error: error.code === "invalid_credentials" ? "That ID and password don't match." : error.message };
  redirect("/");
}

export async function signOut() {
  await (await authClient()).auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function setPassword(_: Result, form: FormData): Promise<Result> {
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== form.get("confirm")) return { error: "The two passwords don't match." };
  const { auth } = await authClient();
  const { error } = await auth.verifyOtp({ type: "recovery", token_hash: text(form, "token") });
  if (error) return { error: "This link has expired or was already used. Ask for a new one." };
  const updated = await auth.updateUser({ password });
  if (updated.error) return { error: `${updated.error.message} Ask for a new link and try again.` };
  redirect("/");
}

/* ---------- team ---------- */
export async function addMember(_: Result & { link?: string; login?: string }, form: FormData): Promise<Result & { link?: string; login?: string }> {
  await requireMember();
  try {
    const h = await headers();
    const origin = process.env.APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
    const login = text(form, "login");
    const link = await setupLink(db(), login, origin);
    revalidatePath("/team");
    return { link, login };
  } catch (e) {
    return fail(e);
  }
}

export async function removeMember(id: string): Promise<Result> {
  const me = await requireMember();
  if (id === me.id) return { error: "You can't remove yourself." };
  // Only ever delete accounts that are on the members list.
  const { data } = await db().from("members").select("id").eq("id", id).maybeSingle();
  if (!data) return { error: "That person was already removed." };
  const { error } = await db().auth.admin.deleteUser(id);
  if (error) return { error: error.message };
  revalidatePath("/team");
  return {};
}

/* ---------- tickets ---------- */
function fields(form: FormData) {
  const type = text(form, "type") as TicketType;
  const priority = text(form, "priority") as Priority;
  const title = text(form, "title");
  if (!title) throw new Error("Give the ticket a title.");
  if (title.length > 200) throw new Error("Keep the title under 200 characters.");
  if (!TYPES.includes(type) || !PRIORITIES.includes(priority)) throw new Error("Choose a type and priority.");
  return { title, type, priority, description: text(form, "description"), assignee_id: text(form, "assignee_id") || null };
}

export async function createTicket(form: FormData): Promise<Result> {
  const me = await requireMember();
  try {
    const status = text(form, "status");
    if (!isStatus(status)) throw new Error("Choose a status.");
    const { error } = await db().from("tickets").insert({ ...fields(form), status, created_by: me.id });
    if (error) throw new Error(error.message);
    revalidatePath("/");
    return {};
  } catch (e) {
    return fail(e);
  }
}

export async function updateTicket(id: string, form: FormData): Promise<Result> {
  await requireMember();
  try {
    const { error } = await db().from("tickets").update(fields(form)).eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/");
    return {};
  } catch (e) {
    return fail(e);
  }
}

export async function moveTicket(id: string, status: Status, outcome: "fixed" | "no_change" = "fixed", reply = ""): Promise<Result> {
  await requireMember();
  try {
    if (!isStatus(status) || !["fixed", "no_change"].includes(outcome)) throw new Error("Choose a status.");
    if (reply.length > 2000) throw new Error("Keep the reply under 2000 characters.");
    const { data: ticket, error } = await db().from("tickets").select("*").eq("id", id).maybeSingle<Ticket>();
    if (error) throw new Error(error.message);
    if (!ticket) throw new Error("This ticket was deleted.");
    if (ticket.source_status === "deleted") throw new Error("This report was deleted in Shahkar Prep.");
    if (ticket.source) {
      await pushToShahkar(ticket, status, outcome, reply.trim() || null);
    } else {
      const moved = await db().from("tickets").update({ status }).eq("id", id);
      if (moved.error) throw new Error(moved.error.message);
    }
    revalidatePath("/");
    return {};
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTicket(id: string): Promise<Result> {
  await requireMember();
  // Shahkar tickets would only be re-created by the next sync.
  const { error } = await db().from("tickets").delete().eq("id", id).is("source", null);
  if (error) return { error: error.message };
  revalidatePath("/");
  return {};
}

export async function listComments(ticketId: string): Promise<Comment[]> {
  await requireMember();
  const { data, error } = await db().from("comments").select("id, author_id, body, created_at").eq("ticket_id", ticketId).order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

export async function addComment(ticketId: string, body: string): Promise<Result> {
  const me = await requireMember();
  const { error } = await db().from("comments").insert({ ticket_id: ticketId, author_id: me.id, body: body.trim() });
  return error ? { error: error.message } : {};
}
