const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8db8d0); scene.fog = new THREE.FogExp2(0x8db8d0, 0.004);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight); document.body.appendChild(renderer.domElement);
const sun = new THREE.DirectionalLight(0xfff5e0, 1.5); sun.position.set(60, 100, 40); scene.add(sun, new THREE.AmbientLight(0x8fa8c8, 0.7));
const mats = { grass: new THREE.MeshStandardMaterial({ color: 0x3b7a38 }), sand: new THREE.MeshStandardMaterial({ color: 0xd8c38a }), water: new THREE.MeshStandardMaterial({ color: 0x1a6b8a, transparent: true, opacity: 0.85 }), wood: new THREE.MeshStandardMaterial({ color: 0x7c4d2b }), leaves: new THREE.MeshStandardMaterial({ color: 0x2d6a32 }), rock: new THREE.MeshStandardMaterial({ color: 0x7f8c8d }) };
const water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), mats.water); water.rotation.x = -Math.PI / 2; water.position.y = -0.5; scene.add(water);
const islands = [{ x: 0, z: 0, r: 55, h: 2 }, { x: 85, z: -40, r: 40, h: 3 }];
function getGroundHeightAt(x, z) { let h = -2; for (const i of islands) { const d = Math.hypot(x - i.x, z - i.z); if (d < i.r) h = Math.max(h, i.h * (1 - d / i.r) + 0.5); } return h; }
islands.forEach(i => { const m = new THREE.Mesh(new THREE.CylinderGeometry(i.r * 0.8, i.r, i.h + 2, 32), mats.grass); m.position.set(i.x, (i.h - 2) / 2, i.z); scene.add(m); const b = new THREE.Mesh(new THREE.CylinderGeometry(i.r * 0.95, i.r * 1.1, 1.2, 32), mats.sand); b.position.set(i.x, -0.4, i.z); scene.add(b); });

const colliders = [], solidBoxes = [], resourceMap = {};
for (let i = 0; i < 50; i++) {
  const isl = islands[i % 2], a = Math.random() * 6.28, r = Math.random() * (isl.r * 0.7), x = isl.x + Math.cos(a) * r, z = isl.z + Math.sin(a) * r, y = getGroundHeightAt(x, z);
  if (y < 0.2) continue; const rid = "r" + i;
  if (i % 3 !== 0) {
    const g = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 4, 8), mats.wood), c = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.5, 8), mats.leaves);
    t.position.y = 2; c.position.y = 5.2; t.userData.target = c.userData.target = g; g.add(t, c); g.position.set(x, y, z); g.userData = { type: "tree", hp: 5, alive: true, resId: rid }; scene.add(g); resourceMap[rid] = g; colliders.push({ x, z, r: 0.8, obj: g });
  } else {
    const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 0), mats.rock); rk.position.set(x, y + 0.7, z); rk.userData = { type: "rock", hp: 5, alive: true, resId: rid, target: rk }; scene.add(rk); resourceMap[rid] = rk; colliders.push({ x, z, r: 1.2, obj: rk });
  }
}

const hand = new THREE.Group(); camera.add(hand); scene.add(camera);
const rockM = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), mats.rock); rockM.scale.set(1.2, 0.85, 1); rockM.position.set(0.36, -0.32, -0.62);
const axeM = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.18), mats.wood); axeM.position.set(0.42, -0.3, -0.7);
const pickM = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.55, 0.08), mats.rock); pickM.position.set(0.42, -0.3, -0.7);
const swordM = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.65, 0.04), new THREE.MeshStandardMaterial({ color: 0xecf0f1 })); swordM.position.set(0.42, -0.35, -0.7);
const planM = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.32), new THREE.MeshStandardMaterial({ color: 0x2980b9 })); planM.position.set(0.42, -0.35, -0.68);
const fistM = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.35), new THREE.MeshStandardMaterial({ color: 0xe0ac69 })); fistM.position.set(0.4, -0.35, -0.65);
const models = { rock: rockM, axe: axeM, pickaxe: pickM, sword: swordM, plan: planM };
Object.values(models).forEach(m => hand.add(m)); hand.add(fistM);
const barSlots = [{ id: "rock", qty: 1 }, null, null, null, null];
const bagSlots = new Array(15).fill(null);
let activeSlot = 0, holdingPlan = false, curBp = "foundation", isSleeping = true;
const icons = { rock: "🪨", axe: "🪓", pickaxe: "⛏️", sword: "🗡️", plan: "📜", wood: "🪵", stone: "🪨" };
const toolList = ["rock", "axe", "pickaxe", "sword", "plan"];

