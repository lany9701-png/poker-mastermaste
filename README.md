# 🎰 扑克大师 - Poker Master Server v2.0

完整的多人德州扑克游戏服务器，具有完善的游戏逻辑、数据验证和安全性保护。

## ✨ 新增功能 (v2.0)

- ✅ **完整的德州扑克规则** - 支持 Preflop, Flop, Turn, River 四个阶段
- ✅ **手牌评估系统** - 自动评估和比较玩家手牌
- ✅ **完整的数据验证** - 所有输入都经过验证
- ✅ **安全的 CORS 配置** - 支持环境变量配置
- ✅ **游戏状态管理** - 完善的游戏状态机
- ✅ **实时游戏更新** - WebSocket 实时通信
- ✅ **错误处理** - 完整的错误处理和反馈
- ✅ **游戏历史记录** - 记录所有游戏动作
- ✅ **日志系统** - 详细的操作日志
- ✅ **玩家管理** - 支持最多8人游戏

## 🎮 游戏规则

### 手牌排名（从高到低）
1. 同花顺 (Royal Flush) - 五张同花的顺子
2. 四条 (Four of a Kind) - 四张相同点数的牌
3. 满堂红 (Full House) - 三条加一对
4. 同花 (Flush) - 五张同花牌
5. 顺子 (Straight) - 五张连续点数的牌
6. 三条 (Three of a Kind) - 三张相同点数的牌
7. 两对 (Two Pair) - 两个不同的对子
8. 一对 (One Pair) - 两张相同点数的牌
9. 高牌 (High Card) - 没有任何组合

### 游戏阶段
- **Preflop** - 玩家获得2张底牌
- **Flop** - 显示3张公共牌
- **Turn** - 显示第4张公共牌
- **River** - 显示第5张公共牌
- **Showdown** - 比较手牌确定赢家

## 🚀 快速开始

### 安装依赖
```bash
npm install
```

### 开发模式
```bash
npm run dev
```

### 生产模式
```bash
npm start
```

## 📡 API 端点

### REST API

#### 获取服务器状态
```http
GET /api/stats
```

响应:
```json
{
  "status": "running",
  "timestamp": "2026-06-27T10:30:00.000Z",
  "activeGames": 5,
  "activePlayers": 12,
  "uptime": 3600,
  "version": "2.0.0"
}
```

#### 获取所有游戏
```http
GET /api/games
```

响应:
```json
{
  "games": [
    {
      "roomId": "room_1234567890_abc123",
      "round": 1,
      "status": "flop",
      "players": [{"id": "socket_id", "name": "Player1", "chips": 950, ...}],
      "pot": 100,
      "currentBet": 20,
      "communityCards": [{"suit": "♠", "rank": "A"}, ...]
    }
  ],
  "total": 1
}
```

#### 创建新游戏
```http
POST /api/games/create
```

响应:
```json
{
  "roomId": "room_1234567890_abc123",
  "message": "Game created successfully"
}
```

## 🎯 WebSocket 事件

### 客户端发送事件

#### 加入游戏
```javascript
socket.emit('join_game', {
  roomId: 'room_1234567890_abc123',
  playerName: 'YourName'
});
```

#### 下注
```javascript
socket.emit('make_bet', {
  roomId: 'room_1234567890_abc123',
  amount: 50
});
```

#### 弃牌
```javascript
socket.emit('fold', {
  roomId: 'room_1234567890_abc123'
});
```

#### 过牌
```javascript
socket.emit('check', {
  roomId: 'room_1234567890_abc123'
});
```

#### 获取游戏状态
```javascript
socket.emit('get_game_status', {
  roomId: 'room_1234567890_abc123'
});
```

### 服务器发送事件

#### 玩家加入
```javascript
// 所有玩家都会收到
socket.on('player_joined', (data) => {
  console.log(data.playerName + ' 加入了游戏');
  console.log('当前玩家数: ' + data.playersInGame);
});
```

#### 游戏开始
```javascript
socket.on('game_started', (data) => {
  console.log('游戏开始！');
  console.log(data.gameStatus);
});
```

#### 下注事件
```javascript
socket.on('bet_made', (data) => {
  console.log(data.playerName + ' 下注 ' + data.amount);
});
```

#### 弃牌事件
```javascript
socket.on('player_folded', (data) => {
  console.log(data.playerName + ' 弃牌');
});
```

#### 过牌事件
```javascript
socket.on('player_checked', (data) => {
  console.log(data.playerName + ' 过牌');
});
```

#### 玩家离开
```javascript
socket.on('player_left', (data) => {
  console.log(data.playerName + ' 离开了游戏');
});
```

#### 游戏状态更新
```javascript
socket.on('game_status_update', (data) => {
  console.log(data.gameStatus);
});
```

#### 错误事件
```javascript
socket.on('error', (data) => {
  console.error('错误: ' + data.message);
});
```

## 🔧 环境变量

创建 `.env` 文件:

```env
NODE_ENV=production
PORT=3000
CORS_ORIGIN=http://localhost:3000,http://localhost:5173
```

## 🐳 Docker 部署

### 构建镜像
```bash
docker build -t poker-master:2.0 .
```

### 运行容器
```bash
docker run -p 3000:3000 poker-master:2.0
```

## 📊 示例客户端代码

```javascript
const socket = io('http://localhost:3000');

// 加入游戏
socket.emit('join_game', {
  roomId: 'room_123',
  playerName: 'Alice'
});

// 监听游戏开始
socket.on('game_started', (data) => {
  console.log('游戏开始！我的手牌: ', data.gameStatus.myHand);
});

// 监听轮到你下注
socket.on('game_status_update', (data) => {
  if (data.gameStatus.isMyTurn) {
    console.log('轮到你了！当前底注: ' + data.gameStatus.currentBet);
    // 下注或弃牌
    socket.emit('make_bet', {
      roomId: 'room_123',
      amount: 50
    });
  }
});

// 监听游戏结束
socket.on('player_left', (data) => {
  console.log('游戏记录:', data.gameStatus.gameHistory);
});
```

## 🔒 安全性改进

- ✅ 输入验证 - 所有用户输入都进行验证
- ✅ CORS 安全配置 - 支持环境变量配置可信来源
- ✅ 错误处理 - 完善的异常捕获机制
- ✅ 日志记录 - 所有操作都有日志记录
- ✅ 玩家验证 - 确保操作权限
- ✅ 数据一致性 - 防止并发问题

## 🛠 故障排除

### 连接失败
- 检查服务器是否运行: `npm start`
- 检查端口是否正确: `http://localhost:3000`
- 检查防火墙设置

### 游戏无法开始
- 确保至少有2个玩家加入
- 检查玩家状态和筹码
- 查看服务器日志

### 下注失败
- 检查筹码是否足够
- 确认是否轮到你
- 检查下注金额是否有效

## 📝 License

MIT License - 详见 LICENSE 文件

## 👨‍💻 开发者

**lany9701** - 项目维护者

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

---

**版本**: 2.0.0  
**最后更新**: 2026-06-27  
**状态**: ✅ 生产就绪