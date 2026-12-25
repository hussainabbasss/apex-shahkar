"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { addComment, createTicket, deleteTicket, listComments, moveTicket, updateTicket } from "@/app/actions";
import { PRIORITIES, STATUSES, TYPES, type Comment, type Member, type Result, type Status, type Ticket } from "@/lib/types";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Create form when there is no ticket, otherwise the full ticket. */
export function TicketDialog({ ticket: t, members, onClose }: { ticket: Ticket | null; members: Member[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [outcome, setOutcome] = useState<"fixed" | "no_change">("fixed");
  const [reply, setReply] = useState("");
  const names = new Map(members.map((m) => [m.id, m.login]));

  useEffect(() => { ref.current?.showModal(); }, []);
  const run = (work: () => Promise<Result>, after?: () => void) => start(async () => {
    const result = await work().catch(() => ({ error: "Couldn't reach Apex. Check your connection and try again." }));
    setError(result.error ?? "");
    if (!result.error) after?.();
  });

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="ticket-heading">
      <div className="dialog-top">
        <h2 id="ticket-heading">{t ? `APX-${t.number}` : "New ticket"}</h2>
        {t?.source_label && <span className="source">{t.source_label}</span>}
        <button className="quiet" onClick={onClose}>Close</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <form onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        run(() => (t ? updateTicket(t.id, form) : createTicket(form)), onClose);
      }}>
        <label>Title<input name="title" defaultValue={t?.title} maxLength={200} required autoFocus={!t} /></label>
        <label>Description<textarea name="description" rows={t ? 7 : 5} defaultValue={t?.description} /></label>
        <div className="grid">
          <label>Status
            {t ? (
              <select value={t.status} disabled={busy} onChange={(e) => { const status = e.target.value as Status; run(() => moveTicket(t.id, status)); }}>
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            ) : (
              <select name="status" defaultValue="todo">{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
            )}
          </label>
          <label>Type<select name="type" defaultValue={t?.type ?? "task"}>{TYPES.map((x) => <option key={x} value={x}>{cap(x)}</option>)}</select></label>
          <label>Priority<select name="priority" defaultValue={t?.priority ?? "medium"}>{PRIORITIES.map((x) => <option key={x} value={x}>{cap(x)}</option>)}</select></label>
          <label>Assignee
            <select name="assignee_id" defaultValue={t?.assignee_id ?? ""}>
              <option value="">Unassigned</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.login}</option>)}
            </select>
          </label>
        </div>
        <div className="row end">
          {t && !t.source && <button type="button" className="quiet danger" disabled={busy} onClick={() => confirm(`Delete APX-${t.number}? This can't be undone.`) && run(() => deleteTicket(t.id), onClose)}>Delete</button>}
          <button className="primary" disabled={busy}>{t ? "Save changes" : "Create ticket"}</button>
        </div>
      </form>

      {t?.source && (
        <section>
          <h3>Answer the student</h3>
          {t.reply && <p className="reply">{t.reply}</p>}
          {t.status === "done" ? <p className="hint">Resolved in Shahkar Prep.</p> : (
            <>
              <p className="hint">Marks this resolved in Shahkar Prep and notifies {t.source === "flag" ? "everyone with an open report on this question" : "the student if you write a reply"}.</p>
              {t.source === "flag" && (
                <label>Outcome
                  <select value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
                    <option value="fixed">Fixed</option>
                    <option value="no_change">No change needed</option>
                  </select>
                </label>
              )}
              <label>Reply (optional)<textarea rows={3} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} /></label>
              <div className="row end"><button disabled={busy} onClick={() => run(() => moveTicket(t.id, "done", outcome, reply), onClose)}>Resolve</button></div>
            </>
          )}
        </section>
      )}

      {t && <Comments ticketId={t.id} names={names} />}
      {t && <p className="hint">Created {when(t.created_at)}{t.created_by && ` by ${names.get(t.created_by) ?? "a former member"}`}</p>}
    </dialog>
  );
}

function Comments({ ticketId, names }: { ticketId: string; names: Map<string, string> }) {
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  useEffect(() => {
    let live = true;
    listComments(ticketId).then((c) => live && setComments(c), () => live && setError("Couldn't load comments."));
    return () => { live = false; };
  }, [ticketId]);
  return (
    <section>
      <h3>Comments <small>(team only)</small></h3>
      {comments?.map((c) => (
        <div key={c.id} className="comment"><b>{(c.author_id && names.get(c.author_id)) || "Former member"}</b> <small>{when(c.created_at)}</small><p>{c.body}</p></div>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
      <form className="row" onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          try {
            const result = await addComment(ticketId, body);
            setError(result.error ?? "");
            if (result.error) return;
            setBody("");
            setComments(await listComments(ticketId));
          } catch {
            setError("Couldn't save the comment. Try again.");
          }
        });
      }}>
        <input aria-label="Add a comment" placeholder="Add a comment" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} required />
        <button disabled={busy || !body.trim()}>Comment</button>
      </form>
    </section>
  );
}