function countItem(id) {
  let total = 0;
  [...barSlots, ...bagSlots].forEach(s => { if (s && s.id === id) total += s.qty; });
  return total;
}
function addItem(id, qty) {
  if (!toolList.includes(id)) {
    for (const arr of [barSlots, bagSlots]) {
      for (let i = 0; i < arr.length; i++) { if (arr[i] && arr[i].id === id) { arr[i].qty += qty; refreshUI(); return true; } }
    }
  }
  for (const arr of [barSlots, bagSlots]) {
    for (let i = 0; i < arr.length; i++) { if (!arr[i]) { arr[i] = { id, qty }; refreshUI(); return true; } }
  }
  return false;
}
function removeItem(id, qty) {
  let rem = qty;
  for (const arr of [bagSlots, barSlots]) {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].id === id) {
        const take = Math.min(arr[i].qty, rem); arr[i].qty -= take; rem -= take;
        if (arr[i].qty <= 0) arr[i] = null;
        if (rem <= 0) { refreshUI(); return; }
      }
    }
  }
  refreshUI();
}

function refreshUI() {
  for (let i = 0; i < 5; i++) {
    const it = barSlots[i], ic = document.getElementById("icon" + (i + 1)), qt = document.getElementById("qty" + (i + 1));
    if (ic) ic.innerText = it ? icons[it.id] : "";
    if (qt) qt.innerText = (it && it.qty > 1) ? it.qty : "";
    document.getElementById("slot" + (i + 1)).classList.toggle("selected", i === activeSlot);
  }
  selectSlot(activeSlot, true);
  if (document.getElementById("invBackdrop").style.display === "block") renderInv();
}

function selectSlot(idx, skipUI) {
  activeSlot = idx;
  if (!skipUI) {
    for (let i = 0; i < 5; i++) document.getElementById("slot" + (i + 1)).classList.toggle("selected", i === idx);
  }
  Object.values(models).forEach(m => m.visible = false); fistM.visible = false;
  const it = barSlots[idx], id = it ? it.id : null;
  holdingPlan = (id === "plan"); ghost.visible = holdingPlan;
  if (!id || !models[id]) fistM.visible = true;
  else models[id].visible = true;
}

const structs = [];
function makePiece(type, isGhost) {
  const mat = isGhost ? new THREE.MeshBasicMaterial({ color: 0x3498db, transparent: true, opacity: 0.45 }) : mats.wood, g = new THREE.Group();
  if (type === "foundation") { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), mat); m.position.y = 0.15; g.add(m); }
  else if (type === "wall") { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.25), mat); m.position.y = 1.5; g.add(m); }
  else if (type === "window") { const b = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 0.25), mat); b.position.y = 0.5; const t = new THREE.Mesh(new THREE.BoxGeometry(4, 0.8, 0.25), mat); t.position.y = 2.6; g.add(b, t); }
  else if (type === "door") { const l = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3, 0.25), mat); l.position.set(-1.4, 1.5, 0); const r = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3, 0.25), mat); r.position.set(1.4, 1.5, 0); g.add(l, r); }
  else if (type === "roof") { const m = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.25, 4.1), mat); m.position.y = 3.05; g.add(m); }
  return g;
}
let ghost = makePiece("foundation", true); ghost.visible = false; scene.add(ghost);
window.selectBlueprint = t => { curBp = t; scene.remove(ghost); ghost = makePiece(t, true); ghost.visible = holdingPlan; scene.add(ghost); document.getElementById("buildWheel").style.display = "none"; renderer.domElement.requestPointerLock(); };

