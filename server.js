const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// تقديم ملفات اللعبة الموجودة في مجلد public
app.use(express.static('public'));

const players = {}; // قائمة اللاعبين المتصلين حالياً

io.on('connection', (socket) => {
    console.log('لاعب جديد دخل:', socket.id);

    // إضافة اللاعب الجديد للعالم
    players[socket.id] = { x: 0, y: 2, z: 5, yaw: 0 };

    // إرسال قائمة اللاعبين الموجودين للاعب الجديد
    socket.emit('currentPlayers', players);

    // إخبار باقي اللاعبين بدخول لاعب جديد
    socket.broadcast.emit('newPlayer', { id: socket.id, player: players[socket.id] });

    // استقبال حركة اللاعب وتحديثها للجميع
    socket.on('playerMovement', (data) => {
        if (players[socket.id]) {
            players[socket.id] = data;
            socket.broadcast.emit('playerMoved', { id: socket.id, ...data });
        }
    });

    // عند خروج اللاعب
    socket.on('disconnect', () => {
        console.log('لاعب خرج:', socket.id);
        delete players[socket.id];
        io.emit('playerDisconnected', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log('السيرفر يعمل بنجاح! افتح المتصفح على: http://localhost:3000');
});
