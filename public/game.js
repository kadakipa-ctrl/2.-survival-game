const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8db8d0);
scene.fog = new THREE.FogExp2(0x8db8d0, 0.0035);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 1200);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const sun = new THREE.DirectionalLight(0xfff5e0, 1.5);
sun.position.set(80, 120, 50);
scene.add(sun, new THREE.AmbientLight(0x8fa8c8, 0.75));

const mats = {
  grass: new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.9 }),
  dirt: new THREE.MeshStandardMaterial({ color: 0x6e4f35, roughness: 0.95 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xd8c38a, roughness: 0.95 }),
  water: new THREE.MeshStandardMaterial({ color: 0x1a6b8a, transparent: true, opacity: 0.85 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.8 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x54331a, roughness: 0.85 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x2d6a32, roughness: 0.85 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x7f8c8d, roughness: 0.85 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.75, roughness: 0.25 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.9 })
};

const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mats.water);
water.rotation.x = -Math.PI / 2;
water.position.y = -0.5;
scene.add(water);

const islands = [
  { x: 0, z: 0, r: 75, h: 2.2 },
  { x: 135, z: -55, r: 65, h: 2.8 },
  { x: -125, z: 75, r: 70, h: 2.5 },
  { x: 40, z: 145, r: 60, h: 2.4 }
];

function getGroundHeightAt(x, z) {
  let h = -2;
  for (const i of islands) {
    const d = Math.hypot(x - i.x, z - i.z);
    if (d <= i.r * 0.8) h = Math.max(h, i.h);
    else if (d <= i.r * 1.1) {
      const t = 1 - (d - i.r * 0.8) / (i.r * 0.3);
      h = Math.max(h, -0.4 + (i.h + 0.4) * t);
    }
  }
  return h;
}

islands.forEach((i, idx) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(i.r * 0.8, i.r, i.h + 1, 36), idx === 2 ? mats.dirt : mats.grass);
  m.position.set(i.x, (i.h - 1) / 2, i.z);
  scene.add(m);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(i.r * 0.98, i.r * 1.12, 1.2, 36), mats.sand);
  b.position.set(i.x, -0.4, i.z);
  scene.add(b);
});

const colliders = [], solidBoxes = [], resourceMap = {};
function spawnSingleResource(rid, type, x, y, z) {
  if (type === "tree") {
    const g = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 4, 8), mats.wood), c = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.5, 8), mats.leaves);
    t.position.y = 2; c.position.y = 5.2;
    t.userData.target = c.userData.target = g;
    g.add(t, c); g.position.set(x, y, z);
    g.userData = { type: "tree", hp: 150, alive: true, resId: rid, sx: x, sy: y, sz: z };
    scene.add(g); resourceMap[rid] = g;
    colliders.push({ x, z, r: 0.85, obj: g });
  } else if (type === "rock") {
    const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), mats.rock);
    rk.position.set(x, y + 0.7, z);
    rk.userData = { type: "rock", hp: 150, alive: true, resId: rid, target: rk, sx: x, sy: y, sz: z };
    scene.add(rk); resourceMap[rid] = rk;
    colliders.push({ x, z, r: 1.25, obj: rk });
  } else {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), new THREE.MeshStandardMaterial({ color: 0x558b2f }));
    bush.scale.set(1.2, 0.7, 1.2);
    bush.position.set(x, y + 0.3, z);
    bush.userData = { type: "fiber", hp: 15, alive: true, resId: rid, target: bush, sx: x, sy: y, sz: z };
    scene.add(bush); resourceMap[rid] = bush;
  }
}

const rTypes = ["tree", "rock", "fiber"];
for (let i = 0; i < 110; i++) {
  const isl = islands[Math.floor(Math.random() * islands.length)], a = Math.random() * 6.28, r = Math.random() * (isl.r * 0.75);
  const x = isl.x + Math.cos(a) * r, z = isl.z + Math.sin(a) * r, y = getGroundHeightAt(x, z);
  if (y < 0.3) continue;
  spawnSingleResource("r" + i, rTypes[Math.floor(Math.random() * rTypes.length)], x, y, z);
}

const hand = new THREE.Group();
camera.add(hand);
scene.add(camera);
const rockM = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), mats.rock);
rockM.scale.set(1.2, 0.85, 1);
rockM.position.set(0.36, -0.32, -0.62);

const axeM = new THREE.Group();
const axeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.65, 8), mats.wood);
const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.035), mats.metal);
axeBlade.position.set(0.1, 0.24, 0);
const axeWrap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.065), mats.rope);
axeWrap.position.set(0, 0.24, 0);
axeM.add(axeShaft, axeBlade, axeWrap);
axeM.position.set(0.42, -0.28, -0.68);
axeM.rotation.set(0.35, -0.25, 0.2);

const pickM = new THREE.Group();
const pickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.65, 8), mats.wood);
const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.045), mats.metal);
pickHead.position.set(0, 0.26, 0);
pickM.add(pickShaft, pickHead);
pickM.position.set(0.42, -0.28, -0.68);
pickM.rotation.set(0.35, -0.25, 0.2);

const swordM = new THREE.Group();
const swHilt = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.05), mats.wood);
const swBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.02), mats.metal);
swBlade.position.y = 0.38;
swordM.add(swHilt, swBlade);
swordM.position.set(0.42, -0.32, -0.68);
swordM.rotation.set(0.4, 0, -0.1);

const spearM = new THREE.Group();
const spShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.35, 8), mats.wood);
spShaft.position.y = 0.2;
const spTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 6), mats.metal);
spTip.position.y = 0.95;
spearM.add(spShaft, spTip);
spearM.position.set(0.42, -0.34, -0.65);
spearM.rotation.set(0.25, 0, -0.08);

const lockHandM = new THREE.Group();
const lkBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.08), mats.metal);
const lkShackle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 8, 16, Math.PI), mats.metal);
lkShackle.position.y = 0.1;
lockHandM.add(lkBody, lkShackle);
lockHandM.position.set(0.38, -0.32, -0.62);

