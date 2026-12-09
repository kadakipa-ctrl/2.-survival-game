const socket = io();

const canvas = document.getElementById("gameCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
const DAY_SKY = new THREE.Color(0x0c4a6e);
const NIGHT_SKY = new THREE.Color(0x030712);
scene.background = DAY_SKY.clone();
scene.fog = new THREE.FogExp2(0x0c4a6e, 0.0035);

const camera = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  700
);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.2);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.3);
dirLight.position.set(90, 130, 70);
scene.add(dirLight);

const seaGeo = new THREE.PlaneGeometry(1600, 1600);
const seaMat = new THREE.MeshStandardMaterial({
  color: 0x0284c7,
  roughness: 0.25,
  metalness: 0.35
});
const seaMesh = new THREE.Mesh(seaGeo, seaMat);
seaMesh.rotation.x = -Math.PI / 2;
seaMesh.position.y = 0;
scene.add(seaMesh);

const ISLANDS = [
  { id: "isl-center", name: "جزيرة البداية", x: 0, z: 0, radius: 54, height: 2.2, color: 0x2d6a4f, hillRadius: 18, hillHeight: 5.2 },
  { id: "isl-north", name: "الجزيرة الشمالية", x: 0, z: -150, radius: 46, height: 2.0, color: 0x2b6cb0, hillRadius: 15, hillHeight: 4.8 },
  { id: "isl-east", name: "الجزيرة الشرقية", x: 155, z: 10, radius: 48, height: 2.1, color: 0x2f855a, hillRadius: 16, hillHeight: 5.0 },
  { id: "isl-west", name: "الجزيرة الغربية", x: -160, z: 20, radius: 44, height: 2.0, color: 0x4a5568, hillRadius: 14, hillHeight: 4.6 },
  { id: "isl-south", name: "الجزيرة الجنوبية", x: -10, z: 160, radius: 50, height: 2.2, color: 0x38a169, hillRadius: 17, hillHeight: 5.4 }
];

const islandColliders = [];

for (const isl of ISLANDS) {
  const sandGeo = new THREE.CylinderGeometry(isl.radius + 4, isl.radius + 6, 1.5, 36);
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.85 });
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.position.set(isl.x, -0.1, isl.z);
  scene.add(sandMesh);

  const landGeo = new THREE.CylinderGeometry(isl.radius, isl.radius + 2.2, isl.height, 36);
  const landMat = new THREE.MeshStandardMaterial({ color: isl.color, roughness: 0.8 });
  const landMesh = new THREE.Mesh(landGeo, landMat);
  landMesh.position.set(isl.x, isl.height / 2 - 0.2, isl.z);
  scene.add(landMesh);

  const hillGeo = new THREE.CylinderGeometry(isl.hillRadius * 0.72, isl.hillRadius, isl.hillHeight, 24);
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  const hillMesh = new THREE.Mesh(hillGeo, hillMat);
  hillMesh.position.set(isl.x, isl.height + isl.hillHeight / 2 - 0.4, isl.z);
  scene.add(hillMesh);

  islandColliders.push({ x: isl.x, z: isl.z, radius: isl.radius, height: isl.height });
}

const handGroup = new THREE.Group();
const armMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.55), armMat);
armMesh.position.set(0.32, -0.28, -0.52);
armMesh.rotation.set(0.2, -0.2, 0);
handGroup.add(armMesh);
camera.add(handGroup);
scene.add(camera);

let isLoggedIn = false;
let playerName = "";
let selfId = null;
let serverResources = [];
const resourceHitsMap = new Map();
const resourceMeshes = new Map();
const structureMeshes = [];
const droppedItemMeshes = [];

const HOTBAR_SIZE = 5;
const BAG_SIZE = 15;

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
let buildPreviewMesh = null;
let buildPreviewPos = { x: 0, y: 1.5, z: -4 };

const playerPos = { x: 0, y: 2.1, z: 0 };
let yaw = 0;
let pitch = -0.05;
let isPointerLocked = false;
const MOUSE_SENSITIVITY = 0.0024;
let handSwingTimer = 0;
let dayTime = 0.25;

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
    starter_stone: "حجر يدوي",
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
  const dx = playerPos.x + fx * 3.0;
  const dz = playerPos.z + fz * 3.0;

  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.9, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b })
  );
  mesh.position.set(dx, playerPos.y - 0.4, dz);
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
  handGroup.visible = !currentHot;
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

