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
// ---------- نظام مخطط البناء الاحترافي (ورقة المخطط + الدائرة + التلاصق + الضغط المستمر) ----------
let holdingPlan = false;
let currentBlueprint = "foundation";
let isHoldingBuild = false;
let buildProgress = 0;
const placedStructures = []; // حفظ أماكن القطع للتلاصق الذكي

// مجسم ورقة المخطط في يد اللاعب
const planPaper = new THREE.Group();
const paperSheet = new THREE.Mesh(
  new THREE.BoxGeometry(0.45, 0.02, 0.35),
  new THREE.MeshStandardMaterial({ color: 0x2980b9, emissive: 0x154360 })
);
const paperLine = new THREE.Mesh(
  new THREE.BoxGeometry(0.32, 0.025, 0.22),
  new THREE.MeshBasicMaterial({ color: 0x85c1e9, wireframe: true })
);
planPaper.add(paperSheet, paperLine);
planPaper.position.set(0.45, -0.35, -0.7);
planPaper.rotation.set(0.4, -0.3, 0.2);
planPaper.visible = false;
camera.add(planPaper);

// دالة إنشاء مجسم القطعة (للمعاينة الشفافة وللبناء الحقيقي)
function createPieceGeometry(type, isGhost) {
  const mat = isGhost
    ? new THREE.MeshBasicMaterial({ color: 0x3498db, transparent: true, opacity: 0.48 })
    : mats.wood;
  const group = new THREE.Group();

  if (type === "foundation") {
    const m = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), mat);
    m.position.y = 0.15;
    group.add(m);
  } else if (type === "wall") {
    const m = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.25), mat);
    m.position.y = 1.5;
    group.add(m);
  } else if (type === "window") {
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(4, 1.0, 0.25), mat); bottom.position.y = 0.5;
    const top = new THREE.Mesh(new THREE.BoxGeometry(4, 0.8, 0.25), mat); top.position.y = 2.6;
    const left = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.25), mat); left.position.set(-1.4, 1.6, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.25), mat); right.position.set(1.4, 1.6, 0);
    group.add(bottom, top, left, right);
  } else if (type === "door") {
    const left = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3, 0.25), mat); left.position.set(-1.4, 1.5, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3, 0.25), mat); right.position.set(1.4, 1.5, 0);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 0.25), mat); top.position.set(0, 2.65, 0);
    group.add(left, right, top);
  } else if (type === "roof") {
    const m = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.25, 4.1), mat);
    m.position.y = 3.05;
    group.add(m);
  }
  return group;
}

// مجسم المعاينة الشفافة (Ghost)
let ghostMesh = createPieceGeometry("foundation", true);
ghostMesh.visible = false;
scene.add(ghostMesh);

function updateGhostMesh() {
  scene.remove(ghostMesh);
  ghostMesh = createPieceGeometry(currentBlueprint, true);
  ghostMesh.visible = holdingPlan;
  scene.add(ghostMesh);
}

// تفعيل أو إلغاء المخطط (زر 6 أو G)
function equipPlan() {
  holdingPlan = true;
  hand.visible = false;
  planPaper.visible = true;
  ghostMesh.visible = true;
  document.querySelectorAll(".slot").forEach(s => s.classList.remove("selected"));
  document.getElementById("planSlot").classList.add("selected");
  say("📜 مخطط البناء: زر الفأرة الأيمن للقائمة | اضغط باستمرار على الأيسر للبناء");
}

function unequipPlan() {
  holdingPlan = false;
  hand.visible = true;
  planPaper.visible = false;
  ghostMesh.visible = false;
  isHoldingBuild = false;
  buildProgress = 0;
  document.getElementById("buildProgressWrap").style.display = "none";
}

document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "6" || k === "g") equipPlan();
  else if (["1", "2", "3", "4"].includes(k)) unequipPlan();
});
document.getElementById("planSlot").onclick = equipPlan;

// فتح عجلة البناء الدائرية بزر الفأرة الأيمن
window.addEventListener("contextmenu", (e) => {
  if (holdingPlan) {
    e.preventDefault();
    const wheel = document.getElementById("buildWheel");
    if (wheel.style.display === "block") {
      wheel.style.display = "none";
      renderer.domElement.requestPointerLock();
    } else {
      document.exitPointerLock();
      wheel.style.display = "block";
    }
  }
});

window.selectBlueprint = function(type) {
  currentBlueprint = type;
  updateGhostMesh();
  document.getElementById("buildWheel").style.display = "none";
  renderer.domElement.requestPointerLock();
};

