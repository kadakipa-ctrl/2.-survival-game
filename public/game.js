// SURVIVAL WORLD - الجزء الأول
window.onerror = function(msg, url, line) {
  alert("خطأ في الكود سطر " + line + ": " + msg);
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8db8d0);
scene.fog = new THREE.Fog(0x8db8d0, 55, 190);

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 300);
camera.position.set(0, 5, 5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const loadingEl = document.getElementById("loading");
if (loadingEl) loadingEl.style.display = "none";

scene.add(new THREE.HemisphereLight(0xffffff, 0x536044, 1.8));
const sunLight = new THREE.DirectionalLight(0xffffff, 1.7);
sunLight.position.set(40, 60, 20);
scene.add(sunLight);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(600, 600),
  new THREE.MeshStandardMaterial({ color: 0x176d91, roughness: 0.35 })
);
water.rotation.x = -Math.PI / 2;
water.position.y = -0.7;
scene.add(water);

const islands = [
  { x: 0, z: 0, r: 34, biome: "forest", color: 0x527e36 },
  { x: 76, z: 8, r: 27, biome: "desert", color: 0xc6a05b },
  { x: -75, z: -12, r: 29, biome: "forest", color: 0x3c753b },
  { x: 8, z: 83, r: 25, biome: "rock", color: 0x77766c },
  { x: -12, z: -82, r: 30, biome: "forest", color: 0x527e36 }
];

function terrainHeight(x, z, island) {
  const dx = x - island.x;
  const dz = z - island.z;
  const distance = Math.sqrt(dx * dx + dz * dz);
  const edge = Math.max(0, 1 - distance / island.r);
  const hills = Math.sin(x * 0.13) * 1.5 + Math.cos(z * 0.16) * 1.3 + Math.sin((x + z) * 0.09) * 1.2;
  return Math.max(-0.5, edge * 4 + hills * edge);
}

function getGroundHeightAt(x, z) {
  let maxH = -0.7;
  for (const island of islands) {
    const dx = x - island.x;
    const dz = z - island.z;
    if (Math.sqrt(dx * dx + dz * dz) <= island.r) {
      const h = terrainHeight(x, z, island);
      if (h > maxH) maxH = h;
    }
  }
  return maxH;
}

function makeIsland(island) {
  const size = island.r * 2;
  const geometry = new THREE.PlaneGeometry(size, size, 32, 32);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = [];

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) + island.x;
    const z = positions.getZ(i) + island.z;
    const y = terrainHeight(x, z, island);
    positions.setY(i, y);
    const shade = 0.88 + Math.random() * 0.18;
    const color = new THREE.Color(island.color).multiplyScalar(shade);
    colors.push(color.r, color.g, color.b);
  }

  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.position.set(island.x, 0, island.z);
  scene.add(ground);
}

islands.forEach(makeIsland);

const objects = [];
const resources = { wood: 0, stone: 0, leaves: 0, fiber: 0 };
const owned = { axe: false, pickaxe: false, sword: false };
let selectedTool = "hand", buildMode = "", swingTime = 0;

const mats = {
  trunk: new THREE.MeshStandardMaterial({ color: 0x62402a }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x245c2c }),
  rock: new THREE.MeshStandardMaterial({ color: 0x777777 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x80532d }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb0b5b9 })
};

function makeTree(x, z) {
  const group = new THREE.Group();
  group.position.set(x, getGroundHeightAt(x, z), z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.38, 3.2, 7), mats.trunk);
  trunk.position.y = 1.6;
  const crown = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.2, 7), mats.leaves);
  crown.position.y = 4.5;
  group.add(trunk, crown);
  group.userData = { type: "tree", hp: 5, alive: true };
  group.traverse(c => { if (c.isMesh) c.userData.target = group; });
  scene.add(group);
  objects.push(group);
}

function makeRock(x, z) {
  const group = new THREE.Group();
  group.position.set(x, getGroundHeightAt(x, z) + 0.3, z);
  const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mats.rock);
  stone.scale.set(1.3, 0.9, 1);
  group.add(stone);
  group.userData = { type: "rock", hp: 5, alive: true };
  stone.userData.target = group;
  scene.add(group);
  objects.push(group);
}

function makeBush(x, z) {
  const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), new THREE.MeshStandardMaterial({ color: 0x397d31 }));
  bush.position.set(x, getGroundHeightAt(x, z) + 0.5, z);
  bush.userData = { type: "bush", hp: 2, alive: true, target: bush };
  scene.add(bush);
  objects.push(bush);
}

