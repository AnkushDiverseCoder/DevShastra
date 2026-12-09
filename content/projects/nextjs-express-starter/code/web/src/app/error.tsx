"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="container">
      <h1>Something went wrong</h1>
      <p className="muted">The API may be down. Check its logs, then try again.</p>
      <button onClick={reset}>Try again</button>
    </main>
  );
}