// حساب موقع التلاصق الذكي (Snapping) مع القطع المجاورة
function getSnappedTransform() {
  const rawX = camera.position.x - Math.sin(yaw) * 4.5;
  const rawZ = camera.position.z - Math.cos(yaw) * 4.5;
  const snapAngle = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);

  let bestX = rawX, bestZ = rawZ, bestY = getGroundHeightAt(rawX, rawZ), bestRot = snapAngle;
  let minDist = 3.2; // مسافة الجذب للتلاصق

  for (const s of placedStructures) {
    if (currentBlueprint === "foundation" && s.type === "foundation") {
      const offsets = [[4, 0], [-4, 0], [0, 4], [0, -4]];
      for (const [ox, oz] of offsets) {
        const cx = s.x + ox, cz = s.z + oz;
        const d = Math.hypot(rawX - cx, rawZ - cz);
        if (d < minDist) { minDist = d; bestX = cx; bestZ = cz; bestY = s.y; bestRot = 0; }
      }
    } else if (["wall", "window", "door"].includes(currentBlueprint) && s.type === "foundation") {
      const edges = [
        { x: s.x, z: s.z - 2, r: 0 },
        { x: s.x, z: s.z + 2, r: 0 },
        { x: s.x - 2, z: s.z, r: Math.PI / 2 },
        { x: s.x + 2, z: s.z, r: Math.PI / 2 }
      ];
      for (const ed of edges) {
        const d = Math.hypot(rawX - ed.x, rawZ - ed.z);
        if (d < minDist) { minDist = d; bestX = ed.x; bestZ = ed.z; bestY = s.y; bestRot = ed.r; }
      }
    } else if (currentBlueprint === "roof" && (s.type === "foundation" || ["wall", "window", "door"].includes(s.type))) {
      const cx = s.x, cz = s.z;
      const d = Math.hypot(rawX - cx, rawZ - cz);
      if (d < 3.5) { minDist = d; bestX = cx; bestZ = cz; bestY = s.y; bestRot = 0; }
    }
  }
  return { x: bestX, y: bestY, z: bestZ, rotY: bestRot };
}

// تحديث دالة بناء القطع لدعم النافذة والباب والتصادم الدقيق
spawnBuildingMesh = function(type, x, y, z, rotY) {
  const obj = createPieceGeometry(type, false);
  obj.position.set(x, y, z);
  obj.rotation.y = rotY;
  scene.add(obj);
  placedStructures.push({ type, x, y, z, rotY });

  // تصادم دقيق: الجدار والنافذة يمنعان المرور، والباب يسمح بالمرور من المنتصف
  if (type === "wall" || type === "window") {
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    [-1.2, 0, 1.2].forEach(offset => {
      colliders.push({ x: x + offset * cos, z: z - offset * sin, r: 0.75, obj: obj });
    });
  } else if (type === "door") {
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    [-1.4, 1.4].forEach(offset => {
      colliders.push({ x: x + offset * cos, z: z - offset * sin, r: 0.65, obj: obj });
    });
  }
};

// التحكم بالضغط المستمر على زر الفأرة الأيسر للبناء
renderer.domElement.addEventListener("mousedown", (e) => {
  if (e.button === 0 && holdingPlan && document.pointerLockElement === renderer.domElement) {
    isHoldingBuild = true;
  }
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) {
    isHoldingBuild = false;
    buildProgress = 0;
    document.getElementById("buildProgressWrap").style.display = "none";
  }
});

// منع الضرب العشوائي أثناء حمل مخطط البناء
const prevGatherFn = gather;
gather = function() {
  if (holdingPlan) return;
  prevGatherFn();
};

// تحديث المعاينة الشفافة وشريط البناء في كل إطار
const prevAnimatePlan = animate;
animate = function() {
  if (holdingPlan) {
    const t = getSnappedTransform();
    ghostMesh.position.set(t.x, t.y, t.z);
    ghostMesh.rotation.y = t.rotY;

    if (isHoldingBuild) {
      if (resources.wood < 4) {
        say("❌ تحتاج 4 خشب للبناء!");
        isHoldingBuild = false;
      } else {
        document.getElementById("buildProgressWrap").style.display = "block";
        buildProgress += 1.6; // سرعة ملء شريط البناء
        document.getElementById("buildProgressBar").style.width = Math.min(100, buildProgress) + "%";
        if (buildProgress >= 100) {
          resources.wood -= 4;
          updateUI();
          spawnBuildingMesh(currentBlueprint, t.x, t.y, t.z, t.rotY);
          if (typeof io !== "undefined") {
            io().emit("buildObject", { type: currentBlueprint, x: t.x, y: t.y, z: t.z, rotY: t.rotY });
          }
          say("✅ تم البناء بنجاح!");
          buildProgress = 0;
          document.getElementById("buildProgressWrap").style.display = "none";
        }
      }
    }
  }
  prevAnimatePlan();
};
// ---------- تحسين الجرافيك + الحركة بجميع اللغات + تلاصق الأسقف الذكي ----------

// 1. تحسين جودة الجرافيك والظلال
window.setGraphicsQuality = function(level) {
  if (level === "high") {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
  } else if (level === "medium") {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
  } else {
    renderer.setPixelRatio(0.8);
    renderer.shadowMap.enabled = false;
  }
};
window.setGraphicsQuality("high");

// تحسين إضاءة وخامات العالم
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
if (mats && mats.wood) {
  mats.wood.roughness = 0.65;
  mats.wood.metalness = 0.05;
}

// 2. الحركة بالزر الفيزيائي (تعمل بالعربية والفرنسية والإنجليزية تلقائياً)
const physKeys = {};
document.addEventListener("keydown", (e) => {
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  physKeys[e.code] = true;
  if (e.code === "Digit6" || e.code === "KeyG") equipPlan();
  if (["Digit1", "Digit2", "Digit3", "Digit4"].includes(e.code)) unequipPlan();
  if (e.code === "KeyR" && holdingPlan) {
    // زر R للتبديل السريع بين قطع البناء أيضاً
    const order = ["foundation", "wall", "window", "door", "roof"];
    const next = order[(order.indexOf(currentBlueprint) + 1) % order.length];
    selectBlueprint(next);
    say("تم التبديل إلى: " + next);
  }
});
document.addEventListener("keyup", (e) => { physKeys[e.code] = false; });

