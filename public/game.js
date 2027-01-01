const socket = typeof io === "function" ? io() : { emit: () => {}, on: () => {} };

const canvas = document.getElementById("gameCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
const DAY_SKY = new THREE.Color(0x38bdf8);
const NIGHT_SKY = new THREE.Color(0x030712);
scene.background = DAY_SKY.clone();
scene.fog = new THREE.FogExp2(0x38bdf8, 0.0028);

const camera = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  750
);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x1e293b, 1.35);
scene.add(hemiLight);

const sunMesh = new THREE.Mesh(
  new THREE.SphereGeometry(14, 20, 20),
  new THREE.MeshBasicMaterial({ color: 0xfde047 })
);
sunMesh.position.set(110, 140, -90);
scene.add(sunMesh);

const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
dirLight.position.copy(sunMesh.position);
scene.add(dirLight);

const seaMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(1800, 1800),
  new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.35 })
);
seaMesh.rotation.x = -Math.PI / 2;
seaMesh.position.y = 0;
scene.add(seaMesh);

const ISLANDS = [
  { id: "isl-center", name: "جزيرة البداية", x: 0, z: 0, radius: 56, height: 2.2, color: 0x2d6a4f, hillRadius: 18, hillHeight: 5.2 },
  { id: "isl-north", name: "الجزيرة الشمالية", x: 0, z: -155, radius: 48, height: 2.0, color: 0x2b6cb0, hillRadius: 15, hillHeight: 4.8 },
  { id: "isl-east", name: "الجزيرة الشرقية", x: 160, z: 10, radius: 50, height: 2.1, color: 0x2f855a, hillRadius: 16, hillHeight: 5.0 },
  { id: "isl-west", name: "الجزيرة الغربية", x: -165, z: 20, radius: 46, height: 2.0, color: 0x4a5568, hillRadius: 14, hillHeight: 4.6 },
  { id: "isl-south", name: "الجزيرة الجنوبية", x: -10, z: 165, radius: 52, height: 2.2, color: 0x38a169, hillRadius: 17, hillHeight: 5.4 }
];

for (const isl of ISLANDS) {
  const sandMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(isl.radius + 4, isl.radius + 6, 1.5, 36),
    new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.85 })
  );
  sandMesh.position.set(isl.x, -0.1, isl.z);
  scene.add(sandMesh);

  const landMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(isl.radius, isl.radius + 2.2, isl.height, 36),
    new THREE.MeshStandardMaterial({ color: isl.color, roughness: 0.8 })
  );
  landMesh.position.set(isl.x, isl.height / 2 - 0.2, isl.z);
  scene.add(landMesh);

  const hillMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(isl.hillRadius * 0.72, isl.hillRadius, isl.hillHeight, 24),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 })
  );
  hillMesh.position.set(isl.x, isl.height + isl.hillHeight / 2 - 0.4, isl.z);
  scene.add(hillMesh);
}

const handGroup = new THREE.Group();
const armMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.16, 0.16, 0.58),
  new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 })
);
armMesh.position.set(0.32, -0.28, -0.52);
armMesh.rotation.set(0.2, -0.2, 0);
handGroup.add(armMesh);

const starterStoneHeldMesh = new THREE.Mesh(
  new THREE.DodecahedronGeometry(0.17, 0),
  new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 })
);
starterStoneHeldMesh.position.set(0.32, -0.24, -0.82);
starterStoneHeldMesh.visible = false;
handGroup.add(starterStoneHeldMesh);

camera.add(handGroup);
scene.add(camera);

const ADMIN_ONLY_NAME = "nouhe1VS1000";

let isLoggedIn = false;
let playerName = "";
let isAdminPlayer = false;
let selfId = null;

function getMySelectedCharacter() {
  return window.__SELECTED_CHAR__ || {
    model: "character-medium.glb",
    skin: "human-masculine.png",
    modelLabel: "متوسط",
    skinLabel: "رجل"
  };
}

let playerHealth = 70;
const MAX_HEALTH = 100;
let playerFood = 100;
let playerWater = 100;

function updateHealthCircle() {
  const clamped = Math.max(0, Math.min(MAX_HEALTH, playerHealth));
  const arc = document.getElementById("healthCircleArc");
  const txt = document.getElementById("healthCircleText");
  const circumference = 2 * Math.PI * 28;
  if (arc) {
    arc.style.strokeDashoffset = String(circumference * (1 - clamped / MAX_HEALTH));
    arc.style.stroke = clamped > 45 ? "#4ade80" : clamped > 20 ? "#facc15" : "#f87171";
  }
  if (txt) {
    txt.textContent = String(Math.round(clamped));
    txt.style.color = clamped > 45 ? "#4ade80" : clamped > 20 ? "#facc15" : "#f87171";
  }
}

function updateVitalsBars() {
  const fVal = document.getElementById("foodVal");
  const wVal = document.getElementById("waterVal");
  const fBar = document.getElementById("foodBar");
  const wBar = document.getElementById("waterBar");
  if (fVal) fVal.textContent = String(Math.round(playerFood));
  if (wVal) wVal.textContent = String(Math.round(playerWater));
  if (fBar) fBar.style.width = `${Math.max(0, Math.min(100, playerFood))}%`;
  if (wBar) wBar.style.width = `${Math.max(0, Math.min(100, playerWater))}%`;
}

updateHealthCircle();
updateVitalsBars();

const GLTFLoaderCtor =
  typeof THREE.GLTFLoader === "function"
    ? THREE.GLTFLoader
    : typeof window.GLTFLoader === "function"
      ? window.GLTFLoader
      : null;
const gltfLoader = GLTFLoaderCtor ? new GLTFLoaderCtor() : null;
const texLoader = new THREE.TextureLoader();
const gltfCache = new Map();
const textureCache = new Map();
let warnedMissingAsset = false;

function notifyAssetIssue(msg) {
  console.warn(msg);
  if (!warnedMissingAsset) {
    warnedMissingAsset = true;
    showToast(msg);
  }
}

function loadSkinTexture(skinFile, onDone) {
  if (!skinFile) return onDone(null);
  if (textureCache.has(skinFile)) {
    return onDone(textureCache.get(skinFile));
  }
  const url = `/skins/${skinFile}`;
  texLoader.load(
    url,
    (tex) => {
      tex.flipY = false;
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(skinFile, tex);
      onDone(tex);
    },
    undefined,
    () => {
      notifyAssetIssue(`تعذر تحميل السكن ${url} — تأكد من رفعه داخل public/skins`);
      onDone(null);
    }
  );
}

function loadModelTemplate(modelFile, onDone) {
  if (!gltfLoader || !modelFile) {
    if (!gltfLoader) notifyAssetIssue("GLTFLoader غير محمّل في الصفحة — تحقق من تضمينه في index.html");
    return onDone(null);
  }
  if (gltfCache.has(modelFile)) {
    return onDone(gltfCache.get(modelFile));
  }
  const url = `/models/${modelFile}`;
  gltfLoader.load(
    url,
    (gltf) => {
      gltfCache.set(modelFile, gltf.scene);
      onDone(gltf.scene);
    },
    undefined,
    () => {
      notifyAssetIssue(`تعذر تحميل المجسم ${url} — تأكد من رفعه داخل public/models`);
      onDone(null);
    }
  );
}

