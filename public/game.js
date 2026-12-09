const socket = io();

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

// اليد والحجر اليدوي في المنظور الأول
const handGroup = new THREE.Group();
const armMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.16, 0.16, 0.55),
  new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 })
);
armMesh.position.set(0.32, -0.28, -0.52);
armMesh.rotation.set(0.2, -0.2, 0);
handGroup.add(armMesh);

const starterStoneHeldMesh = new THREE.Mesh(
  new THREE.DodecahedronGeometry(0.14, 0),
  new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 })
);
starterStoneHeldMesh.position.set(0.32, -0.24, -0.78);
starterStoneHeldMesh.visible = false;
handGroup.add(starterStoneHeldMesh);

camera.add(handGroup);
scene.add(camera);

const ADMIN_ONLY_NAME = "nouhe1VS1000";

let isLoggedIn = false;
let playerName = "";
let isAdminPlayer = false;
let selfId = null;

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
      ...Array(6).fill("leaf"),
      ...Array(6).fill("wood"),
      ...Array(4).fill("stone")
    ];
    pattern.forEach((type, idx) => {
      counter += 1;
      const angle = (idx / pattern.length) * Math.PI * 2 + counter * 0.37;
      const dist = 8 + ((idx * 7 + counter * 3) % (isl.radius - 11));
      const wx = isl.x + Math.cos(angle) * dist;
      const wz = isl.z + Math.sin(angle) * dist;
      list.push({
        id: `res-${counter}`,
        type,
        hp: 100,
        maxHp: 100,
        active: true,
        meshX: wx,
        meshZ: wz,
        islHeight: isl.height
      });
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
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.65, 3.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x78350f })
      );
      trunk.position.y = 1.7;
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 4.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x15803d })
      );
      crown.position.y = 4.8;
      group.add(trunk, crown);
    } else if (res.type === "stone") {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.55, 0),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 })
      );
      rock.position.y = 1.1;
      group.add(rock);
    } else if (res.type === "leaf") {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(1.35, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x84cc16 })
      );
      bush.position.y = 1.0;
      group.add(bush);
    } else {
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 2.7, 8),
        new THREE.MeshStandardMaterial({ color: 0xb45309 })
      );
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

// الخانة الأولى تبدأ بحجر للضرب، والخانة الثانية فارغة لتظهر اليد وحدها عند اختيارها
let hotbarSlots = [
  { type: "starter_stone", count: 1 },
  null,
  null,
  null,
  null
];
let activeHotbarIndex = 0;

let bag15Slots = Array.from({ length: BAG_SIZE }, () => null);
let selectedBagIndex = 0;
let tabDrawerOpen = false;

let selectedBuildPiece = "floor";
let buildCircleOpen = false;
let isHoldingLeftBuild = false;
let buildHoldElapsed = 0;
const BUILD_HOLD_DURATION = 1.0;
let buildPreviewMesh = null;
let buildPreviewPos = { x: 0, y: 1.5, z: -4.5, rotY: 0 };

const playerPos = { x: 0, y: 2.1, z: 0 };
let velY = 0;
let isGrounded = true;
let yaw = 0;
let pitch = -0.05;
let isPointerLocked = false;
const MOUSE_SENSITIVITY = 0.0024;
let handSwingTimer = 0;
let dayTime = 0.22;

const keys = {};

function showToast(msg) {
  const el = document.getElementById("toastMsg");
  if (!el) return;
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    el.style.display = "none";
  }, 2400);
}

function getItemLabel(type) {
  const map = {
    starter_stone: "حجر للضرب",
    wood: "خشب",
    leaf: "ورق",
    stone: "حجر",
    rope: "حبل",
    axe: "فأس",
    pickaxe: "معول",
    blueprint: "مخطط بناء",
    wall: "جدار",
    floor: "أرضية",
    ceiling: "سقف",
    doorframe: "إطار باب",
    door: "باب"
  };
  return map[type] || type;
}

function getTotalItemCount(type) {
  let total = 0;
  for (const s of hotbarSlots) {
    if (s && s.type === type) total += s.count;
  }
  for (const s of bag15Slots) {
    if (s && s.type === type) total += s.count;
  }
  return total;
}

function isStackable(type) {
  return !["axe", "pickaxe", "blueprint", "starter_stone"].includes(type);
}

