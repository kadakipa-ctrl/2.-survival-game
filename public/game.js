const socket = io();

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

// تكبير عام للعالم والمنظور الشخصي
const WORLD_SCALE = 1.45;
const PLAYER_SPEED = 4.5;

// جزر كبيرة ومتنوعة في العالم
const islands = [
  { id: "isl-1", name: "جزيرة البداية", x: 520, y: 450, rx: 360, ry: 250, color: "#2d6a4f", border: "#74c69d" },
  { id: "isl-2", name: "جزيرة الغابة", x: 1180, y: 420, rx: 330, ry: 230, color: "#2b6cb0", border: "#90cdf4" },
  { id: "isl-3", name: "جزيرة الصخور", x: 860, y: 920, rx: 380, ry: 240, color: "#4a5568", border: "#cbd5e0" },
  { id: "isl-4", name: "جزيرة الواحة", x: 1450, y: 880, rx: 310, ry: 210, color: "#2f855a", border: "#9ae6b4" }
];

let selfId = null;
let players = {};
let resources = [];
let structures = [];
let doors = [];
let inventory = { wood: 2, leaf: 1, stone: 1 };

// كاميرا المنظور الشخصي مع تنعيم الحركة
let camX = 0;
let camY = 0;
let camInitialized = false;

const keys = {};
window.addEventListener("keydown", (e) => {
  if (document.activeElement && ["INPUT", "SELECT"].includes(document.activeElement.tagName)) {
    return;
  }
  keys[e.key.toLowerCase()] = true;
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

function updateInventoryUI() {
  const el = document.getElementById("invDisplay");
  if (el) {
    el.textContent = `خشب: ${inventory.wood || 0} | ورق: ${inventory.leaf || 0} | حجر: ${inventory.stone || 0}`;
  }
}
updateInventoryUI();

function appendChat(html) {
  const box = document.getElementById("chatMessages");
  if (!box) return;
  const line = document.createElement("div");
  line.innerHTML = html;
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}

// تحويل إحداثيات الشاشة إلى إحداثيات العالم مع مراعاة التكبير والكاميرا
function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return {
    x: sx / WORLD_SCALE + camX,
    y: sy / WORLD_SCALE + camY
  };
}

// الاسم والدردشة
document.getElementById("saveNameBtn")?.addEventListener("click", () => {
  const val = (document.getElementById("nameInput")?.value || "").trim();
  if (val) socket.emit("player:rename", val);
});

document.getElementById("chatForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("chatInput");
  const text = (input?.value || "").trim();
  if (!text) return;
  socket.emit("chat:message", text);
  input.value = "";
});

// البناء والأبواب المقفلة برمز 5 أرقام (أحجام مكبّرة)
document.getElementById("buildFloorBtn")?.addEventListener("click", () => {
  if ((inventory.wood || 0) < 1) return;
  inventory.wood -= 1;
  updateInventoryUI();
  const me = players[selfId];
  socket.emit("build:structure", { kind: "floor", x: (me?.x || 520) + 45, y: me?.y || 450 });
});

document.getElementById("buildWallBtn")?.addEventListener("click", () => {
  if ((inventory.wood || 0) < 1) return;
  inventory.wood -= 1;
  updateInventoryUI();
  const me = players[selfId];
  socket.emit("build:structure", { kind: "wall", x: (me?.x || 520) + 45, y: me?.y || 450 });
});

document.getElementById("createDoorBtn")?.addEventListener("click", () => {
  const codeInput = document.getElementById("doorCodeInput");
  const code = (codeInput?.value || "").trim();
  if (!/^\d{5}$/.test(code)) {
    document.getElementById("doorMsg").textContent = "أدخل رمزاً من 5 أرقام (مثل 12345)";
    return;
  }
  if ((inventory.wood || 0) < 1) {
    document.getElementById("doorMsg").textContent = "تحتاج 1 خشب لصنع باب";
    return;
  }
  inventory.wood -= 1;
  updateInventoryUI();
  const me = players[selfId];
  socket.emit("door:create", { code, x: (me?.x || 520) + 50, y: me?.y || 450 });
  codeInput.value = "";
});

// النقر للتجميع أو فتح الأبواب
canvas.addEventListener("click", (e) => {
  const { x: wx, y: wy } = screenToWorld(e.clientX, e.clientY);

  for (const door of doors) {
    if (Math.hypot(wx - door.x, wy - door.y) <= 42) {
      const entered = prompt("أدخل رمز الباب المكون من 5 أرقام:");
      if (entered !== null) {
        socket.emit("door:toggle", { doorId: door.id, code: entered });
      }
      return;
    }
  }

  for (const res of resources) {
    if (res.active && Math.hypot(wx - res.x, wy - res.y) <= 38) {
      socket.emit("resource:gather", res.id);
      return;
    }
  }
});

