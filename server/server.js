import "dotenv/config";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { createHmac, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const app = express();
const httpServer = createServer(app);
const isProduction = process.env.NODE_ENV === "production";
const accessCode = process.env.PYAAR_ACCESS_CODE || "";
const sessionSecret = process.env.PYAAR_SESSION_SECRET || "";
const sessionHours = 12;

if (!accessCode || !sessionSecret) {
  console.error("Missing PYAAR_ACCESS_CODE or PYAAR_SESSION_SECRET. Copy .env.example to .env and set both values.");
  process.exit(1);
}

function sign(value) {
  return createHmac("sha256", sessionSecret).update(value).digest("hex");
}
function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}
function readCookie(header = "", name = "pyaar_session") {
  const entry = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : "";
}
function validSession(cookie) {
  if (!cookie) return false;
  const [expires, signature, extra] = cookie.split(".");
  if (!expires || !signature || extra || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false;
  return safeEqual(sign(expires), signature);
}
function hasSession(req) {
  return validSession(readCookie(req.headers.cookie));
}
function loginPage() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#100b25"><title>Private Access · PYAAR.EXE</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 15%,#38205e,#100b25 62%);color:#fff;font:16px system-ui,sans-serif}.panel{width:min(100%,420px);padding:38px;border:1px solid #ffffff24;border-radius:24px;background:#ffffff0c;backdrop-filter:blur(18px);box-shadow:0 25px 90px #0008}h1{margin:0 0 8px;font-size:27px}p{color:#c8bddf;line-height:1.6}label{display:block;margin:24px 0 8px;color:#e5dafa}input,button{width:100%;padding:14px 16px;border-radius:12px;font:inherit}input{border:1px solid #ffffff35;background:#100b25;color:#fff;outline:none}input:focus{border-color:#e69aff}button{margin-top:14px;border:0;background:linear-gradient(110deg,#d36de8,#8178ff);color:#160d2b;font-weight:700;cursor:pointer}#error{min-height:24px;color:#ffb6c7;font-size:14px}</style></head><body><main class="panel"><h1>PYAAR.EXE</h1><p>This is a private universe. Enter the access code to continue.</p><form id="login"><label for="code">Access code</label><input id="code" type="password" autocomplete="current-password" required maxlength="128"><button type="submit">Enter the universe</button><div id="error" role="status" aria-live="polite"></div></form></main><script>const form=document.querySelector('#login'),error=document.querySelector('#error');form.addEventListener('submit',async e=>{e.preventDefault();error.textContent='Checking access…';try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:document.querySelector('#code').value})});if(!r.ok)throw new Error(r.status===429?'Too many attempts. Wait a few minutes.':'That access code was not accepted.');location.reload()}catch(err){error.textContent=err.message}})</script></body></html>`;
}

const io = new Server(httpServer, { cors: { origin: false }, maxHttpBufferSize: 1e5, pingTimeout: 20000, pingInterval: 25000 });
app.disable("x-powered-by");
app.use(express.json({ limit: "20kb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.get("/api/health", (_req, res) => res.json({ status: "ok", app: "PYAAR.EXE", realtime: "enabled", access: "protected" }));
const attempts = new Map();
app.post("/api/auth/login", (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const record = attempts.get(ip) || { count: 0, until: 0 };
  if (record.until > now) return res.status(429).json({ error: "Too many attempts" });
  const supplied = typeof req.body?.code === "string" ? req.body.code.slice(0, 128) : "";
  if (!safeEqual(supplied, accessCode)) {
    record.count += 1;
    if (record.count >= 8) { record.count = 0; record.until = now + 10 * 60 * 1000; }
    attempts.set(ip, record);
    return res.status(401).json({ error: "Invalid access code" });
  }
  attempts.delete(ip);
  const expires = String(now + sessionHours * 60 * 60 * 1000);
  const cookie = `${expires}.${sign(expires)}`;
  res.setHeader("Set-Cookie", `pyaar_session=${encodeURIComponent(cookie)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionHours * 60 * 60}${isProduction ? "; Secure" : ""}`);
  res.json({ ok: true });
});
app.post("/api/auth/logout", (_req, res) => {
  res.setHeader("Set-Cookie", `pyaar_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${isProduction ? "; Secure" : ""}`);
  res.json({ ok: true });
});

// Everything except health and login is private, including the app bundle and uploaded assets.
app.use((req, res, next) => {
  if (hasSession(req)) return next();
  if (req.path.startsWith("/api/")) return res.status(401).json({ error: "Authentication required" });
  if (req.path.startsWith("/socket.io/")) return res.status(401).end();
  res.status(200).type("html").send(loginPage());
});

io.use((socket, next) => hasSession({ headers: socket.handshake.headers }) ? next() : next(new Error("Authentication required")));
// Ephemeral, rate-limited realtime reactions. No messages or personal content are persisted.
const lastAction = new Map();
io.on("connection", (socket) => {
  socket.emit("server:welcome", { message: "Connected to the PYAAR.EXE universe." });
  socket.on("presence:join", (rawRoom) => {
    if (typeof rawRoom !== "string") return;
    const room = rawRoom.trim().slice(0, 40);
    if (!/^[a-zA-Z0-9_-]+$/.test(room)) return;
    for (const existingRoom of socket.rooms) if (existingRoom !== socket.id) socket.leave(existingRoom);
    socket.join(room);
    io.to(room).emit("presence:count", io.sockets.adapter.rooms.get(room)?.size ?? 0);
  });
  socket.on("reaction:send", (raw) => {
    const now = Date.now();
    if (now - (lastAction.get(socket.id) || 0) < 1200) return;
    if (!raw || typeof raw !== "object" || !["sparkle", "heart", "clap"].includes(raw.type)) return;
    lastAction.set(socket.id, now);
    const room = [...socket.rooms].find((r) => r !== socket.id);
    if (room) socket.to(room).emit("reaction:new", { type: raw.type });
  });
  socket.on("disconnect", () => lastAction.delete(socket.id));
});

if (isProduction) {
  const distDir = path.join(rootDir, "dist");
  app.use(express.static(distDir, { extensions: ["html"] }));
  app.get("*", (_req, res) => res.sendFile(path.join(distDir, "index.html")));
} else {
  const vite = await createViteServer({ root: rootDir, configFile: path.join(rootDir, "vite.config.js"), server: { middlewareMode: true, hmr: { server: httpServer } }, appType: "spa" });
  app.use(vite.middlewares);
}

const port = Number(process.env.PORT) || 3000;
httpServer.listen(port, "0.0.0.0", () => console.log(`PYAAR.EXE private server running on port ${port}`));