function spawnBuild(type, x, y, z, rotY) {
  const o = makePiece(type, false); o.position.set(x, y, z); o.rotation.y = rotY; scene.add(o); structs.push({ type, x, y, z, rotY });
  const c = Math.abs(Math.cos(rotY));
  if (type === "foundation") solidBoxes.push({ minX: x - 2, maxX: x + 2, minY: y - 0.5, maxY: y + 0.35, minZ: z - 2, maxZ: z + 2 });
  else if (type === "roof") solidBoxes.push({ minX: x - 2.05, maxX: x + 2.05, minY: y + 2.85, maxY: y + 3.25, minZ: z - 2.05, maxZ: z + 2.05 });
  else if (type === "wall" || type === "window") { const hx = c > 0.5 ? 2.05 : 0.35, hz = c > 0.5 ? 0.35 : 2.05; solidBoxes.push({ minX: x - hx, maxX: x + hx, minY: y, maxY: y + 3.1, minZ: z - hz, maxZ: z + hz }); }
  else if (type === "door") { [-1.4, 1.4].forEach(off => { const px = x + off * Math.cos(rotY), pz = z - off * Math.sin(rotY); solidBoxes.push({ minX: px - 0.5, maxX: px + 0.5, minY: y, maxY: y + 3.1, minZ: pz - 0.5, maxZ: pz + 0.5 }); }); }
}

let dragSrc = null; const drops = [];
function renderInv() {
  const grid = document.getElementById("invGrid15"), cl = document.getElementById("craftItemsList");
  grid.innerHTML = ""; cl.innerHTML = "";
  for (let i = 0; i < 15; i++) {
    const it = bagSlots[i];
    grid.innerHTML += `<div class="inv-cell" draggable="${!!it}" ondragstart="dragSrc={type:'bag',idx:${i}}" ondragover="event.preventDefault()" ondrop="dropToSlot('bag',${i})">${it ? `<span class="c-icon">${icons[it.id]}</span>${it.qty > 1 ? `<span class="c-qty">${it.qty}</span>` : ""}` : ""}</div>`;
  }
  for (let i = 0; i < 5; i++) {
    const sl = document.getElementById("slot" + (i + 1));
    sl.draggable = !!barSlots[i];
    sl.ondragstart = () => { dragSrc = { type: "bar", idx: i }; };
  }
  [["axe","🪓 فأس","3 خشب + 2 حجر"],["pickaxe","⛏️ معول","3 خشب + 3 حجر"],["sword","🗡️ سيف","2 خشب + 4 حجر"],["plan","📜 مخطط","5 خشب"]].forEach(r => {
    cl.innerHTML += `<div class="craft-row"><div><b>${r[1]}</b><br><small>${r[2]}</small></div><button class="craft-btn" onclick="craftItem('${r[0]}')">اصنع</button></div>`;
  });
}

window.dropToSlot = (targetType, targetIdx) => {
  if (!dragSrc) return;
  const srcArr = dragSrc.type === "bag" ? bagSlots : barSlots;
  const dstArr = targetType === "bag" ? bagSlots : barSlots;
  const srcItem = srcArr[dragSrc.idx], dstItem = dstArr[targetIdx];
  if (!srcItem) return;
  if (dstItem && dstItem.id === srcItem.id && !toolList.includes(srcItem.id) && !(dragSrc.type === targetType && dragSrc.idx === targetIdx)) {
    dstItem.qty += srcItem.qty; srcArr[dragSrc.idx] = null;
  } else {
    dstArr[targetIdx] = srcItem; srcArr[dragSrc.idx] = dstItem;
  }
  dragSrc = null; refreshUI();
};