function addItemToInventory(type, amount = 1) {
  let rem = Number(amount) || 0;
  if (rem <= 0) return true;

  if (isStackable(type)) {
    for (let i = 0; i < BAG_SIZE && rem > 0; i++) {
      if (bag15Slots[i] && bag15Slots[i].type === type) {
        bag15Slots[i].count += rem;
        rem = 0;
      }
    }
    for (let i = 0; i < HOTBAR_SIZE && rem > 0; i++) {
      if (hotbarSlots[i] && hotbarSlots[i].type === type) {
        hotbarSlots[i].count += rem;
        rem = 0;
      }
    }
  }

  for (let i = 0; i < BAG_SIZE && rem > 0; i++) {
    if (!bag15Slots[i]) {
      bag15Slots[i] = { type, count: isStackable(type) ? rem : 1 };
      rem = isStackable(type) ? 0 : rem - 1;
    }
  }

  for (let i = 0; i < HOTBAR_SIZE && rem > 0; i++) {
    if (!hotbarSlots[i]) {
      hotbarSlots[i] = { type, count: isStackable(type) ? rem : 1 };
      rem = isStackable(type) ? 0 : rem - 1;
    }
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
      bag15Slots[i].count -= take;
      need -= take;
      if (bag15Slots[i].count <= 0) bag15Slots[i] = null;
    }
  }

  for (let i = 0; i < HOTBAR_SIZE && need > 0; i++) {
    if (hotbarSlots[i] && hotbarSlots[i].type === type) {
      const take = Math.min(hotbarSlots[i].count, need);
      hotbarSlots[i].count -= take;
      need -= take;
      if (hotbarSlots[i].count <= 0) hotbarSlots[i] = null;
    }
  }

  renderAllSlots();
  return true;
}

function transferBagToHotbar(bagIdx, hotIdx = activeHotbarIndex) {
  const item = bag15Slots[bagIdx];
  if (!item) {
    showToast("اختر خانة فيها غرض من الحقيبة أولاً");
    return;
  }
  const prevHot = hotbarSlots[hotIdx];
  hotbarSlots[hotIdx] = item;
  bag15Slots[bagIdx] = prevHot || null;
  activeHotbarIndex = hotIdx;
  renderAllSlots();
  showToast(`تم نقل ${getItemLabel(item.type)} إلى الخانة ${hotIdx + 1}`);
}

function spawnDroppedWorldItem(type, count) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.9, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b })
  );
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
  const a = bag15Slots[fromIdx];
  const b = bag15Slots[toIdx];
  if (!a) return;

  if (!b) {
    bag15Slots[toIdx] = a;
    bag15Slots[fromIdx] = null;
  } else if (isStackable(a.type) && b.type === a.type) {
    b.count += a.count;
    bag15Slots[fromIdx] = null;
  } else {
    bag15Slots[fromIdx] = b;
    bag15Slots[toIdx] = a;
  }
  selectedBagIndex = toIdx;
  renderAllSlots();
}

function hasBlueprintEquipped() {
  const hot = hotbarSlots[activeHotbarIndex];
  return Boolean(hot && hot.type === "blueprint");
}

