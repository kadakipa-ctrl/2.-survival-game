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
const ADMIN_ONLY_NAME = "nouhe1VS1000";

const ALLOWED_MODELS = new Set([
  "character-medium.glb",
  "character-feminine.glb",
  "character-large.glb",
  "character-small.glb"
]);

const ALLOWED_SKINS = new Set([
  "human-masculine.png",
  "human-feminine.png",
  "shadow-creature.png",
  "zombie-masculine.png",
  "zombie-feminine.png"
]);

function normalizeCharacter(charData) {
  const model = ALLOWED_MODELS.has(charData?.model)
    ? charData.model
    : "character-medium.glb";
  const skin = ALLOWED_SKINS.has(charData?.skin)
    ? charData.skin
    : "human-masculine.png";
  return { model, skin };
}

app.use(express.static(path.join(__dirname, "public")));

const players = {};
const structures = [];
const gatheredResources = new Set();

function serializePlayer(id) {
  const p = players[id];
  if (!p) return null;
  return {
    id: p.id,
    name: p.name,
    isAdmin: p.isAdmin,
    x: p.x,
    y: p.y,
    hp: p.hp,
    character: p.character
  };
}

io.on("connection", (socket) => {
  players[socket.id] = {
    id: socket.id,
    name: "لاعب",
    isAdmin: false,
    x: 900,
    y: 650,
    hp: 70,
    character: {
      model: "character-medium.glb",
      skin: "human-masculine.png"
    }
  };

  // إرسال الحالة الكاملة للاعب الجديد ليرى الجميع وشخصياتهم
  socket.emit("world:init", {
    selfId: socket.id,
    players: Object.keys(players).map(serializePlayer).filter(Boolean),
    structures,
    gatheredResources: Array.from(gatheredResources)
  });

  // إبلاغ بقية اللاعبين بانضمام اللاعب الجديد
  socket.broadcast.emit("player:joined", serializePlayer(socket.id));

  socket.on("player:rename", (rawName) => {
    const p = players[socket.id];
    if (!p) return;
    const cleanName = String(rawName || "لاعب").trim().slice(0, 18) || "لاعب";
    p.isAdmin = cleanName === ADMIN_ONLY_NAME;
    p.name = p.isAdmin ? "مخفي" : cleanName;

    io.emit("player:joined", serializePlayer(socket.id));
  });

  // اختيار أو تغيير الشخصية وبثها لجميع اللاعبين
  socket.on("player:character", (charData) => {
    const p = players[socket.id];
    if (!p) return;
    p.character = normalizeCharacter(charData);

    io.emit("player:character", {
      id: socket.id,
      character: p.character
    });
  });

  // تحديث الحركة + الحفاظ على شخصية اللاعب في البث
  socket.on("player:move", (moveData) => {
    const p = players[socket.id];
    if (!p || !moveData) return;

    if (typeof moveData.x === "number" && Number.isFinite(moveData.x)) {
      p.x = moveData.x;
    }
    if (typeof moveData.y === "number" && Number.isFinite(moveData.y)) {
      p.y = moveData.y;
    }
    if (typeof moveData.hp === "number" && Number.isFinite(moveData.hp)) {
      p.hp = Math.max(0, Math.min(100, moveData.hp));
    }
    if (moveData.character) {
      p.character = normalizeCharacter(moveData.character);
    }

    socket.broadcast.emit("player:moved", serializePlayer(socket.id));
  });

  socket.on("player:attack", (payload) => {
    if (!payload || !payload.targetId) return;
    const target = players[payload.targetId];
    if (!target) return;

    const dmg = Math.max(1, Math.min(50, Number(payload.damage) || 3));
    target.hp = Math.max(0, target.hp - dmg);

    io.emit("player:damaged", {
      attackerId: socket.id,
      targetId: target.id,
      damage: dmg,
      hp: target.hp
    });

    if (target.hp <= 0) {
      target.hp = 70;
      target.x = 900;
      target.y = 650;
    }
  });

  socket.on("resource:gather", (resourceId) => {
    if (!resourceId) return;
    gatheredResources.add(String(resourceId));
    socket.broadcast.emit("resource:gathered", String(resourceId));
  });

  socket.on("build:structure", (structData) => {
    if (!structData || !structData.kind) return;
    const item = {
      kind: String(structData.kind),
      x: Number(structData.x) || 900,
      y: Number(structData.y) || 650,
      ownerId: socket.id
    };
    structures.push(item);
    socket.broadcast.emit("build:structure", item);
  });

  socket.on("chat:message", (text) => {
    const p = players[socket.id];
    if (!p) return;
    const cleanText = String(text || "").trim().slice(0, 240);
    if (!cleanText) return;

    socket.broadcast.emit("chat:message", {
      senderId: socket.id,
      senderName: p.isAdmin ? ADMIN_ONLY_NAME : p.name,
      text: cleanText
    });
  });

  socket.on("admin:command", (cmd) => {
    const p = players[socket.id];
    if (!p || !p.isAdmin || !cmd) return;

    if (cmd.action === "respawn_now") {
      gatheredResources.clear();
      io.emit("chat:system", "أعاد الأدمن إحياء جميع الموارد في الجزر.");
    } else if (cmd.action === "announce" && cmd.text) {
      io.emit("chat:system", `إعلان الإدارة: ${String(cmd.text).slice(0, 200)}`);
    }
  });

  socket.on("disconnect", () => {
    delete players[socket.id];
    socket.broadcast.emit("player:left", socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`KIOKA 3D server running on port ${PORT}`);
});