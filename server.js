const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));
app.use('/three', express.static(__dirname + '/node_modules/three/build'));

// غيّر هذا الرمز إلى رمز الأدمن الخاص بك
const ADMIN_SECRET = "kioka2026";

const accounts = {}; // { username: { password, isAdmin } }
const players = {};  // { socket.id: { x, y, z, yaw, name, hp, isAdmin, authed } }
const buildings = [];
const destroyedResources = [];

io.on('connection', (socket) => {
    players[socket.id] = { x: 0, y: 2, z: 5, yaw: 0, name: "ضيف", hp: 100, isAdmin: false, authed: false };

    socket.emit('initWorld', { players, buildings, destroyedResources });

    // تسجيل الدخول أو إنشاء حساب محمي بكلمة سر + التحقق من صلاحية الأدمن
    socket.on('authLogin', ({ username, password, adminCode }) => {
        const cleanName = (username || "").trim();
        const cleanPass = (password || "").trim();
        const cleanAdmin = (adminCode || "").trim();

        if (cleanName.length < 2 || cleanName.length > 15) {
            return socket.emit('authResult', { ok: false, msg: "اسم اللاعب يجب أن يكون بين 2 و 15 حرفاً." });
        }
        if (cleanPass.length < 4) {
            return socket.emit('authResult', { ok: false, msg: "كلمة السر يجب أن تكون 4 أحرف/أرقام على الأقل." });
        }

        const wantsAdmin = cleanAdmin.length > 0;
        if (wantsAdmin && cleanAdmin !== ADMIN_SECRET) {
            return socket.emit('authResult', { ok: false, msg: "رمز الأدمن غير صحيح!" });
        }

        if (!accounts[cleanName]) {
            accounts[cleanName] = { password: cleanPass, isAdmin: wantsAdmin };
        } else {
            if (accounts[cleanName].password !== cleanPass) {
                return socket.emit('authResult', { ok: false, msg: "هذا الاسم محجوز بكلمة سر أخرى! لا يمكن تقليد الحساب." });
            }
            if (wantsAdmin && cleanAdmin === ADMIN_SECRET) {
                accounts[cleanName].isAdmin = true;
            }
        }

        const isAdmin = !!accounts[cleanName].isAdmin;
        players[socket.id].name = cleanName;
        players[socket.id].isAdmin = isAdmin;
        players[socket.id].authed = true;

        socket.emit('authResult', { ok: true, name: cleanName, isAdmin });
        socket.broadcast.emit('newPlayer', { id: socket.id, player: players[socket.id] });
        io.emit('newChat', { name: "النظام", text: `دخل ${cleanName}${isAdmin ? " 👑" : ""} إلى الجزيرة`, isSystem: true });
    });

    socket.on('playerMovement', (data) => {
        const p = players[socket.id];
        if (!p || !p.authed) return;
        p.x = data.x;
        p.y = data.y;
        p.z = data.z;
        p.yaw = data.yaw;
        socket.broadcast.emit('playerMoved', { id: socket.id, ...p });
    });

    socket.on('buildObject', (item) => {
        const p = players[socket.id];
        if (!p || !p.authed) return;
        const record = {
            locked: false,
            pinCode: null,
            unlockedBy: item.owner ? [item.owner] : [],
            ...item,
            owner: p.name
        };
        buildings.push(record);
        socket.broadcast.emit('objectBuilt', record);
    });

    socket.on('lockObject', (data) => {
        const p = players[socket.id];
        if (!p || !p.authed) return;
        const b = buildings.find(x => x.id === data.id);
        if (b) {
            b.locked = true;
            b.pinCode = data.pinCode;
            b.unlockedBy = data.unlockedBy || [];
        }
        socket.broadcast.emit('objectLocked', data);
    });

    socket.on('destroyResource', (resId) => {
        const p = players[socket.id];
        if (!p || !p.authed) return;
        if (!destroyedResources.includes(resId)) {
            destroyedResources.push(resId);
            socket.broadcast.emit('resourceDestroyed', resId);
        }
    });

    socket.on('attackPlayer', (data) => {
        const p = players[socket.id];
        const target = players[data.targetId];
        if (!p || !p.authed || !target || !target.authed) return;
        target.hp -= data.damage;
        if (target.hp <= 0) {
            target.hp = 100;
            target.x = 0; target.z = 5;
            io.emit('playerKilled', { victimId: data.targetId, victimName: target.name, killerName: p.name });
        }
        io.emit('updateHp', { id: data.targetId, hp: target.hp });
    });

    socket.on('chatMessage', (msg) => {
        const p = players[socket.id];
        if (!p || !p.authed) return;
        const text = String(msg || "").trim();
        if (!text) return;

        // أوامر الأدمن في الشات
        if (text.startsWith("/")) {
            if (!p.isAdmin) {
                return socket.emit('newChat', { name: "النظام", text: "هذا الأمر متاح للأدمن فقط.", isSystem: true });
            }
            if (text === "/heal") {
                p.hp = 100;
                socket.emit('adminCommand', { cmd: "heal", hp: 100 });
                return socket.emit('newChat', { name: "أدمن", text: "تمت استعادة صحتك إلى 100.", isSystem: true });
            }
            if (text === "/spawn") {
                socket.emit('adminCommand', { cmd: "spawn" });
                return socket.emit('newChat', { name: "أدمن", text: "تمت إعادتك إلى نقطة البداية.", isSystem: true });
            }
            if (text === "/clearworld") {
                buildings.length = 0;
                io.emit('worldCleared');
                return io.emit('newChat', { name: "أدمن", text: "تم مسح جميع المباني في العالم بواسطة الأدمن.", isSystem: true });
            }
            return socket.emit('newChat', { name: "أدمن", text: "الأوامر المتاحة: /heal , /spawn , /clearworld", isSystem: true });
        }

        io.emit('newChat', { name: p.name, text, isAdmin: p.isAdmin });
    });

    socket.on('disconnect', () => {
        const p = players[socket.id];
        delete players[socket.id];
        io.emit('playerDisconnected', socket.id);
        if (p && p.authed) {
            io.emit('newChat', { name: "النظام", text: `غادر ${p.name} الجزيرة`, isSystem: true });
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('السيرفر المطور يعمل بنجاح!'));