function applyCharacterVisuals(entry, modelFile, skinFile) {
  if (!entry || !entry.group) return;

  for (let i = entry.group.children.length - 1; i >= 0; i--) {
    const child = entry.group.children[i];
    if (child !== entry.fallback) entry.group.remove(child);
  }

  loadModelTemplate(modelFile, (templateScene) => {
    if (!templateScene) {
      entry.fallback.visible = true;
      return;
    }

    const modelClone = templateScene.clone(true);
    modelClone.scale.set(1.35, 1.35, 1.35);
    modelClone.position.set(0, 0, 0);

    loadSkinTexture(skinFile, (skinTex) => {
      modelClone.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          if (skinTex) {
            child.material = new THREE.MeshStandardMaterial({
              map: skinTex,
              roughness: 0.75,
              metalness: 0.05
            });
            child.material.needsUpdate = true;
          }
        }
      });

      entry.fallback.visible = false;
      entry.group.add(modelClone);
    });
  });
}

const remotePlayers = new Map();

function upsertRemotePlayer(pData) {
  if (!pData || !pData.id || pData.id === selfId) return;

  const charModel = pData.character?.model || "character-medium.glb";
  const charSkin = pData.character?.skin || "human-masculine.png";

  let entry = remotePlayers.get(pData.id);
  if (!entry) {
    const grp = new THREE.Group();

    const fallback = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.35, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 })
    );
    body.position.y = 1.45;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.65, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 })
    );
    head.position.y = 2.5;
    const legGeo = new THREE.BoxGeometry(0.32, 0.95, 0.36);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.75 });
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.22, 0.48, 0);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.22, 0.48, 0);
    fallback.add(body, head, leftLeg, rightLeg);
    grp.add(fallback);

    scene.add(grp);

    entry = {
      group: grp,
      fallback,
      leftLeg,
      rightLeg,
      hp: pData.hp ?? 70,
      name: pData.name || "لاعب",
      charModel,
      charSkin,
      lastX: null,
      lastZ: null,
      walkPhase: 0
    };
    remotePlayers.set(pData.id, entry);
    applyCharacterVisuals(entry, charModel, charSkin);
  } else if (
    pData.character &&
    (pData.character.model !== entry.charModel || pData.character.skin !== entry.charSkin)
  ) {
    entry.charModel = charModel;
    entry.charSkin = charSkin;
    applyCharacterVisuals(entry, entry.charModel, entry.charSkin);
  }

  const wx = ((pData.x ?? 900) - 900) / 10;
  const wz = ((pData.y ?? 650) - 650) / 10;

  if (entry.lastX !== null && entry.lastZ !== null) {
    const movedDist = Math.hypot(wx - entry.lastX, wz - entry.lastZ);
    if (movedDist > 0.01) {
      entry.walkPhase += movedDist * 1.4;
      entry.leftLeg.rotation.x = Math.sin(entry.walkPhase) * 0.75;
      entry.rightLeg.rotation.x = -Math.sin(entry.walkPhase) * 0.75;
      entry.group.rotation.y = Math.atan2(wx - entry.lastX, wz - entry.lastZ);
    } else {
      entry.leftLeg.rotation.x = 0;
      entry.rightLeg.rotation.x = 0;
    }
  }

  entry.lastX = wx;
  entry.lastZ = wz;
  entry.group.position.set(wx, 0.2, wz);
  entry.hp = pData.hp ?? entry.hp;
  entry.name = pData.name || entry.name;
}

function removeRemotePlayer(id) {
  const entry = remotePlayers.get(id);
  if (entry) {
    scene.remove(entry.group);
    remotePlayers.delete(id);
  }
}

let localPlayerGroup = null;
let localPlayerFallback = null;
let localPlayerEntry = null;
let thirdPersonView = false;

function ensureLocalPlayerVisual() {
  if (localPlayerGroup) return;
  localPlayerGroup = new THREE.Group();

  localPlayerFallback = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 1.8, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.7 })
  );
  localPlayerFallback.position.y = 0.9;
  localPlayerGroup.add(localPlayerFallback);

  scene.add(localPlayerGroup);
  localPlayerEntry = {
    group: localPlayerGroup,
    fallback: localPlayerFallback,
    charModel: null,
    charSkin: null
  };

  const chosen = getMySelectedCharacter();
  localPlayerEntry.charModel = chosen.model;
  localPlayerEntry.charSkin = chosen.skin;
  applyCharacterVisuals(localPlayerEntry, chosen.model, chosen.skin);
}

function syncLocalPlayerVisual(groundY = 0.2) {
  if (!isLoggedIn) return;
  ensureLocalPlayerVisual();

  const chosen = getMySelectedCharacter();
  if (
    localPlayerEntry.charModel !== chosen.model ||
    localPlayerEntry.charSkin !== chosen.skin
  ) {
    localPlayerEntry.charModel = chosen.model;
    localPlayerEntry.charSkin = chosen.skin;
    applyCharacterVisuals(localPlayerEntry, chosen.model, chosen.skin);
  }

  localPlayerGroup.position.set(playerPos.x, groundY, playerPos.z);
  localPlayerGroup.rotation.y = yaw + Math.PI;
  localPlayerGroup.visible = thirdPersonView;
}

let worldResources = [];
const resourceMeshes = new Map();
const structureMeshes = [];
const droppedItemMeshes = [];

function buildInitialResources() {
  const list = [];
  let counter = 0;
  for (const isl of ISLANDS) {
    const pattern = [
      ...Array(8).fill("tree"),
      ...Array(8).fill("leaf"),
      ...Array(6).fill("wood"),
      ...Array(4).fill("stone")
    ];
    pattern.forEach((type, idx) => {
      counter += 1;
      const angle = (idx / pattern.length) * Math.PI * 2 + counter * 0.37;
      const dist = 8 + ((idx * 7 + counter * 3) % (isl.radius - 11));
      const wx = isl.x + Math.cos(angle) * dist;
      const wz = isl.z + Math.sin(angle) * dist;
      list.push({ id: `res-${counter}`, type, hp: 100, maxHp: 100, active: true, meshX: wx, meshZ: wz, islHeight: isl.height });
    });
  }
  return list;
}

function syncResourceMeshes() {
  resourceMeshes.forEach((mesh) => scene.remove(mesh));
  resourceMeshes.clear();
  for (const res of worldResources) {
    const group = new THREE.Group();
    if (res.type === "tree") {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 3.4, 8), new THREE.MeshStandardMaterial({ color: 0x78350f }));
      trunk.position.y = 1.7;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.4, 8), new THREE.MeshStandardMaterial({ color: 0x15803d }));
      crown.position.y = 4.8;
      group.add(trunk, crown);
    } else if (res.type === "stone") {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 }));
      rock.position.y = 1.1;
      group.add(rock);
    } else if (res.type === "leaf") {
      const bush = new THREE.Mesh(new THREE.SphereGeometry(1.35, 10, 10), new THREE.MeshStandardMaterial({ color: 0x84cc16 }));
      bush.position.y = 1.0;
      group.add(bush);
    } else {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.7, 8), new THREE.MeshStandardMaterial({ color: 0xb45309 }));
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.7;
      group.add(log);
    }
    group.position.set(res.meshX, res.islHeight - 0.2, res.meshZ);
    group.visible = Boolean(res.active);
    group.userData.resourceId = res.id;
    scene.add(group);
    resourceMeshes.set(res.id, group);
  }
}