const planM = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.32), new THREE.MeshStandardMaterial({ color: 0x2980b9 }));
planM.position.set(0.42, -0.35, -0.68);
const fistM = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.35), new THREE.MeshStandardMaterial({ color: 0xe0ac69 }));
fistM.position.set(0.4, -0.35, -0.65);

const models = { rock: rockM, axe: axeM, pickaxe: pickM, sword: swordM, spear: spearM, plan: planM, lock: lockHandM };
Object.values(models).forEach(m => hand.add(m));
hand.add(fistM);
const barSlots = [{ id: "rock", qty: 1 }, null, null, null, null];
const bagSlots = new Array(15).fill(null);
let activeSlot = 0, holdingPlan = false, holdingLock = false, curBp = "foundation", isSleeping = true;
const icons = {
  rock: "🪨", axe: "🪓", pickaxe: "⛏️", sword: "🗡️", spear: "🔱",
  plan: "📜", wood: "🪵", stone: "🪨", rope: "🪢", string: "🧵", tc: "🧰", lock: "🔒"
};
const itemNames = {
  rock: "حجر", axe: "فأس", pickaxe: "معول", sword: "سيف", spear: "رمح",
  plan: "مخطط", wood: "خشب", stone: "حجر", rope: "حبال", string: "خيط",
  tc: "تول بوكس", lock: "قفل", foundation: "أرضية", wall: "جدار",
  window: "نافذة", door: "إطار باب", wooddoor: "باب خشبي", roof: "سقف"
};
const toolList = ["rock", "axe", "pickaxe", "sword", "spear", "plan", "lock"];

function resolveGiveItemId(raw) {
  const k = String(raw || "").trim().toLowerCase();
  const map = {
    wood: "wood", خشب: "wood",
    stone: "stone", rock: "stone", حجر: "stone",
    rope: "rope", حبال: "rope",
    string: "string", fiber: "string", خيط: "string",
    axe: "axe", فأس: "axe",
    pickaxe: "pickaxe", pick: "pickaxe", معول: "pickaxe",
    sword: "sword", سيف: "sword",
    spear: "spear", رمح: "spear",
    plan: "plan", مخطط: "plan",
    lock: "lock", قفل: "lock",
    tc: "tc", تولبوكس: "tc"
  };
  return map[k] || (icons[k] ? k : null);
}

function countItem(id) { let t = 0; [...barSlots, ...bagSlots].forEach(s => { if (s && s.id === id) t += s.qty; }); return t; }
function addItem(id, qty) {
  if (!icons[id]) return false;
  if (!toolList.includes(id)) {
    for (const arr of [barSlots, bagSlots]) for (let i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) { arr[i].qty += qty; refreshUI(); return true; }
  }
  for (let i = 0; i < qty; i++) {
    let placed = false;
    for (const arr of [barSlots, bagSlots]) {
      for (let j = 0; j < arr.length; j++) {
        if (!arr[j]) { arr[j] = { id, qty: 1 }; placed = true; break; }
      }
      if (placed) break;
    }
    if (!placed) break;
  }
  refreshUI();
  return true;
}
function removeItem(id, qty) {
  let rem = qty;
  for (const arr of [bagSlots, barSlots]) for (let i = 0; i < arr.length; i++) {
    if (arr[i] && arr[i].id === id) {
      const tk = Math.min(arr[i].qty, rem);
      arr[i].qty -= tk; rem -= tk;
      if (arr[i].qty <= 0) arr[i] = null;
      if (rem <= 0) { refreshUI(); return; }
    }
  }
  refreshUI();
}

function refreshUI() {
  for (let i = 0; i < 5; i++) {
    const it = barSlots[i];
    document.getElementById("icon" + (i + 1)).innerText = it ? icons[it.id] : "";
    document.getElementById("qty" + (i + 1)).innerText = (it && it.qty > 1) ? it.qty : "";
    document.getElementById("slot" + (i + 1)).classList.toggle("selected", i === activeSlot);
  }
  selectSlot(activeSlot, true);
  if (document.getElementById("invBackdrop").style.display === "block") renderInv();
  if (document.getElementById("tcModal").style.display === "block") renderTC();
}

function selectSlot(idx, skipUI) {
  activeSlot = idx;
  if (!skipUI) for (let i = 0; i < 5; i++) document.getElementById("slot" + (i + 1)).classList.toggle("selected", i === idx);
  Object.values(models).forEach(m => m.visible = false);
  fistM.visible = false;
  const id = barSlots[idx]?.id;
  holdingPlan = (id === "plan");
  holdingLock = (id === "lock");
  ghost.visible = holdingPlan;
  lockGhost.visible = false;
  if (!id || !models[id]) fistM.visible = true;
  else models[id].visible = true;
}

const structs = [];
const maxHpMap = { foundation: 5000, wall: 5000, window: 5000, door: 5000, wooddoor: 3500, roof: 2000, tc: 3000 };

function makePiece(type, isGhost) {
  const mat = isGhost ? new THREE.MeshBasicMaterial({ color: 0x3498db, transparent: true, opacity: 0.45 }) : mats.wood, g = new THREE.Group();
  if (type === "foundation") { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 0.45, 4), mat); m.position.y = 0.25; g.add(m); }
  else if (type === "wall") { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.25), mat); m.position.y = 1.7; g.add(m); }
  else if (type === "window") { const b = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 0.25), mat); b.position.y = 0.7; const t = new THREE.Mesh(new THREE.BoxGeometry(4, 0.8, 0.25), mat); t.position.y = 2.8; g.add(b, t); }
  else if (type === "door") { const l = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3, 0.25), mat); l.position.set(-1.4, 1.7, 0); const r = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3, 0.25), mat); r.position.set(1.4, 1.7, 0); const t = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.25), mat); t.position.set(0, 2.95, 0); g.add(l, r, t); }
  else if (type === "wooddoor") {
    const dMat = isGhost ? mat : mats.woodDark;
    const pivot = new THREE.Group(); pivot.position.set(-0.78, 0.45, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.25, 0.14), dMat); panel.position.set(0.78, 1.125, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.24), isGhost ? mat : mats.metal); handle.position.set(1.35, 1.1, 0);
    pivot.add(panel, handle); g.add(pivot); g.userData.doorPivot = pivot;
  }
  else if (type === "roof") { const m = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.25, 4.1), mat); m.position.y = 3.25; g.add(m); }
  else if (type === "tc") {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 0.9), mat); box.position.y = 1.1;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.08), isGhost ? mat : mats.metal); door.position.set(0, 1.1, 0.45);
    g.add(box, door);
  }
  return g;
}