function renderAllSlots() {
  const hotbarEl = document.getElementById("hotbar");
  if (hotbarEl) {
    hotbarEl.innerHTML = "";
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const slot = hotbarSlots[i];
      const div = document.createElement("div");
      div.className = "hot-slot" + (i === activeHotbarIndex ? " active" : "");
      div.innerHTML = `
        <span class="slot-key">${i + 1}</span>
        <span class="slot-title">${slot ? getItemLabel(slot.type) : "يد (ورق)"}</span>
        <span class="slot-sub">${slot ? "x" + slot.count : ""}</span>
      `;
      div.addEventListener("click", () => {
        activeHotbarIndex = i;
        renderAllSlots();
      });
      div.addEventListener("dragover", (e) => e.preventDefault());
      div.addEventListener("drop", (e) => {
        e.preventDefault();
        const fromBag = Number(e.dataTransfer.getData("text/plain"));
        if (!Number.isNaN(fromBag)) transferBagToHotbar(fromBag, i);
      });
      hotbarEl.appendChild(div);
    }
  }

  const bagEl = document.getElementById("bagGrid15");
  if (bagEl) {
    bagEl.innerHTML = "";
    for (let i = 0; i < BAG_SIZE; i++) {
      const slot = bag15Slots[i];
      const cell = document.createElement("div");
      cell.className = "bag15-cell" + (i === selectedBagIndex ? " selected" : "");
      cell.draggable = Boolean(slot);
      cell.innerHTML = `
        <span style="font-size:11px;font-weight:bold;">${slot ? getItemLabel(slot.type) : "—"}</span>
        <span style="font-size:10px;color:#4ade80;">${slot ? "x" + slot.count : ""}</span>
      `;

      cell.addEventListener("click", () => {
        if (selectedBagIndex !== i && bag15Slots[selectedBagIndex]) {
          moveBagSlot(selectedBagIndex, i);
        } else {
          selectedBagIndex = i;
          renderAllSlots();
        }
      });

      cell.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", String(i));
      });
      cell.addEventListener("dragover", (e) => e.preventDefault());
      cell.addEventListener("drop", (e) => {
        e.preventDefault();
        const fromIdx = Number(e.dataTransfer.getData("text/plain"));
        if (!Number.isNaN(fromIdx)) moveBagSlot(fromIdx, i);
      });

      bagEl.appendChild(cell);
    }
  }

  const currentHot = hotbarSlots[activeHotbarIndex];
  // عندما لا يوجد شيء في الخانة (يد)، تظهر اليد فقط. عندما يكون حجر للضرب، يظهر الحجر مع اليد
  handGroup.visible = !currentHot || currentHot.type === "starter_stone";
  starterStoneHeldMesh.visible = Boolean(currentHot && currentHot.type === "starter_stone");

  if (!hasBlueprintEquipped()) {
    buildCircleOpen = false;
    const cm = document.getElementById("buildCircleMenu");
    if (cm) cm.style.display = "none";
  }
  updateBuildPreviewVisibility();

  const quickEl = document.getElementById("quickCountsText");
  if (quickEl) {
    quickEl.textContent =
      `خشب: ${getTotalItemCount("wood")} | ورق: ${getTotalItemCount("leaf")} | ` +
      `حجر: ${getTotalItemCount("stone")} | حبال: ${getTotalItemCount("rope")}`;
  }
}

document.getElementById("moveToHotbarBtn")?.addEventListener("click", () => {
  transferBagToHotbar(selectedBagIndex, activeHotbarIndex);
});

const dropZone = document.getElementById("dropZone");
dropZone?.addEventListener("dragover", (e) => e.preventDefault());
dropZone?.addEventListener("drop", (e) => {
  e.preventDefault();
  const idx = Number(e.dataTransfer.getData("text/plain"));
  if (!Number.isNaN(idx)) dropFromBagSlot(idx);
});
dropZone?.addEventListener("click", () => {
  if (bag15Slots[selectedBagIndex]) dropFromBagSlot(selectedBagIndex);
});

function formatChatSender(name, adminFlag) {
  if (adminFlag) {
    return `👑 <span class="rainbow-name">${name}</span>`;
  }
  return `<span>${name}</span>`;
}

// دخول اللعبة
function startGameSession() {
  const nameInput = document.getElementById("loginName");
  const errEl = document.getElementById("loginError");
  const overlay = document.getElementById("loginOverlay");
  const hud = document.getElementById("hudRoot");

  playerName = (nameInput?.value || "").trim() || "لاعب";
  isAdminPlayer = playerName === ADMIN_ONLY_NAME;
  isLoggedIn = true;

  playerPos.x = 0;
  playerPos.y = 2.1;
  playerPos.z = 0;
  velY = 0;
  isGrounded = true;
  yaw = 0;
  pitch = -0.05;
  dayTime = 0.22;

  if (errEl) errEl.textContent = "";
  if (overlay) overlay.style.display = "none";
  if (hud) hud.style.display = "block";

  renderAllSlots();

  try {
    // إذا كان الأدمن nouhe1VS1000 لا يُظهر اسمه في شاشة اللعب
    socket.emit("player:rename", isAdminPlayer ? "مخفي" : playerName);
  } catch (_) {}

  try {
    if (canvas && canvas.requestPointerLock) {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  } catch (_) {}

  if (isAdminPlayer) {
    showToast("وضع الأدمن نشط (اسمك مخفي في شاشة اللعب) — أوامر الشات: /respawn ، /give ، /say");
  } else {
    showToast(`أهلاً ${playerName}! (Z) للجري، (Space) للقفز، (ك) للشات`);
  }
}

document.getElementById("loginForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  startGameSession();
});
document.getElementById("enterGameBtn")?.addEventListener("click", (e) => {
  e.preventDefault();
  startGameSession();
});