// مزامنة بيانات العالم
socket.on("world:init", (data) => {
  selfId = data.selfId;
  players = data.players || {};
  resources = data.resources || [];
  structures = data.structures || [];
  doors = data.doors || [];
});

socket.on("player:joined", (p) => { players[p.id] = p; });
socket.on("player:updated", (p) => { players[p.id] = p; });
socket.on("player:moved", ({ id, x, y }) => {
  if (players[id]) {
    players[id].x = x;
    players[id].y = y;
  }
});
socket.on("player:left", (id) => { delete players[id]; });

socket.on("chat:message", (msg) => {
  appendChat(`<strong>${msg.senderName}:</strong> ${msg.text} <span style="color:#94a3b8;font-size:11px;">(${msg.time})</span>`);
});
socket.on("chat:system", (txt) => {
  appendChat(`<span style="color:#facc15;">• ${txt}</span>`);
});

socket.on("inventory:add", (reward) => {
  Object.entries(reward || {}).forEach(([k, v]) => {
    inventory[k] = (inventory[k] || 0) + Number(v || 0);
  });
  updateInventoryUI();
});

socket.on("resources:sync", (list) => { resources = Array.isArray(list) ? list : []; });
socket.on("resource:update", (updated) => {
  const idx = resources.findIndex((r) => r.id === updated.id);
  if (idx !== -1) resources[idx] = updated;
});
socket.on("resources:respawnAll", (list) => { resources = Array.isArray(list) ? list : []; });

socket.on("structure:added", (s) => { structures.push(s); });
socket.on("door:added", (d) => { doors.push(d); });
socket.on("door:updated", ({ id, isOpen }) => {
  const d = doors.find((item) => item.id === id);
  if (d) d.isOpen = isOpen;
});
socket.on("door:status", (st) => {
  const el = document.getElementById("doorMsg");
  if (el) el.textContent = st.message || "";
});

// لوحة الأدمن (F2)
const adminToggleBtn = document.getElementById("adminToggleBtn");
const adminPanel = document.getElementById("adminPanel");
const adminLoginBox = document.getElementById("adminLoginBox");
const adminControlsBox = document.getElementById("adminControlsBox");
const adminCodeInput = document.getElementById("adminCodeInput");
const adminLoginBtn = document.getElementById("adminLoginBtn");
const adminRespawnBtn = document.getElementById("adminRespawnBtn");
const adminAnnounceInput = document.getElementById("adminAnnounceInput");
const adminAnnounceBtn = document.getElementById("adminAnnounceBtn");
const adminItemSelect = document.getElementById("adminItemSelect");
const adminAmountInput = document.getElementById("adminAmountInput");
const adminGiveBtn = document.getElementById("adminGiveBtn");
const adminKickIdInput = document.getElementById("adminKickIdInput");
const adminKickBtn = document.getElementById("adminKickBtn");
const adminStatusMsg = document.getElementById("adminStatusMsg");

function toggleAdminPanel() {
  if (!adminPanel) return;
  adminPanel.style.display = adminPanel.style.display === "none" ? "block" : "none";
}

adminToggleBtn?.addEventListener("click", toggleAdminPanel);
window.addEventListener("keydown", (e) => {
  if (e.key === "F2") {
    e.preventDefault();
    toggleAdminPanel();
  }
});

adminLoginBtn?.addEventListener("click", () => {
  socket.emit("admin:login", adminCodeInput?.value || "");
});

socket.on("admin:auth", (res) => {
  if (adminStatusMsg) adminStatusMsg.textContent = res.message || "";
  if (res.ok) {
    if (adminLoginBox) adminLoginBox.style.display = "none";
    if (adminControlsBox) adminControlsBox.style.display = "block";
  }
});

adminRespawnBtn?.addEventListener("click", () => {
  socket.emit("admin:command", { action: "respawn_now" });
});

adminAnnounceBtn?.addEventListener("click", () => {
  const text = (adminAnnounceInput?.value || "").trim();
  if (!text) return;
  socket.emit("admin:command", { action: "announce", text });
  adminAnnounceInput.value = "";
});

adminGiveBtn?.addEventListener("click", () => {
  socket.emit("admin:command", {
    action: "give_item",
    item: adminItemSelect?.value || "wood",
    amount: Number(adminAmountInput?.value) || 1
  });
});

adminKickBtn?.addEventListener("click", () => {
  const targetPlayerId = (adminKickIdInput?.value || "").trim();
  if (!targetPlayerId) return;
  socket.emit("admin:command", { action: "kick", targetPlayerId });
  adminKickIdInput.value = "";
});

socket.on("admin:error", (msg) => {
  if (adminStatusMsg) adminStatusMsg.textContent = msg;
});