for (const island of islands) {
  for (let i = 0; i < 26; i++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.random() * island.r * 0.78;
    const x = island.x + Math.cos(angle) * distance;
    const z = island.z + Math.sin(angle) * distance;
    if (island.biome === "forest") {
      makeTree(x, z);
      if (i % 2 === 0) makeBush(x + 2.5, z + 2);
      if (i % 4 === 0) makeRock(x - 2.5, z - 2);
    } else if (island.biome === "desert") {
      if (i % 2 === 0) makeRock(x, z); else makeBush(x, z);
    } else {
      if (i % 2 === 0) makeRock(x, z); else makeTree(x, z);
    }
  }
}
// SURVIVAL WORLD - الجزء الثاني
const hand = new THREE.Group();
camera.add(hand);
scene.add(camera);

const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.7), new THREE.MeshStandardMaterial({ color: 0xc58d68 }));
arm.position.set(0.35, -0.32, -0.65);
hand.add(arm);

const heldTool = new THREE.Group();
heldTool.position.set(0.35, -0.15, -0.95);
hand.add(heldTool);

function makeTool(type) {
  while (heldTool.children.length) heldTool.remove(heldTool.children[0]);
  if (type === "hand") return;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.08), mats.wood);
  handle.rotation.z = -0.2;
  heldTool.add(handle);
  if (type === "axe") {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.25, 0.12), mats.metal);
    blade.position.set(0.15, 0.22, 0);
    heldTool.add(blade);
  } else if (type === "pickaxe") {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.12), mats.metal);
    head.position.set(0, 0.32, 0);
    heldTool.add(head);
  } else if (type === "sword") {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.04), mats.metal);
    blade.position.set(0, 0.45, 0);
    heldTool.add(blade);
  }
}

const hud = document.createElement("div");
hud.innerHTML = `<div id="stats"></div><div id="message"></div><div id="quickButtons"><button id="craftBtn">🛠️ تصنيع (C)</button><button id="buildBtn">🏠 بناء (B)</button><button id="bagBtn">🎒 حقيبة (Tab)</button></div><div id="panel" style="display:none"></div>`;
document.body.appendChild(hud);

const extraStyle = document.createElement("style");
extraStyle.textContent = `#stats{position:fixed;top:15px;left:15px;background:#172019dd;color:white;padding:12px 16px;border:2px solid #999;border-radius:8px;font-size:15px;line-height:1.6;z-index:5}#message{position:fixed;top:110px;left:50%;transform:translateX(-50%);color:#ffe39a;font:bold 18px Arial;text-shadow:1px 1px 4px black;z-index:5;pointer-events:none}#quickButtons{position:fixed;top:15px;right:15px;display:flex;gap:8px;z-index:5}#quickButtons button,#panel button{background:#26382b;color:white;border:2px solid #89927e;border-radius:7px;padding:10px 14px;font-weight:bold;cursor:pointer;font-size:14px}#quickButtons button:hover,#panel button:hover{background:#526d40;border-color:#e6c36a}#panel{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#17251df8;color:white;padding:22px;border:2px solid #e6c36a;border-radius:12px;width:330px;max-height:75vh;overflow:auto;text-align:center;z-index:10;box-shadow:0 10px 30px rgba(0,0,0,0.8)}#panel h2{margin-bottom:12px;color:#e6c36a}#panel button{display:block;width:100%;margin:8px 0}`;
document.head.appendChild(extraStyle);

function say(msg) {
  const el = document.getElementById("message");
  el.textContent = msg;
  clearTimeout(say.timer);
  say.timer = setTimeout(() => el.textContent = "", 2200);
}

function updateUI() {
  document.getElementById("stats").innerHTML = `🪵 خشب: <b>${resources.wood}</b> | 🪨 حجر: <b>${resources.stone}</b><br>🍃 أوراق: <b>${resources.leaves}</b> | 🧵 ألياف: <b>${resources.fiber}</b>`;
  document.querySelectorAll(".slot").forEach((slot, idx) => {
    slot.classList.remove("selected");
    if ((idx === 0 && selectedTool === "axe") || (idx === 1 && selectedTool === "pickaxe") || (idx === 2 && selectedTool === "sword") || (idx === 3 && selectedTool === "hand")) slot.classList.add("selected");
  });
}

