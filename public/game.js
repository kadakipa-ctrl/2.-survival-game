const socket = io();

// إعداد مشهد Three.js ثلاثي الأبعاد ومنظور الشخص الأول
const canvas = document.getElementById("gameCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a2540);
scene.fog = new THREE.FogExp2(0x0a2540, 0.0045);

const camera = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  600
);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// إضاءة ثلاثية الأبعاد
const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.15);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
dirLight.position.set(80, 120, 60);
scene.add(dirLight);

// بحر واسع ثلاثي الأبعاد
const seaGeo = new THREE.PlaneGeometry(1400, 1400);
const seaMat = new THREE.MeshStandardMaterial({
  color: 0x0b3b60,
  roughness: 0.35,
  metalness: 0.25
});
const seaMesh = new THREE.Mesh(seaGeo, seaMat);
seaMesh.rotation.x = -Math.PI / 2;
seaMesh.position.y = -0.5;
scene.add(seaMesh);

// جزر متباعدة بوضوح (الجزيرة الأولى في الوسط كبداية للاعب)
const ISLANDS = [
  { id: "isl-center", name: "جزيرة البداية", x: 0, z: 0, radius: 52, height: 2.2, color: 0x2d6a4f, hillRadius: 18, hillHeight: 5.2 },
  { id: "isl-north", name: "الجزيرة الشمالية", x: 0, z: -155, radius: 44, height: 2.0, color: 0x2b6cb0, hillRadius: 15, hillHeight: 4.6 },
  { id: "isl-east", name: "الجزيرة الشرقية", x: 160, z: 10, radius: 46, height: 2.1, color: 0x2f855a, hillRadius: 16, hillHeight: 5.0 },
  { id: "isl-west", name: "الجزيرة الغربية", x: -165, z: 25, radius: 42, height: 2.0, color: 0x4a5568, hillRadius: 14, hillHeight: 4.8 },
  { id: "isl-south", name: "الجزيرة الجنوبية", x: -15, z: 165, radius: 48, height: 2.2, color: 0x38a169, hillRadius: 17, hillHeight: 5.4 }
];

const islandColliders = [];

for (const isl of ISLANDS) {
  // قاعدة رملية
  const sandGeo = new THREE.CylinderGeometry(isl.radius + 3.5, isl.radius + 5.5, 1.4, 36);
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.85 });
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.position.set(isl.x, -0.1, isl.z);
  scene.add(sandMesh);

  // جسم الجزيرة
  const landGeo = new THREE.CylinderGeometry(isl.radius, isl.radius + 2.2, isl.height, 36);
  const landMat = new THREE.MeshStandardMaterial({ color: isl.color, roughness: 0.8 });
  const landMesh = new THREE.Mesh(landGeo, landMat);
  landMesh.position.set(isl.x, isl.height / 2 - 0.2, isl.z);
  scene.add(landMesh);

  // هضبة داخل الجزيرة
  const hillGeo = new THREE.CylinderGeometry(isl.hillRadius * 0.72, isl.hillRadius, isl.hillHeight, 24);
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  const hillMesh = new THREE.Mesh(hillGeo, hillMat);
  hillMesh.position.set(isl.x, isl.height + isl.hillHeight / 2 - 0.4, isl.z);
  scene.add(hillMesh);

  islandColliders.push({ x: isl.x, z: isl.z, radius: isl.radius });
}

// اليد ثلاثية الأبعاد للمنظور الأول عند اختيار خانة فارغة في شريط الـ 5 خانات
const handGroup = new THREE.Group();
const armMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.55), armMat);
armMesh.position.set(0.32, -0.28, -0.52);
armMesh.rotation.set(0.2, -0.2, 0);
handGroup.add(armMesh);
camera.add(handGroup);
scene.add(camera);

// حالة اللاعب والحقيبة والموارد والمباني
let isLoggedIn = false;
let playerName = "";
let selfId = null;
let serverResources = [];
const resourceMeshes = new Map();
const structureMeshes = new Map();
const droppedItemMeshes = [];
const remotePlayerMeshes = new Map();

// البداية بحجر واحد فقط داخل شريط الخانات الخمس (5 خانات)
const HOTBAR_SIZE = 5;
const BAG_SIZE = 15;

let hotbarSlots = [
  { type: "starter_stone", count: 1 }, // الحجر الأولي الذي تستيقظ به
  null,
  null,
  null,
  null
];
let activeHotbarIndex = 0;

// حقيبة الـ 15 خانة (منفصلة وقابلة للسحب والتنقل والرمي بحرية)
let bag15Slots = Array.from({ length: BAG_SIZE }, () => null);
let selectedBagIndex = 0;
let tabDrawerOpen = false;