window.dropToGround = e => {
  e.preventDefault(); if (!dragSrc) return;
  const srcArr = dragSrc.type === "bag" ? bagSlots : barSlots;
  const it = srcArr[dragSrc.idx]; if (!it) return;
  srcArr[dragSrc.idx] = null; dragSrc = null;
  const dx = camera.position.x - Math.sin(yaw) * 2, dz = camera.position.z - Math.cos(yaw) * 2;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: 0xf1c40f }));
  m.position.set(dx, getGroundHeightAt(dx, dz) + 0.2, dz); scene.add(m);
  drops.push({ id: it.id, qty: it.qty, m }); refreshUI();
};

window.craftItem = id => {
  let wNeed = 3, sNeed = 2;
  if (id === "pickaxe") { wNeed = 3; sNeed = 3; }
  else if (id === "sword") { wNeed = 2; sNeed = 4; }
  else if (id === "plan") { wNeed = 5; sNeed = 0; }
  if (countItem("wood") < wNeed || countItem("stone") < sNeed) return;
  removeItem("wood", wNeed); removeItem("stone", sNeed);
  addItem(id, 1);
};
window.enterSleepState = () => { isSleeping = true; document.getElementById("wakeScreen").style.display = "flex"; camera.position.set(0, getGroundHeightAt(0, 5) + 0.4, 5); pitch = 1.25; camera.rotation.set(pitch, 0, 0.2, "YXZ"); refreshUI(); };
window.wakeUpPlayer = () => { isSleeping = false; document.getElementById("wakeScreen").style.display = "none"; pitch = 0; camera.position.y = getGroundHeightAt(camera.position.x, camera.position.z) + 1.8; camera.rotation.set(0, yaw, 0, "YXZ"); renderer.domElement.requestPointerLock(); };

let yaw = 0, pitch = 0, velY = 0, canJump = false, swing = 0, holdBuild = false, prog = 0;
const keys = { f: false, b: false, l: false, r: false }, ray = new THREE.Raycaster(), ctr = new THREE.Vector2(0, 0);
const socket = typeof io !== "undefined" ? io() : null, others = {};
if (socket) {
  socket.on("initWorld", d => { d.buildings.forEach(b => spawnBuild(b.type, b.x, b.y, b.z, b.rotY)); d.destroyedResources.forEach(id => { if (resourceMap[id]) { resourceMap[id].userData.alive = false; scene.remove(resourceMap[id]); } }); });
  socket.on("objectBuilt", b => spawnBuild(b.type, b.x, b.y, b.z, b.rotY));
  socket.on("resourceDestroyed", id => { if (resourceMap[id]) { resourceMap[id].userData.alive = false; scene.remove(resourceMap[id]); } });
  socket.on("playerMoved", d => {
    if (!others[d.id]) { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.45), new THREE.MeshStandardMaterial({ color: 0x2980b9 })); b.position.y = 0.8; g.add(b); scene.add(g); others[d.id] = g; }
    others[d.id].position.set(d.x, d.y - 1.8, d.z); others[d.id].rotation.y = d.yaw;
  });
  socket.on("playerDisconnected", id => { if (others[id]) { scene.remove(others[id]); delete others[id]; } });
}

