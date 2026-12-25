"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="auth">
      <div>
        <h1>Apex couldn&apos;t load</h1>
        <p className="hint">The database didn&apos;t answer, or its tables aren&apos;t set up yet (see README). The server log has the details.</p>
        <button className="primary" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