// إحداثيات اللاعب في العالم (يبدأ في وسط الجزيرة الأولى عند الدخول)
const playerPos = { x: 0, y: 2.0, z: 0 };
let yaw = 0;
let pitch = -0.08;
let isDraggingLook = false;
let lastPointer = { x: 0, y: 0 };
let handSwingTimer = 0;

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

// إضافة غرض إلى الحقيبة (15 خانة) أو شريط الـ 5 خانات عند الحاجة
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

// رمي غرض في العالم ثلاثي الأبعاد
function spawnDroppedWorldItem(type, count) {
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const dx = playerPos.x + forwardX * 3.2;
  const dz = playerPos.z + forwardZ * 3.2;

  const geo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const colorMap = {
    wood: 0xb45309,
    leaf: 0x65a30d,
    stone: 0x94a3b8,
    rope: 0xd97706,
    axe: 0x38bdf8,
    pickaxe: 0xf59e0b,
    blueprint: 0xf8fafc
  };
  const mat = new THREE.MeshStandardMaterial({ color: colorMap[type] || 0xe2e8f0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(dx, playerPos.y - 0.5, dz);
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
  // تحديث شريط الـ 5 خانات السفلي
  const hotbarEl = document.getElementById("hotbar");
  if (hotbarEl) {
    hotbarEl.innerHTML = "";
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const slot = hotbarSlots[i];
      const div = document.createElement("div");
      div.className = "hot-slot" + (i === activeHotbarIndex ? " active" : "");
      div.innerHTML = `
        <span class="slot-key">${i + 1}</span>
        <span class="slot-title">${slot ? getItemLabel(slot.type) : "يد (فارغ)"}</span>
        <span class="slot-sub">${slot ? "x" + slot.count : ""}</span>
      `;
      div.addEventListener("click", () => {
        activeHotbarIndex = i;
        renderAllSlots();
      });
      hotbarEl.appendChild(div);
    }
  }

  // تحديث حقيبة الـ 15 خانة اليسرى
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

  // إظهار اليد عندما تكون الخانة المختارة في شريط الـ 5 خانات فارغة
  const currentHot = hotbarSlots[activeHotbarIndex];
  handGroup.visible = !currentHot;

  const quickEl = document.getElementById("quickCountsText");
  if (quickEl) {
    quickEl.textContent =
      `خشب: ${getTotalItemCount("wood")} | ورق: ${getTotalItemCount("leaf")} | ` +
      `حجر: ${getTotalItemCount("stone")} | حبال: ${getTotalItemCount("rope")}`;
  }
}

// منطقة رمي الأغراض من الحقيبة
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

// تسجيل الدخول من شاشة البداية
const loginForm = document.getElementById("loginForm");
loginForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const nameVal = (document.getElementById("loginName")?.value || "").trim();
  const passVal = (document.getElementById("loginPass")?.value || "").trim();
  const errEl = document.getElementById("loginError");

  if (!nameVal || passVal.length < 3) {
    if (errEl) errEl.textContent = "أدخل اسماً وكلمة مرور (3 أحرف على الأقل)";
    return;
  }

  playerName = nameVal;
  isLoggedIn = true;

  // وضع اللاعب في وسط الجزيرة الأولى
  playerPos.x = 0;
  playerPos.y = 2.1;
  playerPos.z = 0;

  document.getElementById("loginOverlay").style.display = "none";
  document.getElementById("hudRoot").style.display = "block";
  document.getElementById("playerInfoText").textContent = `اللاعب: ${playerName} | الجزيرة: جزيرة البداية`;

  renderAllSlots();
  socket.emit("player:rename", playerName);
  socket.emit("player:move", { x: playerPos.x * 10 + 900, y: playerPos.z * 10 + 650 });
  showToast("أهلاً بك في وسط جزيرة البداية! لديك 1 حجر فقط");
});