let ghost = makePiece("foundation", true); ghost.visible = false; scene.add(ghost);
const lockGhost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.36), new THREE.MeshBasicMaterial({ color: 0x2ecc71, transparent: true, opacity: 0.65 }));
lockGhost.visible = false; scene.add(lockGhost);

function spawnBuild(type, x, y, z, rotY = 0, owner = "لاعب", id = null) {
  const mesh = makePiece(type, false);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  scene.add(mesh);

  const maxHp = maxHpMap[type] || 2000;
  const st = {
    id: id || ("b_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7)),
    type, x, y, z, rotY,
    owner: owner || window.myPlayerName || "لاعب",
    hp: maxHp, maxHp, mesh,
    locked: false, pinCode: null, unlockedBy: [], isOpen: false,
    hasLockMesh: false,
    tcSlots: type === "tc" ? new Array(10).fill(null) : null
  };

  mesh.traverse(child => { if (child.isMesh) child.userData.struct = st; });
  if (mesh.userData.doorPivot) mesh.userData.pivot = mesh.userData.doorPivot;
  structs.push(st);

  const cos = Math.cos(rotY), sin = Math.sin(rotY);
  function addBox(lx, ly, lz, w, h, d, isDoorPanel = false) {
    const wx = x + lx * cos + lz * sin;
    const wz = z - lx * sin + lz * cos;
    const hw = (Math.abs(w * cos) + Math.abs(d * sin)) / 2;
    const hd = (Math.abs(w * sin) + Math.abs(d * cos)) / 2;
    solidBoxes.push({
      minX: wx - hw, maxX: wx + hw,
      minY: y + ly - h / 2, maxY: y + ly + h / 2,
      minZ: wz - hd, maxZ: wz + hd,
      st, isDoorPanel
    });
  }

  if (type === "foundation") addBox(0, 0.25, 0, 4, 0.45, 4);
  else if (type === "wall") addBox(0, 1.7, 0, 4, 3, 0.25);
  else if (type === "window") { addBox(0, 0.7, 0, 4, 1, 0.25); addBox(0, 2.8, 0, 4, 0.8, 0.25); }
  else if (type === "door") { addBox(-1.4, 1.7, 0, 1.2, 3, 0.25); addBox(1.4, 1.7, 0, 1.2, 3, 0.25); addBox(0, 2.95, 0, 1.6, 0.5, 0.25); }
  else if (type === "wooddoor") addBox(0, 1.575, 0, 1.56, 2.25, 0.14, true);
  else if (type === "roof") addBox(0, 3.25, 0, 4.1, 0.25, 4.1);
  else if (type === "tc") addBox(0, 1.1, 0, 1.1, 1.8, 0.9);

  return st;
}

function attachLockVisual(st) {
  if (!st || st.hasLockMesh) return;
  st.hasLockMesh = true;
  const lkMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.2), mats.metal);
  lkMesh.position.set(st.type === "tc" ? 0 : 0.45, 1.45, st.type === "tc" ? 0.52 : 0.12);
  st.mesh.add(lkMesh);
}

window.selectBlueprint = t => {
  curBp = t;
  scene.remove(ghost);
  ghost = makePiece(t, true);
  ghost.visible = holdingPlan;
  scene.add(ghost);
  document.getElementById("buildWheel").style.display = "none";
  renderer.domElement.requestPointerLock();
};
function getNearestTC(x, z) { for (const s of structs) if (s.type === "tc" && s.hp > 0 && Math.hypot(x - s.x, z - s.z) < 18) return s; return null; }
function getTcUpkeepCount(tc) { let sum = 0; tc.tcSlots.forEach(s => { if (s && (s.id === "stone" || s.id === "wood")) sum += s.qty; }); return sum; }

let pinTargetStruct = null, pinMode = "set";
function openPinModal(st, mode) {
  pinTargetStruct = st; pinMode = mode;
  document.exitPointerLock();
  document.getElementById("pinInput").value = "";
  document.getElementById("pinError").innerText = "";
  document.getElementById("pinTitle").innerText = mode === "set" ? "🔒 اختر رمزاً سرياً للقفل (5 أرقام)" : "🔒 أدخل الرمز السري للفتح (5 أرقام)";
  document.getElementById("pinModal").style.display = "block";
  setTimeout(() => document.getElementById("pinInput").focus(), 50);
}
window.closePinModal = () => { document.getElementById("pinModal").style.display = "none"; pinTargetStruct = null; renderer.domElement.requestPointerLock(); };
window.submitPinCode = () => {
  const val = document.getElementById("pinInput").value.trim();
  if (val.length !== 5) { document.getElementById("pinError").innerText = "يجب إدخال 5 أرقام بالضبط!"; return; }
  if (!pinTargetStruct) return;
  const myName = window.myPlayerName || "لاعب";

  if (pinMode === "set") {
    pinTargetStruct.locked = true;
    pinTargetStruct.pinCode = val;
    pinTargetStruct.unlockedBy = [myName];
    attachLockVisual(pinTargetStruct);

    if (socket) {
      socket.emit("lockObject", {
        id: pinTargetStruct.id,
        pinCode: val,
        unlockedBy: pinTargetStruct.unlockedBy
      });
    }
    closePinModal();
  } else {
    if (val === pinTargetStruct.pinCode) {
      const st = pinTargetStruct;
      if (!st.unlockedBy.includes(myName)) st.unlockedBy.push(myName);
      closePinModal();
      if (st.type === "tc") openTcBox(st);
      else if (st.type === "wooddoor") toggleDoorState(st);
    } else {
      document.getElementById("pinError").innerText = "❌ الرمز السري غير صحيح!";
    }
  }
};

