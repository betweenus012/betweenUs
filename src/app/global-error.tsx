"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#11182D", color: "#F4EFE8", fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0 }}>
        <main style={{ maxWidth: 360, padding: 24 }}>
          <h1 style={{ fontWeight: 400, fontSize: 28 }}>Something went wrong</h1>
          <p style={{ color: "#A8AEC0" }}>حدث خطأ ما. Please try again.</p>
          <button onClick={() => reset()} style={{ marginTop: 16, background: "#F4EFE8", color: "#11182D", border: 0, borderRadius: 6, padding: "10px 18px", fontWeight: 600 }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