worldResources = buildInitialResources();
syncResourceMeshes();

function respawnAllResources100s() {
  worldResources = buildInitialResources();
  syncResourceMeshes();
  showToast("ريسبون الموارد: عادت الأشجار والورق والخشب والحجر!");
}
setInterval(respawnAllResources100s, 100000);

const HOTBAR_SIZE = 5;
const BAG_SIZE = 15;
let hotbarSlots = [{ type: "starter_stone", count: 1 }, null, null, null, null];
let activeHotbarIndex = 0;
let bag15Slots = Array.from({ length: BAG_SIZE }, () => null);
let selectedBagIndex = 0;
let tabDrawerOpen = false;

const GRID_SIZE = 4.5;
const FLOOR_THICKNESS = 0.4;
const WALL_HEIGHT = 4.4;
const CEILING_OFFSET = FLOOR_THICKNESS / 2 + WALL_HEIGHT + FLOOR_THICKNESS / 2;

const BUILD_ORDER = ["floor", "ceiling", "doorframe", "door", "wall"];
let selectedBuildPiece = "floor";
let buildCircleOpen = false;
let isHoldingLeftBuild = false;
let buildHoldElapsed = 0;
const BUILD_HOLD_DURATION = 1.0;
let buildPreviewGroup = null;

const playerPos = { x: 0, y: 2.1, z: 0 };
let velY = 0;
let isGrounded = true;
let yaw = 0;
let pitch = -0.05;
let isPointerLocked = false;
const MOUSE_SENSITIVITY = 0.0024;
let handSwingTimer = 0;
let hitCooldownTimer = 0;

const DAY_SECONDS = 300;
const NIGHT_SECONDS = 30;
const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
let cycleElapsed = 40;
const keys = {};

function showToast(msg) {
  const el = document.getElementById("toastMsg");
  if (!el) return;
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.style.display = "none"; }, 2400);
}

function getItemMeta(type) {
  const map = {
    starter_stone: { icon: "🪨", label: "حجر ضرب" },
    wood: { icon: "🪵", label: "خشب" },
    leaf: { icon: "🍃", label: "ورق" },
    stone: { icon: "⛰️", label: "حجر" },
    rope: { icon: "🧵", label: "حبل" },
    axe: { icon: "🪓", label: "فأس" },
    pickaxe: { icon: "⛏️", label: "معول" },
    blueprint: { icon: "📐", label: "مخطط" },
    wall: { icon: "🧱", label: "جدار" },
    floor: { icon: "🟫", label: "أرضية" },
    ceiling: { icon: "⬜", label: "سقف" },
    doorframe: { icon: "🚪", label: "فتحة باب" },
    door: { icon: "🚪", label: "باب" }
  };
  return map[type] || { icon: "📦", label: type };
}
function getItemLabel(type) { return getItemMeta(type).label; }
function getTotalItemCount(type) {
  let total = 0;
  for (const s of hotbarSlots) if (s && s.type === type) total += s.count;
  for (const s of bag15Slots) if (s && s.type === type) total += s.count;
  return total;
}
function isStackable(type) { return !["axe", "pickaxe", "blueprint", "starter_stone"].includes(type); }

function addItemToInventory(type, amount = 1) {
  let rem = Number(amount) || 0;
  if (rem <= 0) return true;
  if (isStackable(type)) {
    for (let i = 0; i < BAG_SIZE && rem > 0; i++) {
      if (bag15Slots[i] && bag15Slots[i].type === type) { bag15Slots[i].count += rem; rem = 0; }
    }
    for (let i = 0; i < HOTBAR_SIZE && rem > 0; i++) {
      if (hotbarSlots[i] && hotbarSlots[i].type === type) { hotbarSlots[i].count += rem; rem = 0; }
    }
  }
  for (let i = 0; i < BAG_SIZE && rem > 0; i++) {
    if (!bag15Slots[i]) { bag15Slots[i] = { type, count: isStackable(type) ? rem : 1 }; rem = isStackable(type) ? 0 : rem - 1; }
  }
  for (let i = 0; i < HOTBAR_SIZE && rem > 0; i++) {
    if (!hotbarSlots[i]) { hotbarSlots[i] = { type, count: isStackable(type) ? rem : 1 }; rem = isStackable(type) ? 0 : rem - 1; }
  }
  renderAllSlots();
  return rem === 0;
}

function consumeItem(type, amount = 1) {
  if (getTotalItemCount(type) < amount) return false;
  let need = amount;
  for (let i = 0; i < BAG_SIZE && need > 0; i++) {
    if (bag15Slots[i] && bag15Slots[i].type === type) {
      const take = Math.min(bag15Slots[i].count, need);
      bag15Slots[i].count -= take; need -= take;
      if (bag15Slots[i].count <= 0) bag15Slots[i] = null;
    }
  }
  for (let i = 0; i < HOTBAR_SIZE && need > 0; i++) {
    if (hotbarSlots[i] && hotbarSlots[i].type === type) {
      const take = Math.min(hotbarSlots[i].count, need);
      hotbarSlots[i].count -= take; need -= take;
      if (hotbarSlots[i].count <= 0) hotbarSlots[i] = null;
    }
  }
  renderAllSlots();
  return true;
}

function transferBagToHotbar(bagIdx, hotIdx = activeHotbarIndex) {
  const item = bag15Slots[bagIdx];
  if (!item) { showToast("اختر خانة فيها غرض من الحقيبة أولاً"); return; }
  const prevHot = hotbarSlots[hotIdx];
  hotbarSlots[hotIdx] = item;
  bag15Slots[bagIdx] = prevHot || null;
  activeHotbarIndex = hotIdx;
  renderAllSlots();
  showToast(`تم نقل ${getItemLabel(item.type)} إلى الخانة ${hotIdx + 1}`);
}

function spawnDroppedWorldItem(type, count) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
  mesh.position.set(playerPos.x + fx * 3.0, playerPos.y - 0.4, playerPos.z + fz * 3.0);
  scene.add(mesh);
  droppedItemMeshes.push({ mesh, type, count });
  showToast(`تم رمي ${getItemLabel(type)} (${count})`);
}

function dropFromBagSlot(index) {
  const item = bag15Slots[index];
  if (!item) return;
  const { type, count } = item;
  bag15Slots[index] = null;
  renderAllSlots();
  spawnDroppedWorldItem(type, count);
}

function moveBagSlot(fromIdx, toIdx) {
  if (fromIdx === toIdx) return;
  const a = bag15Slots[fromIdx], b = bag15Slots[toIdx];
  if (!a) return;
  if (!b) { bag15Slots[toIdx] = a; bag15Slots[fromIdx] = null; }
  else if (isStackable(a.type) && b.type === a.type) { b.count += a.count; bag15Slots[fromIdx] = null; }
  else { bag15Slots[fromIdx] = b; bag15Slots[toIdx] = a; }
  selectedBagIndex = toIdx;
  renderAllSlots();
}