function chooseTool(tool) {
  if (tool !== "hand" && !owned[tool]) return say("اصنع الأداة أولاً من قائمة التصنيع (C)!");
  selectedTool = tool;
  makeTool(tool);
  updateUI();
}

function showPanel(title, content) {
  document.exitPointerLock();
  const panel = document.getElementById("panel");
  panel.innerHTML = `<h2>${title}</h2>${content}<button id="closePanel" style="background:#5c2828;margin-top:15px;">إغلاق والعودة للعب</button>`;
  panel.style.display = "block";
  document.getElementById("closePanel").onclick = () => { panel.style.display = "none"; renderer.domElement.requestPointerLock(); };
}

function openBag() {
  showPanel("🎒 حقيبة اللاعب", `<p>🪵 خشب: ${resources.wood} | 🪨 حجر: ${resources.stone}</p><p>🍃 أوراق: ${resources.leaves} | 🧵 ألياف: ${resources.fiber}</p><p>🪓 الفأس: ${owned.axe ? "✅ جاهز (1)" : "❌"}</p><p>⛏️ المعول: ${owned.pickaxe ? "✅ جاهز (2)" : "❌"}</p><p>🗡️ السيف: ${owned.sword ? "✅ جاهز (3)" : "❌"}</p>`);
}

function craftItem(item) {
  if (item === "axe" && !owned.axe && resources.wood >= 4 && resources.stone >= 2) { resources.wood -= 4; resources.stone -= 2; owned.axe = true; chooseTool("axe"); say("صنعت الفأس!"); }
  else if (item === "pickaxe" && !owned.pickaxe && resources.wood >= 4 && resources.stone >= 4) { resources.wood -= 4; resources.stone -= 4; owned.pickaxe = true; chooseTool("pickaxe"); say("صنعت المعول!"); }
  else if (item === "sword" && !owned.sword && resources.wood >= 3 && resources.stone >= 5) { resources.wood -= 3; resources.stone -= 5; owned.sword = true; chooseTool("sword"); say("صنعت السيف!"); }
  else if (item === "fiber" && resources.leaves >= 2) { resources.leaves -= 2; resources.fiber += 1; say("صنعت أليافاً!"); }
  else say("الموارد غير كافية!");
  updateUI();
}

function openCraft() {
  showPanel("🛠️ التصنيع", `<button id="makeAxe">🪓 فأس (4 خشب + 2 حجر)</button><button id="makePick">⛏️ معول (4 خشب + 4 حجر)</button><button id="makeSword">🗡️ سيف (3 خشب + 5 حجر)</button><button id="makeFiber">🧵 ألياف (2 أوراق)</button>`);
  document.getElementById("makeAxe").onclick = () => craftItem("axe");
  document.getElementById("makePick").onclick = () => craftItem("pickaxe");
  document.getElementById("makeSword").onclick = () => craftItem("sword");
  document.getElementById("makeFiber").onclick = () => craftItem("fiber");
}

function openBuild() {
  showPanel("🏠 البناء", `<button id="foundation">🟫 أرضية (4 خشب)</button><button id="wall">🧱 جدار (4 خشب)</button><button id="roof">⛺ سقف (4 خشب)</button><button id="fire">🔥 نار (3 خشب + 2 حجر)</button>`);
  ["foundation", "wall", "roof"].forEach(piece => {
    document.getElementById(piece).onclick = () => {
      if (resources.wood < 4) return say("تحتاج 4 خشب!");
      resources.wood -= 4; buildMode = piece; document.getElementById("panel").style.display = "none"; renderer.domElement.requestPointerLock(); say("انقر لوضع البناء!"); updateUI();
    };
  });
  document.getElementById("fire").onclick = () => {
    if (resources.wood < 3 || resources.stone < 2) return say("تحتاج 3 خشب + 2 حجر!");
    resources.wood -= 3; resources.stone -= 2; buildMode = "fire"; document.getElementById("panel").style.display = "none"; renderer.domElement.requestPointerLock(); say("انقر لوضع النار!"); updateUI();
  };
}