// تعديل حساسية الفأرة حسب الإعدادات
document.addEventListener("mousemove", (e) => {
  if (document.pointerLockElement === renderer.domElement && window.mouseSensitivity) {
    const extra = (window.mouseSensitivity - 1.0) * 0.0022;
    yaw -= e.movementX * extra;
    pitch -= e.movementY * extra;
    pitch = Math.max(-1.4, Math.min(1.4, pitch));
    camera.rotation.set(pitch, yaw, 0, "YXZ");
  }
});

// 3. تطوير تلاصق الأسقف (يتلاصق فوق الجدران والأرضيات وبجانب الأسقف الأخرى)
getSnappedTransform = function() {
  const rawX = camera.position.x - Math.sin(yaw) * 4.5;
  const rawZ = camera.position.z - Math.cos(yaw) * 4.5;
  const snapAngle = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);

  let bestX = rawX, bestZ = rawZ, bestY = getGroundHeightAt(rawX, rawZ), bestRot = snapAngle;
  let minDist = 3.5;

  for (const s of placedStructures) {
    if (currentBlueprint === "foundation" && s.type === "foundation") {
      const offsets = [[4, 0], [-4, 0], [0, 4], [0, -4]];
      for (const [ox, oz] of offsets) {
        const cx = s.x + ox, cz = s.z + oz;
        const d = Math.hypot(rawX - cx, rawZ - cz);
        if (d < minDist) { minDist = d; bestX = cx; bestZ = cz; bestY = s.y; bestRot = 0; }
      }
    } else if (["wall", "window", "door"].includes(currentBlueprint) && s.type === "foundation") {
      const edges = [
        { x: s.x, z: s.z - 2, r: 0 },
        { x: s.x, z: s.z + 2, r: 0 },
        { x: s.x - 2, z: s.z, r: Math.PI / 2 },
        { x: s.x + 2, z: s.z, r: Math.PI / 2 }
      ];
      for (const ed of edges) {
        const d = Math.hypot(rawX - ed.x, rawZ - ed.z);
        if (d < minDist) { minDist = d; bestX = ed.x; bestZ = ed.z; bestY = s.y; bestRot = ed.r; }
      }
    } else if (currentBlueprint === "roof") {
      // تلاصق السقف فوق الأرضية أو الجدار مباشرة
      if (s.type === "foundation") {
        const d = Math.hypot(rawX - s.x, rawZ - s.z);
        if (d < minDist) { minDist = d; bestX = s.x; bestZ = s.z; bestY = s.y; bestRot = 0; }
      }
      // تلاصق السقف بجانب سقف آخر مجاور (+4 أو -4)
      if (s.type === "roof") {
        const offsets = [[4, 0], [-4, 0], [0, 4], [0, -4]];
        for (const [ox, oz] of offsets) {
          const cx = s.x + ox, cz = s.z + oz;
          const d = Math.hypot(rawX - cx, rawZ - cz);
          if (d < minDist) { minDist = d; bestX = cx; bestZ = cz; bestY = s.y; bestRot = 0; }
        }
      }
    }
  }
  return { x: bestX, y: bestY, z: bestZ, rotY: bestRot };
};

// تطبيق الحركة الفيزيائية المستقلة عن لغة لوحة المفاتيح
const prevAnimateAllLang = animate;
animate = function() {
  if (document.activeElement && document.activeElement.tagName !== "INPUT") {
    const moveSpd = 0.16;
    if (physKeys["KeyW"] && !keys.w) { camera.position.x -= Math.sin(yaw) * moveSpd; camera.position.z -= Math.cos(yaw) * moveSpd; }
    if (physKeys["KeyS"] && !keys.s) { camera.position.x += Math.sin(yaw) * moveSpd; camera.position.z += Math.cos(yaw) * moveSpd; }
    if (physKeys["KeyA"] && !keys.a) { camera.position.x -= Math.cos(yaw) * moveSpd; camera.position.z += Math.sin(yaw) * moveSpd; }
    if (physKeys["KeyD"] && !keys.d) { camera.position.x += Math.cos(yaw) * moveSpd; camera.position.z -= Math.sin(yaw) * moveSpd; }
  }
  prevAnimateAllLang();
};
// ---------- تحديث التصادم الشامل (جدار + باب + نافذة + أرضية + سقف) + فتح العجلة أثناء المشي ----------

// 1. مصفوفة التصادم ثلاثية الأبعاد (صناديق صلبة دقيقة)
const solidBoxes = [];