function hasBlueprintEquipped() {
  const hot = hotbarSlots[activeHotbarIndex];
  return Boolean(hot && hot.type === "blueprint");
}

function requestLockNoCursor() {
  if (!isLoggedIn || tabDrawerOpen || !canvas || !canvas.requestPointerLock) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (_) {}
}

function setTabDrawerState(open) {
  tabDrawerOpen = Boolean(open);
  const bagDrawer = document.getElementById("leftBagDrawer");
  const craftDrawer = document.getElementById("rightCraftDrawer");
  if (bagDrawer) bagDrawer.style.display = tabDrawerOpen ? "block" : "none";
  if (craftDrawer) craftDrawer.style.display = tabDrawerOpen ? "block" : "none";
  document.body.classList.toggle("tab-open", tabDrawerOpen);
  if (tabDrawerOpen) {
    if (document.pointerLockElement === canvas && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
  } else {
    requestLockNoCursor();
  }
}

function setBuildCircleState(open) {
  buildCircleOpen = open && hasBlueprintEquipped();
  const cm = document.getElementById("buildCircleMenu");
  if (cm) cm.style.display = buildCircleOpen ? "block" : "none";
  requestLockNoCursor();
}

function selectBuildPieceInCircle(piece) {
  selectedBuildPiece = piece;
  document.querySelectorAll(".circle-piece-btn").forEach((b) => {
    b.classList.toggle("chosen", b.getAttribute("data-piece") === piece);
  });
  rebuildBuildPreviewGroup();
  showToast(`تم اختيار: ${getItemLabel(piece)} — اضغط أيسر 1ث للبناء`);
}

function renderAllSlots() {
  const hotbarEl = document.getElementById("hotbar");
  if (hotbarEl) {
    hotbarEl.innerHTML = "";
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const slot = hotbarSlots[i];
      const meta = slot ? getItemMeta(slot.type) : { icon: "✋", label: "يد" };
      const div = document.createElement("div");
      div.className = "hot-slot" + (i === activeHotbarIndex ? " active" : "");
      div.innerHTML = `<span class="slot-key">${i + 1}</span><span class="slot-icon">${meta.icon}</span><span class="slot-title">${meta.label}</span><span class="slot-sub">${slot ? "x" + slot.count : ""}</span>`;
      div.addEventListener("click", () => { activeHotbarIndex = i; renderAllSlots(); });
      hotbarEl.appendChild(div);
    }
  }
  const bagEl = document.getElementById("bagGrid15");
  if (bagEl) {
    bagEl.innerHTML = "";
    for (let i = 0; i < BAG_SIZE; i++) {
      const slot = bag15Slots[i];
      const meta = slot ? getItemMeta(slot.type) : { icon: "·", label: "—" };
      const cell = document.createElement("div");
      cell.className = "bag15-cell" + (i === selectedBagIndex ? " selected" : "");
      cell.innerHTML = `<span style="font-size:15px;">${meta.icon}</span><span style="font-size:10px;font-weight:bold;">${meta.label}</span><span style="font-size:10px;color:#4ade80;">${slot ? "x" + slot.count : ""}</span>`;
      cell.addEventListener("click", () => {
        if (selectedBagIndex !== i && bag15Slots[selectedBagIndex]) moveBagSlot(selectedBagIndex, i);
        else { selectedBagIndex = i; renderAllSlots(); }
      });
      bagEl.appendChild(cell);
    }
  }
  const currentHot = hotbarSlots[activeHotbarIndex];
  handGroup.visible = !thirdPersonView && (!currentHot || currentHot.type === "starter_stone");
  starterStoneHeldMesh.visible = Boolean(currentHot && currentHot.type === "starter_stone");
  if (!hasBlueprintEquipped()) setBuildCircleState(false);
  rebuildBuildPreviewGroup();
  const quickEl = document.getElementById("quickCountsText");
  if (quickEl) quickEl.textContent = `خشب: ${getTotalItemCount("wood")} | ورق: ${getTotalItemCount("leaf")} | حجر: ${getTotalItemCount("stone")} | حبال: ${getTotalItemCount("rope")}`;
}

document.getElementById("moveToHotbarBtn")?.addEventListener("click", () => transferBagToHotbar(selectedBagIndex, activeHotbarIndex));
document.getElementById("dropZone")?.addEventListener("click", () => { if (bag15Slots[selectedBagIndex]) dropFromBagSlot(selectedBagIndex); });

function formatChatSender(name, adminFlag) {
  return adminFlag ? `👑 <span class="rainbow-name">${name}</span>` : `<span>${name}</span>`;
}

function syncOwnCharacterToServer() {
  const chosenChar = getMySelectedCharacter();
  try {
    socket.emit("player:character", { model: chosenChar.model, skin: chosenChar.skin });
    socket.emit("player:move", {
      x: playerPos.x * 10 + 900,
      y: playerPos.z * 10 + 650,
      hp: playerHealth,
      character: { model: chosenChar.model, skin: chosenChar.skin }
    });
  } catch (_) {}
}

function initActiveSessionState() {
  const nameInput = document.getElementById("loginName");
  const errEl = document.getElementById("loginError");
  const overlay = document.getElementById("loginOverlay");
  const hud = document.getElementById("hudRoot");

  if (overlay) overlay.style.setProperty("display", "none", "important");
  if (hud) hud.style.setProperty("display", "block", "important");
  document.body.classList.add("in-game");

  playerName = (nameInput?.value || "").trim() || "لاعب";
  isAdminPlayer = playerName === ADMIN_ONLY_NAME;
  isLoggedIn = true;
  if (errEl) errEl.textContent = "";

  const chosenChar = getMySelectedCharacter();

  try {
    setTabDrawerState(false);
    playerHealth = 70;
    playerFood = 100;
    playerWater = 100;
    updateHealthCircle();
    updateVitalsBars();
    playerPos.x = 0; playerPos.y = 2.1; playerPos.z = 0;
    velY = 0; isGrounded = true; yaw = 0; pitch = -0.05; cycleElapsed = 40;
    renderAllSlots();
    syncLocalPlayerVisual(getGroundLevelAt(0, 0) - 0.2);
  } catch (err) {
    console.error("خطأ أثناء تهيئة الجلسة:", err);
  }

  try {
    socket.emit("player:rename", isAdminPlayer ? "مخفي" : playerName);
    syncOwnCharacterToServer();
  } catch (_) {}

  requestLockNoCursor();
  try {
    showToast(
      isAdminPlayer
        ? `وضع الأدمن نشط — الشخصية: ${chosenChar.modelLabel} (${chosenChar.skinLabel})`
        : `أهلاً ${playerName}! شخصيتك: ${chosenChar.modelLabel} (${chosenChar.skinLabel})`
    );
  } catch (_) {}
}