function toggleDoorState(st) {
  st.isOpen = !st.isOpen;
  if (st.mesh.userData.pivot) st.mesh.userData.pivot.rotation.y = st.isOpen ? Math.PI / 2 : 0;
}

let activeTC = null, dragSrc = null;
function openTcBox(st) {
  activeTC = st; document.exitPointerLock();
  document.getElementById("tcOwnerText").innerText = "مالك الحماية: " + st.owner;
  document.getElementById("tcModal").style.display = "block"; renderTC();
}
function renderTC() {
  if (!activeTC) return;
  const g = document.getElementById("tcGrid10"); g.innerHTML = "";
  for (let i = 0; i < 10; i++) {
    const it = activeTC.tcSlots[i];
    g.innerHTML += `<div class="inv-cell" draggable="${!!it}" ondragstart="dragSrc={type:'tc',idx:${i}}" ondragover="event.preventDefault()" ondrop="dropToSlot('tc',${i})">${it ? `<span class="c-icon">${icons[it.id]}</span><span class="c-name">${itemNames[it.id]}</span><span class="c-qty">${it.qty}</span>` : ""}</div>`;
  }
  const total = getTcUpkeepCount(activeTC);
  document.getElementById("tcStoneText").innerText = `الموارد المخزنة للصيانة: ${total} (يحمي البيت لـ ${Math.floor(total / 5)} أيام)`;
}
window.closeTcModal = () => { document.getElementById("tcModal").style.display = "none"; activeTC = null; renderer.domElement.requestPointerLock(); };

const drops = [];
function renderInv() {
  const grid = document.getElementById("invGrid15"), cl = document.getElementById("craftItemsList");
  grid.innerHTML = ""; cl.innerHTML = "";
  for (let i = 0; i < 15; i++) {
    const it = bagSlots[i];
    grid.innerHTML += `<div class="inv-cell" draggable="${!!it}" ondragstart="dragSrc={type:'bag',idx:${i}}" ondragover="event.preventDefault()" ondrop="dropToSlot('bag',${i})">${it ? `<span class="c-icon">${icons[it.id]}</span><span class="c-name">${itemNames[it.id]}</span>${it.qty > 1 ? `<span class="c-qty">${it.qty}</span>` : ""}` : ""}</div>`;
  }
  for (let i = 0; i < 5; i++) { const sl = document.getElementById("slot" + (i + 1)); sl.draggable = !!barSlots[i]; sl.ondragstart = () => { dragSrc = { type: "bar", idx: i }; }; }
  [
    ["axe","🪓 فأس حقيقي","3 خشب + 2 حجر"],
    ["pickaxe","⛏️ معول حقيقي","3 خشب + 3 حجر"],
    ["sword","🗡️ سيف فولاذي","2 خشب + 4 حجر"],
    ["spear","🔱 رمح صيد","4 خشب + 2 حجر"],
    ["plan","📜 مخطط بناء","5 خشب"],
    ["rope","🪢 2 حبال","2 خيط (من الشجيرات)"],
    ["lock","🔒 قفل برمز (5 أرقام)","50 خشب + 1 خيط"]
  ].forEach(r => { cl.innerHTML += `<div class="craft-row"><div><b>${r[1]}</b><br><small style="color:#aaa">${r[2]}</small></div><button class="craft-btn" onclick="craftItem('${r[0]}')">اصنع</button></div>`; });
}

window.dropToSlot = (targetType, targetIdx) => {
  if (!dragSrc) return;
  const getArr = t => t === "bag" ? bagSlots : (t === "tc" && activeTC ? activeTC.tcSlots : barSlots);
  const srcArr = getArr(dragSrc.type), dstArr = getArr(targetType);
  const srcItem = srcArr[dragSrc.idx], dstItem = dstArr[targetIdx]; if (!srcItem) return;
  if (targetType === "tc" && srcItem.id !== "stone" && srcItem.id !== "wood") { dragSrc = null; return; }
  if (dragSrc.type === "tc" && dstItem && dstItem.id !== "stone" && dstItem.id !== "wood") { dragSrc = null; return; }
  if (dstItem && dstItem.id === srcItem.id && !toolList.includes(srcItem.id) && !(dragSrc.type === targetType && dragSrc.idx === targetIdx)) { dstItem.qty += srcItem.qty; srcArr[dragSrc.idx] = null; }
  else { dstArr[targetIdx] = srcItem; srcArr[dragSrc.idx] = dstItem; }
  dragSrc = null; refreshUI();
};

window.dropToGround = e => {
  e.preventDefault(); if (!dragSrc) return;
  const srcArr = dragSrc.type === "bag" ? bagSlots : barSlots, it = srcArr[dragSrc.idx]; if (!it) return;
  srcArr[dragSrc.idx] = null; dragSrc = null;
  const dx = camera.position.x - Math.sin(yaw) * 2, dz = camera.position.z - Math.cos(yaw) * 2;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: 0xf1c40f }));
  m.position.set(dx, getGroundHeightAt(dx, dz) + 0.2, dz); scene.add(m);
  drops.push({ id: it.id, qty: it.qty, m }); refreshUI();
};