// فتح الشات بمفتاح (ك) أو (K) + الجري بـ (Z / ز) + القفز بـ (Space)
window.addEventListener("keydown", (e) => {
  if (!isLoggedIn) return;
  const chatInput = document.getElementById("chatInput");

  if (document.activeElement === chatInput) {
    if (e.key === "Escape") {
      chatInput.blur();
      if (canvas.requestPointerLock) {
        try {
          const p = canvas.requestPointerLock();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch (_) {}
      }
    }
    return;
  }

  if (document.activeElement && ["INPUT", "SELECT"].includes(document.activeElement.tagName)) {
    return;
  }

  const lower = e.key.toLowerCase();
  if (lower === "ك" || lower === "k") {
    e.preventDefault();
    if (document.pointerLockElement === canvas && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    chatInput?.focus();
    return;
  }

  if (e.key === "Tab") {
    e.preventDefault();
    tabDrawerOpen = !tabDrawerOpen;
    const bagDrawer = document.getElementById("leftBagDrawer");
    const craftDrawer = document.getElementById("rightCraftDrawer");
    if (bagDrawer) bagDrawer.style.display = tabDrawerOpen ? "block" : "none";
    if (craftDrawer) craftDrawer.style.display = tabDrawerOpen ? "block" : "none";
    if (tabDrawerOpen && document.pointerLockElement === canvas && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    return;
  }

  if (e.code === "Space" && isGrounded) {
    e.preventDefault();
    velY = 9.5;
    isGrounded = false;
    return;
  }

  if (/^[1-5]$/.test(e.key)) {
    activeHotbarIndex = Number(e.key) - 1;
    renderAllSlots();
    return;
  }

  if (lower === "z" || lower === "ز") {
    keys["run"] = true;
    return;
  }

  keys[lower] = true;
});

window.addEventListener("keyup", (e) => {
  const lower = e.key.toLowerCase();
  if (lower === "z" || lower === "ز") {
    keys["run"] = false;
    return;
  }
  keys[lower] = false;
});

document.addEventListener("pointerlockchange", () => {
  isPointerLocked = document.pointerLockElement === canvas;
});

window.addEventListener("mousemove", (e) => {
  if (!isLoggedIn || !isPointerLocked) return;
  yaw -= e.movementX * MOUSE_SENSITIVITY;
  pitch -= e.movementY * MOUSE_SENSITIVITY;
  pitch = Math.max(-1.25, Math.min(1.25, pitch));
});

function randomYield2to4() {
  return 2 + Math.floor(Math.random() * 3);
}

function hitResource(resourceItem, meshGroup) {
  const equipped = hotbarSlots[activeHotbarIndex];
  const toolType = equipped ? equipped.type : "hand";
  const rType = resourceItem.type;

  handSwingTimer = 0.25;

  if (toolType === "hand") {
    if (rType === "leaf") {
      const qty = randomYield2to4();
      addItemToInventory("leaf", qty);
      resourceItem.hp = Math.max(0, resourceItem.hp - 25);
      showToast(`اليد جمعت +${qty} ورق (دم المورد: ${resourceItem.hp}/100)`);
    } else {
      showToast("اليد وحدها تجمع ورق فقط (لا تجمع خشب أو حجر)");
      return;
    }
  } else if (toolType === "starter_stone") {
    resourceItem.hp = Math.max(0, resourceItem.hp - 2);
    if (rType === "stone") {
      addItemToInventory("stone", 1);
      showToast(`حجر للضرب (-2 دم -> ${resourceItem.hp}/100) | +1 حجر`);
    } else if (rType === "tree" || rType === "wood") {
      addItemToInventory("wood", 1);
      showToast(`حجر للضرب (-2 دم -> ${resourceItem.hp}/100) | +1 خشب`);
    } else if (rType === "leaf") {
      addItemToInventory("leaf", 1);
      showToast(`حجر للضرب (-2 دم -> ${resourceItem.hp}/100) | +1 ورق`);
    }
  } else if (toolType === "axe") {
    if (rType === "tree" || rType === "wood") {
      resourceItem.hp = Math.max(0, resourceItem.hp - 5);
      const qty = randomYield2to4();
      addItemToInventory("wood", qty);
      showToast(`فأس (-5 دم -> ${resourceItem.hp}/100) | +${qty} خشب فقط`);
    } else {
      showToast("الفأس يجمع خشب فقط");
      return;
    }
  } else if (toolType === "pickaxe") {
    if (rType === "stone") {
      resourceItem.hp = Math.max(0, resourceItem.hp - 5);
      const qty = randomYield2to4();
      addItemToInventory("stone", qty);
      showToast(`معول (-5 دم -> ${resourceItem.hp}/100) | +${qty} حجر فقط`);
    } else {
      showToast("المعول يجمع حجر فقط");
      return;
    }
  }

  if (resourceItem.hp <= 0) {
    resourceItem.active = false;
    if (meshGroup) meshGroup.visible = false;
    socket.emit("resource:gather", resourceItem.id);
    showToast("اختفى المورد بعد انتهاء دمه (100/100)!");
  }
}

function buildPieceGeometry(kind) {
  if (kind === "wall") return new THREE.BoxGeometry(4.5, 3.6, 0.5);
  if (kind === "floor") return new THREE.BoxGeometry(4.5, 0.35, 4.5);
  if (kind === "ceiling") return new THREE.BoxGeometry(4.6, 0.35, 4.6);
  if (kind === "doorframe") return new THREE.BoxGeometry(4.5, 3.6, 0.45);
  return new THREE.BoxGeometry(2.4, 3.3, 0.35);
}

function updateBuildPreviewVisibility() {
  if (!buildPreviewMesh) {
    const geo = buildPieceGeometry(selectedBuildPiece);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48
    });
    buildPreviewMesh = new THREE.Mesh(geo, mat);
    scene.add(buildPreviewMesh);
  } else {
    buildPreviewMesh.geometry.dispose();
    buildPreviewMesh.geometry = buildPieceGeometry(selectedBuildPiece);
  }
  buildPreviewMesh.visible = isLoggedIn && hasBlueprintEquipped();
}

function computeSnappedBuildPosition() {
  const gridStep = 4.5;
  const snappedYaw = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);

  let rawX = playerPos.x - Math.sin(snappedYaw) * gridStep;
  let rawZ = playerPos.z - Math.cos(snappedYaw) * gridStep;

  let sx = Math.round(rawX / gridStep) * gridStep;
  let sz = Math.round(rawZ / gridStep) * gridStep;
  let sy = selectedBuildPiece === "ceiling" ? 4.8 : 1.3;

  for (const st of structureMeshes) {
    if (Math.hypot(sx - st.x, sz - st.z) < gridStep * 1.45) {
      if (selectedBuildPiece === "ceiling") {
        sy = st.y + 3.4;
      } else {
        sy = st.y;
      }
      break;
    }
  }

  return { x: sx, y: sy, z: sz, rotY: snappedYaw };
}

