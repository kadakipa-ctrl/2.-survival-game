const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// تقديم ملفات اللعبة ومحرك Three.js من سيرفرك مباشرة
app.use(express.static('public'));
app.use('/three', express.static(__dirname + '/node_modules/three/build'));

const players = {};

io.on('connection', (socket) => {
    console.log('لاعب جديد دخل:', socket.id);
    players[socket.id] = { x: 0, y: 2, z: 5, yaw: 0, name: "لاعب" };

    socket.emit('currentPlayers', players);
    socket.broadcast.emit('newPlayer', { id: socket.id, player: players[socket.id] });

    socket.on('playerMovement', (data) => {
        if (players[socket.id]) {
            players[socket.id] = data;
            socket.broadcast.emit('playerMoved', { id: socket.id, ...data });
        }
    });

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
