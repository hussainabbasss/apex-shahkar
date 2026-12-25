"use client";

import { useActionState, useState, useTransition } from "react";

import { addMember, removeMember } from "@/app/actions";
import type { Member } from "@/lib/types";

export function Team({ members, me }: { members: Member[]; me: string }) {
  const [state, action, busy] = useActionState(addMember, {});
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [removing, start] = useTransition();
  return (
    <main className="team">
      <h1>Team</h1>
      <p className="hint">Add an ID, then send that person their link. They choose their own password, and everyone here can see and edit all tickets.</p>
      <form action={action} className="row">
        <input name="login" aria-label="New ID" placeholder="Email or short name" autoCapitalize="none" autoComplete="off" required />
        <button className="primary" disabled={busy}>Add ID</button>
      </form>
      {(state.error || error) && <p className="error" role="alert">{state.error || error}</p>}
      {state.link && (
        <div className="linkbox" role="status">
          <p>Password link for <b>{state.login}</b>. It works once and expires in about an hour.</p>
          <div className="row">
            <input readOnly value={state.link} aria-label="Password link" onFocus={(e) => e.target.select()} />
            <button onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(state.link!), () => setError("Couldn't copy. Select the link and copy it."))}>{copied === state.link ? "Copied" : "Copy"}</button>
          </div>
        </div>
      )}
      <ul>
        {members.map((m) => (
          <li key={m.id}>
            <span>{m.login}{m.id === me && <small> (you)</small>}</span>
            <form action={action}><input type="hidden" name="login" value={m.login} /><button className="quiet" disabled={busy}>New password link</button></form>
            {m.id !== me && (
              <button className="quiet danger" disabled={removing} onClick={() => {
                if (confirm(`Remove ${m.login}? They can no longer sign in, and their tickets become unassigned.`)) start(async () => setError((await removeMember(m.id)).error ?? ""));
              }}>Remove</button>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
