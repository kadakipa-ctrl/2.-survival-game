const socket = io();

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

let selfId = null;
let players = {};
let resources = [];
let structures = [];
let doors = [];
let inventory = { wood: 2, leaf: 1, stone: 1 };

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

// البناء والأبواب المقفلة برمز 5 أرقام
document.getElementById("buildFloorBtn")?.addEventListener("click", () => {
  if ((inventory.wood || 0) < 1) return;
  inventory.wood -= 1;
  updateInventoryUI();
  const me = players[selfId];
  socket.emit("build:structure", { kind: "floor", x: (me?.x || 300) + 30, y: me?.y || 300 });
});

document.getElementById("buildWallBtn")?.addEventListener("click", () => {
  if ((inventory.wood || 0) < 1) return;
  inventory.wood -= 1;
  updateInventoryUI();
  const me = players[selfId];
  socket.emit("build:structure", { kind: "wall", x: (me?.x || 300) + 30, y: me?.y || 300 });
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
  socket.emit("door:create", { code, x: (me?.x || 300) + 35, y: me?.y || 300 });
  codeInput.value = "";
});

// النقر على الموارد للتجميع أو على الأبواب لإدخال رمز 5 أرقام
canvas.addEventListener("click", (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const me = players[selfId];
  const camX = me ? me.x - canvas.width / 2 : 0;
  const camY = me ? me.y - canvas.height / 2 : 0;
  const wx = mx + camX;
  const wy = my + camY;

  for (const door of doors) {
    if (Math.hypot(wx - door.x, wy - door.y) <= 28) {
      const entered = prompt("أدخل رمز الباب المكون من 5 أرقام:");
      if (entered !== null) {
        socket.emit("door:toggle", { doorId: door.id, code: entered });
      }
      return;
    }
  }

  for (const res of resources) {
    if (res.active && Math.hypot(wx - res.x, wy - res.y) <= 26) {
      socket.emit("resource:gather", res.id);
      return;
    }
  }
});

// استقبال بيانات العالم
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

// حلقة الحركة والرسم
let lastEmit = 0;
function loop(now) {
  const me = players[selfId];
  if (me) {
    const speed = 3.5;
    let moved = false;
    if (keys["w"] || keys["arrowup"]) { me.y -= speed; moved = true; }
    if (keys["s"] || keys["arrowdown"]) { me.y += speed; moved = true; }
    if (keys["a"] || keys["arrowleft"]) { me.x -= speed; moved = true; }
    if (keys["d"] || keys["arrowright"]) { me.x += speed; moved = true; }

    if (moved && now - lastEmit > 50) {
      lastEmit = now;
      socket.emit("player:move", { x: me.x, y: me.y });
    }
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const camX = me ? me.x - canvas.width / 2 : 0;
  const camY = me ? me.y - canvas.height / 2 : 0;

  ctx.save();
  ctx.translate(-camX, -camY);

  // المباني
  for (const s of structures) {
    ctx.fillStyle = s.kind === "wall" ? "#92400e" : "#a16207";
    ctx.fillRect(s.x - 18, s.y - 18, 36, 36);
  }

  // الأبواب المقفلة
  for (const d of doors) {
    ctx.fillStyle = d.isOpen ? "#22c55e" : "#ef4444";
    ctx.fillRect(d.x - 16, d.y - 20, 32, 40);
    ctx.fillStyle = "#fff";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(d.isOpen ? "مفتوح" : "مقفل", d.x, d.y - 25);
  }

  // الموارد (شجر، خشب، ورق، حجر)
  const resColors = {
    tree: "#15803d",
    wood: "#b45309",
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
    ctx.fillStyle = resColors[r.type] || "#22c55e";
    ctx.beginPath();
    ctx.arc(r.x, r.y, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(resLabels[r.type] || r.type, r.x, r.y + 24);
  }

  // اللاعبون
  Object.values(players).forEach((p) => {
    ctx.fillStyle = p.color || "#38bdf8";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(p.name || "لاعب", p.x, p.y - 22);
  });

  ctx.restore();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);