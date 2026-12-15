"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#0B1030", color: "#F6F1FF", fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0 }}>
        <main style={{ maxWidth: 360, padding: 24 }}>
          <h1 style={{ fontWeight: 400, fontSize: 28 }}>Something went wrong</h1>
          <p style={{ color: "#A9AED6" }}>حدث خطأ ما. Please try again.</p>
          <button onClick={() => reset()} style={{ marginTop: 16, background: "#C7B2FF", color: "#0B1030", border: 0, borderRadius: 6, padding: "10px 18px", fontWeight: 600 }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
