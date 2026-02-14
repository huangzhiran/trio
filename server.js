import express from "express";
import cors from "cors";
import fetch from "node-fetch";

const app = express();
const PORT = process.env.PORT || 3000;
const TRIO_API_KEY = process.env.TRIO_API_KEY || process.env.TRIO_KEY || process.env.TRIO_API_TOKEN || "";
const TRIO_BASE = "https://trio.machinefi.com/api";

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const monitors = new Map();

function makeId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

async function trioCheckOnce(streamUrl, condition) {
  const res = await fetch(`${TRIO_BASE}/check-once`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${TRIO_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ stream_url: streamUrl, condition })
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json };
}

app.post("/api/check-once", async (req, res) => {
  const { stream_url, condition } = req.body || {};
  if (!stream_url || !condition) {
    res.status(400).json({ error: { message: "stream_url and condition required" } });
    return;
  }
  const result = await trioCheckOnce(stream_url, condition);
  res.status(result.status).json(result.data);
});

app.post("/monitor/start", async (req, res) => {
  const { stream_url, condition, interval_ms } = req.body || {};
  if (!stream_url || !condition) {
    res.status(400).json({ error: { message: "stream_url and condition required" } });
    return;
  }
  const id = makeId();
  const startedAt = Date.now();
  const limitMs = 10 * 60 * 1000;
  const interval = Math.max(2000, Math.min(10000, Number(interval_ms) || 3000));
  const state = { id, stream_url, condition, startedAt, limitMs, interval, count: 0, events: [], running: true };
  const timer = setInterval(async () => {
    if (!state.running) return;
    if (Date.now() - startedAt > limitMs) {
      state.running = false;
      clearInterval(timer);
      return;
    }
    const r = await trioCheckOnce(stream_url, condition);
    const ts = new Date().toISOString();
    state.events.push({ ts, status: r.status, data: r.data });
    if (r.status === 200 && r.data && r.data.triggered === true) {
      state.count += 1;
    }
  }, interval);
  state.timer = timer;
  monitors.set(id, state);
  res.json({ session_id: id });
});

app.post("/monitor/stop", (req, res) => {
  const { session_id } = req.body || {};
  const s = monitors.get(session_id);
  if (!s) {
    res.status(404).json({ error: { message: "session not found" } });
    return;
  }
  s.running = false;
  clearInterval(s.timer);
  res.json({ stopped: true });
});

app.get("/monitor/status", (req, res) => {
  const { session_id } = req.query || {};
  const s = monitors.get(String(session_id));
  if (!s) {
    res.status(404).json({ error: { message: "session not found" } });
    return;
  }
  res.json({
    session_id: s.id,
    running: s.running,
    count: s.count,
    started_at: new Date(s.startedAt).toISOString(),
    elapsed_ms: Date.now() - s.startedAt,
    limit_ms: s.limitMs,
    interval_ms: s.interval,
    last_event: s.events.length ? s.events[s.events.length - 1] : null
  });
});

app.listen(PORT, () => {
  console.log(`Trio hackathon server running at http://localhost:${PORT}/`);
});
