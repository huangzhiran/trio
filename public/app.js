const streamUrlInput = document.getElementById("streamUrl");
const presetPoliceBtn = document.getElementById("presetPolice");
const conditionInput = document.getElementById("conditionInput");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const player = document.getElementById("player");
const countEl = document.getElementById("count");
const statusEl = document.getElementById("status");
const elapsedEl = document.getElementById("elapsed");
const lastEventEl = document.getElementById("lastEvent");

let sessionId = null;
let pollTimer = null;
let startedAt = 0;

function toEmbedUrl(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) {
      const id = u.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.slice(1);
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
  } catch {}
  return "";
}

function fmtElapsed(ms) {
  const s = Math.floor(ms / 1000);
  return `${s}s`;
}

presetPoliceBtn.onclick = () => {
  conditionInput.value = "Is there a police car visible?";
};

startBtn.onclick = async () => {
  const stream_url = streamUrlInput.value.trim();
  const condition = conditionInput.value.trim() || "Is there a police car visible?";
  if (!stream_url) return;
  const embed = toEmbedUrl(stream_url);
  player.src = embed;
  statusEl.textContent = "Running";
  startBtn.disabled = true;
  stopBtn.disabled = false;
  const r = await fetch("/monitor/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ stream_url, condition, interval_ms: 3000 })
  }).then(x => x.json());
  sessionId = r.session_id;
  startedAt = Date.now();
  pollTimer = setInterval(async () => {
    const s = await fetch(`/monitor/status?session_id=${sessionId}`).then(x => x.json());
    if (s.session_id) {
      countEl.textContent = String(s.count);
      elapsedEl.textContent = fmtElapsed(s.elapsed_ms);
      statusEl.textContent = s.running ? "Running" : "Stopped";
      if (s.last_event) {
        const le = s.last_event;
        const ok = le.status === 200 && le.data && le.data.triggered === true;
        const exp = le.data && le.data.explanation ? le.data.explanation : "";
        lastEventEl.textContent = `${le.ts} | ${ok ? "Police car detected" : "Not detected"} | ${exp}`;
      }
      if (!s.running) {
        clearInterval(pollTimer);
        startBtn.disabled = false;
        stopBtn.disabled = true;
      }
    }
  }, 1000);
};

stopBtn.onclick = async () => {
  if (!sessionId) return;
  await fetch("/monitor/stop", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sessionId })
  });
  statusEl.textContent = "Stopped";
  clearInterval(pollTimer);
  startBtn.disabled = false;
  stopBtn.disabled = true;
};
