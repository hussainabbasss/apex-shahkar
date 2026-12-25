import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import type { Member } from "./types";

export function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. See .env.example.`);
  return value;
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
/** Apex's database with full rights. Call requireMember() first. */
export const db = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), options);

/** Shahkar Prep's database, or null while it isn't configured. */
export function shahkar() {
  const { SHAHKAR_SUPABASE_URL: url, SHAHKAR_SUPABASE_SECRET_KEY: key } = process.env;
  return url && key ? createClient(url, key, options) : null;
}

/** Login session only (cookies). */
export async function authClient() {
  const store = await cookies();
  return createServerClient(env("SUPABASE_URL"), env("SUPABASE_PUBLISHABLE_KEY"), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages can't write cookies; middleware refreshes the session.
        }
      },
    },
  });
}

/** Being signed in isn't enough: the account must be on the members list. */
export async function requireMember(): Promise<Member> {
  const { data } = await (await authClient()).auth.getUser();
  if (!data.user) redirect("/login");
  const { data: member, error } = await db().from("members").select("id, login").eq("id", data.user.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!member) redirect("/login?denied=1");
  return member;
}
