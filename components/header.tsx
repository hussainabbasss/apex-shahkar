import Link from "next/link";

import { signOut } from "@/app/actions";
import { Logo } from "./logo";

export function Header({ login, page }: { login: string; page: "board" | "team" }) {
  return (
    <header className="top">
      <Link href="/" aria-label="Apex board"><Logo /></Link>
      <nav>
        <Link href="/" aria-current={page === "board" ? "page" : undefined}>Board</Link>
        <Link href="/team" aria-current={page === "team" ? "page" : undefined}>Team</Link>
      </nav>
      <span className="who">{login}</span>
      <form action={signOut}><button className="quiet">Sign out</button></form>
    </header>
  );
}