function placeAt(x, z) {
  const y = getGroundHeightAt(x, z);
  let obj;
  if (buildMode === "foundation") { obj = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), mats.wood); obj.position.set(x, y + 0.15, z); }
  else if (buildMode === "wall") { obj = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.25), mats.wood); obj.position.set(x, y + 1.5, z); obj.rotation.y = yaw; }
  else if (buildMode === "roof") { obj = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 4.2), mats.wood); obj.position.set(x, y + 3.1, z); }
  else if (buildMode === "fire") { obj = new THREE.Group(); const flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 6), new THREE.MeshBasicMaterial({ color: 0xff6600 })); flame.position.y = 0.6; obj.add(flame); obj.position.set(x, y, z); }
  if (obj) { scene.add(obj); buildMode = ""; say("تم البناء بنجاح!"); }
}

const raycaster = new THREE.Raycaster(), center = new THREE.Vector2(0, 0);
let lastAction = 0;

function gather() {
  swingTime = 1;
  if (buildMode) return placeAt(camera.position.x - Math.sin(yaw) * 4, camera.position.z - Math.cos(yaw) * 4);
  const now = performance.now();
  if (now - lastAction < 350) return;
  lastAction = now;
  raycaster.setFromCamera(center, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  let target = null;
  for (const hit of hits) { if (hit.distance > 6) break; if (hit.object.userData && hit.object.userData.target) { target = hit.object.userData.target; break; } }
  if (!target || !target.userData.alive) return;
  const type = target.userData.type;
  target.userData.hp--;
  if (type === "tree") { const amt = selectedTool === "axe" ? 3 : 1; resources.wood += amt; resources.leaves += 1; say(`+${amt} خشب`); }
  else if (type === "rock") { const amt = selectedTool === "pickaxe" ? 3 : 1; resources.stone += amt; say(`+${amt} حجر`); }
  else if (type === "bush") { resources.leaves += 2; resources.fiber += 1; say("+2 أوراق | +1 ألياف"); }
  if (target.userData.hp <= 0) { target.userData.alive = false; scene.remove(target); }
  updateUI();
}

let keys = {}, yaw = 0, pitch = 0, velocityY = 0, canJump = false;
renderer.domElement.addEventListener("click", () => {
  if (document.getElementById("panel").style.display === "block") return;
  if (document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock();
  else gather();
});

document.addEventListener("mousemove", e => {
  if (document.pointerLockElement === renderer.domElement) {
    yaw -= e.movementX * 0.0022; pitch -= e.movementY * 0.0022;
    pitch = Math.max(-1.4, Math.min(1.4, pitch));
    camera.rotation.set(pitch, yaw, 0, "YXZ");
  }
});

document.addEventListener("keydown", e => {
  const key = e.key.toLowerCase();
  keys[key] = true;
  if (e.code === "Space" && canJump) { velocityY = 9.5; canJump = false; }
  if (key === "1") chooseTool("axe");
  if (key === "2") chooseTool("pickaxe");
  if (key === "3") chooseTool("sword");
  if (key === "4" || key === "0") chooseTool("hand");
  if (key === "tab" || key === "5") { e.preventDefault(); openBag(); }
  if (key === "c") openCraft();
  if (key === "b") openBuild();
});
document.addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });

document.getElementById("bagBtn").onclick = openBag;
document.getElementById("craftBtn").onclick = openCraft;
document.getElementById("buildBtn").onclick = openBuild;

let timeOfDay = 0.25, prevTime = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now(), delta = Math.min((now - prevTime) / 1000, 0.1);
  prevTime = now;
  const speed = 10 * delta;
  if (keys.w) { camera.position.x -= Math.sin(yaw) * speed; camera.position.z -= Math.cos(yaw) * speed; }
  if (keys.s) { camera.position.x += Math.sin(yaw) * speed; camera.position.z += Math.cos(yaw) * speed; }
  if (keys.a) { camera.position.x -= Math.cos(yaw) * speed; camera.position.z += Math.sin(yaw) * speed; }
  if (keys.d) { camera.position.x += Math.cos(yaw) * speed; camera.position.z -= Math.sin(yaw) * speed; }
  velocityY -= 25 * delta; camera.position.y += velocityY * delta;
  const groundY = getGroundHeightAt(camera.position.x, camera.position.z) + 1.8;
  if (camera.position.y <= groundY) { camera.position.y = groundY; velocityY = 0; canJump = true; }
  if (swingTime > 0) { swingTime -= delta * 5; hand.rotation.x = -Math.sin(swingTime * Math.PI) * 0.8; } else hand.rotation.x = 0;
  timeOfDay = (timeOfDay + 0.00003) % 1;
  const height = Math.sin(timeOfDay * Math.PI * 2), night = height < -0.12;
  sunLight.intensity = Math.max(0.2, height + 0.5) * 1.6;
  scene.background.set(night ? 0x07152e : 0x8db8d0);
  scene.fog.color.copy(scene.background);
  renderer.render(scene, camera);
}

