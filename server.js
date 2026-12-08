const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

const PORT = process.env.PORT || 3000;
const ADMIN_SECRET_CODE = "KIOKA2026";
const RESPAWN_INTERVAL_MS = 2 * 60 * 1000; // كل دقيقتين

const PUBLIC_DIR = path.join(__dirname, "public");
app.use(express.static(PUBLIC_DIR));

app.get("/", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

const GATHER_YIELD = {
  tree: { wood: 1, leaf: 1 },
  wood: { wood: 1 },
  leaf: { leaf: 1 },
  stone: { stone: 1 }
};

function createInitialResources() {
  const types = ["tree", "wood", "leaf", "stone"];
  const list = [];
  for (let i = 0; i < 48; i++) {
    const type = types[i % types.length];
    list.push({
      id: `res-${i + 1}`,
      type,
      x: 120 + ((i * 137) % 1560),
      y: 120 + ((i * 193) % 1060),
      active: true
    });
  }
  return list;
}

let worldResources = createInitialResources();
let players = {};
let structures = [];
let doors = [];

function respawnAllResources() {
  worldResources = worldResources.map((r) => ({ ...r, active: true }));
  io.emit("resources:respawnAll", worldResources);
  io.emit("chat:system", "تم إعادة ظهور (ريسبون) الشجر والخشب والورق والحجر!");
}

setInterval(respawnAllResources, RESPAWN_INTERVAL_MS);

io.on("connection", (socket) => {
  socket.data.isAdmin = false;

  const newPlayer = {
    id: socket.id,
    name: `لاعب_${socket.id.slice(0, 4)}`,
    x: 400 + Math.floor(Math.random() * 250),
    y: 350 + Math.floor(Math.random() * 200),
    color: `hsl(${Math.floor(Math.random() * 360)}, 75%, 58%)`
  };
  players[socket.id] = newPlayer;

  socket.emit("world:init", {
    selfId: socket.id,
    players,
    resources: worldResources,
    structures,
    doors
  });

  socket.broadcast.emit("player:joined", newPlayer);
  io.emit("chat:system", `انضم ${newPlayer.name} إلى العالم`);

  socket.on("player:rename", (rawName) => {
    const clean = String(rawName || "").trim().slice(0, 18);
    if (!clean || !players[socket.id]) return;
    const oldName = players[socket.id].name;
    players[socket.id].name = clean;
    io.emit("player:updated", players[socket.id]);
    io.emit("chat:system", `${oldName} أصبح اسمه ${clean}`);
  });

  socket.on("player:move", (pos) => {
    const p = players[socket.id];
    if (!p || !pos) return;
    if (typeof pos.x === "number" && typeof pos.y === "number") {
      p.x = Math.max(20, Math.min(1780, pos.x));
      p.y = Math.max(20, Math.min(1280, pos.y));
      socket.broadcast.emit("player:moved", { id: socket.id, x: p.x, y: p.y });
    }
  });

  socket.on("chat:message", (text) => {
    const clean = String(text || "").trim().slice(0, 200);
    if (!clean || !players[socket.id]) return;
    io.emit("chat:message", {
      id: Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      senderId: socket.id,
      senderName: players[socket.id].name,
      text: clean,
      time: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })
    });
  });

  socket.on("resource:gather", (resourceId) => {
    const target = worldResources.find((r) => r.id === resourceId);
    if (!target || !target.active) return;

    target.active = false;
    const reward = GATHER_YIELD[target.type] || { wood: 1 };

    socket.emit("inventory:add", reward);
    io.emit("resource:update", target);
  });

  socket.on("build:structure", (data = {}) => {
    const p = players[socket.id];
    if (!p) return;
    const kind = data.kind === "wall" ? "wall" : "floor";
    const item = {
      id: "str-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      kind,
      x: typeof data.x === "number" ? data.x : p.x + 30,
      y: typeof data.y === "number" ? data.y : p.y,
      ownerName: p.name
    };
    structures.push(item);
    io.emit("structure:added", item);
  });

  socket.on("door:create", (data = {}) => {
    const p = players[socket.id];
    if (!p) return;
    const code = String(data.code || "").replace(/\D/g, "").slice(0, 5);
    if (code.length !== 5) {
      socket.emit("door:status", { ok: false, message: "يجب إدخال رمز من 5 أرقام" });
      return;
    }
    const door = {
      id: "door-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      x: typeof data.x === "number" ? data.x : p.x + 35,
      y: typeof data.y === "number" ? data.y : p.y,
      code,
      isOpen: false,
      ownerName: p.name
    };
    doors.push(door);
    io.emit("door:added", {
      id: door.id,
      x: door.x,
      y: door.y,
      isOpen: door.isOpen,
      ownerName: door.ownerName
    });
    socket.emit("door:status", { ok: true, message: `تم إنشاء باب مقفل برمز (${code})` });
  });

  socket.on("door:toggle", ({ doorId, code }) => {
    const door = doors.find((d) => d.id === doorId);
    if (!door) return;
    const cleanCode = String(code || "").trim();
    if (cleanCode === door.code) {
      door.isOpen = !door.isOpen;
      io.emit("door:updated", { id: door.id, isOpen: door.isOpen });
      socket.emit("door:status", {
        ok: true,
        message: door.isOpen ? "تم فتح الباب بالرمز الصحيح" : "تم إغلاق الباب"
      });
    } else {
      socket.emit("door:status", { ok: false, message: "رمز الباب خاطئ (مطلوب 5 أرقام)" });
    }
  });

  socket.on("admin:login", (code) => {
    if (String(code || "").trim() === ADMIN_SECRET_CODE) {
      socket.data.isAdmin = true;
      socket.emit("admin:auth", { ok: true, message: "تم تفعيل صلاحية الأدمن" });
    } else {
      socket.emit("admin:auth", { ok: false, message: "رمز الأدمن غير صحيح" });
    }
  });

  socket.on("admin:command", (payload = {}) => {
    if (!socket.data.isAdmin) {
      socket.emit("admin:error", "هذه الميزة للأدمن فقط");
      return;
    }

    const { action, targetPlayerId, text, item, amount } = payload;

    if (action === "respawn_now") {
      respawnAllResources();
    } else if (action === "announce" && text) {
      io.emit("chat:system", `[إعلان الأدمن]: ${String(text).slice(0, 140)}`);
    } else if (action === "give_item" && item) {
      const qty = Math.max(1, Math.min(20, Number(amount) || 1));
      const receiverId = targetPlayerId || socket.id;
      io.to(receiverId).emit("inventory:add", { [item]: qty });
    } else if (action === "kick" && targetPlayerId) {
      const targetSocket = io.sockets.sockets.get(targetPlayerId);
      if (targetSocket) {
        targetSocket.emit("admin:kicked", "تم طردك بواسطة الأدمن");
        targetSocket.disconnect(true);
      }
    }
  });

  socket.on("disconnect", () => {
    const p = players[socket.id];
    if (p) {
      delete players[socket.id];
      io.emit("player:left", socket.id);
      io.emit("chat:system", `غادر ${p.name} العالم`);
    }
  });
});

server.listen(PORT, () => {
  console.log(`KIOKA server running on port ${PORT}`);
});