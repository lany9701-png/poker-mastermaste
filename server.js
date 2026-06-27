const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || ['http://localhost:3000', 'http://localhost:5173'],
    methods: ['GET', 'POST'],
    credentials: true
  }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Game state
const games = {};
const players = {};

// ============ 牌牌工具 ============
class CardDeck {
  constructor() {
    this.cards = [];
    this.initDeck();
  }

  initDeck() {
    const suits = ['♠', '♥', '♦', '♣'];
    const ranks = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'];
    this.cards = [];
    for (let suit of suits) {
      for (let rank of ranks) {
        this.cards.push({ suit, rank });
      }
    }
    this.shuffle();
  }

  shuffle() {
    for (let i = this.cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.cards[i], this.cards[j]] = [this.cards[j], this.cards[i]];
    }
  }

  drawCard() {
    return this.cards.pop();
  }

  drawCards(count) {
    return Array.from({ length: count }, () => this.drawCard());
  }
}

// ============ 手牌评估 ============
class HandEvaluator {
  static rankValue(rank) {
    const ranks = { 'A': 14, 'K': 13, 'Q': 12, 'J': 11, '10': 10, '9': 9, '8': 8, '7': 7, '6': 6, '5': 5, '4': 4, '3': 3, '2': 2 };
    return ranks[rank];
  }

  static evaluateHand(holeCards, communityCards) {
    const allCards = [...holeCards, ...communityCards];
    const combinations = this.getAllCombinations(allCards, 5);
    
    let bestRank = 0;
    let bestHand = null;

    for (let combo of combinations) {
      const rank = this.rankHand(combo);
      if (rank > bestRank) {
        bestRank = rank;
        bestHand = combo;
      }
    }

    return { rank: bestRank, hand: bestHand, label: this.getRankLabel(bestRank) };
  }

  static getAllCombinations(cards, size) {
    if (size === 1) return cards.map(card => [card]);
    const combos = [];
    for (let i = 0; i <= cards.length - size; i++) {
      const head = cards[i];
      const tailCombos = this.getAllCombinations(cards.slice(i + 1), size - 1);
      for (let tail of tailCombos) {
        combos.push([head, ...tail]);
      }
    }
    return combos;
  }

  static rankHand(cards) {
    const ranks = cards.map(c => this.rankValue(c.rank)).sort((a, b) => b - a);
    const suits = cards.map(c => c.suit);
    
    const isFlush = new Set(suits).size === 1;
    const isStraight = this.isStraight(ranks);
    const counts = {};
    
    for (let rank of ranks) {
      counts[rank] = (counts[rank] || 0) + 1;
    }
    
    const countValues = Object.values(counts).sort((a, b) => b - a);
    
    // 手牌排名（从高到低）
    if (isStraight && isFlush) return 800000 + ranks[0]; // 同花顺
    if (countValues[0] === 4) return 700000 + ranks[0]; // 四条
    if (countValues[0] === 3 && countValues[1] === 2) return 600000 + ranks[0]; // 满堂红
    if (isFlush) return 500000 + ranks[0]; // 同花
    if (isStraight) return 400000 + ranks[0]; // 顺子
    if (countValues[0] === 3) return 300000 + ranks[0]; // 三条
    if (countValues[0] === 2 && countValues[1] === 2) return 200000 + Math.max(...Object.keys(counts).filter(k => counts[k] === 2)); // 两对
    if (countValues[0] === 2) return 100000 + ranks[0]; // 一对
    return ranks[0]; // 高牌
  }

  static isStraight(ranks) {
    for (let i = 1; i < ranks.length; i++) {
      if (ranks[i] !== ranks[i - 1] - 1) return false;
    }
    return true;
  }

  static getRankLabel(rank) {
    if (rank >= 800000) return '同花顺';
    if (rank >= 700000) return '四条';
    if (rank >= 600000) return '满堂红';
    if (rank >= 500000) return '同花';
    if (rank >= 400000) return '顺子';
    if (rank >= 300000) return '三条';
    if (rank >= 200000) return '两对';
    if (rank >= 100000) return '一对';
    return '高牌';
  }
}

// ============ 扑克游戏类 ============
class PokerGame {
  constructor(roomId) {
    this.roomId = roomId;
    this.players = [];
    this.status = 'waiting'; // waiting, ready, preflop, flop, turn, river, showdown, ended
    this.deck = null;
    this.communityCards = [];
    this.pot = 0;
    this.currentBet = 0;
    this.currentPlayerIndex = 0;
    this.buttonIndex = 0;
    this.smallBlind = 10;
    this.bigBlind = 20;
    this.gameHistory = [];
    this.round = 0;
  }

