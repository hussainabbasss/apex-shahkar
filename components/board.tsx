"use client";

import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";

import { moveTicket } from "@/app/actions";
import { STATUSES, type Member, type Status, type Ticket } from "@/lib/types";
import { TicketDialog } from "./ticket-dialog";

const PRIORITY_ORDER = { urgent: 0, high: 1, medium: 2, low: 3 };

export function Board({ tickets, members, me, syncError }: { tickets: Ticket[]; members: Member[]; me: string; syncError: string | null }) {
  const router = useRouter();
  const [shown, move] = useOptimistic(tickets, (all, m: { id: string; status: Status }) => all.map((t) => (t.id === m.id ? { ...t, status: m.status } : t)));
  const [, start] = useTransition();
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null); // a ticket id, or "new"
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<Status | null>(null);
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("all");
  const [assignee, setAssignee] = useState("all");

  // Picks up Shahkar Prep changes and teammates' edits.
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    const timer = setInterval(refresh, 20_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  const drop = (status: Status) => {
    const ticket = shown.find((t) => t.id === dragId);
    setDragId(null);
    setOver(null);
    if (!ticket || ticket.status === status) return;
    start(async () => {
      move({ id: ticket.id, status });
      setError((await moveTicket(ticket.id, status)).error ?? "");
    });
  };

  const words = search.toLowerCase().trim();
  const visible = shown.filter((t) =>
    (!words || `apx-${t.number} ${t.title} ${t.description} ${t.source_label ?? ""}`.toLowerCase().includes(words)) &&
    (from === "all" || (from === "ours" ? !t.source : t.source === from)) &&
    (assignee === "all" || (assignee === "none" ? !t.assignee_id : t.assignee_id === assignee)));
  const names = new Map(members.map((m) => [m.id, m.login]));
  const current = tickets.find((t) => t.id === openId);

  return (
    <main className="board">
      <div className="bar">
        <input type="search" placeholder="Search tickets" aria-label="Search tickets" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Source" value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="all">All sources</option>
          <option value="flag">Flagged questions</option>
          <option value="feedback">Student feedback</option>
          <option value="ours">Our tickets</option>
        </select>
        <select aria-label="Assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="all">Anyone</option>
          <option value={me}>Assigned to me</option>
          <option value="none">Unassigned</option>
          {members.filter((m) => m.id !== me).map((m) => <option key={m.id} value={m.id}>{m.login}</option>)}
        </select>
        <button className="primary" onClick={() => setOpenId("new")}>Create ticket</button>
      </div>
      {(error || syncError) && <p className="error" role="alert">{error || syncError}</p>}

      <div className="columns">
        {STATUSES.map((s) => {
          const list = visible.filter((t) => t.status === s.value);
          if (s.value !== "done") list.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.number - a.number);
          return (
            <section key={s.value} data-status={s.value} data-over={over === s.value || undefined} aria-label={s.label}
              onDragOver={(e) => { if (dragId) { e.preventDefault(); setOver(s.value); } }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); drop(s.value); }}>
              <h2>{s.label} <span>{list.length}</span></h2>
              <ul>
                {list.map((t) => (
                  <li key={t.id}>
                    {/* Not a <button>: Firefox won't drag those. */}
                    <div className="card" role="button" tabIndex={0} draggable data-dragging={dragId === t.id || undefined} onClick={() => setOpenId(t.id)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenId(t.id); } }}
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", t.id); e.dataTransfer.effectAllowed = "move"; setDragId(t.id); }}
                      onDragEnd={() => { setDragId(null); setOver(null); }}>
                      <span className="title">{t.title}</span>
                      {t.source_label && <span className="source">{t.source_label}</span>}
                      <span className="meta">
                        <span>APX-{t.number}</span>
                        <span className={`tag ${t.type}`}>{t.type}</span>
                        {t.priority !== "medium" && <span className={`tag ${t.priority}`}>{t.priority}</span>}
                        {t.assignee_id && <span className="person" title={names.get(t.assignee_id)}>{names.get(t.assignee_id)?.split("@")[0]}</span>}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              {!list.length && <p className="empty">{s.value === "done" ? "Nothing finished in the last 30 days" : "No tickets"}</p>}
            </section>
          );
        })}
      </div>

      {(openId === "new" || current) && <TicketDialog key={openId} ticket={current ?? null} members={members} onClose={() => setOpenId(null)} />}
    </main>
  );
}
