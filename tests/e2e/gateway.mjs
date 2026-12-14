// Local-only test gateway: one origin for the browser, like Supabase's API gateway.
//   /functions/v1/*  -> local Deno harness (supabase/tests/functions/serve-local.ts)
//   everything else  -> local Supabase API (REST, Auth, Storage, Realtime websockets)
// Used only by the E2E suite; refuses to forward anywhere but loopback.
import http from "node:http";
import net from "node:net";

const PORT = Number(process.env.GATEWAY_PORT ?? 54400);
const API = new URL(process.env.LOCAL_API_URL ?? "http://127.0.0.1:54321");
const FN = new URL(process.env.LOCAL_FUNCTIONS_URL ?? "http://127.0.0.1:54399");
for (const u of [API, FN]) {
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) throw new Error(`gateway: refusing non-local upstream ${u.host}`);
}
const target = (path) => (path.startsWith("/functions/v1/") ? FN : API);

const server = http.createServer((req, res) => {
  const t = target(req.url ?? "/");
  const up = http.request({ host: t.hostname, port: t.port, method: req.method, path: req.url, headers: { ...req.headers, host: t.host } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(up);
});

server.on("upgrade", (req, socket, head) => {
  const t = target(req.url ?? "/");
  const up = net.connect(Number(t.port), t.hostname, () => {
    const lines = [`${req.method} ${req.url} HTTP/1.1`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const k = req.rawHeaders[i];
      lines.push(`${k}: ${k.toLowerCase() === "host" ? t.host : req.rawHeaders[i + 1]}`);
    }
    up.write(lines.join("\r\n") + "\r\n\r\n");
    if (head?.length) up.write(head);
    up.pipe(socket);
    socket.pipe(up);
  });
  up.on("error", () => socket.destroy());
  socket.on("error", () => up.destroy());
});

server.listen(PORT, "127.0.0.1", () => console.log(`gateway listening on http://127.0.0.1:${PORT}`));
