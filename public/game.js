const socket = io();

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

// إعدادات المنظور الأول والحركة
const FIRST_PERSON_ZOOM = 1.65;
const PLAYER_SPEED = 4.6;
const MAX_SLOTS = 15;

// جزر متباعدة بوضوح في البحر مع هضاب/مرتفعات
const islands = [
  {
    id: "isl-1",
    name: "الجزيرة الغربية",
    x: 420,
    y: 420,
    rx: 250,
    ry: 190,
    baseColor: "#2d6a4f",
    sandColor: "#e9c46a",
    hill: { dx: -30, dy: -20, rx: 110, ry: 75, color: "#40916c" }
  },
  {
    id: "isl-2",
    name: "الجزيرة الشمالية",
    x: 1380,
    y: 380,
    rx: 240,
    ry: 180,
    baseColor: "#2b6cb0",
    sandColor: "#f6e05e",
    hill: { dx: 25, dy: -15, rx: 105, ry: 70, color: "#4299e1" }
  },
  {
    id: "isl-3",
    name: "جزيرة الهضبة",
    x: 920,
    y: 980,
    rx: 270,
    ry: 195,
    baseColor: "#4a5568",
    sandColor: "#ecc94b",
    hill: { dx: 0, dy: -10, rx: 130, ry: 85, color: "#718096" }
  },
  {
    id: "isl-4",
    name: "الجزيرة الشرقية",
    x: 1620,
    y: 940,
    rx: 230,
    ry: 175,
    baseColor: "#2f855a",
    sandColor: "#f6e05e",
    hill: { dx: -20, dy: 15, rx: 95, ry: 65, color: "#48bb78" }
  }
];

let selfId = null;
let players = {};
let resources = [];
let structures = [];
let doors = [];

// تبدأ بدون أي شيء (صفر) + حقيبة من 15 خانة حرة
let bagSlots = Array.from({ length: MAX_SLOTS }, () => null);
let selectedSlotIndex = 0;

// اتجاه النظر للمنظور الأول
let lookAngle = 0;
let mouseScreen = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

let camX = 0;
let camY = 0;
let camInitialized = false;

const keys = {};
window.addEventListener("keydown", (e) => {
  if (document.activeElement && ["INPUT", "SELECT"].includes(document.activeElement.tagName)) {
    return;
  }
  keys[e.key.toLowerCase()] = true;

  // اختصار الأرقام 1-9 لاختيار خانة من الحقيبة
  if (/^[1-9]$/.test(e.key)) {
    selectedSlotIndex = Number(e.key) - 1;
    renderBagUI();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

function getItemLabel(type) {
  if (type === "wood") return "خشب";
  if (type === "leaf") return "ورق";
  if (type === "stone") return "حجر";
  if (type === "floor") return "أرضية";
  if (type === "wall") return "جدار";
  if (type === "door") return "باب";
  return type;
}

function getTotalCount(type) {
  return bagSlots.reduce((sum, item) => (item && item.type === type ? sum + item.count : sum), 0);
}

function addItemToBag(type, amount) {
  let remaining = Number(amount) || 0;
  if (remaining <= 0) return;

  // دمج في خانات موجودة من نفس النوع أولاً
  for (let i = 0; i < MAX_SLOTS && remaining > 0; i++) {
    if (bagSlots[i] && bagSlots[i].type === type) {
      bagSlots[i].count += remaining;
      remaining = 0;
    }
  }

  // وضع في خانات فارغة إذا لزم الأمر
  for (let i = 0; i < MAX_SLOTS && remaining > 0; i++) {
    if (!bagSlots[i]) {
      bagSlots[i] = { type, count: remaining };
      remaining = 0;
    }
  }

  renderBagUI();
}

function consumeItemFromBag(type, amount = 1) {
  let needed = amount;
  for (let i = 0; i < MAX_SLOTS && needed > 0; i++) {
    if (bagSlots[i] && bagSlots[i].type === type) {
      const take = Math.min(bagSlots[i].count, needed);
      bagSlots[i].count -= take;
      needed -= take;
      if (bagSlots[i].count <= 0) {
        bagSlots[i] = null;
      }
    }
  }
  const ok = needed === 0;
  if (ok) renderBagUI();
  return ok;
}

function moveOrMergeSlot(fromIdx, toIdx) {
  if (fromIdx === toIdx) return;
  const a = bagSlots[fromIdx];
  const b = bagSlots[toIdx];
  if (!a) return;

  if (!b) {
    bagSlots[toIdx] = a;
    bagSlots[fromIdx] = null;
  } else if (b.type === a.type) {
    b.count += a.count;
    bagSlots[fromIdx] = null;
  } else {
    bagSlots[fromIdx] = b;
    bagSlots[toIdx] = a;
  }
  selectedSlotIndex = toIdx;
  renderBagUI();
}

function renderBagUI() {
  const summaryEl = document.getElementById("invDisplay");
  if (summaryEl) {
    summaryEl.textContent = `خشب: ${getTotalCount("wood")} | ورق: ${getTotalCount("leaf")} | حجر: ${getTotalCount("stone")}`;
  }

  const gridEl = document.getElementById("bagGrid");
  if (!gridEl) return;
  gridEl.innerHTML = "";

  for (let i = 0; i < MAX_SLOTS; i++) {
    const slot = bagSlots[i];
    const cell = document.createElement("div");
    cell.className = "bag-slot" + (i === selectedSlotIndex ? " selected" : "");
    cell.draggable = Boolean(slot);
    cell.title = slot ? `${getItemLabel(slot.type)} (${slot.count}) — اسحب لنقل الخانة` : `خانة ${i + 1} فارغة`;

    cell.innerHTML = `
      <span class="slot-num">${i + 1}</span>
      <span class="slot-name">${slot ? getItemLabel(slot.type) : "فارغ"}</span>
      <span class="slot-count">${slot ? "x" + slot.count : ""}</span>
    `;

    cell.addEventListener("click", () => {
      if (selectedSlotIndex !== i && bagSlots[selectedSlotIndex]) {
        moveOrMergeSlot(selectedSlotIndex, i);
      } else {
        selectedSlotIndex = i;
        renderBagUI();
      }
    });

    cell.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", String(i));
    });

    cell.addEventListener("dragover", (e) => {
      e.preventDefault();
    });

    cell.addEventListener("drop", (e) => {
      e.preventDefault();
      const fromIdx = Number(e.dataTransfer.getData("text/plain"));
      if (!Number.isNaN(fromIdx)) {
        moveOrMergeSlot(fromIdx, i);
      }
    });

    gridEl.appendChild(cell);
  }
}
renderBagUI();

function appendChat(html) {
  const box = document.getElementById("chatMessages");
  if (!box) return;
  const line = document.createElement("div");
  line.innerHTML = html;
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}

function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return {
    x: sx / FIRST_PERSON_ZOOM + camX,
    y: sy / FIRST_PERSON_ZOOM + camY
  };
}

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseScreen.x = e.clientX - rect.left;
  mouseScreen.y = e.clientY - rect.top;
});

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