function placeStructureAt(kind, x, y, z, rotY = 0) {
  if (!consumeItem("wood", 5)) {
    showToast("تحتاج 5 خشب لبناء " + getItemLabel(kind));
    return;
  }

  const colorMap = {
    wall: 0x92400e,
    floor: 0xa16207,
    ceiling: 0x78350f,
    doorframe: 0xd97706,
    door: 0xca8a04
  };
  const mesh = new THREE.Mesh(
    buildPieceGeometry(kind),
    new THREE.MeshStandardMaterial({ color: colorMap[kind] || 0xb45309, roughness: 0.75 })
  );
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  scene.add(mesh);

  structureMeshes.push({ mesh, x, y, z, radius: 2.25, kind });
  socket.emit("build:structure", { kind, x: x * 10 + 900, y: z * 10 + 650 });
  showToast(`تم بناء ${getItemLabel(kind)} (5 خشب) بتلاصق زاوية مضبوط`);
}

// زر الفأرة الأيمن مع مخطط البناء: يفتح الدائرة حتى أثناء الجري/المشي دون إظهار مؤشر الفأرة
const buildCircleMenu = document.getElementById("buildCircleMenu");
canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (!isLoggedIn) return;
  if (!hasBlueprintEquipped()) {
    showToast("امسك مخطط البناء في شريط الـ 5 واضغط الزر الأيمن");
    return;
  }
  buildCircleOpen = !buildCircleOpen;
  if (buildCircleMenu) {
    buildCircleMenu.style.display = buildCircleOpen ? "block" : "none";
  }
  // إبقاء pointer lock مفعلاً حتى لا يظهر مؤشر الفأرة أثناء الحركة
  if (canvas.requestPointerLock && document.pointerLockElement !== canvas) {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_) {}
  }
});