window.addEventListener("keydown", e => {
  if (isSleeping || (document.activeElement && document.activeElement.tagName === "INPUT")) return;
  if (e.code === "KeyW") keys.f = true; if (e.code === "KeyS") keys.b = true; if (e.code === "KeyA") keys.l = true; if (e.code === "KeyD") keys.r = true;
  if (e.code === "Space" && canJump) { velY = 9; canJump = false; }
  if (["Digit1","Digit2","Digit3","Digit4","Digit5"].includes(e.code)) selectSlot(Number(e.code.slice(5)) - 1);
  if (e.code === "Tab") { e.preventDefault(); const bg = document.getElementById("invBackdrop"); bg.style.display = bg.style.display === "block" ? "none" : "block"; if (bg.style.display === "block") { document.exitPointerLock(); renderInv(); } else renderer.domElement.requestPointerLock(); }
  if (e.code === "KeyE") {
    for (let i = drops.length - 1; i >= 0; i--) {
      const it = drops[i]; if (Math.hypot(camera.position.x - it.m.position.x, camera.position.z - it.m.position.z) < 3) {
        if (addItem(it.id, it.qty)) { scene.remove(it.m); drops.splice(i, 1); } break;
      }
    }
  }
});
window.addEventListener("keyup", e => { if (e.code === "KeyW") keys.f = false; if (e.code === "KeyS") keys.b = false; if (e.code === "KeyA") keys.l = false; if (e.code === "KeyD") keys.r = false; });
window.addEventListener("mousedown", e => {
  if (isSleeping) return;
  if (e.button === 2 && holdingPlan) { e.preventDefault(); const w = document.getElementById("buildWheel"); w.style.display = w.style.display === "block" ? "none" : "block"; if (w.style.display === "block") document.exitPointerLock(); else renderer.domElement.requestPointerLock(); }
  if (e.button === 0 && document.pointerLockElement === renderer.domElement) {
    if (holdingPlan) holdBuild = true;
    else { swing = 1; ray.setFromCamera(ctr, camera); const curId = barSlots[activeSlot]?.id; for (const h of ray.intersectObjects(scene.children, true)) { if (h.distance > 5) break; const t = h.object.userData?.target; if (t && t.userData.alive) { t.userData.hp--; if (t.userData.type === "tree") addItem("wood", curId === "axe" ? 3 : 1); else addItem("stone", curId === "pickaxe" ? 3 : 1); if (t.userData.hp <= 0) { t.userData.alive = false; scene.remove(t); if (socket) socket.emit("destroyResource", t.userData.resId); } break; } } }
  }
});
window.addEventListener("mouseup", () => { holdBuild = false; prog = 0; document.getElementById("buildProgressWrap").style.display = "none"; });
window.addEventListener("contextmenu", e => { if (holdingPlan) e.preventDefault(); });
renderer.domElement.addEventListener("click", () => { if (!isSleeping && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock(); });
document.addEventListener("mousemove", e => { if (!isSleeping && document.pointerLockElement === renderer.domElement) { const s = (window.mouseSensitivity || 1) * 0.0022; yaw -= e.movementX * s; pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * s)); camera.rotation.set(pitch, yaw, 0, "YXZ"); } });