  addPlayer(playerId, playerName) {
    if (this.players.length >= 8) return false;
    if (this.players.find(p => p.id === playerId)) return false;

    this.players.push({
      id: playerId,
      name: playerName,
      chips: 1000,
      hand: [],
      folded: false,
      bet: 0,
      bet_history: [],
      status: 'waiting'
    });
    return true;
  }

  removePlayer(playerId) {
    this.players = this.players.filter(p => p.id !== playerId);
  }

  startGame() {
    if (this.players.length < 2) return false;
    
    this.status = 'preflop';
    this.round++;
    this.deck = new CardDeck();
    this.communityCards = [];
    this.pot = 0;
    this.currentBet = 0;
    this.gameHistory = [];

    // 重置玩家状态
    for (let player of this.players) {
      player.folded = false;
      player.bet = 0;
      player.bet_history = [];
      player.hand = this.deck.drawCards(2);
      player.status = 'active';
    }

    // 设置盲注
    this.setBlinds();
    this.currentPlayerIndex = (this.buttonIndex + 2) % this.players.length;
    this.currentBet = this.bigBlind;
    
    return true;
  }

  setBlinds() {
    const smallBlindIndex = (this.buttonIndex + 1) % this.players.length;
    const bigBlindIndex = (this.buttonIndex + 2) % this.players.length;

    const smallBlindPlayer = this.players[smallBlindIndex];
    const bigBlindPlayer = this.players[bigBlindIndex];

    if (smallBlindPlayer.chips >= this.smallBlind) {
      smallBlindPlayer.chips -= this.smallBlind;
      smallBlindPlayer.bet = this.smallBlind;
      this.pot += this.smallBlind;
    }

    if (bigBlindPlayer.chips >= this.bigBlind) {
      bigBlindPlayer.chips -= this.bigBlind;
      bigBlindPlayer.bet = this.bigBlind;
      this.pot += this.bigBlind;
    }
  }

  makeBet(playerId, amount) {
    // 验证
    if (!Number.isInteger(amount) || amount <= 0) {
      return { success: false, error: '下注金额必须是正整数' };
    }

    const player = this.players.find(p => p.id === playerId);
    if (!player) return { success: false, error: '玩家未找到' };
    if (player.folded) return { success: false, error: '已弃牌' };
    if (player.chips < amount) return { success: false, error: '筹码不足' };
    if (player.id !== this.players[this.currentPlayerIndex].id) {
      return { success: false, error: '不是你的回合' };
    }

    player.chips -= amount;
    player.bet += amount;
    player.bet_history.push(amount);
    this.pot += amount;
    this.currentBet = Math.max(this.currentBet, amount);

    this.gameHistory.push({
      type: 'bet',
      player: player.name,
      amount: amount,
      pot: this.pot
    });

    this.moveToNextPlayer();
    return { success: true };
  }

  fold(playerId) {
    const player = this.players.find(p => p.id === playerId);
    if (!player) return false;
    if (player.id !== this.players[this.currentPlayerIndex].id) return false;

    player.folded = true;
    this.gameHistory.push({
      type: 'fold',
      player: player.name
    });

    this.moveToNextPlayer();
    return true;
  }

  check(playerId) {
    const player = this.players.find(p => p.id === playerId);
    if (!player) return false;
    if (player.id !== this.players[this.currentPlayerIndex].id) return false;

    this.gameHistory.push({
      type: 'check',
      player: player.name
    });

    this.moveToNextPlayer();
    return true;
  }

  moveToNextPlayer() {
    const activePlayers = this.players.filter(p => !p.folded);
    if (activePlayers.length === 1) {
      this.endRound();
      return;
    }

    do {
      this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
    } while (this.players[this.currentPlayerIndex].folded && activePlayers.length > 1);

    // 检查是否所有玩家都下注相同金额
    if (this.roundComplete()) {
      this.nextPhase();
    }
  }

  roundComplete() {
    const activePlayers = this.players.filter(p => !p.folded);
    if (activePlayers.length <= 1) return true;

    const firstActiveBet = activePlayers[0].bet;
    return activePlayers.every(p => p.bet === firstActiveBet || p.chips === 0);
  }

