const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Game state
const games = {};
const players = {};

// Game Class
class PokerGame {
  constructor(roomId) {
    this.roomId = roomId;
    this.players = [];
    this.status = 'waiting'; // waiting, playing, ended
    this.currentBet = 0;
    this.pot = 0;
    this.deck = [];
    this.communityCards = [];
  }

  addPlayer(playerId, playerName) {
    this.players.push({
      id: playerId,
      name: playerName,
      chips: 1000,
      hand: [],
      folded: false,
      bet: 0
    });
  }

  removePlayer(playerId) {
    this.players = this.players.filter(p => p.id !== playerId);
  }

  getStatus() {
    return {
      roomId: this.roomId,
      status: this.status,
      players: this.players.length,
      pot: this.pot,
      currentBet: this.currentBet
    };
  }
}

// REST API Routes
app.get('/api/stats', (req, res) => {
  res.json({
    status: 'running',
    timestamp: new Date(),
    activeGames: Object.keys(games).length,
    activePlayers: Object.keys(players).length,
    uptime: process.uptime()
  });
});

app.get('/api/games', (req, res) => {
  const gamesList = Object.entries(games).map(([roomId, game]) => game.getStatus());
  res.json({ games: gamesList, total: gamesList.length });
});

app.post('/api/games/create', (req, res) => {
  const roomId = 'room_' + Date.now();
  const game = new PokerGame(roomId);
  games[roomId] = game;
  res.json({ roomId, message: 'Game created successfully' });
});

// Socket.IO Events
io.on('connection', (socket) => {
  console.log('New player connected:', socket.id);

  socket.on('join_game', (data) => {
    const { roomId, playerName } = data;
    
    if (!games[roomId]) {
      socket.emit('error', { message: 'Game not found' });
      return;
    }

    socket.join(roomId);
    players[socket.id] = { roomId, playerName };
    games[roomId].addPlayer(socket.id, playerName);

    io.to(roomId).emit('player_joined', {
      playerName,
      playersInGame: games[roomId].players.length
    });

    io.to(roomId).emit('game_update', games[roomId].getStatus());
  });

  socket.on('make_bet', (data) => {
    const { roomId, amount } = data;
    const game = games[roomId];
    
    if (!game) return;

    const player = game.players.find(p => p.id === socket.id);
    if (player && player.chips >= amount) {
      player.chips -= amount;
      player.bet += amount;
      game.pot += amount;
      game.currentBet = amount;

      io.to(roomId).emit('bet_made', {
        playerName: player.name,
        amount: amount,
        pot: game.pot
      });
      io.to(roomId).emit('game_update', game.getStatus());
    }
  });

  socket.on('fold', (data) => {
    const { roomId } = data;
    const game = games[roomId];
    
    if (!game) return;

    const player = game.players.find(p => p.id === socket.id);
    if (player) {
      player.folded = true;
      io.to(roomId).emit('player_folded', { playerName: player.name });
      io.to(roomId).emit('game_update', game.getStatus());
    }
  });

  socket.on('disconnect', () => {
    console.log('Player disconnected:', socket.id);
    
    const playerData = players[socket.id];
    if (playerData) {
      const game = games[playerData.roomId];
      if (game) {
        game.removePlayer(socket.id);
        io.to(playerData.roomId).emit('player_left', {
          playerName: playerData.playerName,
          playersInGame: game.players.length
        });

        if (game.players.length === 0) {
          delete games[playerData.roomId];
        }
      }
    }
    delete players[socket.id];
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Start server
server.listen(PORT, () => {
  console.log(`🎰 Poker server running on port ${PORT}`);
  console.log(`📊 Stats: http://localhost:${PORT}/api/stats`);
  console.log(`🎮 Games: http://localhost:${PORT}/api/games`);
});

module.exports = { app, server, io };
