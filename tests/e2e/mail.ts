// Local only: reads the confirmation emails the local Supabase stack delivers to its mail
// catcher (Mailpit), exactly as a person would open them from their inbox.
const MAILPIT = process.env.LOCAL_MAILPIT_URL ?? "http://127.0.0.1:54324";

interface Summary { ID: string; Created: string; To: { Address: string }[] }

export async function confirmationLink(email: string, sentAfter: number): Promise<string> {
  const host = new URL(MAILPIT).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") throw new Error("mail helper is local-only");
  for (let i = 0; i < 60; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const list = (await res.json()) as { messages?: Summary[] };
    const m = (list.messages ?? []).find((x) => Date.parse(x.Created) >= sentAfter - 2000);
    if (m) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as { HTML: string; Text: string };
      const href = msg.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)?.[1] ?? msg.Text.match(/(https?:\/\/\S*\/auth\/v1\/verify\S*)/)?.[1];
      if (href) return href.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no confirmation email reached ${email}`);
}