// دالة إضافة صندوق تصادم لأي قطعة بناء
function registerPieceCollision(type, x, y, z, rotY) {
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));

  if (type === "foundation") {
    // الأرضية: يمكنك المشي فوقها ولا تغوص فيها
    solidBoxes.push({ minX: x - 2.0, maxX: x + 2.0, minY: y - 0.5, maxY: y + 0.35, minZ: z - 2.0, maxZ: z + 2.0, isFloor: true });
  } else if (type === "roof") {
    // السقف: يمنع القفز من خلاله من الأسفل، ويسمح بالمشي فوقه من الأعلى
    solidBoxes.push({ minX: x - 2.05, maxX: x + 2.05, minY: y + 2.85, maxY: y + 3.25, minZ: z - 2.05, maxZ: z + 2.05, isRoof: true });
  } else if (type === "wall" || type === "window") {
    // الجدار والنافذة: جدار صلب كامل من الأرض للسقف
    const halfX = cos > 0.5 ? 2.05 : 0.35;
    const halfZ = cos > 0.5 ? 0.35 : 2.05;
    solidBoxes.push({ minX: x - halfX, maxX: x + halfX, minY: y, maxY: y + 3.1, minZ: z - halfZ, maxZ: z + halfZ });
  } else if (type === "door") {
    // إطار الباب: عمودان صلبان على اليمين واليسار + عارضة علوية، والمنتصف مفتوح للمرور
    const c = Math.cos(rotY), s = Math.sin(rotY);
    [-1.4, 1.4].forEach(offset => {
      const px = x + offset * c;
      const pz = z - offset * s;
      const halfX = cos > 0.5 ? 0.65 : 0.35;
      const halfZ = cos > 0.5 ? 0.35 : 0.65;
      solidBoxes.push({ minX: px - halfX, maxX: px + halfX, minY: y, maxY: y + 3.1, minZ: pz - halfZ, maxZ: pz + halfZ });
    });
    // العارضة العلوية للباب
    const halfX = cos > 0.5 ? 2.0 : 0.35;
    const halfZ = cos > 0.5 ? 0.35 : 2.0;
    solidBoxes.push({ minX: x - halfX, maxX: x + halfX, minY: y + 2.25, maxY: y + 3.1, minZ: z - halfZ, maxZ: z + halfZ });
  }
}

// ربط التصادم الشامل مع دالة البناء
const prevSpawnMesh = spawnBuildingMesh;
spawnBuildingMesh = function(type, x, y, z, rotY) {
  prevSpawnMesh(type, x, y, z, rotY);
  registerPieceCollision(type, x, y, z, rotY);
};

// حل التصادم ثلاثي الأبعاد (أفقي وعمودي) في كل إطار
function resolve3DCollisions() {
  const playerRadius = 0.45;
  const playerHeight = 1.8;
  const feetY = camera.position.y - playerHeight;
  const headY = camera.position.y + 0.15;

  for (const b of solidBoxes) {
    const overlapX = camera.position.x + playerRadius > b.minX && camera.position.x - playerRadius < b.maxX;
    const overlapZ = camera.position.z + playerRadius > b.minZ && camera.position.z - playerRadius < b.maxZ;

    if (overlapX && overlapZ) {
      // 1. الوقوف فوق الأرضية أو فوق السقف
      if (feetY <= b.maxY && feetY >= b.maxY - 0.5 && velocityY <= 0) {
        camera.position.y = b.maxY + playerHeight;
        velocityY = 0;
        canJump = true;
        continue;
      }
      // 2. الاصطدام بالسقف أو عارضة الباب من الأسفل عند القفز
      if (headY >= b.minY && feetY < b.minY && velocityY > 0) {
        camera.position.y = b.minY - 0.2;
        velocityY = 0;
        continue;
      }
      // 3. التصادم الجانبي مع الجدران والأبواب والأشجار
      if (headY > b.minY + 0.15 && feetY < b.maxY - 0.15) {
        const penLeft = (camera.position.x + playerRadius) - b.minX;
        const penRight = b.maxX - (camera.position.x - playerRadius);
        const penFront = (camera.position.z + playerRadius) - b.minZ;
        const penBack = b.maxZ - (camera.position.z - playerRadius);
        const minPen = Math.min(penLeft, penRight, penFront, penBack);

        if (minPen === penLeft) camera.position.x = b.minX - playerRadius;
        else if (minPen === penRight) camera.position.x = b.maxX + playerRadius;
        else if (minPen === penFront) camera.position.z = b.minZ - playerRadius;
        else if (minPen === penBack) camera.position.z = b.maxZ + playerRadius;
      }
    }
  }
}

// 2. السماح بفتح عجلة البناء أثناء المشي (بدون إيقاف أزرار الحركة)
window.addEventListener("mousedown", (e) => {
  // زر الفأرة الأيمن (button === 2) يفتح أو يغلق العجلة فوراً حتى أثناء المشي
  if (e.button === 2 && holdingPlan) {
    e.preventDefault();
    const wheel = document.getElementById("buildWheel");
    if (wheel.style.display === "block") {
      wheel.style.display = "none";
      renderer.domElement.requestPointerLock();
    } else {
      document.exitPointerLock();
      wheel.style.display = "block";
    }
  }
}, true);

// تشغيل التصادم ثلاثي الأبعاد في حلقة اللعبة
const prevAnimate3D = animate;
animate = function() {
  prevAnimate3D();
  resolve3DCollisions();
};
// ---------- نظام النوم والاستيقاظ + الأدوات في اليد + حقيبة Tribals.io والرمي والالتقاط ----------
let isSleeping = true;
const hotbarSlots = ["rock", null, null, null, null];
let activeSlotIndex = 0;
const droppedItems = [];

const handModels = {};
const rockMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: 0x7f8c8d }));
rockMesh.position.set(0.38, -0.32, -0.65);
hand.add(rockMesh); handModels.rock = rockMesh;

const axeGrp = new THREE.Group();
axeGrp.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), new THREE.MeshStandardMaterial({ color: 0x6e472b })));
const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05), new THREE.MeshStandardMaterial({ color: 0xbdc3c7 }));
axeHead.position.set(0.08, 0.22, 0); axeGrp.add(axeHead);
axeGrp.position.set(0.42, -0.3, -0.7); axeGrp.rotation.set(0.3, -0.2, 0.2);
hand.add(axeGrp); handModels.axe = axeGrp;