document.querySelectorAll(".circle-piece-btn").forEach((btn) => {
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    document.querySelectorAll(".circle-piece-btn").forEach((b) => b.classList.remove("chosen"));
    btn.classList.add("chosen");
    selectedBuildPiece = btn.getAttribute("data-piece") || "floor";
    buildCircleOpen = false;
    if (buildCircleMenu) buildCircleMenu.style.display = "none";
    updateBuildPreviewVisibility();
    showToast(`معاينة ${getItemLabel(selectedBuildPiece)} ظاهرة — اضغط مطولاً 1 ثانية بالزر الأيسر للبناء`);
  });
});

// الضغط المطول 1 ثانية بالزر الأيسر للبناء أو النقر للضرب والتجميع
const raycaster = new THREE.Raycaster();
const holdWrap = document.getElementById("holdBuildBarWrap");
const holdFill = document.getElementById("holdBuildBarFill");

canvas.addEventListener("mousedown", (e) => {
  if (!isLoggedIn || e.button !== 0) return;

  if (buildCircleOpen) {
    buildCircleOpen = false;
    if (buildCircleMenu) buildCircleMenu.style.display = "none";
  }

  if (hasBlueprintEquipped()) {
    isHoldingLeftBuild = true;
    buildHoldElapsed = 0;
    if (holdWrap) holdWrap.style.display = "block";
    if (holdFill) holdFill.style.width = "0%";
    return;
  }

  if (!isPointerLocked && canvas.requestPointerLock) {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_) {}
  }

  const ndc = isPointerLocked
    ? new THREE.Vector2(0, 0)
    : new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      );
  raycaster.setFromCamera(ndc, camera);

  const activeMeshes = [];
  resourceMeshes.forEach((mesh) => {
    if (mesh.visible) activeMeshes.push(mesh);
  });

  const hits = raycaster.intersectObjects(activeMeshes, true);
  if (hits.length > 0) {
    let obj = hits[0].object;
    while (obj && !obj.userData?.resourceId) obj = obj.parent;
    if (obj?.userData?.resourceId) {
      const resId = obj.userData.resourceId;
      const resObj = worldResources.find((r) => r.id === resId);
      if (resObj && resObj.active) {
        const dist = Math.hypot(resObj.meshX - playerPos.x, resObj.meshZ - playerPos.z);
        if (dist <= 16) {
          hitResource(resObj, obj);
        } else {
          showToast("اقترب أكثر من المورد للضرب");
        }
      }
    }
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 0) {
    isHoldingLeftBuild = false;
    buildHoldElapsed = 0;
    if (holdWrap) holdWrap.style.display = "none";
    if (holdFill) holdFill.style.width = "0%";
  }
});

document.querySelectorAll("[data-craft]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const kind = btn.getAttribute("data-craft");
    if (kind === "rope") {
      if (!consumeItem("leaf", 2)) {
        showToast("تحتاج 2 ورق لصنع حبل");
        return;
      }
      addItemToInventory("rope", 1);
      showToast("تم صنع حبل!");
    } else if (kind === "axe") {
      if (!consumeItem("wood", 50) || !consumeItem("stone", 50) || !consumeItem("rope", 2)) {
        showToast("تحتاج 50 خشب + 50 حجر + 2 حبل لصنع الفأس");
        return;
      }
      addItemToInventory("axe", 1);
      showToast("تم صنع الفأس!");
    } else if (kind === "pickaxe") {
      if (!consumeItem("wood", 50) || !consumeItem("stone", 50) || !consumeItem("rope", 2)) {
        showToast("تحتاج 50 خشب + 50 حجر + 2 حبل لصنع المعول");
        return;
      }
      addItemToInventory("pickaxe", 1);
      showToast("تم صنع المعول!");
    } else if (kind === "blueprint") {
      if (!consumeItem("leaf", 1)) {
        showToast("تحتاج 1 ورق لصنع مخطط بناء");
        return;
      }
      addItemToInventory("blueprint", 1);
      showToast("تم صنع مخطط بناء! انقله إلى شريط الـ 5");
    }
  });
});