// البناء والأبواب (يستهلك من الحقيبة التي جمعتها بنفسك)
document.getElementById("buildFloorBtn")?.addEventListener("click", () => {
  if (!consumeItemFromBag("wood", 1)) {
    document.getElementById("doorMsg").textContent = "اجمع 1 خشب أولاً من الشجر أو الخشب";
    return;
  }
  const me = players[selfId];
  socket.emit("build:structure", {
    kind: "floor",
    x: (me?.x || 420) + Math.cos(lookAngle) * 42,
    y: (me?.y || 420) + Math.sin(lookAngle) * 42
  });
});

document.getElementById("buildWallBtn")?.addEventListener("click", () => {
  if (!consumeItemFromBag("wood", 1)) {
    document.getElementById("doorMsg").textContent = "اجمع 1 خشب أولاً من الشجر أو الخشب";
    return;
  }
  const me = players[selfId];
  socket.emit("build:structure", {
    kind: "wall",
    x: (me?.x || 420) + Math.cos(lookAngle) * 42,
    y: (me?.y || 420) + Math.sin(lookAngle) * 42
  });
});

document.getElementById("createDoorBtn")?.addEventListener("click", () => {
  const codeInput = document.getElementById("doorCodeInput");
  const code = (codeInput?.value || "").trim();
  if (!/^\d{5}$/.test(code)) {
    document.getElementById("doorMsg").textContent = "أدخل رمزاً من 5 أرقام (مثل 12345)";
    return;
  }
  if (!consumeItemFromBag("wood", 1)) {
    document.getElementById("doorMsg").textContent = "تحتاج 1 خشب لصنع باب";
    return;
  }
  const me = players[selfId];
  socket.emit("door:create", {
    code,
    x: (me?.x || 420) + Math.cos(lookAngle) * 48,
    y: (me?.y || 420) + Math.sin(lookAngle) * 48
  });
  codeInput.value = "";
});