// التحكم بلوحة المفاتيح و Tab
window.addEventListener("keydown", (e) => {
  if (!isLoggedIn) return;
  if (document.activeElement && ["INPUT", "SELECT"].includes(document.activeElement.tagName)) {
    return;
  }

  if (e.key === "Tab") {
    e.preventDefault();
    tabDrawerOpen = !tabDrawerOpen;
    document.getElementById("leftBagDrawer").style.display = tabDrawerOpen ? "block" : "none";
    document.getElementById("rightCraftDrawer").style.display = tabDrawerOpen ? "block" : "none";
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

// تحريك المنظور الأول بالماوس
canvas.addEventListener("mousedown", (e) => {
  if (!isLoggedIn) return;
  if (e.button === 0) {
    isDraggingLook = true;
    lastPointer = { x: e.clientX, y: e.clientY };
    document.getElementById("buildWheel").style.display = "none";
  }
});

window.addEventListener("mouseup", () => {
  isDraggingLook = false;
});

window.addEventListener("mousemove", (e) => {
  if (!isDraggingLook || !isLoggedIn) return;
  const dx = e.clientX - lastPointer.x;
  const dy = e.clientY - lastPointer.y;
  lastPointer = { x: e.clientX, y: e.clientY };

  yaw -= dx * 0.0045;
  pitch -= dy * 0.0035;
  pitch = Math.max(-1.1, Math.min(1.1, pitch));
});

// حساب كمية التجميع حسب الأداة المستخدمة:
// - الحجر الأولي (starter_stone): يجمع حجر وخشب بكمية قليلة
// - الفأس (axe): يجمع حجر فقط بكمية أكبر من الحجر الأولي
// - المعول (pickaxe): يجمع حجر فقط بكمية أكبر من الفأس
function gatherWithEquippedTool(resourceItem) {
  const equipped = hotbarSlots[activeHotbarIndex] || bag15Slots[selectedBagIndex];
  const toolType = equipped ? equipped.type : "hand";
  const rType = resourceItem.type;

  handSwingTimer = 0.25;

  if (toolType === "axe") {
    if (rType === "stone" || rType === "tree" || rType === "wood") {
      addItemToInventory("stone", 4);
      showToast("جمعت 4 حجر بالفأس (حجر فقط)");
      return true;
    }
    showToast("الفأس يجمع الحجر فقط");
    return false;
  }

  if (toolType === "pickaxe") {
    if (rType === "stone" || rType === "tree" || rType === "wood") {
      addItemToInventory("stone", 8);
      showToast("جمعت 8 حجر بالمعول (حجر فقط)");
      return true;
    }
    showToast("المعول يجمع الحجر فقط");
    return false;
  }

  // الحجر الأولي أو اليد: يجمع حجر وخشب بكمية قليلة، أو ورق/حجر حسب المورد
  if (rType === "leaf") {
    addItemToInventory("leaf", 1);
    showToast("جمعت 1 ورق");
    return true;
  }
  if (rType === "stone") {
    addItemToInventory("stone", 1);
    showToast("جمعت 1 حجر (كمية قليلة)");
    return true;
  }
  // شجر أو خشب: يعطي خشب (أو حجر وخشب بكمية قليلة)
  addItemToInventory("wood", 1);
  if (toolType === "starter_stone") {
    addItemToInventory("stone", 1);
    showToast("جمعت 1 خشب + 1 حجر بالحجر الأولي");
  } else {
    showToast("جمعت 1 خشب");
  }
  return true;
}

// النقر بالزر الأيسر للتجميع أو التقاط غرض مرمي
const raycaster = new THREE.Raycaster();
canvas.addEventListener("click", (e) => {
  if (!isLoggedIn || e.button !== 0) return;

  const ndc = new THREE.Vector2(
    (e.clientX / window.innerWidth) * 2 - 1,
    -(e.clientY / window.innerHeight) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);

  // التحقق من موارد الجزر ثلاثية الأبعاد
  const activeMeshes = [];
  resourceMeshes.forEach((mesh, id) => {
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
          gatherWithEquippedTool(resObj);
          socket.emit("resource:gather", resId);
        } else {
          showToast("اقترب أكثر من المورد للتجميع");
        }
      }
    }
  }
});

// الصنع من قائمة اليمين عند ضغط Tab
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
      showToast("تم صنع مخطط بناء! اضغط زر الفأرة الأيمن للبناء");
    }
  });
});

// النقر بالزر الأيمن لإظهار خيارات البناء إذا كان لديك مخطط بناء
const buildWheel = document.getElementById("buildWheel");
canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (!isLoggedIn) return;
  if (getTotalItemCount("blueprint") < 1) {
    showToast("اصنع (مخطط بناء) أولاً من قائمة الصنع (Tab)");
    return;
  }
  buildWheel.style.left = Math.min(window.innerWidth - 190, e.clientX) + "px";
  buildWheel.style.top = Math.min(window.innerHeight - 210, e.clientY) + "px";
  buildWheel.style.display = "block";
});

// بناء (جدار، أرضية، سقف، إطار باب، باب) كل واحدة بـ 5 خشب ومع تصادم
function createStructureMesh3D(kind, x, y, z, rotY = 0) {
  let geo;
  let color = 0xb45309;
  if (kind === "wall") {
    geo = new THREE.BoxGeometry(4.5, 3.6, 0.5);
    color = 0x92400e;
  } else if (kind === "floor") {
    geo = new THREE.BoxGeometry(4.5, 0.35, 4.5);
    color = 0xa16207;
  } else if (kind === "ceiling") {
    geo = new THREE.BoxGeometry(4.6, 0.35, 4.6);
    color = 0x78350f;
  } else if (kind === "doorframe") {
    geo = new THREE.BoxGeometry(4.5, 3.6, 0.45);
    color = 0xd97706;
  } else {
    geo = new THREE.BoxGeometry(2.4, 3.3, 0.35);
    color = 0xca8a04;
  }

  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  scene.add(mesh);

  return { mesh, x, z, radius: 2.3, kind };
}