socket.on("admin:kicked", (msg) => {
  alert(msg || "تم فصلك من السيرفر");
  window.location.reload();
});

// رسم الجزر الكبيرة والموارد المكبرة واللاعبين بمنظور شخصي
let lastEmit = 0;
function loop(now) {
  const me = players[selfId];
  if (me) {
    let moved = false;
    if (keys["w"] || keys["arrowup"]) { me.y -= PLAYER_SPEED; moved = true; }
    if (keys["s"] || keys["arrowdown"]) { me.y += PLAYER_SPEED; moved = true; }
    if (keys["a"] || keys["arrowleft"]) { me.x -= PLAYER_SPEED; moved = true; }
    if (keys["d"] || keys["arrowright"]) { me.x += PLAYER_SPEED; moved = true; }

    me.x = Math.max(80, Math.min(1720, me.x));
    me.y = Math.max(80, Math.min(1220, me.y));

    if (moved && now - lastEmit > 45) {
      lastEmit = now;
      socket.emit("player:move", { x: me.x, y: me.y });
    }
  }

  // تحديث كاميرا المنظور الشخصي لتتمركز حول اللاعب
  if (me) {
    const targetCamX = me.x - canvas.width / (2 * WORLD_SCALE);
    const targetCamY = me.y - canvas.height / (2 * WORLD_SCALE);
    if (!camInitialized) {
      camX = targetCamX;
      camY = targetCamY;
      camInitialized = true;
    } else {
      camX += (targetCamX - camX) * 0.14;
      camY += (targetCamY - camY) * 0.14;
    }
  }

  // بحر عميق في الخلفية
  ctx.fillStyle = "#0b2545";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(WORLD_SCALE, WORLD_SCALE);
  ctx.translate(-camX, -camY);

  // تموجات بحرية خفيفة
  ctx.strokeStyle = "rgba(125, 211, 252, 0.08)";
  ctx.lineWidth = 2;
  for (let gx = 0; gx <= 1800; gx += 120) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 1300);
    ctx.stroke();
  }
  for (let gy = 0; gy <= 1300; gy += 120) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(1800, gy);
    ctx.stroke();
  }

  // رسم الجزر الكبيرة
  for (const isl of islands) {
    // شاطئ رملي حول الجزيرة
    ctx.fillStyle = "#e9c46a";
    ctx.beginPath();
    ctx.ellipse(isl.x, isl.y, isl.rx + 22, isl.ry + 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // أرض الجزيرة الخضراء/الصخرية
    ctx.fillStyle = isl.color;
    ctx.beginPath();
    ctx.ellipse(isl.x, isl.y, isl.rx, isl.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isl.border;
    ctx.lineWidth = 4;
    ctx.stroke();

    // اسم الجزيرة
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isl.name, isl.x, isl.y - isl.ry + 34);
  }

  // المباني المكبّرة
  for (const s of structures) {
    ctx.fillStyle = s.kind === "wall" ? "#92400e" : "#b45309";
    ctx.fillRect(s.x - 28, s.y - 28, 56, 56);
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x - 28, s.y - 28, 56, 56);
  }

  // الأبواب المقفلة المكبّرة
  for (const d of doors) {
    ctx.fillStyle = d.isOpen ? "#22c55e" : "#ef4444";
    ctx.fillRect(d.x - 24, d.y - 30, 48, 60);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(d.x - 24, d.y - 30, 48, 60);

    ctx.fillStyle = "#fff";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(d.isOpen ? "مفتوح" : "مقفل", d.x, d.y - 38);
  }

  // الموارد المكبّرة (شجر، خشب، ورق، حجر)
  const resColors = {
    tree: "#16a34a",
    wood: "#c2410c",
    leaf: "#84cc16",
    stone: "#94a3b8"
  };
  const resLabels = {
    tree: "شجر",
    wood: "خشب",
    leaf: "ورق",
    stone: "حجر"
  };

  for (const r of resources) {
    if (!r.active) continue;
    const radius = r.type === "tree" ? 26 : 22;

    ctx.fillStyle = resColors[r.type] || "#22c55e";
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(resLabels[r.type] || r.type, r.x, r.y + radius + 18);
  }

  // اللاعبون بحجم مكبّر وهالة لمنظور الشخصية
  Object.values(players).forEach((p) => {
    const isMe = p.id === selfId;
    const rPlayer = isMe ? 26 : 24;

    if (isMe) {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.7)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPlayer + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = p.color || "#38bdf8";
    ctx.beginPath();
    ctx.arc(p.x, p.y, rPlayer, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isMe ? `${p.name} (أنت)` : (p.name || "لاعب"), p.x, p.y - rPlayer - 10);
  });

  ctx.restore();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);