// دخول مضمون وفوري عند الضغط على زر ابدأ اللعب أو إرسال النموذج
function startGameSession() {
  const nameInput = document.getElementById("loginName");
  const errEl = document.getElementById("loginError");
  const overlay = document.getElementById("loginOverlay");
  const hud = document.getElementById("hudRoot");

  const rawName = (nameInput?.value || "").trim();
  playerName = rawName || "لاعب";
  isLoggedIn = true;

  playerPos.x = 0;
  playerPos.y = 2.1;
  playerPos.z = 0;
  yaw = 0;
  pitch = -0.05;

  if (errEl) errEl.textContent = "";
  if (overlay) overlay.style.display = "none";
  if (hud) hud.style.display = "block";

  renderAllSlots();

  try {
    socket.emit("player:rename", playerName);
  } catch (_) {}

  try {
    if (canvas && canvas.requestPointerLock) {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  } catch (_) {}

  showToast(`أهلاً ${playerName}! معك 1 حجر — اسبح لأي جزيرة`);
}

const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    startGameSession();
  });
}

const enterGameBtn = document.getElementById("enterGameBtn");
if (enterGameBtn) {
  enterGameBtn.addEventListener("click", (e) => {
    e.preventDefault();
    startGameSession();
  });
}

window.addEventListener("keydown", (e) => {
  if (!isLoggedIn) return;
  if (document.activeElement && ["INPUT", "SELECT"].includes(document.activeElement.tagName)) {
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

  if (/^[1-5]$/.test(e.key)) {
    activeHotbarIndex = Number(e.key) - 1;
    renderAllSlots();
    return;
  }

  keys[e.key.toLowerCase()] = true;
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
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

  const currentHits = (resourceHitsMap.get(resourceItem.id) || 0) + 1;
  resourceHitsMap.set(resourceItem.id, currentHits);
  const hitsNeeded = 3;

  if (toolType === "axe") {
    if (rType === "tree" || rType === "wood") {
      const qty = randomYield2to4();
      addItemToInventory("wood", qty);
      showToast(`ضربة ${currentHits}/${hitsNeeded}: +${qty} خشب (الفأس خشب فقط)`);
    } else {
      showToast(`الفأس يجمع الخشب فقط (${currentHits}/${hitsNeeded})`);
    }
  } else if (toolType === "pickaxe") {
    if (rType === "stone") {
      const qty = randomYield2to4();
      addItemToInventory("stone", qty);
      showToast(`ضربة ${currentHits}/${hitsNeeded}: +${qty} حجر (المعول حجر فقط)`);
    } else {
      showToast(`المعول يجمع الحجر فقط (${currentHits}/${hitsNeeded})`);
    }
  } else if (toolType === "starter_stone") {
    if (rType === "stone") {
      addItemToInventory("stone", 1);
      showToast(`ضربة ${currentHits}/${hitsNeeded}: +1 حجر (حجر أولي)`);
    } else if (rType === "tree" || rType === "wood") {
      addItemToInventory("wood", 1);
      showToast(`ضربة ${currentHits}/${hitsNeeded}: +1 خشب (حجر أولي)`);
    } else if (rType === "leaf") {
      addItemToInventory("leaf", 1);
      showToast(`ضربة ${currentHits}/${hitsNeeded}: +1 ورق`);
    }
  } else {
    if (rType === "leaf" || rType === "tree") {
      const qty = randomYield2to4();
      addItemToInventory("leaf", qty);
      showToast(`ضربة ${currentHits}/${hitsNeeded}: +${qty} ورق (اليدين ورق فقط)`);
    } else {
      showToast(`اليدين تجمع الورق فقط (${currentHits}/${hitsNeeded})`);
    }
  }

  if (currentHits >= hitsNeeded) {
    resourceHitsMap.set(resourceItem.id, 0);
    resourceItem.active = false;
    if (meshGroup) meshGroup.visible = false;
    socket.emit("resource:gather", resourceItem.id);
    showToast("اختفى المورد بعد إتمام الضربات!");
  }
}

const raycaster = new THREE.Raycaster();
canvas.addEventListener("click", (e) => {
  if (!isLoggedIn || e.button !== 0) return;

  if (!isPointerLocked && canvas.requestPointerLock) {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_) {}
  }

  const wheel = document.getElementById("buildWheel");
  if (wheel) wheel.style.display = "none";

  if (buildPreviewMesh && buildPreviewMesh.visible && hasBlueprintEquipped()) {
    placeStructureAt(selectedBuildPiece, buildPreviewPos.x, buildPreviewPos.y, buildPreviewPos.z, yaw);
    return;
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
      const resObj = serverResources.find((r) => r.id === resId);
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
      showToast("تم صنع مخطط بناء! ضعه في شريط الـ 5 واضغط زر الفأرة الأيمن");
    }
  });
});