  nextPhase() {
    // 重置玩家bet以便下一阶段
    for (let player of this.players) {
      player.bet = 0;
    }
    this.currentBet = 0;

    if (this.status === 'preflop') {
      this.status = 'flop';
      this.communityCards = this.deck.drawCards(3);
    } else if (this.status === 'flop') {
      this.status = 'turn';
      this.communityCards.push(this.deck.drawCard());
    } else if (this.status === 'turn') {
      this.status = 'river';
      this.communityCards.push(this.deck.drawCard());
    } else if (this.status === 'river') {
      this.status = 'showdown';
      this.determineWinner();
    }

    this.currentPlayerIndex = (this.buttonIndex + 1) % this.players.length;
  }

  endRound() {
    // 只有一个玩家没有弃牌
    const winner = this.players.find(p => !p.folded);
    if (winner) {
      winner.chips += this.pot;
      this.gameHistory.push({
        type: 'win',
        player: winner.name,
        amount: this.pot,
        reason: '对手弃牌'
      });
    }
    this.status = 'ended';
  }

  determineWinner() {
    const activePlayers = this.players.filter(p => !p.folded);
    if (activePlayers.length === 1) {
      activePlayers[0].chips += this.pot;
      this.gameHistory.push({
        type: 'win',
        player: activePlayers[0].name,
        amount: this.pot,
        reason: '对手弃牌'
      });
    } else {
      // 评估所有玩家的手牌
      const evaluations = activePlayers.map(player => ({
        player,
        evaluation: HandEvaluator.evaluateHand(player.hand, this.communityCards)
      }));

      evaluations.sort((a, b) => b.evaluation.rank - a.evaluation.rank);
      const winner = evaluations[0].player;
      winner.chips += this.pot;

      this.gameHistory.push({
        type: 'win',
        player: winner.name,
        amount: this.pot,
        handRank: evaluations[0].evaluation.label,
        evaluations: evaluations.map(e => ({
          player: e.player.name,
          hand: e.evaluation.label
        }))
      });
    }
    this.status = 'ended';
  }

  getStatus() {
    return {
      roomId: this.roomId,
      round: this.round,
      status: this.status,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        chips: p.chips,
        bet: p.bet,
        folded: p.folded,
        status: p.status,
        handSize: p.hand.length
      })),
      pot: this.pot,
      currentBet: this.currentBet,
      currentPlayerIndex: this.currentPlayerIndex,
      communityCards: this.communityCards,
      gamePhase: this.status
    };
  }

  getPlayerView(playerId) {
    const status = this.getStatus();
    const player = this.players.find(p => p.id === playerId);
    
    if (!player) return status;

    return {
      ...status,
      myHand: player.hand,
      isMyTurn: this.players[this.currentPlayerIndex].id === playerId,
      myCards: player.chips
    };
  }
}

// ============ REST API Routes ============
app.get('/api/stats', (req, res) => {
  res.json({
    status: 'running',
    timestamp: new Date(),
    activeGames: Object.keys(games).length,
    activePlayers: Object.keys(players).length,
    uptime: process.uptime(),
    version: '2.0.0'
  });
});

app.get('/api/games', (req, res) => {
  const gamesList = Object.entries(games).map(([roomId, game]) => game.getStatus());
  res.json({ games: gamesList, total: gamesList.length });
});

