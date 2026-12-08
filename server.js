const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));
app.use('/three', express.static(__dirname + '/node_modules/three/build'));

const ADMIN_SECRET = "kada1509";

const accounts = {}; // { username: { password, isAdmin } }
const bannedAccounts = {}; // { username: { until: timestampOrNull, reason: string } }
const players = {};  // { socket.id: { x, y, z, yaw, name, hp, isAdmin, authed, godMode, rainbow } }
const buildings = [];
const destroyedResources = [];

function parseDurationMs(raw) {
    if (!raw) return 3600 * 1000;
    const s = String(raw).trim().toLowerCase();
    if (s === "perm" || s === "forever" || s === "دائم") return null;
    const m = s.match(/^(\d+)\s*(s|sec|m|min|h|hour|d|day|w|week|y|year|عام|يوم|ساعة|ساه)?$/);
    if (!m) return 3600 * 1000;
    const val = parseInt(m[1], 10);
    const unit = m[2] || "h";
    if (["s", "sec"].includes(unit)) return val * 1000;
    if (["m", "min"].includes(unit)) return val * 60 * 1000;
    if (["h", "hour", "ساعة", "ساه"].includes(unit)) return val * 3600 * 1000;
    if (["d", "day", "يوم"].includes(unit)) return val * 86400 * 1000;
    if (["w", "week"].includes(unit)) return val * 7 * 86400 * 1000;
    if (["y", "year", "عام"].includes(unit)) return val * 365 * 86400 * 1000;
    return val * 3600 * 1000;
}

function formatRemaining(ms) {
    if (ms === null) return "دائم";
    const sec = Math.max(1, Math.ceil(ms / 1000));
    if (sec < 60) return `${sec} ثانية`;
    const min = Math.ceil(sec / 60);
    if (min < 60) return `${min} دقيقة`;
    const hr = Math.ceil(min / 60);
    if (hr < 48) return `${hr} ساعة`;
    const days = Math.ceil(hr / 24);
    if (days < 365) return `${days} يوم`;
    return `${Math.ceil(days / 365)} عام`;
}

function getActiveBan(username) {
    const b = bannedAccounts[username];
    if (!b) return null;
    if (b.until === null) return { permanent: true, reason: b.reason };
    const rem = b.until - Date.now();
    if (rem <= 0) {
        delete bannedAccounts[username];
        return null;
    }
    return { permanent: false, remainingMs: rem, reason: b.reason };
}