let prev = performance.now();
function animate() {
  requestAnimationFrame(animate); const now = performance.now(), dt = Math.min((now - prev) / 1000, 0.1); prev = now;
  drops.forEach(d => d.m.rotation.y += 0.03);
  if (isSleeping) { renderer.render(scene, camera); return; }
  const spd = 10 * dt;
  if (keys.f) { camera.position.x -= Math.sin(yaw) * spd; camera.position.z -= Math.cos(yaw) * spd; }
  if (keys.b) { camera.position.x += Math.sin(yaw) * spd; camera.position.z += Math.cos(yaw) * spd; }
  if (keys.l) { camera.position.x -= Math.cos(yaw) * spd; camera.position.z += Math.sin(yaw) * spd; }
  if (keys.r) { camera.position.x += Math.cos(yaw) * spd; camera.position.z -= Math.sin(yaw) * spd; }
  velY -= 25 * dt; camera.position.y += velY * dt; const gy = getGroundHeightAt(camera.position.x, camera.position.z) + 1.8;
  if (camera.position.y <= gy) { camera.position.y = gy; velY = 0; canJump = true; }
  for (const c of colliders) { if (c.obj && !c.obj.parent) continue; const dx = camera.position.x - c.x, dz = camera.position.z - c.z, d = Math.hypot(dx, dz); if (d < c.r && d > 0.001) { camera.position.x += (dx / d) * (c.r - d); camera.position.z += (dz / d) * (c.r - d); } }
  const fy = camera.position.y - 1.8, hy = camera.position.y + 0.15;
  for (const b of solidBoxes) {
    if (camera.position.x + 0.45 > b.minX && camera.position.x - 0.45 < b.maxX && camera.position.z + 0.45 > b.minZ && camera.position.z - 0.45 < b.maxZ) {
      if (fy <= b.maxY && fy >= b.maxY - 0.5 && velY <= 0) { camera.position.y = b.maxY + 1.8; velY = 0; canJump = true; continue; }
      if (hy >= b.minY && fy < b.minY && velY > 0) { camera.position.y = b.minY - 0.2; velY = 0; continue; }
      if (hy > b.minY + 0.15 && fy < b.maxY - 0.15) {
        const pl = (camera.position.x + 0.45) - b.minX, pr = b.maxX - (camera.position.x - 0.45), pf = (camera.position.z + 0.45) - b.minZ, pb = b.maxZ - (camera.position.z - 0.45), m = Math.min(pl, pr, pf, pb);
        if (m === pl) camera.position.x = b.minX - 0.45; else if (m === pr) camera.position.x = b.maxX + 0.45; else if (m === pf) camera.position.z = b.minZ - 0.45; else camera.position.z = b.maxZ + 0.45;
      }
    }
  }
  if (holdingPlan) {
    const rx = camera.position.x - Math.sin(yaw) * 4.5, rz = camera.position.z - Math.cos(yaw) * 4.5;
    let bx = rx, bz = rz, by = getGroundHeightAt(rx, rz), br = Math.round(yaw / 1.5708) * 1.5708, md = 3.5;
    for (const s of structs) {
      if ((curBp === "foundation" && s.type === "foundation") || (curBp === "roof" && s.type === "roof")) [[4,0],[-4,0],[0,4],[0,-4]].forEach(([ox, oz]) => { const d = Math.hypot(rx - (s.x + ox), rz - (s.z + oz)); if (d < md) { md = d; bx = s.x + ox; bz = s.z + oz; by = s.y; br = 0; } });
      else if (curBp === "roof" && s.type === "foundation") { const d = Math.hypot(rx - s.x, rz - s.z); if (d < md) { md = d; bx = s.x; bz = s.z; by = s.y; br = 0; } }
      else if (["wall","window","door"].includes(curBp) && s.type === "foundation") [{x:s.x,z:s.z-2,r:0},{x:s.x,z:s.z+2,r:0},{x:s.x-2,z:s.z,r:1.5708},{x:s.x+2,z:s.z,r:1.5708}].forEach(ed => { const d = Math.hypot(rx - ed.x, rz - ed.z); if (d < md) { md = d; bx = ed.x; bz = ed.z; by = s.y; br = ed.r; } });
    }
    ghost.position.set(bx, by, bz); ghost.rotation.y = br;
    if (holdBuild && countItem("wood") >= 4) {
      document.getElementById("buildProgressWrap").style.display = "block"; prog += 1.8; document.getElementById("buildProgressBar").style.width = Math.min(100, prog) + "%";
      if (prog >= 100) { removeItem("wood", 4); spawnBuild(curBp, bx, by, bz, br); if (socket) socket.emit("buildObject", { type: curBp, x: bx, y: by, z: bz, rotY: br }); prog = 0; document.getElementById("buildProgressWrap").style.display = "none"; }
    }
  }
  if (swing > 0) { swing -= dt * 5; hand.rotation.x = -Math.sin(swing * Math.PI) * 0.8; } else hand.rotation.x = 0;
  renderer.render(scene, camera);
}
refreshUI(); animate();
setInterval(() => { if (socket && !isSleeping) socket.emit("playerMovement", { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw, name: window.myPlayerName }); }, 60);
window.addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
