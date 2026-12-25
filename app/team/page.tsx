import { Header } from "@/components/header";
import { Team } from "@/components/team";
import { db, requireMember } from "@/lib/db";

export default async function TeamPage() {
  const me = await requireMember();
  const { data, error } = await db().from("members").select("id, login").order("login");
  if (error) throw new Error(error.message);
  return (
    <>
      <Header login={me.login} page="team" />
      <Team members={data} me={me.id} />
    </>
  );
}
