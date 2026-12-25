"use client";

import { useActionState } from "react";

import { setPassword, signIn } from "@/app/actions";
import { Logo } from "./logo";

export function LoginForm({ notice }: { notice?: string }) {
  const [state, action, busy] = useActionState(signIn, {});
  return (
    <main className="auth">
      <form action={action}>
        <Logo />
        <h1>Sign in</h1>
        <label>ID<input name="login" autoComplete="username" autoCapitalize="none" required autoFocus /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {(state.error ?? notice) && <p className="error" role="alert">{state.error ?? notice}</p>}
        <button className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <p className="hint">First time here, or forgot your password? Ask a teammate for a password link from the Team page.</p>
      </form>
    </main>
  );
}

export function SetupForm({ token }: { token: string }) {
  const [state, action, busy] = useActionState(setPassword, {});
  return (
    <main className="auth">
      <form action={action}>
        <Logo />
        <h1>Set your password</h1>
        <input type="hidden" name="token" value={token} />
        <label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus /></label>
        <label>Repeat password<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
        {state.error && <p className="error" role="alert">{state.error}</p>}
        <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save and open Apex"}</button>
      </form>
    </main>
  );
}