const pickGrp = new THREE.Group();
pickGrp.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), new THREE.MeshStandardMaterial({ color: 0x6e472b })));
const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.06), new THREE.MeshStandardMaterial({ color: 0x95a5a6 }));
pickHead.position.set(0, 0.24, 0); pickGrp.add(pickHead);
pickGrp.position.set(0.42, -0.3, -0.7); pickGrp.rotation.set(0.3, -0.2, 0.2);
hand.add(pickGrp); handModels.pickaxe = pickGrp;

const swordGrp = new THREE.Group();
swordGrp.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: 0x5d4037 })));
const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.65, 0.03), new THREE.MeshStandardMaterial({ color: 0xecf0f1 }));
swordBlade.position.y = 0.35; swordGrp.add(swordBlade);
swordGrp.position.set(0.42, -0.35, -0.7); swordGrp.rotation.set(0.4, 0, -0.1);
hand.add(swordGrp); handModels.sword = swordGrp;

const bareFist = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.35), new THREE.MeshStandardMaterial({ color: 0xe0ac69 }));
bareFist.position.set(0.4, -0.35, -0.65);
hand.add(bareFist);

const toolIcons = { rock: "🪨", axe: "🪓", pickaxe: "⛏️", sword: "🗡️", plan: "📜" };
const toolNames = { rock: "حجر صغير", axe: "فأس خشبي", pickaxe: "معول حجري", sword: "سيف حاد", plan: "مخطط البناء" };

function refreshHotbarUI() {
  for (let i = 0; i < 5; i++) {
    const slotEl = document.getElementById("slot" + (i + 1));
    const iconEl = document.getElementById("icon" + (i + 1));
    if (slotEl && iconEl) {
      iconEl.innerText = hotbarSlots[i] ? toolIcons[hotbarSlots[i]] : "";
      slotEl.classList.toggle("selected", i === activeSlotIndex);
    }
  }
}

function selectSlot(idx) {
  activeSlotIndex = idx;
  const item = hotbarSlots[idx];
  refreshHotbarUI();
  Object.values(handModels).forEach(m => m.visible = false);
  bareFist.visible = false;
  unequipPlan();

  if (!item) {
    bareFist.visible = true;
    selectedTool = "hand";
  } else if (item === "plan") {
    equipPlan();
  } else {
    hand.visible = true;
    if (handModels[item]) handModels[item].visible = true;
    selectedTool = (item === "rock") ? "hand" : item;
  }
}

window.enterSleepState = function() {
  isSleeping = true;
  document.getElementById("wakeScreen").style.display = "flex";
  camera.position.set(0, getGroundHeightAt(0, 5) + 0.45, 5);
  pitch = 1.1;
  camera.rotation.set(pitch, yaw, 0.3, "YXZ");
  selectSlot(0);
};

window.wakeUpPlayer = function() {
  isSleeping = false;
  document.getElementById("wakeScreen").style.display = "none";
  pitch = 0;
  camera.position.y = getGroundHeightAt(camera.position.x, camera.position.z) + 1.8;
  camera.rotation.set(0, yaw, 0, "YXZ");
  renderer.domElement.requestPointerLock();
  say("🌅 استيقظت! اضغط Tab للحقيبة والصناعة.");
};

function renderTribalsInventory() {
  const invList = document.getElementById("invItemsList");
  const craftList = document.getElementById("craftItemsList");
  invList.innerHTML = "";
  craftList.innerHTML = "";

  [
    { key: "wood", name: "🪵 خشب", count: resources.wood },
    { key: "stone", name: "🪨 حجر", count: resources.stone },
    { key: "leaves", name: "🍃 أوراق", count: resources.leaves },
    { key: "fiber", name: "🧶 ألياف", count: resources.fiber }
  ].forEach(r => {
    if (r.count > 0) invList.innerHTML += `<div class="inv-row"><span>${r.name}: <b>${r.count}</b></span><button class="drop-btn" onclick="dropResource('${r.key}')">رمي 🔽</button></div>`;
  });

  hotbarSlots.forEach((t, idx) => {
    if (t) invList.innerHTML += `<div class="inv-row"><span>${toolIcons[t]} ${toolNames[t]}</span><button class="drop-btn" onclick="dropTool(${idx})">رمي 🔽</button></div>`;
  });

  if (!invList.innerHTML) invList.innerHTML = "<p style='color:#888; text-align:center;'>حقيبتك فارغة</p>";

  [
    { id: "axe", title: "🪓 فأس خشبي", cost: "3 خشب + 2 حجر" },
    { id: "pickaxe", title: "⛏️ معول حجري", cost: "3 خشب + 3 حجر" },
    { id: "sword", title: "🗡️ سيف حاد", cost: "2 خشب + 4 حجر" },
    { id: "plan", title: "📜 مخطط البناء", cost: "5 خشب" }
  ].forEach(rec => {
    craftList.innerHTML += `<div class="inv-row"><div><b>${rec.title}</b><br><small style="color:#aaa;">${rec.cost}</small></div><button class="craft-btn" onclick="craftTribalsItem('${rec.id}')">اصنع</button></div>`;
  });
}