io.on('connection', (socket) => {
    players[socket.id] = {
        x: 0, y: 2, z: 5, yaw: 0,
        name: "ضيف", hp: 100,
        isAdmin: false, authed: false, godMode: false, rainbow: false
    };

    socket.emit('initWorld', { players, buildings, destroyedResources });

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

        const banInfo = getActiveBan(cleanName);
        if (banInfo) {
            const durText = banInfo.permanent ? "دائم" : formatRemaining(banInfo.remainingMs);
            return socket.emit('authResult', { ok: false, msg: `حسابك محظور (${durText}).` });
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
        players[socket.id].rainbow = isAdmin;
        players[socket.id].godMode = isAdmin;
        players[socket.id].authed = true;

        socket.emit('authResult', {
            ok: true,
            name: cleanName,
            isAdmin,
            godMode: players[socket.id].godMode,
            rainbow: players[socket.id].rainbow
        });
        socket.broadcast.emit('newPlayer', { id: socket.id, player: players[socket.id] });
        io.emit('newChat', {
            name: "النظام",
            text: `دخل ${cleanName}${isAdmin ? " 👑" : ""} إلى الجزيرة`,
            isSystem: true,
            rainbow: isAdmin
        });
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
        if (target.godMode) return;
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

        if (text.startsWith("/")) {
            if (!p.isAdmin) {
                return socket.emit('newChat', { name: "النظام", text: "هذا الأمر متاح للأدمن فقط.", isSystem: true });
            }

            const body = text.slice(1).trim();
            const lower = body.toLowerCase();

            // /give wood 1000 أو /givewood1000 أو /give spear 1
            const giveMatch = lower.match(/^give\s*([a-z0-9_]+?)\s*(\d*)$/);
            if (giveMatch) {
                const rawItem = giveMatch[1];
                const qty = giveMatch[2] ? Math.max(1, Math.min(100000, parseInt(giveMatch[2], 10))) : 100;
                socket.emit('adminCommand', { cmd: "give", item: rawItem, qty });
                return socket.emit('newChat', { name: "أدمن", text: `تم إعطاؤك (${qty}) من ${rawItem}.`, isSystem: true });
            }

            // /ban اسم_اللاعب 1h أو 1d أو 1y أو perm
            if (lower.startsWith("ban ")) {
                const parts = body.slice(4).trim().split(/\s+/);
                const targetName = (parts[0] || "").trim();
                const durArg = parts[1] || "1h";
                if (!targetName) {
                    return socket.emit('newChat', { name: "أدمن", text: "الاستخدام: /ban اسم_اللاعب 1h|1d|1y|perm", isSystem: true });
                }
                const ms = parseDurationMs(durArg);
                bannedAccounts[targetName] = {
                    until: ms === null ? null : Date.now() + ms,
                    reason: "Banned by admin"
                };

                for (const [sid, pl] of Object.entries(players)) {
                    if (pl.name === targetName) {
                        io.to(sid).emit('bannedKick', { msg: `تم حظرك لمدة: ${formatRemaining(ms)}` });
                        const targetSock = io.sockets.sockets.get(sid);
                        if (targetSock) targetSock.disconnect(true);
                    }
                }
                return io.emit('newChat', {
                    name: "النظام",
                    text: `تم حظر ${targetName} لمدة (${formatRemaining(ms)}) بواسطة الأدمن.`,
                    isSystem: true
                });
            }

            if (lower === "godmode" || lower === "god") {
                p.godMode = !p.godMode;
                if (p.godMode) p.hp = 100;
                socket.emit('adminCommand', { cmd: "godmode", enabled: p.godMode, hp: p.hp });
                return socket.emit('newChat', {
                    name: "أدمن",
                    text: p.godMode ? "تم تفعيل God Mode (صحتك لا تنقص أبداً)." : "تم إيقاف God Mode.",
                    isSystem: true
                });
            }

            if (lower === "rainbow") {
                p.rainbow = !p.rainbow;
                socket.emit('adminCommand', { cmd: "rainbow", enabled: p.rainbow });
                io.emit('playerStateSync', { id: socket.id, rainbow: p.rainbow, godMode: p.godMode });
                return socket.emit('newChat', {
                    name: "أدمن",
                    text: p.rainbow ? "تم تفعيل ألوان قوس قزح لحسابك." : "تم إيقاف ألوان قوس قزح.",
                    isSystem: true
                });
            }

            if (lower === "heal") {
                p.hp = 100;
                socket.emit('adminCommand', { cmd: "heal", hp: 100 });
                return socket.emit('newChat', { name: "أدمن", text: "تمت استعادة صحتك إلى 100.", isSystem: true });
            }

            if (lower === "spawn") {
                socket.emit('adminCommand', { cmd: "spawn" });
                return socket.emit('newChat', { name: "أدمن", text: "تمت إعادتك إلى نقطة البداية.", isSystem: true });
            }

            if (lower === "clearworld") {
                buildings.length = 0;
                io.emit('worldCleared');
                return io.emit('newChat', { name: "أدمن", text: "تم مسح جميع المباني في العالم بواسطة الأدمن.", isSystem: true });
            }

            return socket.emit('newChat', {
                name: "أدمن",
                text: "الأوامر: /give [item] [qty] , /ban [name] [1h|1d|1y|perm] , /godmode , /rainbow , /heal , /spawn , /clearworld",
                isSystem: true
            });
        }

        io.emit('newChat', {
            name: p.name,
            text,
            isAdmin: p.isAdmin,
            rainbow: !!p.rainbow
        });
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