const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));
app.use('/three', express.static(__dirname + '/node_modules/three/build'));

const players = {};
const buildings = []; // حفظ جميع المباني والأقفال في العالم
const destroyedResources = []; // حفظ الأشجار والصخور المقطوعة

io.on('connection', (socket) => {
    players[socket.id] = { x: 0, y: 2, z: 5, yaw: 0, name: "لاعب", hp: 100 };

    // إرسال اللاعبين والمباني والأشجار المقطوعة للاعب الجديد
    socket.emit('initWorld', { players, buildings, destroyedResources });
    socket.broadcast.emit('newPlayer', { id: socket.id, player: players[socket.id] });

    socket.on('playerMovement', (data) => {
        if (players[socket.id]) {
            players[socket.id].x = data.x;
            players[socket.id].y = data.y;
            players[socket.id].z = data.z;
            players[socket.id].yaw = data.yaw;
            players[socket.id].name = data.name;
            socket.broadcast.emit('playerMoved', { id: socket.id, ...players[socket.id] });
        }
    });

    // مزامنة البناء
    socket.on('buildObject', (item) => {
        buildings.push({
            locked: false,
            pinCode: null,
            unlockedBy: item.owner ? [item.owner] : [],
            ...item
        });
        socket.broadcast.emit('objectBuilt', item);
    });

    // مزامنة القفل والرمز السري
    socket.on('lockObject', (data) => {
        const b = buildings.find(x => x.id === data.id);
        if (b) {
            b.locked = true;
            b.pinCode = data.pinCode;
            b.unlockedBy = data.unlockedBy || [];
        }
        socket.broadcast.emit('objectLocked', data);
    });

    // مزامنة تقطيع الأشجار والصخور
    socket.on('destroyResource', (resId) => {
        if (!destroyedResources.includes(resId)) {
            destroyedResources.push(resId);
            socket.broadcast.emit('resourceDestroyed', resId);
        }
    });

    // نظام القتال (الضرب)
    socket.on('attackPlayer', (data) => {
        const target = players[data.targetId];
        if (target) {
            target.hp -= data.damage;
            if (target.hp <= 0) {
                target.hp = 100;
                target.x = 0; target.z = 5;
                io.emit('playerKilled', { victimId: data.targetId, killerName: players[socket.id]?.name || "لاعب" });
            }
            io.emit('updateHp', { id: data.targetId, hp: target.hp });
        }
    });

    // نظام الدردشة
    socket.on('chatMessage', (msg) => {
        const sender = players[socket.id]?.name || "لاعب";
        io.emit('newChat', { name: sender, text: msg });
    });

    socket.on('disconnect', () => {
        delete players[socket.id];
        io.emit('playerDisconnected', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('السيرفر المطور يعمل بنجاح!'));