window.craftTribalsItem = function(id) {
  const recMap = { axe: { w: 3, s: 2 }, pickaxe: { w: 3, s: 3 }, sword: { w: 2, s: 4 }, plan: { w: 5, s: 0 } };
  const c = recMap[id];
  if (resources.wood < c.w || resources.stone < c.s) return say("❌ مواردك غير كافية!");
  if (hotbarSlots.includes(id)) return say("⚠️ لديك هذه الأداة بالفعل!");
  const emptyIdx = hotbarSlots.indexOf(null);
  if (emptyIdx === -1) return say("❌ شريط الأدوات ممتلئ!");

  resources.wood -= c.w; resources.stone -= c.s;
  hotbarSlots[emptyIdx] = id;
  selectSlot(emptyIdx);
  renderTribalsInventory();
  say("✅ تم صنع " + toolNames[id]);
};

function spawnDroppedOnGround(kind, value, amount) {
  const dx = camera.position.x - Math.sin(yaw) * 2.2;
  const dz = camera.position.z - Math.cos(yaw) * 2.2;
  const dy = getGroundHeightAt(dx, dz) + 0.25;
  const color = kind === "tool" ? 0xf1c40f : (value === "wood" ? 0x8e5b32 : 0x7f8c8d);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.45), new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(dx, dy, dz);
  scene.add(mesh);
  droppedItems.push({ kind, value, amount, mesh });
}

window.dropResource = function(resKey) {
  if (resources[resKey] <= 0) return;
  const amt = Math.min(5, resources[resKey]);
  resources[resKey] -= amt;
  spawnDroppedOnGround("res", resKey, amt);
  renderTribalsInventory();
  say("🔽 رميت " + amt + " (اضغط E لالتقاطه)");
};

window.dropTool = function(slotIdx) {
  const t = hotbarSlots[slotIdx];
  if (!t) return;
  hotbarSlots[slotIdx] = null;
  spawnDroppedOnGround("tool", t, 1);
  selectSlot(activeSlotIndex);
  renderTribalsInventory();
  say("🔽 رميت " + toolNames[t] + " (اضغط E لالتقاطه)");
};

function pickupNearbyItem() {
  for (let i = droppedItems.length - 1; i >= 0; i--) {
    const item = droppedItems[i];
    if (Math.hypot(camera.position.x - item.mesh.position.x, camera.position.z - item.mesh.position.z) < 2.8) {
      if (item.kind === "res") { resources[item.value] += item.amount; say(`✅ التقطت +${item.amount}`); }
      else {
        const emptyIdx = hotbarSlots.indexOf(null);
        if (emptyIdx === -1) return say("❌ شريط الأدوات ممتلئ!");
        hotbarSlots[emptyIdx] = item.value; selectSlot(emptyIdx); say(`✅ التقطت ${toolNames[item.value]}`);
      }
      scene.remove(item.mesh); droppedItems.splice(i, 1); return;
    }
  }
}

document.addEventListener("keydown", (e) => {
  if (isSleeping) return;
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  if (e.code === "Digit1") selectSlot(0);
  if (e.code === "Digit2") selectSlot(1);
  if (e.code === "Digit3") selectSlot(2);
  if (e.code === "Digit4") selectSlot(3);
  if (e.code === "Digit5") selectSlot(4);
  if (e.code === "KeyE") pickupNearbyItem();
  if (e.code === "Tab") {
    e.preventDefault();
    const inv = document.getElementById("tribalsInv");
    if (inv.style.display === "flex") { inv.style.display = "none"; renderer.domElement.requestPointerLock(); }
    else { document.exitPointerLock(); renderTribalsInventory(); inv.style.display = "flex"; }
  }
});

const prevAnimateWake = animate;
animate = function() {
  droppedItems.forEach(d => { d.mesh.rotation.y += 0.03; });
  if (isSleeping) { renderer.render(scene, camera); return; }
  prevAnimateWake();
};
// ---------- دعم الحركة باللغة العربية والفرنسية ----------
document.addEventListener("keydown", (e) => {
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  if (e.code === "KeyW") keys.w = true;
  if (e.code === "KeyS") keys.s = true;
  if (e.code === "KeyA") keys.a = true;
  if (e.code === "KeyD") keys.d = true;
});
document.addEventListener("keyup", (e) => {
  if (e.code === "KeyW") keys.w = false;
  if (e.code === "KeyS") keys.s = false;
  if (e.code === "KeyA") keys.a = false;
  if (e.code === "KeyD") keys.d = false;
});
// ---------- إصلاح الحركة بجميع اللغات + النظر للسماء + حجر أنيق + السحب والإفلات للرمي ----------

// 1. تحسين شكل الحجر الصغير ليصبح حجراً بيضاوياً ناعماً وأنيقاً
if (typeof rockMesh !== "undefined") {
  rockMesh.geometry.dispose();
  rockMesh.geometry = new THREE.SphereGeometry(0.14, 16, 12);
  rockMesh.scale.set(1.2, 0.85, 1.0);
  rockMesh.material = new THREE.MeshStandardMaterial({ color: 0x839192, roughness: 0.75, metalness: 0.05 });
  rockMesh.position.set(0.36, -0.32, -0.62);
}

// 2. النظر للسماء الحقيقية عند النوم
window.enterSleepState = function() {
  isSleeping = true;
  document.getElementById("wakeScreen").style.display = "flex";
  camera.position.set(0, getGroundHeightAt(0, 5) + 0.4, 5);
  pitch = 1.25; // زاوية موجبة للنظر للأعلى نحو السماء والسحب مباشرة
  camera.rotation.set(pitch, yaw, 0.25, "YXZ");
  selectSlot(0);
};

