import { Board } from "@/components/board";
import { Header } from "@/components/header";
import { db, requireMember } from "@/lib/db";
import { syncFromShahkar } from "@/lib/sync";
import type { Ticket } from "@/lib/types";

const COLUMNS = "id, number, title, description, type, status, priority, assignee_id, created_by, source, source_id, source_status, source_label, reply, created_at";

export default async function BoardPage() {
  const me = await requireMember();
  const syncError = await syncFromShahkar();
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [open, done, members] = await Promise.all([
    db().from("tickets").select(COLUMNS).neq("status", "done").order("number", { ascending: false }).returns<Ticket[]>(),
    db().from("tickets").select(COLUMNS).eq("status", "done").gte("done_at", monthAgo).order("done_at", { ascending: false }).limit(200).returns<Ticket[]>(),
    db().from("members").select("id, login").order("login"),
  ]);
  const error = open.error ?? done.error ?? members.error;
  if (error) throw new Error(error.message);
  return (
    <>
      <Header login={me.login} page="board" />
      <Board tickets={[...open.data!, ...done.data!]} members={members.data!} me={me.id} syncError={syncError} />
    </>
  );
}