window.__ON_GAME_START__ = initActiveSessionState;
window.startGameSession = function startGameSession() {
  if (typeof window.__FORCE_ENTER_GAME__ === "function") window.__FORCE_ENTER_GAME__();
  initActiveSessionState();
};
if (window.__GAME_STARTED__) initActiveSessionState();

const raycaster = new THREE.Raycaster();
function tryPickupLeafWithF() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const activeMeshes = [];
  resourceMeshes.forEach((mesh) => { if (mesh.visible) activeMeshes.push(mesh); });
  const hits = raycaster.intersectObjects(activeMeshes, true);
  if (hits.length > 0) {
    let obj = hits[0].object;
    while (obj && !obj.userData?.resourceId) obj = obj.parent;
    if (obj?.userData?.resourceId) {
      const resObj = worldResources.find((r) => r.id === obj.userData.resourceId);
      if (resObj && resObj.active && resObj.type === "leaf" && Math.hypot(resObj.meshX - playerPos.x, resObj.meshZ - playerPos.z) <= 16) {
        addItemToInventory("leaf", 2); resObj.active = false; obj.visible = false;
        socket.emit("resource:gather", resObj.id);
        showToast("تم التقاط ورق (+2) بزر F!");
        return;
      }
    }
  }
  for (const resObj of worldResources) {
    if (resObj.active && resObj.type === "leaf" && Math.hypot(resObj.meshX - playerPos.x, resObj.meshZ - playerPos.z) <= 5.5) {
      const mesh = resourceMeshes.get(resObj.id);
      addItemToInventory("leaf", 2); resObj.active = false;
      if (mesh) mesh.visible = false;
      socket.emit("resource:gather", resObj.id);
      showToast("تم التقاط ورق (+2) بزر F!");
      return;
    }
  }
}

window.addEventListener("wheel", (e) => {
  if (!isLoggedIn || tabDrawerOpen) return;
  const dir = e.deltaY > 0 ? 1 : -1;
  if (buildCircleOpen && hasBlueprintEquipped()) {
    const curIdx = BUILD_ORDER.indexOf(selectedBuildPiece);
    selectBuildPieceInCircle(BUILD_ORDER[(curIdx + dir + BUILD_ORDER.length) % BUILD_ORDER.length]);
  } else {
    activeHotbarIndex = (activeHotbarIndex + dir + HOTBAR_SIZE) % HOTBAR_SIZE;
    renderAllSlots();
  }
}, { passive: true });

window.addEventListener("keydown", (e) => {
  if (!isLoggedIn) return;
  const chatInput = document.getElementById("chatInput");
  if (document.activeElement === chatInput) {
    if (e.key === "Escape") { chatInput.blur(); requestLockNoCursor(); }
    return;
  }
  if (document.activeElement && ["INPUT", "SELECT"].includes(document.activeElement.tagName)) return;
  if (e.key === "Enter") {
    e.preventDefault();
    if (document.pointerLockElement === canvas && document.exitPointerLock) { try { document.exitPointerLock(); } catch (_) {} }
    chatInput?.focus();
    return;
  }
  if (e.key === "Tab") { e.preventDefault(); setTabDrawerState(!tabDrawerOpen); return; }
  if (e.code === "Space" && isGrounded) { e.preventDefault(); velY = 9.5; isGrounded = false; return; }
  const lower = e.key.toLowerCase();
  if (lower === "v" || lower === "ر") {
    e.preventDefault();
    thirdPersonView = !thirdPersonView;
    renderAllSlots();
    showToast(thirdPersonView ? "منظور ثالث: رؤية شخصيتك" : "منظور أول");
    return;
  }
  if (lower === "f" || lower === "ف") { e.preventDefault(); tryPickupLeafWithF(); return; }
  if (/^[1-5]$/.test(e.key)) {
    const idx = Number(e.key) - 1;
    if (buildCircleOpen && hasBlueprintEquipped()) {
      const piece = BUILD_ORDER[idx];
      if (piece) { selectBuildPieceInCircle(piece); setBuildCircleState(false); }
    } else { activeHotbarIndex = idx; renderAllSlots(); }
    return;
  }
  keys[lower] = true;
});

window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
document.addEventListener("pointerlockchange", () => { isPointerLocked = document.pointerLockElement === canvas; });

window.addEventListener("mousemove", (e) => {
  if (!isLoggedIn || tabDrawerOpen) return;
  if (isPointerLocked) {
    yaw -= e.movementX * MOUSE_SENSITIVITY;
    pitch -= e.movementY * MOUSE_SENSITIVITY;
    pitch = Math.max(-1.25, Math.min(1.25, pitch));
  }
  if (buildCircleOpen && hasBlueprintEquipped()) {
    const dx = e.clientX - window.innerWidth / 2;
    const dy = e.clientY - window.innerHeight / 2;
    if (Math.hypot(dx, dy) > 28) {
      const angle = Math.atan2(dy, dx);
      if (angle < -1.1 || angle > 2.4) selectBuildPieceInCircle("floor");
      else if (angle >= -1.1 && angle < -0.1) selectBuildPieceInCircle("wall");
      else if (angle >= -0.1 && angle < 0.9) selectBuildPieceInCircle("ceiling");
      else if (angle >= 0.9 && angle < 2.0) selectBuildPieceInCircle("doorframe");
      else selectBuildPieceInCircle("door");
    }
  }
});

function randomYield2to4() { return 2 + Math.floor(Math.random() * 3); }

function hitResource(resourceItem, meshGroup) {
  const equipped = hotbarSlots[activeHotbarIndex];
  const toolType = equipped ? equipped.type : "hand";
  const rType = resourceItem.type;
  hitCooldownTimer = { hand: 0.6, starter_stone: 0.65, axe: 0.55, pickaxe: 0.55 }[toolType] ?? 0.6;
  handSwingTimer = 0.34;

  if (toolType === "hand") {
    if (rType === "leaf") {
      const qty = randomYield2to4();
      addItemToInventory("leaf", qty);
      resourceItem.hp = Math.max(0, resourceItem.hp - 25);
      showToast(`اليد جمعت +${qty} ورق (دم: ${resourceItem.hp}/100)`);
    } else { showToast("اليد تجمع ورق فقط"); return; }
  } else if (toolType === "starter_stone") {
    resourceItem.hp = Math.max(0, resourceItem.hp - 2);
    if (rType === "stone") { addItemToInventory("stone", 1); showToast(`حجر ضرب (-2 دم -> ${resourceItem.hp}/100) | +1 حجر`); }
    else if (rType === "tree" || rType === "wood") { addItemToInventory("wood", 1); showToast(`حجر ضرب (-2 دم -> ${resourceItem.hp}/100) | +1 خشب`); }
    else if (rType === "leaf") { addItemToInventory("leaf", 1); showToast(`حجر ضرب (-2 دم -> ${resourceItem.hp}/100) | +1 ورق`); }
  } else if (toolType === "axe") {
    if (rType === "tree" || rType === "wood") {
      resourceItem.hp = Math.max(0, resourceItem.hp - 5);
      const qty = randomYield2to4();
      addItemToInventory("wood", qty);
      showToast(`فأس (-5 دم -> ${resourceItem.hp}/100) | +${qty} خشب`);
    } else { showToast("الفأس يجمع خشب فقط"); return; }
  } else if (toolType === "pickaxe") {
    if (rType === "stone") {
      resourceItem.hp = Math.max(0, resourceItem.hp - 5);
      const qty = randomYield2to4();
      addItemToInventory("stone", qty);
      showToast(`معول (-5 دم -> ${resourceItem.hp}/100) | +${qty} حجر`);
    } else { showToast("المعول يجمع حجر فقط"); return; }
  }

  if (resourceItem.hp <= 0) {
    resourceItem.active = false;
    if (meshGroup) meshGroup.visible = false;
    socket.emit("resource:gather", resourceItem.id);
    showToast("تم تدمير المورد!");
  }
}