window.wakeUpPlayer = function() {
  isSleeping = false;
  document.getElementById("wakeScreen").style.display = "none";
  pitch = 0;
  camera.position.y = getGroundHeightAt(camera.position.x, camera.position.z) + 1.8;
  camera.rotation.set(0, yaw, 0, "YXZ");
  renderer.domElement.requestPointerLock();
  say("🌅 استيقظت! تحرك الآن بـ WASD (بأي لغة) واضغط Tab للحقيبة.");
};

// 3. إعادة بناء الحقيبة بنظام السحب والإفلات (Drag & Drop) خارج الصندوق
let draggedData = null;

renderTribalsInventory = function() {
  const invList = document.getElementById("invItemsList");
  const craftList = document.getElementById("craftItemsList");
  invList.innerHTML = "";
  craftList.innerHTML = "";

  [
    { key: "wood", name: "🪵 خشب", count: resources.wood },
    { key: "stone", name: "🪨 حجر", count: resources.stone },
    { key: "leaves", name: "🍃 أوراق", count: resources.leaves },
    { key: "fiber", name: "🧶 ألياف", count: resources.fiber }
  ].forEach(r => {
    if (r.count > 0) {
      invList.innerHTML += `<div class="drag-item" draggable="true" ondragstart="draggedData={kind:'res',key:'${r.key}'}"><span>${r.name}: <b>${r.count}</b></span><small style="color:#aaa;">اسحب للخارج ↖</small></div>`;
    }
  });

  hotbarSlots.forEach((t, idx) => {
    if (t) {
      invList.innerHTML += `<div class="drag-item" draggable="true" ondragstart="draggedData={kind:'tool',idx:${idx}}"><span>${toolIcons[t]} ${toolNames[t]}</span><small style="color:#aaa;">اسحب للخارج ↖</small></div>`;
    }
  });

  if (!invList.innerHTML) invList.innerHTML = "<p style='color:#888; text-align:center;'>حقيبتك فارغة</p>";

  [
    { id: "axe", title: "🪓 فأس خشبي", cost: "3 خشب + 2 حجر" },
    { id: "pickaxe", title: "⛏️ معول حجري", cost: "3 خشب + 3 حجر" },
    { id: "sword", title: "🗡️ سيف حاد", cost: "2 خشب + 4 حجر" },
    { id: "plan", title: "📜 مخطط البناء", cost: "5 خشب" }
  ].forEach(rec => {
    craftList.innerHTML += `<div class="craft-row"><div><b>${rec.title}</b><br><small style="color:#aaa;">${rec.cost}</small></div><button class="craft-btn" onclick="craftTribalsItem('${rec.id}')">اصنع</button></div>`;
  });
};

window.handleDropOutside = function(e) {
  e.preventDefault();
  if (!draggedData) return;
  if (draggedData.kind === "res") dropResource(draggedData.key);
  else if (draggedData.kind === "tool") dropTool(draggedData.idx);
  draggedData = null;
};

// ربط زر Tab لفتح وإغلاق خلفية السحب والإفلات
document.addEventListener("keydown", (e) => {
  if (isSleeping) return;
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  if (e.code === "Tab") {
    e.preventDefault();
    e.stopImmediatePropagation();
    const bg = document.getElementById("invBackdrop");
    if (bg.style.display === "block") {
      bg.style.display = "none";
      renderer.domElement.requestPointerLock();
    } else {
      document.exitPointerLock();
      renderTribalsInventory();
      bg.style.display = "block";
    }
  }
}, true);

// 4. محرك حركة مستقل ومضمون 100% يعمل بالعربية والفرنسية والإنجليزية
const activeMoveKeys = { forward: false, backward: false, left: false, right: false };

window.addEventListener("keydown", (e) => {
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  if (e.code === "KeyW" || e.code === "ArrowUp") activeMoveKeys.forward = true;
  if (e.code === "KeyS" || e.code === "ArrowDown") activeMoveKeys.backward = true;
  if (e.code === "KeyA" || e.code === "ArrowLeft") activeMoveKeys.left = true;
  if (e.code === "KeyD" || e.code === "ArrowRight") activeMoveKeys.right = true;
}, true);

window.addEventListener("keyup", (e) => {
  if (e.code === "KeyW" || e.code === "ArrowUp") activeMoveKeys.forward = false;
  if (e.code === "KeyS" || e.code === "ArrowDown") activeMoveKeys.backward = false;
  if (e.code === "KeyA" || e.code === "ArrowLeft") activeMoveKeys.left = false;
  if (e.code === "KeyD" || e.code === "ArrowRight") activeMoveKeys.right = false;
}, true);

setInterval(() => {
  if (isSleeping) return;
  const spd = 0.22;
  if (activeMoveKeys.forward) { camera.position.x -= Math.sin(yaw) * spd; camera.position.z -= Math.cos(yaw) * spd; }
  if (activeMoveKeys.backward) { camera.position.x += Math.sin(yaw) * spd; camera.position.z += Math.cos(yaw) * spd; }
  if (activeMoveKeys.left) { camera.position.x -= Math.cos(yaw) * spd; camera.position.z += Math.sin(yaw) * spd; }
  if (activeMoveKeys.right) { camera.position.x += Math.cos(yaw) * spd; camera.position.z -= Math.sin(yaw) * spd; }
}, 16);
// ---------- التحديث النهائي الكامل لملف game.js ----------
if (typeof rockMesh !== "undefined") {
  rockMesh.geometry.dispose();
  rockMesh.geometry = new THREE.SphereGeometry(0.14, 16, 12);
  rockMesh.scale.set(1.2, 0.85, 1.0);
  rockMesh.material = new THREE.MeshStandardMaterial({ color: 0x839192, roughness: 0.75 });
  rockMesh.position.set(0.36, -0.32, -0.62);
}