function hasBlueprintEquipped() {
  const hot = hotbarSlots[activeHotbarIndex];
  return Boolean(hot && hot.type === "blueprint");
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
      opacity: 0.45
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
  const snapStep = 4.5;
  let tx = playerPos.x - Math.sin(yaw) * 4.8;
  let tz = playerPos.z - Math.cos(yaw) * 4.8;
  let ty = selectedBuildPiece === "ceiling" ? playerPos.y + 1.8 : Math.max(1.2, playerPos.y - 0.8);

  for (const st of structureMeshes) {
    const dx = tx - st.x;
    const dz = tz - st.z;
    if (Math.hypot(dx, dz) < 5.5) {
      if (Math.abs(dx) >= Math.abs(dz)) {
        tx = st.x + (dx >= 0 ? snapStep : -snapStep);
        tz = st.z;
      } else {
        tx = st.x;
        tz = st.z + (dz >= 0 ? snapStep : -snapStep);
      }
      if (selectedBuildPiece === "ceiling" || selectedBuildPiece === "wall") {
        ty = st.y + (selectedBuildPiece === "ceiling" ? 1.8 : 0);
      } else {
        ty = st.y;
      }
      break;
    }
  }

  return { x: tx, y: ty, z: tz };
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
  showToast(`تم بناء ${getItemLabel(kind)} بتلاصق تلقائي (5 خشب)`);
}

const buildWheel = document.getElementById("buildWheel");
canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (!isLoggedIn) return;
  if (!hasBlueprintEquipped()) {
    showToast("ضع (مخطط بناء) في خانة نشطة بشريط الـ 5 واضغط الزر الأيمن");
    return;
  }
  if (document.pointerLockElement === canvas && document.exitPointerLock) {
    try { document.exitPointerLock(); } catch (_) {}
  }
  if (buildWheel) {
    buildWheel.style.left = Math.min(window.innerWidth - 195, e.clientX) + "px";
    buildWheel.style.top = Math.min(window.innerHeight - 230, e.clientY) + "px";
    buildWheel.style.display = "block";
  }
});

document.querySelectorAll(".build-opt").forEach((optBtn) => {
  optBtn.addEventListener("click", () => {
    selectedBuildPiece = optBtn.getAttribute("data-piece") || "floor";
    if (buildWheel) buildWheel.style.display = "none";
    updateBuildPreviewVisibility();
    const pos = computeSnappedBuildPosition();
    placeStructureAt(selectedBuildPiece, pos.x, pos.y, pos.z, yaw);
  });
});

document.getElementById("placePreviewBtn")?.addEventListener("click", () => {
  if (!hasBlueprintEquipped()) {
    showToast("اختر مخطط بناء في شريط الـ 5 أولاً");
    return;
  }
  const pos = computeSnappedBuildPosition();
  placeStructureAt(selectedBuildPiece, pos.x, pos.y, pos.z, yaw);
});

function syncWorldResources(list) {
  serverResources = Array.isArray(list) ? list : [];

  resourceMeshes.forEach((mesh) => scene.remove(mesh));
  resourceMeshes.clear();

  serverResources.forEach((res, idx) => {
    const isl = ISLANDS[idx % ISLANDS.length];
    const angle = idx * 1.15;
    const dist = 7 + ((idx * 9) % (isl.radius - 10));
    const wx = isl.x + Math.cos(angle) * dist;
    const wz = isl.z + Math.sin(angle) * dist;
    res.meshX = wx;
    res.meshZ = wz;

    const group = new THREE.Group();
    if (res.type === "tree") {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.65, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x78350f })
      );
      trunk.position.y = 1.6;
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(2.1, 4.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x15803d })
      );
      crown.position.y = 4.6;
      group.add(trunk, crown);
    } else if (res.type === "stone") {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.5, 0),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 })
      );
      rock.position.y = 1.1;
      group.add(rock);
    } else if (res.type === "leaf") {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(1.3, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x84cc16 })
      );
      bush.position.y = 1.0;
      group.add(bush);
    } else {
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 2.6, 8),
        new THREE.MeshStandardMaterial({ color: 0xb45309 })
      );
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.7;
      group.add(log);
    }

    group.position.set(wx, isl.height - 0.2, wz);
    group.visible = Boolean(res.active);
    group.userData.resourceId = res.id;
    scene.add(group);
    resourceMeshes.set(res.id, group);
  });
}