// النقر للتجميع أو فتح الأبواب
canvas.addEventListener("click", (e) => {
  const { x: wx, y: wy } = screenToWorld(e.clientX, e.clientY);

  for (const door of doors) {
    if (Math.hypot(wx - door.x, wy - door.y) <= 44) {
      const entered = prompt("أدخل رمز الباب المكون من 5 أرقام:");
      if (entered !== null) {
        socket.emit("door:toggle", { doorId: door.id, code: entered });
      }
      return;
    }
  }

  for (const res of resources) {
    if (res.active && Math.hypot(wx - res.x, wy - res.y) <= 42) {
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

  // وضع اللاعب في أول جزيرة عند الدخول
  if (players[selfId]) {
    players[selfId].x = 420;
    players[selfId].y = 420;
    socket.emit("player:move", { x: 420, y: 420 });
  }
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
    addItemToBag(k, Number(v || 0));
  });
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

// حلقة المنظور الشخصي والجزر والموارد
let lastEmit = 0;
function loop(now) {
  const me = players[selfId];
  if (me) {
    let moved = false;
    if (keys["w"] || keys["arrowup"]) { me.y -= PLAYER_SPEED; moved = true; }
    if (keys["s"] || keys["arrowdown"]) { me.y += PLAYER_SPEED; moved = true; }
    if (keys["a"] || keys["arrowleft"]) { me.x -= PLAYER_SPEED; moved = true; }
    if (keys["d"] || keys["arrowright"]) { me.x += PLAYER_SPEED; moved = true; }

    me.x = Math.max(80, Math.min(1850, me.x));
    me.y = Math.max(80, Math.min(1250, me.y));

    if (moved && now - lastEmit > 45) {
      lastEmit = now;
      socket.emit("player:move", { x: me.x, y: me.y });
    }
  }

  // كاميرا المنظور الشخصي
  if (me) {
    const targetCamX = me.x - canvas.width / (2 * FIRST_PERSON_ZOOM);
    const targetCamY = me.y - canvas.height / (2 * FIRST_PERSON_ZOOM);
    if (!camInitialized) {
      camX = targetCamX;
      camY = targetCamY;
      camInitialized = true;
    } else {
      camX += (targetCamX - camX) * 0.16;
      camY += (targetCamY - camY) * 0.16;
    }

    const playerScreenX = (me.x - camX) * FIRST_PERSON_ZOOM;
    const playerScreenY = (me.y - camY) * FIRST_PERSON_ZOOM;
    lookAngle = Math.atan2(mouseScreen.y - playerScreenY, mouseScreen.x - playerScreenX);
  }

  // بحر عميق
  ctx.fillStyle = "#081c36";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(FIRST_PERSON_ZOOM, FIRST_PERSON_ZOOM);
  ctx.translate(-camX, -camY);

  // شبكة بحر خفيفة
  ctx.strokeStyle = "rgba(125, 211, 252, 0.07)";
  ctx.lineWidth = 1.5;
  for (let gx = 0; gx <= 1950; gx += 130) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 1320);
    ctx.stroke();
  }
  for (let gy = 0; gy <= 1320; gy += 130) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(1950, gy);
    ctx.stroke();
  }

  // رسم الجزر المتباعدة والهضاب
  for (const isl of islands) {
    // شاطئ رملي
    ctx.fillStyle = isl.sandColor;
    ctx.beginPath();
    ctx.ellipse(isl.x, isl.y, isl.rx + 24, isl.ry + 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // أرض الجزيرة
    ctx.fillStyle = isl.baseColor;
    ctx.beginPath();
    ctx.ellipse(isl.x, isl.y, isl.rx, isl.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // هضبة داخل الجزيرة
    if (isl.hill) {
      ctx.fillStyle = isl.hill.color;
      ctx.beginPath();
      ctx.ellipse(
        isl.x + isl.hill.dx,
        isl.y + isl.hill.dy,
        isl.hill.rx,
        isl.hill.ry,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isl.name, isl.x, isl.y - isl.ry + 30);
  }

  // المباني
  for (const s of structures) {
    ctx.fillStyle = s.kind === "wall" ? "#92400e" : "#b45309";
    ctx.fillRect(s.x - 24, s.y - 24, 48, 48);
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x - 24, s.y - 24, 48, 48);
  }

  // الأبواب المقفلة
  for (const d of doors) {
    ctx.fillStyle = d.isOpen ? "#22c55e" : "#ef4444";
    ctx.fillRect(d.x - 20, d.y - 26, 40, 52);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.strokeRect(d.x - 20, d.y - 26, 40, 52);

    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(d.isOpen ? "مفتوح" : "مقفل", d.x, d.y - 33);
  }

  // الموارد (شجر، خشب، ورق، حجر)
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
    const radius = r.type === "tree" ? 24 : 20;

    ctx.fillStyle = resColors[r.type] || "#22c55e";
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(resLabels[r.type] || r.type, r.x, r.y + radius + 16);
  }

  // اللاعبون ومؤشر اتجاه المنظور الأول
  Object.values(players).forEach((p) => {
    const isMe = p.id === selfId;
    const rPlayer = isMe ? 22 : 20;

    if (isMe) {
      // مخروط/اتجاه رؤية المنظور الأول
      ctx.fillStyle = "rgba(250, 204, 21, 0.16)";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, 95, lookAngle - 0.35, lookAngle + 0.35);
      ctx.closePath();
      ctx.fill();

      // مؤشر اليد/الأمام في المنظور الأول
      const fx = p.x + Math.cos(lookAngle) * (rPlayer + 12);
      const fy = p.y + Math.sin(lookAngle) * (rPlayer + 12);
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(fx, fy, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = p.color || "#38bdf8";
    ctx.beginPath();
    ctx.arc(p.x, p.y, rPlayer, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isMe ? `${p.name} (منظور أول)` : (p.name || "لاعب"), p.x, p.y - rPlayer - 9);
  });

  ctx.restore();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);