function canStandAt(nx, nz) {
  if (Math.abs(nx) > 360 || Math.abs(nz) > 360) return false;

  for (const st of structureMeshes) {
    if (st.kind === "floor" || st.kind === "ceiling") continue;
    if (Math.hypot(nx - st.x, nz - st.z) < st.radius + 0.85) {
      return false;
    }
  }

  for (const res of worldResources) {
    if (!res.active) continue;
    if (Math.hypot(nx - res.meshX, nz - res.meshZ) < 1.5) {
      return false;
    }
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
  if (!isAdminPlayer) return false;
  if (!rawText.startsWith("/")) return false;

  const parts = rawText.slice(1).trim().split(/\s+/);
  const cmd = (parts[0] || "").toLowerCase();

  if (cmd === "respawn") {
    respawnAllResources100s();
    socket.emit("admin:command", { action: "respawn_now" });
    appendChat(`<span style="color:#4ade80;">👑 تم تنفيذ أمر الريسبون الفوري</span>`);
    return true;
  }

  if (cmd === "give") {
    const item = (parts[1] || "wood").toLowerCase();
    const amount = Math.max(1, Number(parts[2]) || 50);
    if (["wood", "leaf", "stone", "rope"].includes(item)) {
      addItemToInventory(item, amount);
      showToast(`👑 تمت إضافة ${amount} ${getItemLabel(item)}`);
      appendChat(`<span style="color:#4ade80;">👑 أضفت لنفسك ${amount} ${getItemLabel(item)}</span>`);
    }
    return true;
  }

  if (cmd === "say") {
    const msgText = parts.slice(1).join(" ").trim();
    if (msgText) {
      socket.emit("admin:command", { action: "announce", text: msgText });
      appendChat(`<span style="color:#facc15;">👑 إعلان: ${msgText}</span>`);
    }
    return true;
  }

  return false;
}

document.getElementById("chatForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("chatInput");
  const text = (input?.value || "").trim();
  if (!text) return;

  if (!handleAdminChatCommand(text)) {
    socket.emit("chat:message", text);
    appendChat(`${formatChatSender(playerName || "لاعب", isAdminPlayer)}: ${text}`);
  }

  input.value = "";
  input.blur();
  if (canvas.requestPointerLock) {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_) {}
  }
});

socket.on("world:init", (data) => {
  selfId = data.selfId;
});

socket.on("chat:message", (msg) => {
  const senderIsAdmin = msg.senderName === ADMIN_ONLY_NAME;
  appendChat(`${formatChatSender(msg.senderName || "لاعب", senderIsAdmin)}: ${msg.text}`);
});
socket.on("chat:system", (txt) => {
  appendChat(`<span style="color:#facc15;">• ${txt}</span>`);
});

const clock = new THREE.Clock();
let lastSync = 0;