updateUI(); chooseTool("hand"); animate();
window.addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
// ---------- التطوير الشامل: التصادم، القتال، البناء الجماعي، والدردشة ----------
const colliders = []; // قائمة الأجسام الصلبة للتصادم

// تسجيل الأشجار والصخور الموجودة في العالم كأجسام صلبة ومُرقّمة
let resCounter = 0;
const resourceMap = {};
scene.children.forEach(obj => {
  if (obj.userData && obj.userData.type) {
    resCounter++;
    obj.userData.resId = "res_" + resCounter;
    resourceMap[obj.userData.resId] = obj;
    if (obj.userData.type === "tree" || obj.userData.type === "rock") {
      colliders.push({ x: obj.position.x, z: obj.position.z, r: 0.9, obj: obj });
    }
  }
});

// دالة منع المرور عبر الأجسام الصلبة (التصادم)
function resolveCollisions() {
  for (let i = colliders.length - 1; i >= 0; i--) {
    const c = colliders[i];
    if (c.obj && !c.obj.parent) { colliders.splice(i, 1); continue; }
    const dx = camera.position.x - c.x;
    const dz = camera.position.z - c.z;
    const dist = Math.hypot(dx, dz);
    if (dist < c.r && dist > 0.001) {
      const push = (c.r - dist) / dist;
      camera.position.x += dx * push;
      camera.position.z += dz * push;
    }
  }
}

// حقن التصادم داخل حلقة الحركة
const origAnimate = animate;
animate = function() {
  resolveCollisions();
  origAnimate();
};

// دالة بناء المجسمات (محلياً ولللاعبين الآخرين)
function spawnBuildingMesh(type, x, y, z, rotY) {
  let obj;
  if (type === "foundation") {
    obj = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), mats.wood);
    obj.position.set(x, y + 0.15, z);
  } else if (type === "wall") {
    obj = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.25), mats.wood);
    obj.position.set(x, y + 1.5, z);
    obj.rotation.y = rotY;
    colliders.push({ x: x, z: z, r: 1.6, obj: obj }); // تصادم مع الجدار
  } else if (type === "roof") {
    obj = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 4.2), mats.wood);
    obj.position.set(x, y + 3.1, z);
  } else if (type === "fire") {
    obj = new THREE.Group();
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 6), new THREE.MeshBasicMaterial({ color: 0xff6600 }));
    flame.position.y = 0.6;
    obj.add(flame);
    obj.position.set(x, y, z);
    colliders.push({ x: x, z: z, r: 0.7, obj: obj });
  }
  if (obj) scene.add(obj);
}