window.craftItem = id => {
  if (id === "axe" && countItem("wood") >= 3 && countItem("stone") >= 2) { removeItem("wood", 3); removeItem("stone", 2); addItem("axe", 1); }
  else if (id === "pickaxe" && countItem("wood") >= 3 && countItem("stone") >= 3) { removeItem("wood", 3); removeItem("stone", 3); addItem("pickaxe", 1); }
  else if (id === "sword" && countItem("wood") >= 2 && countItem("stone") >= 4) { removeItem("wood", 2); removeItem("stone", 4); addItem("sword", 1); }
  else if (id === "spear" && countItem("wood") >= 4 && countItem("stone") >= 2) { removeItem("wood", 4); removeItem("stone", 2); addItem("spear", 1); }
  else if (id === "plan" && countItem("wood") >= 5) { removeItem("wood", 5); addItem("plan", 1); }
  else if (id === "rope" && countItem("string") >= 2) { removeItem("string", 2); addItem("rope", 2); }
  else if (id === "lock" && countItem("wood") >= 50 && countItem("string") >= 1) { removeItem("wood", 50); removeItem("string", 1); addItem("lock", 1); }
};
window.enterSleepState = () => {
  if (!window.isPlayerAuthed) return;
  isSleeping = true;
  document.getElementById("wakeScreen").style.display = "flex";
  camera.position.set(0, getGroundHeightAt(0, 5) + 0.4, 5);
  pitch = 1.25;
  camera.rotation.set(pitch, 0, 0.2, "YXZ");
  refreshUI();
};
window.wakeUpPlayer = () => {
  if (!window.isPlayerAuthed) return;
  isSleeping = false;
  document.getElementById("wakeScreen").style.display = "none";
  pitch = 0;
  camera.position.y = getGroundHeightAt(camera.position.x, camera.position.z) + 1.8;
  camera.rotation.set(0, yaw, 0, "YXZ");
  renderer.domElement.requestPointerLock();
};

let yaw = 0, pitch = 0, velY = 0, canJump = false, swing = 0, walkBob = 0, holdBuild = false, holdLock = false, lockTarget = null, prog = 0;
let myHp = 100, godModeEnabled = false, rainbowEnabled = false;
const keys = { f: false, b: false, l: false, r: false }, ray = new THREE.Raycaster(), ctr = new THREE.Vector2(0, 0);
const socket = typeof io !== "undefined" ? io() : null, others = {};
window.socket = socket;

function updateHpBar(hp) {
  if (godModeEnabled) hp = 100;
  myHp = Math.max(0, Math.min(100, hp));
  document.getElementById("hpBar").style.width = myHp + "%";
  document.getElementById("hpText").innerText = godModeEnabled ? `HP: 100 / 100 (GOD)` : `HP: ${myHp} / 100`;
}

if (socket) {
  socket.on("authResult", res => {
    if (!res.ok) {
      document.getElementById("authError").innerText = res.msg || "فشل تسجيل الدخول";
      return;
    }
    window.myPlayerName = res.name;
    window.isAdminUser = !!res.isAdmin;
    window.isPlayerAuthed = true;
    godModeEnabled = !!res.godMode;
    rainbowEnabled = !!res.rainbow;
    updateHpBar(100);
    document.getElementById("welcomeTag").innerText = `مرحباً يا: ${res.name}${res.isAdmin ? " 👑 (أدمن)" : ""}`;
    document.getElementById("startScreen").style.display = "none";
    window.enterSleepState();
  });

  socket.on("bannedKick", d => {
    alert(d?.msg || "تم حظرك من السيرفر.");
    location.reload();
  });

  socket.on("initWorld", d => {
    d.buildings.forEach(b => {
      const st = spawnBuild(b.type, b.x, b.y, b.z, b.rotY, b.owner, b.id);
      if (b.locked) {
        st.locked = true;
        st.pinCode = b.pinCode;
        st.unlockedBy = b.unlockedBy || [];
        attachLockVisual(st);
      }
    });
    d.destroyedResources.forEach(id => { if (resourceMap[id]) { resourceMap[id].userData.alive = false; scene.remove(resourceMap[id]); } });
  });
  socket.on("objectBuilt", b => {
    const st = spawnBuild(b.type, b.x, b.y, b.z, b.rotY, b.owner, b.id);
    if (b.locked) {
      st.locked = true;
      st.pinCode = b.pinCode;
      st.unlockedBy = b.unlockedBy || [];
      attachLockVisual(st);
    }
  });
  socket.on("objectLocked", data => {
    const st = structs.find(s => s.id === data.id);
    if (st) {
      st.locked = true;
      st.pinCode = data.pinCode;
      st.unlockedBy = data.unlockedBy || [];
      attachLockVisual(st);
    }
  });
  socket.on("worldCleared", () => {
    structs.forEach(s => scene.remove(s.mesh));
    structs.length = 0;
    solidBoxes.length = 0;
  });
  socket.on("resourceDestroyed", id => { if (resourceMap[id]) { resourceMap[id].userData.alive = false; scene.remove(resourceMap[id]); } });
  socket.on("playerMoved", d => {
    if (!others[d.id]) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: d.rainbow ? 0xff4757 : (d.isAdmin ? 0xf1c40f : 0x2980b9) });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.45), mat);
      b.position.y = 0.8;
      g.add(b);
      g.userData.bodyMat = mat;
      g.userData.rainbow = !!d.rainbow;
      scene.add(g);
      others[d.id] = g;
    } else {
      others[d.id].userData.rainbow = !!d.rainbow;
    }
    others[d.id].position.set(d.x, d.y - 1.8, d.z);
    others[d.id].rotation.y = d.yaw;
  });
  socket.on("playerStateSync", d => {
    if (others[d.id]) {
      others[d.id].userData.rainbow = !!d.rainbow;
    }
  });
  socket.on("playerDisconnected", id => { if (others[id]) { scene.remove(others[id]); delete others[id]; } });
  socket.on("updateHp", d => {
    if (d.id === socket.id) updateHpBar(d.hp);
  });
  socket.on("adminCommand", d => {
    if (d.cmd === "give") {
      const itemId = resolveGiveItemId(d.item);
      if (itemId) addItem(itemId, d.qty || 1);
    } else if (d.cmd === "godmode") {
      godModeEnabled = !!d.enabled;
      updateHpBar(d.hp || 100);
    } else if (d.cmd === "rainbow") {
      rainbowEnabled = !!d.enabled;
    } else if (d.cmd === "heal") {
      updateHpBar(d.hp || 100);
    } else if (d.cmd === "spawn") {
      camera.position.set(0, getGroundHeightAt(0, 5) + 1.8, 5);
      velY = 0;
    }
  });
  socket.on("newChat", d => {
    const cm = document.getElementById("chatMessages");
    const row = document.createElement("div");
    const nameEl = document.createElement("b");
    if (d.rainbow) {
      nameEl.className = "rainbow-text";
    } else {
      nameEl.style.color = d.isSystem ? "#82e0aa" : (d.isAdmin ? "#f1c40f" : "#e6c36a");
    }
    nameEl.textContent = (d.name || "لاعب") + (d.isAdmin ? " 👑" : "") + ": ";
    const textEl = document.createElement("span");
    textEl.textContent = d.text || "";
    row.appendChild(nameEl);
    row.appendChild(textEl);
    cm.appendChild(row);
    cm.scrollTop = cm.scrollHeight;
  });
}