function tryHitRemotePlayer() {
  const equipped = hotbarSlots[activeHotbarIndex];
  const toolType = equipped ? equipped.type : "hand";
  let dmg = toolType === "starter_stone" ? 3 : (toolType === "axe" || toolType === "pickaxe") ? 5 : 0;
  if (dmg <= 0) return false;
  const targetMeshes = [];
  remotePlayers.forEach((entry, id) => { entry.group.userData.targetPlayerId = id; targetMeshes.push(entry.group); });
  const hits = raycaster.intersectObjects(targetMeshes, true);
  if (hits.length > 0) {
    let obj = hits[0].object;
    while (obj && !obj.userData?.targetPlayerId) obj = obj.parent;
    const targetId = obj?.userData?.targetPlayerId;
    if (targetId) {
      hitCooldownTimer = 0.65; handSwingTimer = 0.34;
      socket.emit("player:attack", { targetId, damage: dmg });
      showToast(`ضربت ${remotePlayers.get(targetId)?.name || "لاعب"} (-${dmg} صحة)`);
      return true;
    }
  }
  return false;
}

socket.on("player:damaged", (payload) => {
  if (!payload) return;
  if (payload.targetId === selfId) {
    playerHealth = Math.max(0, (payload.hp ?? playerHealth - (payload.damage || 3)));
    updateHealthCircle();
    if (playerHealth <= 0) {
      playerHealth = 70; playerPos.x = 0; playerPos.y = 2.5; playerPos.z = 0;
      updateHealthCircle();
      showToast("تم قتلك! عدت للحياة بصحة 70");
    } else showToast(`تلقيت ضرراً! الصحة: ${Math.round(playerHealth)}`);
  } else {
    const entry = remotePlayers.get(payload.targetId);
    if (entry) {
      entry.hp = Math.max(0, payload.hp ?? entry.hp - (payload.damage || 3));
      if (entry.hp <= 0) { removeRemotePlayer(payload.targetId); showToast("تم القضاء على اللاعب!"); }
    }
  }
});

function createPieceMeshGroup(kind, isGhost = false) {
  const grp = new THREE.Group();
  const baseColor = isGhost ? 0x22d3ee : kind === "wall" ? 0x92400e : kind === "floor" ? 0xa16207 : kind === "ceiling" ? 0x78350f : kind === "doorframe" ? 0xd97706 : 0x4ade80;
  const mat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.75, transparent: isGhost, opacity: isGhost ? 0.55 : 1.0, emissive: isGhost ? 0x0284c7 : 0x000000, emissiveIntensity: isGhost ? 0.45 : 0 });
  if (kind === "doorframe") {
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.1, WALL_HEIGHT, 0.55), mat); l.position.set(-1.7, 0, 0);
    const r = new THREE.Mesh(new THREE.BoxGeometry(1.1, WALL_HEIGHT, 0.55), mat); r.position.set(1.7, 0, 0);
    const t = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.8, 0.55), mat); t.position.set(0, WALL_HEIGHT / 2 - 0.4, 0);
    grp.add(l, r, t);
  } else if (kind === "door") {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.25, WALL_HEIGHT - 0.85, 0.25), mat); leaf.position.set(0, -0.4, 0); grp.add(leaf);
  } else if (kind === "wall") {
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(GRID_SIZE, WALL_HEIGHT, 0.55), mat));
  } else {
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(GRID_SIZE, FLOOR_THICKNESS, GRID_SIZE), mat));
  }
  return grp;
}

function rebuildBuildPreviewGroup() {
  if (buildPreviewGroup) { scene.remove(buildPreviewGroup); buildPreviewGroup = null; }
  if (!isLoggedIn || !hasBlueprintEquipped()) return;
  buildPreviewGroup = createPieceMeshGroup(selectedBuildPiece, true);
  scene.add(buildPreviewGroup);
}

function getGroundLevelAt(wx, wz) {
  const isl = ISLANDS.find((item) => Math.hypot(wx - item.x, wz - item.z) <= item.radius + 1.5);
  return isl ? isl.height : 0.2;
}
function findNearbyDoorframe(x, z) {
  return structureMeshes.find((st) => st.kind === "doorframe" && Math.hypot(st.x - x, st.z - z) <= 3.2);
}

function computeSnappedBuildPosition() {
  const snappedYaw = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
  const rawX = playerPos.x - Math.sin(snappedYaw) * GRID_SIZE;
  const rawZ = playerPos.z - Math.cos(snappedYaw) * GRID_SIZE;
  const sx = Math.round(rawX / GRID_SIZE) * GRID_SIZE;
  const sz = Math.round(rawZ / GRID_SIZE) * GRID_SIZE;
  if (selectedBuildPiece === "door") {
    const frame = findNearbyDoorframe(sx, sz);
    if (frame) return { x: frame.x, y: frame.y, z: frame.z, rotY: frame.rotY };
  }
  const surfaceY = getGroundLevelAt(sx, sz);
  const floorCenterY = surfaceY + FLOOR_THICKNESS / 2;
  const wallCenterY = surfaceY + FLOOR_THICKNESS / 2 + WALL_HEIGHT / 2;
  const firstCeilingCenterY = surfaceY + FLOOR_THICKNESS / 2 + CEILING_OFFSET;
  let highestCeilingY = null;
  for (const st of structureMeshes) {
    if (st.kind === "ceiling" && Math.hypot(sx - st.x, sz - st.z) < 1.2) {
      if (highestCeilingY === null || st.y > highestCeilingY) highestCeilingY = st.y;
    }
  }
  const sy = selectedBuildPiece === "floor" ? floorCenterY : selectedBuildPiece === "ceiling" ? (highestCeilingY !== null ? highestCeilingY + CEILING_OFFSET : firstCeilingCenterY) : wallCenterY;
  return { x: sx, y: sy, z: sz, rotY: snappedYaw };
}

function placeStructureAt(kind, x, y, z, rotY = 0) {
  if (kind === "door") {
    const frame = findNearbyDoorframe(x, z);
    if (!frame) { showToast("لا يمكن وضع الباب بدون فتحة باب! ضع فتحة باب أولاً"); return; }
    x = frame.x; y = frame.y; z = frame.z; rotY = frame.rotY;
  }
  if (!consumeItem("wood", 5)) { showToast("تحتاج 5 خشب لبناء " + getItemLabel(kind)); return; }
  const grp = createPieceMeshGroup(kind, false);
  grp.position.set(x, y, z); grp.rotation.y = rotY;
  scene.add(grp);
  structureMeshes.push({ mesh: grp, x, y, z, rotY, radius: kind === "door" ? 1.2 : GRID_SIZE / 2, topY: y + FLOOR_THICKNESS / 2, kind, isHorizontalDeck: kind === "floor" || kind === "ceiling" });
  socket.emit("build:structure", { kind, x: x * 10 + 900, y: z * 10 + 650 });
  showToast(`تم بناء ${getItemLabel(kind)} بإحكام`);
}

canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (!isLoggedIn || tabDrawerOpen) return;
  if (!hasBlueprintEquipped()) { showToast("امسك مخطط البناء في شريط الـ 5 واضغط الزر الأيمن"); return; }
  setBuildCircleState(!buildCircleOpen);
});

const holdWrap = document.getElementById("holdBuildBarWrap");
const holdFill = document.getElementById("holdBuildBarFill");

canvas.addEventListener("mousedown", (e) => {
  if (!isLoggedIn || e.button !== 0 || tabDrawerOpen) return;
  requestLockNoCursor();
  if (buildCircleOpen) { setBuildCircleState(false); return; }
  if (hasBlueprintEquipped()) {
    isHoldingLeftBuild = true; buildHoldElapsed = 0;
    if (holdWrap) holdWrap.style.display = "block";
    if (holdFill) holdFill.style.width = "0%";
    return;
  }
  if (hitCooldownTimer > 0) return;
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  if (tryHitRemotePlayer()) return;
  const activeMeshes = [];
  resourceMeshes.forEach((mesh) => { if (mesh.visible) activeMeshes.push(mesh); });
  const hits = raycaster.intersectObjects(activeMeshes, true);
  if (hits.length > 0) {
    let obj = hits[0].object;
    while (obj && !obj.userData?.resourceId) obj = obj.parent;
    if (obj?.userData?.resourceId) {
      const resObj = worldResources.find((r) => r.id === obj.userData.resourceId);
      if (resObj && resObj.active) {
        if (Math.hypot(resObj.meshX - playerPos.x, resObj.meshZ - playerPos.z) <= 16) hitResource(resObj, obj);
        else showToast("اقترب أكثر من المورد للضرب");
      }
    }
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 0) {
    isHoldingLeftBuild = false; buildHoldElapsed = 0;
    if (holdWrap) holdWrap.style.display = "none";
    if (holdFill) holdFill.style.width = "0%";
  }
});

document.querySelectorAll("[data-craft]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const kind = btn.getAttribute("data-craft");
    if (kind === "rope") { if (!consumeItem("leaf", 2)) { showToast("تحتاج 2 ورق لصنع حبل"); return; } addItemToInventory("rope", 1); showToast("تم صنع حبل!"); }
    else if (kind === "axe") { if (!consumeItem("wood", 50) || !consumeItem("stone", 50) || !consumeItem("rope", 2)) { showToast("تحتاج 50 خشب + 50 حجر + 2 حبل"); return; } addItemToInventory("axe", 1); showToast("تم صنع الفأس!"); }
    else if (kind === "pickaxe") { if (!consumeItem("wood", 50) || !consumeItem("stone", 50) || !consumeItem("rope", 2)) { showToast("تحتاج 50 خشب + 50 حجر + 2 حبل"); return; } addItemToInventory("pickaxe", 1); showToast("تم صنع المعول!"); }
    else if (kind === "blueprint") { if (!consumeItem("leaf", 1)) { showToast("تحتاج 1 ورق لصنع مخطط بناء"); return; } addItemToInventory("blueprint", 1); showToast("تم صنع مخطط بناء! انقله لشريط الـ 5"); }
  });
});

function canStandAt(nx, nz) {
  if (Math.abs(nx) > 360 || Math.abs(nz) > 360) return false;
  for (const st of structureMeshes) {
    if (st.isHorizontalDeck || st.kind === "doorframe") continue;
    if (Math.hypot(nx - st.x, nz - st.z) < st.radius + 0.9) return false;
  }
  for (const res of worldResources) {
    if (!res.active) continue;
    if (Math.hypot(nx - res.meshX, nz - res.meshZ) < 1.5) return false;
  }
  return true;
}

function appendChat(html) {
  const box = document.getElementById("chatMessages");
  if (!box) return;
  const line = document.createElement("div");
  line.innerHTML = html;
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}

function handleAdminChatCommand(rawText) {
  if (!isAdminPlayer || !rawText.startsWith("/")) return false;
  const parts = rawText.slice(1).trim().split(/\s+/);
  const cmd = (parts[0] || "").toLowerCase();
  if (cmd === "respawn") { respawnAllResources100s(); socket.emit("admin:command", { action: "respawn_now" }); appendChat(`<span style="color:#4ade80;">👑 تم تنفيذ الريسبون الفوري</span>`); return true; }
  if (cmd === "give") {
    const item = (parts[1] || "wood").toLowerCase(), amount = Math.max(1, Number(parts[2]) || 50);
    if (["wood", "leaf", "stone", "rope"].includes(item)) { addItemToInventory(item, amount); showToast(`👑 +${amount} ${getItemLabel(item)}`); appendChat(`<span style="color:#4ade80;">👑 أضفت ${amount} ${getItemLabel(item)}</span>`); }
    return true;
  }
  if (cmd === "say") {
    const msgText = parts.slice(1).join(" ").trim();
    if (msgText) { socket.emit("admin:command", { action: "announce", text: msgText }); appendChat(`<span style="color:#facc15;">👑 إعلان: ${msgText}</span>`); }
    return true;
  }
  return false;
}

document.getElementById("chatForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("chatInput");
  const text = (input?.value || "").trim();
  if (!text) return;
  if (!handleAdminChatCommand(text)) { socket.emit("chat:message", text); appendChat(`${formatChatSender(playerName || "لاعب", isAdminPlayer)}: ${text}`); }
  input.value = ""; input.blur(); requestLockNoCursor();
});

socket.on("connect", () => {
  if (isLoggedIn) {
    socket.emit("player:rename", isAdminPlayer ? "مخفي" : playerName);
    syncOwnCharacterToServer();
  }
});
socket.on("world:init", (data) => {
  selfId = data.selfId;
  if (Array.isArray(data.players)) {
    for (const p of data.players) upsertRemotePlayer(p);
  }
  if (isLoggedIn) syncOwnCharacterToServer();
});
socket.on("player:joined", (p) => {
  upsertRemotePlayer(p);
  if (p && p.id !== selfId) appendChat(`<span style="color:#38bdf8;font-weight:bold;">انضم ${p.name || "لاعب"}</span>`);
});
socket.on("player:moved", (p) => upsertRemotePlayer(p));
socket.on("player:character", (p) => {
  if (!p || !p.id || p.id === selfId) return;
  const existing = remotePlayers.get(p.id);
  upsertRemotePlayer({
    id: p.id,
    name: existing?.name || "لاعب",
    hp: existing?.hp ?? 70,
    x: existing && existing.lastX !== null ? existing.lastX * 10 + 900 : 900,
    y: existing && existing.lastZ !== null ? existing.lastZ * 10 + 650 : 650,
    character: p.character
  });
});
socket.on("player:left", (id) => {
  const entry = remotePlayers.get(id);
  if (entry) appendChat(`<span style="color:#94a3b8;">غادر ${entry.name}</span>`);
  removeRemotePlayer(id);
});
socket.on("chat:message", (msg) => appendChat(`${formatChatSender(msg.senderName || "لاعب", msg.senderName === ADMIN_ONLY_NAME)}: ${msg.text}`));
socket.on("chat:system", (txt) => appendChat(`<span style="color:#facc15;">• ${txt}</span>`));