app.post('/api/games/create', (req, res) => {
  try {
    const roomId = 'room_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    const game = new PokerGame(roomId);
    games[roomId] = game;
    res.json({ roomId, message: 'Game created successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============ Socket.IO Events ============
io.on('connection', (socket) => {
  console.log('[连接] 新玩家连接:', socket.id);

  socket.on('join_game', (data) => {
    try {
      const { roomId, playerName } = data;

      // 验证
      if (!roomId || typeof roomId !== 'string') {
        socket.emit('error', { message: '房间ID无效' });
        return;
      }
      if (!playerName || typeof playerName !== 'string' || playerName.trim().length === 0) {
        socket.emit('error', { message: '玩家名称无效' });
        return;
      }
      if (playerName.length > 20) {
        socket.emit('error', { message: '玩家名称过长' });
        return;
      }

      if (!games[roomId]) {
        socket.emit('error', { message: '游戏未找到' });
        return;
      }

      const game = games[roomId];
      const success = game.addPlayer(socket.id, playerName.trim());

      if (!success) {
        socket.emit('error', { message: '加入失败：房间已满或玩家已存在' });
        return;
      }

      socket.join(roomId);
      players[socket.id] = { roomId, playerName };

      console.log(`[加入] ${playerName} 加入房间 ${roomId}`);

      io.to(roomId).emit('player_joined', {
        playerName,
        playersInGame: game.players.length,
        gameStatus: game.getStatus()
      });

      socket.emit('game_joined', { roomId, gameStatus: game.getPlayerView(socket.id) });

      // 玩家数达到2人时，可以开始游戏
      if (game.players.length === 2 && game.status === 'waiting') {
        game.startGame();
        io.to(roomId).emit('game_started', { gameStatus: game.getStatus() });
      }
    } catch (error) {
      console.error('[错误] join_game:', error);
      socket.emit('error', { message: '服务器错误: ' + error.message });
    }
  });

  socket.on('make_bet', (data) => {
    try {
      const { roomId, amount } = data;

      if (!games[roomId]) {
        socket.emit('error', { message: '游戏未找到' });
        return;
      }

      const game = games[roomId];
      const result = game.makeBet(socket.id, parseInt(amount));

      if (!result.success) {
        socket.emit('error', { message: result.error });
        return;
      }

      const player = game.players.find(p => p.id === socket.id);
      console.log(`[下注] ${player.name} 下注 ${amount}`);

      io.to(roomId).emit('bet_made', {
        playerName: player.name,
        amount: amount,
        gameStatus: game.getStatus()
      });
    } catch (error) {
      console.error('[错误] make_bet:', error);
      socket.emit('error', { message: '下注失败: ' + error.message });
    }
  });

  socket.on('fold', (data) => {
    try {
      const { roomId } = data;

      if (!games[roomId]) {
        socket.emit('error', { message: '游戏未找到' });
        return;
      }

      const game = games[roomId];
      const success = game.fold(socket.id);

      if (!success) {
        socket.emit('error', { message: '弃牌失败' });
        return;
      }

      const player = game.players.find(p => p.id === socket.id);
      console.log(`[弃牌] ${player.name} 弃牌`);

      io.to(roomId).emit('player_folded', {
        playerName: player.name,
        gameStatus: game.getStatus()
      });
    } catch (error) {
      console.error('[错误] fold:', error);
      socket.emit('error', { message: '弃牌失败: ' + error.message });
    }
  });

  socket.on('check', (data) => {
    try {
      const { roomId } = data;

      if (!games[roomId]) {
        socket.emit('error', { message: '游戏未找到' });
        return;
      }

      const game = games[roomId];
      const success = game.check(socket.id);

      if (!success) {
        socket.emit('error', { message: '过牌失败' });
        return;
      }

      const player = game.players.find(p => p.id === socket.id);
      console.log(`[过牌] ${player.name} 过牌`);

      io.to(roomId).emit('player_checked', {
        playerName: player.name,
        gameStatus: game.getStatus()
      });
    } catch (error) {
      console.error('[错误] check:', error);
      socket.emit('error', { message: '过牌失败: ' + error.message });
    }
  });

  socket.on('disconnect', () => {
    try {
      const playerData = players[socket.id];
      if (playerData) {
        const game = games[playerData.roomId];
        if (game) {
          game.removePlayer(socket.id);
          console.log(`[断开] ${playerData.playerName} 离开房间`);

          io.to(playerData.roomId).emit('player_left', {
            playerName: playerData.playerName,
            playersInGame: game.players.length,
            gameStatus: game.getStatus()
          });

          // 如果房间没有玩家了，删除游戏
          if (game.players.length === 0) {
            delete games[playerData.roomId];
            console.log(`[清理] 房间 ${playerData.roomId} 已删除`);
          }
        }
      }
      delete players[socket.id];
    } catch (error) {
      console.error('[错误] disconnect:', error);
    }
  });

  // 获取游戏状态
  socket.on('get_game_status', (data) => {
    try {
      const { roomId } = data;
      if (!games[roomId]) {
        socket.emit('error', { message: '游戏未找到' });
        return;
      }
      socket.emit('game_status_update', { gameStatus: games[roomId].getPlayerView(socket.id) });
    } catch (error) {
      console.error('[错误] get_game_status:', error);
    }
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// 全局错误处理
app.use((err, req, res, next) => {
  console.error('[全局错误]', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

// 启动服务器
server.listen(PORT, () => {
  console.log(`\n🎰 ========== 扑克游戏服务器 ==========`);
  console.log(`✅ 服务器运行在端口: ${PORT}`);
  console.log(`📊 统计信息: http://localhost:${PORT}/api/stats`);
  console.log(`🎮 游戏列表: http://localhost:${PORT}/api/games`);
  console.log(`📡 WebSocket: ws://localhost:${PORT}`);
  console.log(`🕐 启动时间: ${new Date().toLocaleString()}`);
  console.log(`======================================\n`);
});

module.exports = { app, server, io };