setInterval(() => {
  for (let i = structs.length - 1; i >= 0; i--) {
    const s = structs[i];
    if (s.type === "tc") {
      if (getTcUpkeepCount(s) > 0) {
        for (let k = 0; k < 10; k++) { if (s.tcSlots[k]) { s.tcSlots[k].qty--; if (s.tcSlots[k].qty <= 0) s.tcSlots[k] = null; break; } }
        if (activeTC === s) renderTC();
      } else s.hp -= 10;
    } else {
      const tc = getNearestTC(s.x, s.z);
      if (!tc || getTcUpkeepCount(tc) <= 0) s.hp -= 8;
    }
    if (s.hp <= 0) { scene.remove(s.mesh); structs.splice(i, 1); }
  }
}, 5000);

function getInteractableTarget(maxDist = 4.5) {
  ray.setFromCamera(ctr, camera);
  const hits = ray.intersectObjects(scene.children, true);
  for (const h of hits) {
    if (h.distance > maxDist) break;
    const st = h.object.userData?.struct;
    if (st && st.hp > 0 && (st.type === "tc" || st.type === "wooddoor")) {
      const distToPlayer = Math.hypot(camera.position.x - st.x, camera.position.z - st.z);
      if (distToPlayer <= 4.2) return st;
    }
  }

  let best = null;
  let bestScore = Infinity;
  for (const s of structs) {
    if (s.hp <= 0 || (s.type !== "tc" && s.type !== "wooddoor")) continue;
    const d = Math.hypot(camera.position.x - s.x, camera.position.z - s.z);
    if (d <= 3.5 && d < bestScore) {
      bestScore = d;
      best = s;
    }
  }
  return best;
}

window.addEventListener("keydown", e => {
  if (!window.isPlayerAuthed || isSleeping) return;
  if (e.key === "Enter" || e.code === "Enter") {
    const ci = document.getElementById("chatInput");
    if (document.activeElement === ci) { if (ci.value.trim() && socket) socket.emit("chatMessage", ci.value.trim()); ci.value = ""; ci.blur(); renderer.domElement.requestPointerLock(); }
    else { document.exitPointerLock(); ci.focus(); }
    return;
  }
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  if (e.code === "KeyW") keys.f = true; if (e.code === "KeyS") keys.b = true; if (e.code === "KeyA") keys.l = true; if (e.code === "KeyD") keys.r = true;
  if (e.code === "Space" && canJump) { velY = 9; canJump = false; }
  if (["Digit1","Digit2","Digit3","Digit4","Digit5"].includes(e.code)) selectSlot(Number(e.code.slice(5)) - 1);
  if (e.code === "Tab") { e.preventDefault(); const bg = document.getElementById("invBackdrop"); bg.style.display = bg.style.display === "block" ? "none" : "block"; if (bg.style.display === "block") { document.exitPointerLock(); renderInv(); } else renderer.domElement.requestPointerLock(); }
  if (e.code === "KeyE") {
    const myName = window.myPlayerName || "لاعب";
    const targetSt = getInteractableTarget(4.5);
    if (targetSt) {
      const isAllowed = !targetSt.locked || (Array.isArray(targetSt.unlockedBy) && targetSt.unlockedBy.includes(myName));
      if (!isAllowed) {
        openPinModal(targetSt, "unlock");
        return;
      }
      if (targetSt.type === "tc") openTcBox(targetSt);
      else if (targetSt.type === "wooddoor") toggleDoorState(targetSt);
      return;
    }

    for (let i = drops.length - 1; i >= 0; i--) {
      const it = drops[i];
      if (Math.hypot(camera.position.x - it.m.position.x, camera.position.z - it.m.position.z) < 3) {
        if (addItem(it.id, it.qty)) { scene.remove(it.m); drops.splice(i, 1); }
        break;
      }
    }
  }
});
window.addEventListener("keyup", e => { if (e.code === "KeyW") keys.f = false; if (e.code === "KeyS") keys.b = false; if (e.code === "KeyA") keys.l = false; if (e.code === "KeyD") keys.r = false; });
window.addEventListener("mousedown", e => {
  if (!window.isPlayerAuthed || isSleeping) return;
  if (e.button === 2 && holdingPlan) {
    e.preventDefault();
    const w = document.getElementById("buildWheel");
    w.style.display = w.style.display === "block" ? "none" : "block";
    if (w.style.display === "block") document.exitPointerLock();
    else renderer.domElement.requestPointerLock();
  }
  if (e.button === 0 && document.pointerLockElement === renderer.domElement) {
    const curId = barSlots[activeSlot]?.id;
    if (holdingLock && lockGhost.visible && lockTarget) { holdLock = true; return; }
    if (holdingPlan) { holdBuild = true; return; }

    swing = 1; ray.setFromCamera(ctr, camera);
    for (const h of ray.intersectObjects(scene.children, true)) {
      if (h.distance > 5) break;
      const t = h.object.userData?.target;
      if (t && t.userData.alive) {
        const tp = t.userData.type;
        if (tp === "tree") {
          if (curId === "axe") { t.userData.hp -= 15; addItem("wood", 10 + Math.floor(Math.random() * 6)); }
          else if (curId === "rock") { t.userData.hp -= 8; addItem("wood", 6 + Math.floor(Math.random() * 4)); }
          else { t.userData.hp -= 6; addItem("wood", 5 + Math.floor(Math.random() * 3)); }
        } else if (tp === "rock") {
          if (curId === "pickaxe") { t.userData.hp -= 12; addItem("stone", 6 + Math.floor(Math.random() * 4)); }
          else if (curId === "rock") { t.userData.hp -= 5; addItem("stone", 3 + Math.floor(Math.random() * 2)); }
          else { t.userData.hp -= 2; addItem("stone", 2); }
        } else if (tp === "fiber") { t.userData.hp -= 5; addItem("string", 2); }

        if (t.userData.hp <= 0) {
          t.userData.alive = false; scene.remove(t);
          if (socket) socket.emit("destroyResource", t.userData.resId);
          setTimeout(() => spawnSingleResource(t.userData.resId, tp, t.userData.sx, t.userData.sy, t.userData.sz), 180000);
        }
        return;
      }
      const st = h.object.userData?.struct;
      if (st && st.hp > 0) {
        const dmg = (curId === "axe" || curId === "spear" || curId === "sword") ? 5 : 1;
        st.hp = Math.max(0, st.hp - dmg);
        if (getNearestTC(st.x, st.z)) setTimeout(() => { if (st.hp > 0) st.hp = st.maxHp; }, 400);
        return;
      }
    }
  }
});

