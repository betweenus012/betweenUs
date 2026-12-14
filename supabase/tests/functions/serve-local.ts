// Local harness: serves every Edge Function from one Deno process at
// http://127.0.0.1:$PORT/functions/v1/<name>. Used when the Supabase edge
// container cannot be used (e.g. behind a TLS-intercepting proxy).
// Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the LOCAL stack.
type Handler = (req: Request) => Response | Promise<Response>;
const handlers = new Map<string, Handler>();
let current = "";
const realServe = Deno.serve.bind(Deno);
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (arg: Handler | { handler: Handler }) => {
  handlers.set(current, typeof arg === "function" ? arg : arg.handler);
  return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
};
// Optional fake push service (FAKE_PUSH=1): requests to https://push.example.test
// are recorded instead of sent; paths containing "gone" answer 410.
const pushed: { path: string; headers: Record<string, string>; body: string }[] = [];
if (Deno.env.get("FAKE_PUSH") === "1") {
  const realFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (url.hostname !== "push.example.test") return realFetch(input, init);
    const bytes = new Uint8Array(await req.arrayBuffer());
    pushed.push({
      path: url.pathname,
      headers: Object.fromEntries(req.headers.entries()),
      body: btoa(String.fromCharCode(...bytes)),
    });
    return new Response(null, { status: url.pathname.includes("gone") ? 410 : 201 });
  };
}
for (const name of ["accept-invite", "push-keys", "send-push"]) {
  current = name;
  await import(`../../functions/${name}/index.ts`);
}
const port = Number(Deno.env.get("PORT") ?? "54399");
realServe({ port, hostname: "0.0.0.0" }, (req) => {
  if (new URL(req.url).pathname === "/__push") return Response.json(pushed.splice(0));
  const m = new URL(req.url).pathname.match(/^\/functions\/v1\/([a-z-]+)$/);
  const h = m && handlers.get(m[1]);
  return h ? h(req) : new Response("Function not found", { status: 404 });
});