window.enterSleepState = function() {
  isSleeping = true;
  document.getElementById("wakeScreen").style.display = "flex";
  camera.position.set(0, getGroundHeightAt(0, 5) + 0.4, 5);
  pitch = 1.25;
  camera.rotation.set(pitch, yaw, 0.25, "YXZ");
  selectSlot(0);
};

window.wakeUpPlayer = function() {
  isSleeping = false;
  document.getElementById("wakeScreen").style.display = "none";
  pitch = 0;
  camera.position.y = getGroundHeightAt(camera.position.x, camera.position.z) + 1.8;
  camera.rotation.set(0, yaw, 0, "YXZ");
  renderer.domElement.requestPointerLock();
  say("🌅 استيقظت! تحرك الآن بـ WASD واضغط Tab للحقيبة.");
};

let draggedData = null;

renderTribalsInventory = function() {
  const invList = document.getElementById("invItemsList");
  const craftList = document.getElementById("craftItemsList");
  invList.innerHTML = "";
  craftList.innerHTML = "";

  [
    { key: "wood", name: "🪵 خشب", count: resources.wood },
    { key: "stone", name: "🪨 حجر", count: resources.stone },
    { key: "leaves", name: "🍃 أوراق", count: resources.leaves },
    { key: "fiber", name: "🧶 ألياف", count: resources.fiber }
  ].forEach(r => {
    if (r.count > 0) {
      invList.innerHTML += `<div class="drag-item" draggable="true" ondragstart="draggedData={kind:'res',key:'${r.key}'}"><span>${r.name}: <b>${r.count}</b></span><small>اسحب للخارج ↖</small></div>`;
    }
  });

  hotbarSlots.forEach((t, idx) => {
    if (t) {
      invList.innerHTML += `<div class="drag-item" draggable="true" ondragstart="draggedData={kind:'tool',idx:${idx}}"><span>${toolIcons[t]} ${toolNames[t]}</span><small>اسحب للخارج ↖</small></div>`;
    }
  });

  if (!invList.innerHTML) invList.innerHTML = "<p style='color:#888; text-align:center;'>حقيبتك فارغة</p>";

  [
    { id: "axe", title: "🪓 فأس خشبي", cost: "3 خشب + 2 حجر" },
    { id: "pickaxe", title: "⛏️ معول حجري", cost: "3 خشب + 3 حجر" },
    { id: "sword", title: "🗡️ سيف حاد", cost: "2 خشب + 4 حجر" },
    { id: "plan", title: "📜 مخطط البناء", cost: "5 خشب" }
  ].forEach(rec => {
    craftList.innerHTML += `<div class="craft-row"><div><b>${rec.title}</b><br><small style="color:#aaa;">${rec.cost}</small></div><button class="craft-btn" onclick="craftTribalsItem('${rec.id}')">اصنع</button></div>`;
  });
};

window.handleDropOutside = function(e) {
  e.preventDefault();
  if (!draggedData) return;
  if (draggedData.kind === "res") dropResource(draggedData.key);
  else if (draggedData.kind === "tool") dropTool(draggedData.idx);
  draggedData = null;
};

document.addEventListener("keydown", (e) => {
  if (isSleeping) return;
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  if (e.code === "Tab") {
    e.preventDefault();
    e.stopImmediatePropagation();
    const bg = document.getElementById("invBackdrop");
    if (bg.style.display === "block") {
      bg.style.display = "none";
      renderer.domElement.requestPointerLock();
    } else {
      document.exitPointerLock();
      renderTribalsInventory();
      bg.style.display = "block";
    }
  }
}, true);

const activeMoveKeys = { forward: false, backward: false, left: false, right: false };

window.addEventListener("keydown", (e) => {
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  if (e.code === "KeyW" || e.code === "ArrowUp") activeMoveKeys.forward = true;
  if (e.code === "KeyS" || e.code === "ArrowDown") activeMoveKeys.backward = true;
  if (e.code === "KeyA" || e.code === "ArrowLeft") activeMoveKeys.left = true;
  if (e.code === "KeyD" || e.code === "ArrowRight") activeMoveKeys.right = true;
}, true);

window.addEventListener("keyup", (e) => {
  if (e.code === "KeyW" || e.code === "ArrowUp") activeMoveKeys.forward = false;
  if (e.code === "KeyS" || e.code === "ArrowDown") activeMoveKeys.backward = false;
  if (e.code === "KeyA" || e.code === "ArrowLeft") activeMoveKeys.left = false;
  if (e.code === "KeyD" || e.code === "ArrowRight") activeMoveKeys.right = false;
}, true);

setInterval(() => {
  if (isSleeping) return;
  const spd = 0.22;
  if (activeMoveKeys.forward) { camera.position.x -= Math.sin(yaw) * spd; camera.position.z -= Math.cos(yaw) * spd; }
  if (activeMoveKeys.backward) { camera.position.x += Math.sin(yaw) * spd; camera.position.z += Math.cos(yaw) * spd; }
  if (activeMoveKeys.left) { camera.position.x -= Math.cos(yaw) * spd; camera.position.z += Math.sin(yaw) * spd; }
  if (activeMoveKeys.right) { camera.position.x += Math.cos(yaw) * spd; camera.position.z -= Math.sin(yaw) * spd; }
}, 16);