const clock = new THREE.Clock();
let lastSync = 0;

function updateCompassLabel() {
  const comp = document.getElementById("rustCompass");
  if (!comp) return;
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  comp.textContent = `${["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8]} (${Math.round(deg)}°)`;
}

function animate(now) {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (hitCooldownTimer > 0) hitCooldownTimer = Math.max(0, hitCooldownTimer - dt);

  cycleElapsed = (cycleElapsed + dt) % CYCLE_SECONDS;
  const isDay = cycleElapsed < DAY_SECONDS;
  const daylight = isDay ? 1 : 0.14 + 0.12 * Math.sin(((cycleElapsed - DAY_SECONDS) / NIGHT_SECONDS) * Math.PI);
  const sunAngle = (cycleElapsed / CYCLE_SECONDS) * Math.PI * 2;
  sunMesh.position.set(Math.cos(sunAngle) * 150, isDay ? 140 : -20, -90);
  dirLight.position.copy(sunMesh.position);
  scene.background.copy(NIGHT_SKY).lerp(DAY_SKY, daylight);
  scene.fog.color.copy(scene.background);
  hemiLight.intensity = 0.25 + daylight * 1.15;
  dirLight.intensity = 0.18 + daylight * 1.35;

  if (isLoggedIn) {
    playerFood = Math.max(0, playerFood - dt * 0.22);
    playerWater = Math.max(0, playerWater - dt * 0.3);
    updateVitalsBars();
    updateCompassLabel();

    const currentIsl = ISLANDS.find((isl) => Math.hypot(playerPos.x - isl.x, playerPos.z - isl.z) <= isl.radius + 1.5);
    const speed = (currentIsl ? 15.0 : 11.5) * dt;
    let moveForward = 0, moveRight = 0;
    if (keys["z"] || keys["ز"]) moveForward += 1;
    if (keys["s"] || keys["س"]) moveForward -= 1;
    if (keys["d"] || keys["د"]) moveRight += 1;
    if (keys["q"] || keys["ق"]) moveRight -= 1;

    if (moveForward !== 0 || moveRight !== 0) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const dirX = fx * moveForward + rx * moveRight, dirZ = fz * moveForward + rz * moveRight;
      const len = Math.hypot(dirX, dirZ) || 1;
      const nextX = playerPos.x + (dirX / len) * speed, nextZ = playerPos.z + (dirZ / len) * speed;
      if (canStandAt(nextX, playerPos.z)) playerPos.x = nextX;
      if (canStandAt(playerPos.x, nextZ)) playerPos.z = nextZ;

      if (now - lastSync > 70) {
        lastSync = now;
        const c = getMySelectedCharacter();
        socket.emit("player:move", { x: playerPos.x * 10 + 900, y: playerPos.z * 10 + 650, hp: playerHealth, character: { model: c.model, skin: c.skin } });
      }
    }

    let supportY = currentIsl ? currentIsl.height + 1.2 : 0.55;
    for (const st of structureMeshes) {
      if (st.isHorizontalDeck && Math.hypot(playerPos.x - st.x, playerPos.z - st.z) <= 2.35 && playerPos.y >= st.topY - 0.6) {
        supportY = Math.max(supportY, st.topY + 1.1);
      }
    }
    if (!isGrounded || playerPos.y > supportY + 0.02) {
      velY -= 24.0 * dt; playerPos.y += velY * dt;
      if (playerPos.y <= supportY) { playerPos.y = supportY; velY = 0; isGrounded = true; }
    } else { playerPos.y += (supportY - playerPos.y) * 0.25; isGrounded = true; }

    const infoEl = document.getElementById("playerInfoText");
    if (infoEl) infoEl.textContent = `اللاعب: ${isAdminPlayer ? "مخفي" : playerName} | ${currentIsl ? currentIsl.name : "سباحة في البحر"} | ${isDay ? "الصباح" : "الليل (30ث)"}`;

    for (let i = droppedItemMeshes.length - 1; i >= 0; i--) {
      const d = droppedItemMeshes[i];
      if (Math.hypot(d.mesh.position.x - playerPos.x, d.mesh.position.z - playerPos.z) < 2.6) {
        addItemToInventory(d.type, d.count); scene.remove(d.mesh); droppedItemMeshes.splice(i, 1);
      }
    }

    if (buildPreviewGroup && buildPreviewGroup.visible) {
      const snap = computeSnappedBuildPosition();
      buildPreviewGroup.position.set(snap.x, snap.y, snap.z);
      buildPreviewGroup.rotation.y = snap.rotY;
    }

    if (isHoldingLeftBuild && hasBlueprintEquipped()) {
      buildHoldElapsed += dt;
      if (holdFill) holdFill.style.width = `${Math.min(100, (buildHoldElapsed / BUILD_HOLD_DURATION) * 100)}%`;
      if (buildHoldElapsed >= BUILD_HOLD_DURATION) {
        isHoldingLeftBuild = false; buildHoldElapsed = 0;
        if (holdWrap) holdWrap.style.display = "none";
        if (holdFill) holdFill.style.width = "0%";
        const pos = computeSnappedBuildPosition();
        placeStructureAt(selectedBuildPiece, pos.x, pos.y, pos.z, pos.rotY);
      }
    }

    if (handSwingTimer > 0) {
      handSwingTimer -= dt;
      const swing = Math.sin((0.34 - handSwingTimer) * 13);
      armMesh.rotation.x = 0.2 - swing * 0.85; armMesh.position.z = -0.52 - swing * 0.22;
      starterStoneHeldMesh.position.z = -0.82 - swing * 0.26; starterStoneHeldMesh.rotation.z = swing * 0.7;
    } else {
      armMesh.rotation.x = 0.2; armMesh.position.z = -0.52;
      starterStoneHeldMesh.position.z = -0.82; starterStoneHeldMesh.rotation.z = 0;
    }

    const groundY = currentIsl ? currentIsl.height - 0.2 : 0.2;
    syncLocalPlayerVisual(groundY);

    if (thirdPersonView) {
      const backDist = 5.5;
      const camX = playerPos.x + Math.sin(yaw) * backDist;
      const camZ = playerPos.z + Math.cos(yaw) * backDist;
      camera.position.set(camX, playerPos.y + 2.4, camZ);
      camera.lookAt(playerPos.x, playerPos.y + 1.4, playerPos.z);
    } else {
      camera.position.set(playerPos.x, playerPos.y + 1.35, playerPos.z);
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
    }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

renderAllSlots();
requestAnimationFrame(animate);