document.querySelectorAll(".build-opt").forEach((optBtn) => {
  optBtn.addEventListener("click", () => {
    const piece = optBtn.getAttribute("data-piece");
    buildWheel.style.display = "none";

    if (!consumeItem("wood", 5)) {
      showToast("تحتاج 5 خشب لبناء " + getItemLabel(piece));
      return;
    }

    const bx = playerPos.x - Math.sin(yaw) * 4.5;
    const bz = playerPos.z - Math.cos(yaw) * 4.5;
    const by = piece === "ceiling" ? playerPos.y + 1.8 : playerPos.y - 0.8;

    const item = createStructureMesh3D(piece, bx, by, bz, yaw);
    structureMeshes.set(`${Date.now()}-${Math.random()}`, item);
    socket.emit("build:structure", { kind: piece, x: bx * 10 + 900, y: bz * 10 + 650 });
    showToast(`تم بناء ${getItemLabel(piece)} (5 خشب)`);
  });
});

// بناء وتحديث شبكات الموارد في الجزر المتباعدة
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

// فحص التصادم مع الجزر والموارد والمباني
function canStandAt(nx, nz) {
  // يجب أن يكون اللاعب داخل إحدى الجزر (تصادم حواف الجزر مع البحر)
  const onAnyIsland = islandColliders.some(
    (isl) => Math.hypot(nx - isl.x, nz - isl.z) <= isl.radius - 1.2
  );
  if (!onAnyIsland) return false;

  // تصادم مع المباني
  for (const st of structureMeshes.values()) {
    if (st.kind === "floor" || st.kind === "ceiling") continue;
    if (Math.hypot(nx - st.x, nz - st.z) < st.radius + 0.9) {
      return false;
    }
  }

  // تصادم مع الموارد النشطة
  for (const res of serverResources) {
    if (!res.active) continue;
    if (Math.hypot(nx - res.meshX, nz - res.meshZ) < 1.55) {
      return false;
    }
  }

  return true;
}

// الدردشة والأدمن (F2 / KIOKA2026)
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
  syncWorldResources(list);
  showToast("تم إعادة ظهور الموارد في الجزر");
});

socket.on("chat:message", (msg) => {
  appendChat(`<strong>${msg.senderName}:</strong> ${msg.text}`);
});
socket.on("chat:system", (txt) => {
  appendChat(`<span style="color:#facc15;">• ${txt}</span>`);
});

// لوحة الأدمن F2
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
  document.getElementById("adminStatusMsg").textContent = res.message || "";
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

// حلقة الرسم ثلاثية الأبعاد
const clock = new THREE.Clock();
let lastSync = 0;

function animate(now) {
  const dt = clock.getDelta();

  if (isLoggedIn) {
    const speed = 13.5 * dt;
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

    // تحديد اسم الجزيرة الحالية
    const currentIsl = ISLANDS.find(
      (isl) => Math.hypot(playerPos.x - isl.x, playerPos.z - isl.z) <= isl.radius + 3
    );
    document.getElementById("playerInfoText").textContent =
      `اللاعب: ${playerName} | الجزيرة: ${currentIsl ? currentIsl.name : "البحر"}`;

    // التقاط الأغراض المرمية عند الاقتراب منها
    for (let i = droppedItemMeshes.length - 1; i >= 0; i--) {
      const d = droppedItemMeshes[i];
      if (Math.hypot(d.mesh.position.x - playerPos.x, d.mesh.position.z - playerPos.z) < 2.6) {
        addItemToInventory(d.type, d.count);
        scene.remove(d.mesh);
        droppedItemMeshes.splice(i, 1);
      }
    }

    // حركة اليد في المنظور الأول عند التجميع
    if (handSwingTimer > 0) {
      handSwingTimer -= dt;
      armMesh.rotation.x = 0.2 - Math.sin((0.25 - handSwingTimer) * 14) * 0.7;
    } else {
      armMesh.rotation.x = 0.2;
    }

    // ضبط كاميرا المنظور الشخصي
    camera.position.set(playerPos.x, playerPos.y + 1.4, playerPos.z);
    camera.rotation.order = "YXZ";
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

renderAllSlots();
requestAnimationFrame(animate);