function canStandAt(nx, nz) {
  if (Math.abs(nx) > 340 || Math.abs(nz) > 340) return false;

  for (const st of structureMeshes) {
    if (st.kind === "floor" || st.kind === "ceiling") continue;
    if (Math.hypot(nx - st.x, nz - st.z) < st.radius + 0.85) {
      return false;
    }
  }

  for (const res of serverResources) {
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

document.getElementById("chatForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("chatInput");
  const text = (input?.value || "").trim();
  if (!text) return;
  socket.emit("chat:message", text);
  input.value = "";
});

socket.on("world:init", (data) => {
  selfId = data.selfId;
  syncWorldResources(data.resources || []);
});

socket.on("resource:update", (updated) => {
  const idx = serverResources.findIndex((r) => r.id === updated.id);
  if (idx !== -1) serverResources[idx] = { ...serverResources[idx], ...updated };
  const mesh = resourceMeshes.get(updated.id);
  if (mesh) mesh.visible = Boolean(updated.active);
});

socket.on("resources:respawnAll", (list) => {
  resourceHitsMap.clear();
  syncWorldResources(list);
  showToast("تم إعادة ظهور الموارد في الجزر");
});

socket.on("chat:message", (msg) => {
  appendChat(`<strong>${msg.senderName}:</strong> ${msg.text}`);
});
socket.on("chat:system", (txt) => {
  appendChat(`<span style="color:#facc15;">• ${txt}</span>`);
});

const adminPanel = document.getElementById("adminPanel");
function toggleAdmin() {
  if (!adminPanel) return;
  adminPanel.style.display = adminPanel.style.display === "none" ? "block" : "none";
}
document.getElementById("adminToggleBtn")?.addEventListener("click", toggleAdmin);
window.addEventListener("keydown", (e) => {
  if (e.key === "F2") {
    e.preventDefault();
    toggleAdmin();
  }
});

document.getElementById("adminLoginBtn")?.addEventListener("click", () => {
  socket.emit("admin:login", document.getElementById("adminCodeInput")?.value || "");
});

socket.on("admin:auth", (res) => {
  const st = document.getElementById("adminStatusMsg");
  if (st) st.textContent = res.message || "";
  if (res.ok) {
    document.getElementById("adminLoginBox").style.display = "none";
    document.getElementById("adminControlsBox").style.display = "block";
  }
});

document.getElementById("adminRespawnBtn")?.addEventListener("click", () => {
  socket.emit("admin:command", { action: "respawn_now" });
});

document.getElementById("adminAnnounceBtn")?.addEventListener("click", () => {
  const text = (document.getElementById("adminAnnounceInput")?.value || "").trim();
  if (!text) return;
  socket.emit("admin:command", { action: "announce", text });
  document.getElementById("adminAnnounceInput").value = "";
});

document.getElementById("adminGiveBtn")?.addEventListener("click", () => {
  const item = document.getElementById("adminItemSelect")?.value || "wood";
  const amount = Number(document.getElementById("adminAmountInput")?.value) || 50;
  addItemToInventory(item, amount);
  showToast(`تمت إضافة ${amount} ${getItemLabel(item)}`);
});

document.getElementById("adminKickBtn")?.addEventListener("click", () => {
  const targetPlayerId = (document.getElementById("adminKickIdInput")?.value || "").trim();
  if (!targetPlayerId) return;
  socket.emit("admin:command", { action: "kick", targetPlayerId });
});

const clock = new THREE.Clock();
let lastSync = 0;

function animate(now) {
  const dt = clock.getDelta();

  dayTime = (dayTime + dt * 0.015) % 1;
  const daylight = Math.max(0.12, (Math.sin(dayTime * Math.PI * 2 - Math.PI / 2) + 1) / 2);
  scene.background.copy(NIGHT_SKY).lerp(DAY_SKY, daylight);
  scene.fog.color.copy(scene.background);
  hemiLight.intensity = 0.25 + daylight * 1.05;
  dirLight.intensity = 0.15 + daylight * 1.25;
  const isDay = daylight > 0.45;

  if (isLoggedIn) {
    const currentIsl = ISLANDS.find(
      (isl) => Math.hypot(playerPos.x - isl.x, playerPos.z - isl.z) <= isl.radius + 1.5
    );
    const isSwimming = !currentIsl;
    const speed = (isSwimming ? 11.5 : 14.0) * dt;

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

    const targetY = currentIsl ? currentIsl.height + 1.2 : 0.55;
    playerPos.y += (targetY - playerPos.y) * 0.2;

    const zoneLabel = currentIsl ? currentIsl.name : "سباحة في البحر";
    const timeLabel = isDay ? "النهار" : "الليل";
    const infoEl = document.getElementById("playerInfoText");
    if (infoEl) {
      infoEl.textContent = `اللاعب: ${playerName} | ${zoneLabel} | ${timeLabel}`;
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
      buildPreviewMesh.rotation.y = yaw;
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