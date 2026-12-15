"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#FFF6EE", color: "#2A1736", fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0 }}>
        <main style={{ maxWidth: 360, padding: 24 }}>
          <h1 style={{ fontWeight: 400, fontSize: 28 }}>Something went wrong</h1>
          <p style={{ color: "#6A5D7C" }}>حدث خطأ ما. Please try again.</p>
          <button onClick={() => reset()} style={{ marginTop: 16, background: "#7048D0", color: "#FFFFFF", border: 0, borderRadius: 6, padding: "10px 18px", fontWeight: 600 }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