if (typeof io !== "undefined") {
  const socket = io();
  const otherPlayers = {};

  // تعديل دالة البناء لترسل البناء للسيرفر
  placeAt = function(x, z) {
    const y = getGroundHeightAt(x, z);
    const type = buildMode;
    spawnBuildingMesh(type, x, y, z, yaw);
    socket.emit("buildObject", { type, x, y, z, rotY: yaw });
    buildMode = "";
    say("تم البناء ومزامنته مع الجميع!");
  };

  // تعديل دالة الجمع لتشمل ضرب اللاعبين ومزامنة قطع الأشجار
  const oldGather = gather;
  gather = function() {
    swingTime = 1;
    if (buildMode) return placeAt(camera.position.x - Math.sin(yaw) * 4, camera.position.z - Math.cos(yaw) * 4);

    // فحص هل هناك لاعب أمامك لضربه
    raycaster.setFromCamera(center, camera);
    const playerMeshes = Object.values(otherPlayers);
    const playerHits = raycaster.intersectObjects(playerMeshes, true);
    if (playerHits.length > 0 && playerHits[0].distance <= 4.5) {
      let hitObj = playerHits[0].object;
      while (hitObj.parent && !hitObj.userData.playerId) hitObj = hitObj.parent;
      if (hitObj.userData.playerId) {
        const dmg = selectedTool === "sword" ? 35 : (selectedTool === "axe" ? 20 : 10);
        socket.emit("attackPlayer", { targetId: hitObj.userData.playerId, damage: dmg });
        say(`⚔️ أصبت اللاعب (-${dmg} HP)`);
        return;
      }
    }

    // فحص قطع الأشجار ومزامنتها
    const hits = raycaster.intersectObjects(scene.children, true);
    for (const hit of hits) {
      if (hit.distance > 6) break;
      if (hit.object.userData && hit.object.userData.target) {
        const t = hit.object.userData.target;
        const willBreak = (t.userData.hp - 1) <= 0;
        oldGather();
        if (willBreak && t.userData.resId) socket.emit("destroyResource", t.userData.resId);
        return;
      }
    }
  };

  // رسم شخصية متكاملة (جسم + رأس + ذراعين + اسم)
  function createPlayerMesh(id, name) {
    const group = new THREE.Group();
    group.userData.playerId = id;

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.45), new THREE.MeshStandardMaterial({ color: 0x2980b9 }));
    body.position.y = 0.9;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0xf1c40f }));
    head.position.y = 1.9;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.1, 0.25), new THREE.MeshStandardMaterial({ color: 0xe67e22 }));
    armL.position.set(-0.55, 1.0, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.1, 0.25), new THREE.MeshStandardMaterial({ color: 0xe67e22 }));
    armR.position.set(0.55, 1.0, 0);

    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 10, 256, 44);
    ctx.font = "bold 26px Arial";
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.fillText(name || "لاعب", 128, 42);
    const nameTex = new THREE.CanvasTexture(canvas);
    const nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex }));
    nameSprite.position.y = 2.6;
    nameSprite.scale.set(2.2, 0.55, 1);

    group.add(body, head, armL, armR, nameSprite);
    scene.add(group);
    otherPlayers[id] = group;
  }

  socket.on("initWorld", (data) => {
    for (const id in data.players) {
      if (id !== socket.id && !otherPlayers[id]) createPlayerMesh(id, data.players[id].name);
    }
    data.buildings.forEach(b => spawnBuildingMesh(b.type, b.x, b.y, b.z, b.rotY));
    data.destroyedResources.forEach(resId => {
      if (resourceMap[resId]) { resourceMap[resId].userData.alive = false; scene.remove(resourceMap[resId]); }
    });
  });

  socket.on("newPlayer", (data) => {
    if (!otherPlayers[data.id]) createPlayerMesh(data.id, data.player.name);
  });

  socket.on("playerMoved", (data) => {
    if (otherPlayers[data.id]) {
      otherPlayers[data.id].position.set(data.x, data.y - 1.8, data.z);
      otherPlayers[data.id].rotation.y = data.yaw;
    }
  });

  socket.on("objectBuilt", (b) => spawnBuildingMesh(b.type, b.x, b.y, b.z, b.rotY));

  socket.on("resourceDestroyed", (resId) => {
    if (resourceMap[resId]) { resourceMap[resId].userData.alive = false; scene.remove(resourceMap[resId]); }
  });

  socket.on("updateHp", (data) => {
    if (data.id === socket.id) {
      document.getElementById("hpBar").style.width = data.hp + "%";
      document.getElementById("hpText").innerText = `HP: ${data.hp} / 100`;
    }
  });

  socket.on("playerKilled", (data) => {
    if (data.victimId === socket.id) {
      camera.position.set(0, 5, 5);
      say(`💀 قتلك اللاعب ${data.killerName}!`);
    }
  });

  socket.on("playerDisconnected", (id) => {
    if (otherPlayers[id]) { scene.remove(otherPlayers[id]); delete otherPlayers[id]; }
  });

  // برمجة صندوق الدردشة
  const chatInput = document.getElementById("chatInput");
  const chatMessages = document.getElementById("chatMessages");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if (document.activeElement === chatInput) {
        if (chatInput.value.trim()) {
          socket.emit("chatMessage", chatInput.value.trim());
          chatInput.value = "";
        }
        chatInput.blur();
        renderer.domElement.requestPointerLock();
      } else {
        document.exitPointerLock();
        chatInput.focus();
      }
    }
  });

  socket.on("newChat", (data) => {
    const div = document.createElement("div");
    div.innerHTML = `<b style="color:#e6c36a">${data.name}:</b> ${data.text}`;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });

  setInterval(() => {
    socket.emit("playerMovement", {
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      yaw: yaw,
      name: window.myPlayerName || "لاعب"
    });
  }, 50);
}
