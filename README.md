# 🎰 Poker Master Server

A multiplayer Poker game server built with Node.js, Express, and Socket.IO

## 📋 Features

- ✅ Real-time multiplayer gameplay
- ✅ Multiple game rooms
- ✅ Player betting system
- ✅ Fold mechanics
- ✅ Live game updates
- ✅ RESTful API
- ✅ WebSocket support

## 🚀 Getting Started

### Local Development

```bash
npm install
npm run dev
```

### Production

```bash
npm start
```

## 📡 API Endpoints

### REST API

- `GET /api/stats` - Server statistics
- `GET /api/games` - List all active games
- `POST /api/games/create` - Create a new game room

### WebSocket Events

**Client → Server:**
- `join_game` - Join a game room
- `make_bet` - Place a bet
- `fold` - Fold in current hand

**Server → Client:**
- `player_joined` - New player joined
- `bet_made` - Player made a bet
- `player_folded` - Player folded
- `player_left` - Player disconnected
- `game_update` - Game state updated

## 🌐 Deployed URL

Once deployed to Render:
```
https://your-app-name.onrender.com
```

## 📝 Example Usage

### Create a Game
```bash
curl -X POST http://localhost:3000/api/games/create
```

### Check Server Status
```bash
curl http://localhost:3000/api/stats
```

## 🛠 Tech Stack

- Node.js 18
- Express.js
- Socket.IO
- Docker

## 📄 License

MIT