function animate(now) {
  const dt = Math.min(clock.getDelta(), 0.05);

  dayTime = (dayTime + dt * 0.012) % 1;
  const angle = dayTime * Math.PI * 2;
  sunMesh.position.set(Math.cos(angle) * 150, Math.max(-30, Math.sin(angle) * 150), -90);
  dirLight.position.copy(sunMesh.position);

  const daylight = Math.max(0.14, (Math.sin(angle) + 1) / 2);
  scene.background.copy(NIGHT_SKY).lerp(DAY_SKY, daylight);
  scene.fog.color.copy(scene.background);
  hemiLight.intensity = 0.3 + daylight * 1.1;
  dirLight.intensity = 0.2 + daylight * 1.3;
  const isDay = daylight > 0.42;

  if (isLoggedIn) {
    const currentIsl = ISLANDS.find(
      (isl) => Math.hypot(playerPos.x - isl.x, playerPos.z - isl.z) <= isl.radius + 1.5
    );
    const isSwimming = !currentIsl;
    const isRunning = Boolean(keys["run"]);
    const baseSpeed = isSwimming ? 11.5 : isRunning ? 22.5 : 14.0;
    const speed = baseSpeed * dt;

    let moveForward = 0;
    let moveRight = 0;
    if (keys["w"] || keys["arrowup"]) moveForward += 1;
    if (keys["s"] || keys["arrowdown"]) moveForward -= 1;
    if (keys["d"] || keys["arrowright"]) moveRight += 1;
    if (keys["a"] || keys["arrowleft"]) moveRight -= 1;

    if (moveForward !== 0 || moveRight !== 0) {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);

      const dirX = fx * moveForward + rx * moveRight;
      const dirZ = fz * moveForward + rz * moveRight;
      const len = Math.hypot(dirX, dirZ) || 1;

      const nextX = playerPos.x + (dirX / len) * speed;
      const nextZ = playerPos.z + (dirZ / len) * speed;

      if (canStandAt(nextX, playerPos.z)) playerPos.x = nextX;
      if (canStandAt(playerPos.x, nextZ)) playerPos.z = nextZ;

      if (now - lastSync > 70) {
        lastSync = now;
        socket.emit("player:move", { x: playerPos.x * 10 + 900, y: playerPos.z * 10 + 650 });
      }
    }

    const groundHeight = currentIsl ? currentIsl.height + 1.2 : 0.55;
    if (!isGrounded || playerPos.y > groundHeight + 0.02) {
      velY -= 24.0 * dt;
      playerPos.y += velY * dt;
      if (playerPos.y <= groundHeight) {
        playerPos.y = groundHeight;
        velY = 0;
        isGrounded = true;
      }
    } else {
      playerPos.y += (groundHeight - playerPos.y) * 0.25;
      isGrounded = true;
    }

    const zoneLabel = currentIsl ? currentIsl.name : "سباحة في البحر";
    const modeLabel = isSwimming ? "يسبح" : isRunning ? "يجري" : "يمشي";
    const timeLabel = isDay ? "الصباح" : "الليل";
    const shownPlayerLabel = isAdminPlayer ? "مخفي" : playerName;
    const infoEl = document.getElementById("playerInfoText");
    if (infoEl) {
      infoEl.textContent = `اللاعب: ${shownPlayerLabel} | ${zoneLabel} (${modeLabel}) | ${timeLabel}`;
    }

    for (let i = droppedItemMeshes.length - 1; i >= 0; i--) {
      const d = droppedItemMeshes[i];
      if (Math.hypot(d.mesh.position.x - playerPos.x, d.mesh.position.z - playerPos.z) < 2.6) {
        addItemToInventory(d.type, d.count);
        scene.remove(d.mesh);
        droppedItemMeshes.splice(i, 1);
      }
    }

    updateBuildPreviewVisibility();
    if (buildPreviewMesh && buildPreviewMesh.visible) {
      const snap = computeSnappedBuildPosition();
      buildPreviewPos = snap;
      buildPreviewMesh.position.set(snap.x, snap.y, snap.z);
      buildPreviewMesh.rotation.y = snap.rotY;
    }

    if (isHoldingLeftBuild && hasBlueprintEquipped()) {
      buildHoldElapsed += dt;
      const pct = Math.min(100, (buildHoldElapsed / BUILD_HOLD_DURATION) * 100);
      if (holdFill) holdFill.style.width = `${pct}%`;
      if (buildHoldElapsed >= BUILD_HOLD_DURATION) {
        isHoldingLeftBuild = false;
        buildHoldElapsed = 0;
        if (holdWrap) holdWrap.style.display = "none";
        if (holdFill) holdFill.style.width = "0%";
        const pos = computeSnappedBuildPosition();
        placeStructureAt(selectedBuildPiece, pos.x, pos.y, pos.z, pos.rotY);
      }
    }

    if (handSwingTimer > 0) {
      handSwingTimer -= dt;
      armMesh.rotation.x = 0.2 - Math.sin((0.25 - handSwingTimer) * 14) * 0.7;
    } else {
      armMesh.rotation.x = 0.2;
    }

    camera.position.set(playerPos.x, playerPos.y + 1.35, playerPos.z);
    camera.rotation.order = "YXZ";
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

renderAllSlots();
requestAnimationFrame(animate);