window.addEventListener("mouseup", () => {
  holdBuild = false;
  holdLock = false;
  prog = 0;
  document.getElementById("buildProgressWrap").style.display = "none";
});
window.addEventListener("contextmenu", e => { if (holdingPlan) e.preventDefault(); });
renderer.domElement.addEventListener("click", () => { if (window.isPlayerAuthed && !isSleeping && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock(); });
document.addEventListener("mousemove", e => { if (window.isPlayerAuthed && !isSleeping && document.pointerLockElement === renderer.domElement) { const s = (window.mouseSensitivity || 1) * 0.0022; yaw -= e.movementX * s; pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * s)); camera.rotation.set(pitch, yaw, 0, "YXZ"); } });

let prev = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now(), dt = Math.min((now - prev) / 1000, 0.1);
  prev = now;
  drops.forEach(d => d.m.rotation.y += 0.03);

  const hue = (now * 0.00025) % 1;
  const rbColor = new THREE.Color().setHSL(hue, 1, 0.55);
  const tagEl = document.getElementById("welcomeTag");
  if (tagEl) {
    if (rainbowEnabled) tagEl.style.color = "#" + rbColor.getHexString();
    else if (window.isAdminUser) tagEl.style.color = "#f1c40f";
    else tagEl.style.color = "#82e0aa";
  }
  for (const g of Object.values(others)) {
    if (g.userData.rainbow && g.userData.bodyMat) {
      g.userData.bodyMat.color.copy(rbColor);
    }
  }

  if (!window.isPlayerAuthed || isSleeping) { renderer.render(scene, camera); return; }

  const spd = 10 * dt, moving = keys.f || keys.b || keys.l || keys.r;
  if (keys.f) { camera.position.x -= Math.sin(yaw) * spd; camera.position.z -= Math.cos(yaw) * spd; }
  if (keys.b) { camera.position.x += Math.sin(yaw) * spd; camera.position.z += Math.cos(yaw) * spd; }
  if (keys.l) { camera.position.x -= Math.cos(yaw) * spd; camera.position.z += Math.sin(yaw) * spd; }
  if (keys.r) { camera.position.x += Math.cos(yaw) * spd; camera.position.z -= Math.sin(yaw) * spd; }

  velY -= 25 * dt; camera.position.y += velY * dt;
  const gy = getGroundHeightAt(camera.position.x, camera.position.z) + 1.8;
  if (camera.position.y <= gy) { camera.position.y = gy; velY = 0; canJump = true; }

  for (const c of colliders) {
    if (c.obj && !c.obj.parent) continue;
    const dx = camera.position.x - c.x, dz = camera.position.z - c.z, d = Math.hypot(dx, dz);
    if (d < c.r && d > 0.001) { camera.position.x += (dx / d) * (c.r - d); camera.position.z += (dz / d) * (c.r - d); }
  }
  const fy = camera.position.y - 1.8, hy = camera.position.y + 0.15;
  for (const b of solidBoxes) {
    if ((b.st && b.st.hp <= 0) || (b.isDoorPanel && b.st.isOpen)) continue;
    if (camera.position.x + 0.45 > b.minX && camera.position.x - 0.45 < b.maxX && camera.position.z + 0.45 > b.minZ && camera.position.z - 0.45 < b.maxZ) {
      if (fy <= b.maxY && fy >= b.maxY - 0.5 && velY <= 0) { camera.position.y = b.maxY + 1.8; velY = 0; canJump = true; continue; }
      if (hy >= b.minY && fy < b.minY && velY > 0) { camera.position.y = b.minY - 0.2; velY = 0; continue; }
      if (hy > b.minY + 0.15 && fy < b.maxY - 0.15) {
        const pl = (camera.position.x + 0.45) - b.minX, pr = b.maxX - (camera.position.x - 0.45), pf = (camera.position.z + 0.45) - b.minZ, pb = b.maxZ - (camera.position.z - 0.45), m = Math.min(pl, pr, pf, pb);
        if (m === pl) camera.position.x = b.minX - 0.45;
        else if (m === pr) camera.position.x = b.maxX + 0.45;
        else if (m === pf) camera.position.z = b.minZ - 0.45;
        else camera.position.z = b.maxZ + 0.45;
      }
    }
  }

  ray.setFromCamera(ctr, camera);
  const lookHits = ray.intersectObjects(scene.children, true);
  const hpBox = document.getElementById("targetHpBox");
  let foundSt = null;
  for (const h of lookHits) { if (h.distance > 6) break; if (h.object.userData?.struct && h.object.userData.struct.hp > 0) { foundSt = h.object.userData.struct; break; } }
  if (foundSt) { hpBox.style.display = "block"; hpBox.innerText = `${itemNames[foundSt.type] || foundSt.type} | HP: ${foundSt.hp} / ${foundSt.maxHp} ${foundSt.locked ? "🔒" : ""}`; }
  else hpBox.style.display = "none";

  lockGhost.visible = false; lockTarget = null;
  if (holdingLock) {
    for (const s of structs) {
      if (s.hp > 0 && !s.locked && (s.type === "wooddoor" || s.type === "tc") && Math.hypot(camera.position.x - s.x, camera.position.z - s.z) < 4) {
        lockTarget = s; lockGhost.visible = true;
        lockGhost.position.set(s.x, s.y + 1.45, s.z); lockGhost.rotation.y = s.rotY; break;
      }
    }
    if (holdLock && lockTarget) {
      document.getElementById("buildProgressWrap").style.display = "block"; prog += 1.65;
      document.getElementById("buildProgressBar").style.width = Math.min(100, prog) + "%";
      if (prog >= 100) {
        holdLock = false; prog = 0; document.getElementById("buildProgressWrap").style.display = "none";
        barSlots[activeSlot] = null; refreshUI();
        openPinModal(lockTarget, "set");
      }
    }
  }

  if (holdingPlan) {
    const rx = camera.position.x - Math.sin(yaw) * 4.5, rz = camera.position.z - Math.cos(yaw) * 4.5;
    let bx = rx, bz = rz, by = getGroundHeightAt(rx, rz), br = Math.round(yaw / 1.5708) * 1.5708, md = 3.5;
    for (const s of structs) {
      if (s.hp <= 0) continue;
      if ((curBp === "foundation" && s.type === "foundation") || (curBp === "roof" && s.type === "roof")) [[4,0],[-4,0],[0,4],[0,-4]].forEach(([ox, oz]) => { const d = Math.hypot(rx - (s.x + ox), rz - (s.z + oz)); if (d < md) { md = d; bx = s.x + ox; bz = s.z + oz; by = s.y; br = 0; } });
      else if (curBp === "roof" && s.type === "foundation") { const d = Math.hypot(rx - s.x, rz - s.z); if (d < md) { md = d; bx = s.x; bz = s.z; by = s.y; br = 0; } }
      else if (["wall","window","door"].includes(curBp) && s.type === "foundation") [{x:s.x,z:s.z-2,r:0},{x:s.x,z:s.z+2,r:0},{x:s.x-2,z:s.z,r:1.5708},{x:s.x+2,z:s.z,r:1.5708}].forEach(ed => { const d = Math.hypot(rx - ed.x, rz - ed.z); if (d < md) { md = d; bx = ed.x; bz = ed.z; by = s.y; br = ed.r; } });
      else if (curBp === "wooddoor" && s.type === "door") { const d = Math.hypot(rx - s.x, rz - s.z); if (d < md) { md = d; bx = s.x; bz = s.z; by = s.y; br = s.rotY; } }
    }
    ghost.position.set(bx, by, bz); ghost.rotation.y = br;
    const ownerName = window.myPlayerName || "لاعب";
    const tc = getNearestTC(bx, bz);
    const blocked = tc && tc.owner !== ownerName;
    const canAfford = (curBp === "tc") ? (countItem("wood") >= 150 && countItem("stone") >= 20 && countItem("rope") >= 10) : (countItem("wood") >= 4);

    if (holdBuild && !blocked && canAfford) {
      document.getElementById("buildProgressWrap").style.display = "block";
      prog += 2.2;
      document.getElementById("buildProgressBar").style.width = Math.min(100, prog) + "%";
      if (prog >= 100) {
        if (curBp === "tc") { removeItem("wood", 150); removeItem("stone", 20); removeItem("rope", 10); }
        else removeItem("wood", 4);
        const built = spawnBuild(curBp, bx, by, bz, br, ownerName);
        if (socket) socket.emit("buildObject", { id: built.id, type: curBp, x: bx, y: by, z: bz, rotY: br, owner: ownerName });
        prog = 0;
        document.getElementById("buildProgressWrap").style.display = "none";
      }
    } else if (!holdBuild) {
      prog = 0;
      document.getElementById("buildProgressWrap").style.display = "none";
    }
  }

  if (moving) { walkBob += dt * 10; hand.position.y = Math.sin(walkBob) * 0.025; hand.position.x = Math.cos(walkBob * 0.5) * 0.02; }
  else { hand.position.y *= 0.85; hand.position.x *= 0.85; }
  if (swing > 0) { swing -= dt * 4.5; hand.rotation.x = -Math.sin(swing * Math.PI) * 1.1; hand.rotation.z = Math.sin(swing * Math.PI) * 0.35; }
  else { hand.rotation.x = 0; hand.rotation.z = 0; }

  renderer.render(scene, camera);
}
refreshUI();
animate();
setInterval(() => {
  if (socket && window.isPlayerAuthed && !isSleeping) {
    socket.emit("playerMovement", {
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      yaw,
      name: window.myPlayerName || "لاعب"
    });
  }
}, 60);
window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});