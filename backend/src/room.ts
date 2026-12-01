import { DurableObject } from 'cloudflare:workers';
import {
  Card, Combo, RoomRules, AdminScoringConfig, DEFAULT_ADMIN_CFG,
  buildDeck, shuffle, sortHand, classifyCombo, isEligibleKetCombo, violatesFirstTurnBan
} from './rules';

interface SeatPlayer {
  id: string;
  sessionToken: string;
  name: string;
  seatIndex: number;
  connected: boolean;
  hand: Card[];
  wonCards: number;
  wonCardsList: Card[];
  totalScore: number;
  roundScore: number;
  note: string;
}

interface PendingRequest {
  sessionToken: string;
  name: string;
}

interface TrickPlay {
  cards: Card[];
  combo: Combo | null;
  status: 'facedown' | 'revealed';
}

interface RoomState {
  roomCode: string;
  password: string;
  hostToken: string;
  maxPlayers: number;
  maxRounds: number;
  scoreMode: 'traditional' | 'modern';
  rules: RoomRules;
  adminCfg: AdminScoringConfig;
  roundNumber: number;
  phase: 'lobby' | 'preparing' | 'lead' | 'follow' | 'reveal_choice' | 'reveal' | 'roundEnd';
  players: SeatPlayer[];
  pendingApprovals: PendingRequest[];
  waitingQueue: PendingRequest[];
  dealerIdx: number;
  turnIdx: number;
  leadPlayerIdx: number;
  leadCombo: Combo | null;
  trickNumber: number;
  firstTurnBanActive: boolean;
  trickPlays: Record<number, TrickPlay>;
  revealQueue: number[];
  trashCount: number;
  chat: Array<{ sender: string; text: string; isSystem?: boolean; ts: number }>;
  seatVote: { requesterName: string; votes: Record<string, 'yes' | 'no' | 'pending'> } | null;
}

export class TamCucRoom extends DurableObject {
  private room: RoomState | null = null;

  constructor(ctx: DurableObjectState, env: Record<string, unknown>) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get<RoomState>('room');
      if (saved) this.room = saved;
    });
  }

  private async save() {
    if (this.room) {
      await this.ctx.storage.put('room', this.room);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // HTTP POST /init -> khởi tạo phòng mới từ Worker entry
    if (request.method === 'POST' && url.pathname.endsWith('/init')) {
      const body = await request.json() as Partial<RoomState> & { hostName?: string };
      const hostToken = crypto.randomUUID();
      this.room = {
        roomCode: body.roomCode || 'TC-0000',
        password: body.password || '',
        hostToken,
        maxPlayers: Math.min(4, Math.max(2, Number(body.maxPlayers) || 4)),
        maxRounds: Number(body.maxRounds ?? 5),
        scoreMode: body.scoreMode === 'modern' ? 'modern' : 'traditional',
        rules: body.rules || {
          bocCai: true, firstTurnBan: true, trinhLangCounts1: true,
          tuTuTrinh: true, vay: true, epKet: true, soQuanTu: true, den: true
        },
        adminCfg: { ...DEFAULT_ADMIN_CFG, ...(body.adminCfg || {}) },
        roundNumber: 0,
        phase: 'lobby',
        players: [],
        pendingApprovals: [],
        waitingQueue: [],
        dealerIdx: 0,
        turnIdx: 0,
        leadPlayerIdx: 0,
        leadCombo: null,
        trickNumber: 1,
        firstTurnBanActive: true,
        trickPlays: {},
        revealQueue: [],
        trashCount: 0,
        chat: [{ sender: 'Hệ thống', text: 'Phòng Tam Cúc Online đã sẵn sàng!', isSystem: true, ts: Date.now() }],
        seatVote: null
      };
      await this.save();
      return Response.json({ ok: true, roomCode: this.room.roomCode, hostToken });
    }

    // WebSocket Upgrade (WebSocket Hibernation API)
    if (request.headers.get('Upgrade') === 'websocket') {
      if (!this.room) {
        return new Response('Room not found', { status: 404 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      const token = url.searchParams.get('token') || crypto.randomUUID();
      const name = (url.searchParams.get('name') || 'Guest #' + Math.floor(1000 + Math.random() * 9000)).slice(0, 20);
      const pass = url.searchParams.get('pass') || '';

      if (this.room.password && this.room.password !== pass && token !== this.room.hostToken) {
        return new Response('Invalid room password', { status: 403 });
      }

      this.ctx.acceptWebSocket(server, [token]);
      server.serializeAttachment({ token, name });

      await this.handleJoin(token, name);
      return new Response(null, { status: 101, webSocket: client });
    }

    return Response.json({
      exists: Boolean(this.room),
      roomCode: this.room?.roomCode,
      playerCount: this.room?.players.length ?? 0,
      maxPlayers: this.room?.maxPlayers ?? 4,
      locked: Boolean(this.room?.password)
    });
  }

  private async handleJoin(token: string, name: string) {
    if (!this.room) return;
    // Reconnect check
    const existing = this.room.players.find(p => p.sessionToken === token);
    if (existing) {
      existing.connected = true;
      existing.name = name;
      this.pushSystemChat(`${name} đã kết nối lại bàn chơi.`);
      await this.save();
      this.broadcastState();
      return;
    }

    // First joiner (or host) joins immediately; others join if lobby & < 4, else pending approval
    const isHost = token === this.room.hostToken || this.room.players.length === 0;
    if (isHost && this.room.players.length === 0) {
      this.room.hostToken = token;
    }

    if (this.room.phase === 'lobby' && this.room.players.length < 4 && (isHost || this.room.players.length < this.room.maxPlayers)) {
      this.room.players.push({
        id: 'p_' + this.room.players.length,
        sessionToken: token,
        name,
        seatIndex: this.room.players.length,
        connected: true,
        hand: [],
        wonCards: 0,
        wonCardsList: [],
        totalScore: 0,
        roundScore: 0,
        note: ''
      });
      this.pushSystemChat(`${name} vừa vào bàn.`);
    } else if (!this.room.pendingApprovals.some(r => r.sessionToken === token)) {
      this.room.pendingApprovals.push({ sessionToken: token, name });
      this.pushSystemChat(`${name} đang xin Chủ bàn duyệt vào phòng.`);
    }

    await this.save();
    this.broadcastState();
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.room || typeof raw !== 'string') return;
    const meta = ws.deserializeAttachment() as { token: string; name: string } | null;
    if (!meta) return;

    let msg: { type: string; payload?: Record<string, unknown> };
    try { msg = JSON.parse(raw); } catch { return; }

    const pIdx = this.room.players.findIndex(p => p.sessionToken === meta.token);
    const isHost = meta.token === this.room.hostToken;

    switch (msg.type) {
      case 'host_deal':
        if (isHost && this.room.players.length >= 2) {
          this.startRound();
        }
        break;

      case 'host_approve':
        if (isHost && msg.payload?.token) {
          const reqIdx = this.room.pendingApprovals.findIndex(r => r.sessionToken === msg.payload?.token);
          if (reqIdx !== -1) {
            const [req] = this.room.pendingApprovals.splice(reqIdx, 1);
            if (msg.payload?.accept) {
              this.room.waitingQueue.push(req);
              this.pushSystemChat(`Chủ bàn đã duyệt ${req.name} (sẽ vào bàn ở ván mới).`);
            }
          }
        }
        break;

      case 'play_cards':
        if (pIdx !== -1 && Array.isArray(msg.payload?.cardIds)) {
          this.handlePlayCards(pIdx, msg.payload.cardIds as string[]);
        }
        break;

      case 'reveal_decision':
        if (pIdx !== -1 && this.room.phase === 'reveal_choice' && this.room.turnIdx === pIdx) {
          this.handleRevealDecision(pIdx, Boolean(msg.payload?.flip));
        }
        break;

      case 'chat':
        if (typeof msg.payload?.text === 'string' && msg.payload.text.trim()) {
          const sender = pIdx !== -1 ? this.room.players[pIdx].name : meta.name;
          this.room.chat.push({ sender, text: msg.payload.text.trim().slice(0, 80), ts: Date.now() });
          if (this.room.chat.length > 60) this.room.chat.shift();
        }
        break;

      case 'throw_item':
        if (pIdx !== -1 && typeof msg.payload?.targetIdx === 'number' && typeof msg.payload?.item === 'string') {
          this.broadcastRaw({
            type: 'throw_fx',
            fromIdx: pIdx,
            targetIdx: msg.payload.targetIdx,
            item: msg.payload.item
          });
          return;
        }
        break;

      case 'request_seat_vote':
        if (pIdx !== -1) {
          const votes: Record<string, 'yes' | 'no' | 'pending'> = {};
          this.room.players.forEach(p => { votes[p.sessionToken] = p.sessionToken === meta.token ? 'yes' : 'pending'; });
          this.room.seatVote = { requesterName: this.room.players[pIdx].name, votes };
        }
        break;

      case 'cast_seat_vote':
        if (this.room.seatVote && meta.token in this.room.seatVote.votes) {
          this.room.seatVote.votes[meta.token] = msg.payload?.agree ? 'yes' : 'no';
        }
        break;
    }

    await this.save();
    this.broadcastState();
  }

  async webSocketClose(ws: WebSocket) {
    if (!this.room) return;
    const meta = ws.deserializeAttachment() as { token: string; name: string } | null;
    if (!meta) return;
    const p = this.room.players.find(x => x.sessionToken === meta.token);
    if (p) {
      p.connected = false;
      this.pushSystemChat(`${p.name} tạm mất kết nối (giữ ghế 60s để vào lại).`);
      await this.save();
      this.broadcastState();
    }
  }

  private startRound() {
    if (!this.room) return;
    while (this.room.waitingQueue.length > 0 && this.room.players.length < 4) {
      const newcomer = this.room.waitingQueue.shift()!;
      this.room.players.push({
        id: 'p_' + this.room.players.length,
        sessionToken: newcomer.sessionToken,
        name: newcomer.name,
        seatIndex: this.room.players.length,
        connected: true,
        hand: [], wonCards: 0, wonCardsList: [], totalScore: 0, roundScore: 0, note: ''
      });
    }
    const n = this.room.players.length;
    const deck = shuffle(buildDeck(n));
    const perPlayer = Math.floor(deck.length / n);

    this.room.roundNumber += 1;
    this.room.trickNumber = 1;
    this.room.firstTurnBanActive = this.room.rules.firstTurnBan;
    this.room.trickPlays = {};
    this.room.trashCount = 0;
    this.room.leadCombo = null;

    this.room.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.hand = sortHand(deck.slice(idx * perPlayer, (idx + 1) * perPlayer));
      p.wonCards = 0;
      p.wonCardsList = [];
      p.roundScore = 0;
      p.note = '';
    });

    if (this.room.rules.bocCai) {
      const picked = deck[Math.floor(Math.random() * deck.length)];
      const seq = n === 3 ? [6, 5, 4, 3, 2, 1] : [7, 6, 5, 4, 3, 2, 1];
      const steps = Math.max(0, seq.indexOf(picked.rank));
      this.room.dealerIdx = (this.room.dealerIdx + steps) % n;
      this.pushSystemChat(`Ván ${this.room.roundNumber} — Bốc cái (${picked.name}): ${this.room.players[this.room.dealerIdx].name} cầm Cái!`);
    }
    this.room.leadPlayerIdx = this.room.dealerIdx;
    this.room.turnIdx = this.room.dealerIdx;
    this.room.phase = 'lead';
  }

  private handlePlayCards(pIdx: number, cardIds: string[]) {
    if (!this.room || (this.room.phase !== 'lead' && this.room.phase !== 'follow') || this.room.turnIdx !== pIdx) return;
    const player = this.room.players[pIdx];
    const idSet = new Set(cardIds);
    const picked = player.hand.filter(c => idSet.has(c.id));
    if (picked.length !== cardIds.length || picked.length === 0) return;

    const n = this.room.players.length;
    const combo = classifyCombo(picked, n, player.hand.length === 2);

    if (this.room.phase === 'lead') {
      if (!combo || combo.type === 'quint') return;
      if (violatesFirstTurnBan(picked, n, this.room.firstTurnBanActive)) return;
      player.hand = player.hand.filter(c => !idSet.has(c.id));
      this.room.leadCombo = combo;
      this.room.leadPlayerIdx = pIdx;
      this.room.trickPlays[pIdx] = { cards: picked, combo, status: 'facedown' };

      // Nếu Kết cuối (hết bài) -> tự hạ bài cả làng sang reveal_choice
      if (player.hand.length === 0) {
        this.room.players.forEach((p, idx) => {
          if (idx === pIdx) return;
          const rem = p.hand.splice(0, p.hand.length);
          this.room!.trickPlays[idx] = { cards: rem, combo: classifyCombo(rem, n, rem.length === 2), status: 'facedown' };
        });
        this.beginRevealChoice();
        return;
      }
      this.room.phase = 'follow';
      this.room.turnIdx = (pIdx + 1) % n;
      return;
    }

    // Follow phase
    if (!this.room.leadCombo || picked.length !== this.room.leadCombo.count) return;
    player.hand = player.hand.filter(c => !idSet.has(c.id));
    this.room.trickPlays[pIdx] = { cards: picked, combo, status: 'facedown' };

    if (Object.keys(this.room.trickPlays).length === n) {
      this.beginRevealChoice();
    } else {
      this.room.turnIdx = (pIdx + 1) % n;
    }
  }

  private beginRevealChoice() {
    if (!this.room) return;
    const n = this.room.players.length;
    this.room.phase = 'reveal_choice';
    this.room.trickPlays[this.room.leadPlayerIdx].status = 'revealed';
    this.room.revealQueue = [];
    for (let step = 1; step < n; step++) {
      this.room.revealQueue.push((this.room.leadPlayerIdx + step) % n);
    }
    this.room.turnIdx = this.room.revealQueue[0];
  }

  private handleRevealDecision(pIdx: number, flip: boolean) {
    if (!this.room || !this.room.leadCombo) return;
    const n = this.room.players.length;
    this.room.revealQueue.shift();
    const play = this.room.trickPlays[pIdx];
    const canFlip = flip && play && play.combo && play.combo.type === this.room.leadCombo.type && !violatesFirstTurnBan(play.cards, n, this.room.firstTurnBanActive);

    if (canFlip) {
      play.status = 'revealed';
    } else if (play) {
      this.room.trashCount += play.cards.length;
      delete this.room.trickPlays[pIdx];
    }

    if (this.room.revealQueue.length > 0) {
      this.room.turnIdx = this.room.revealQueue[0];
      return;
    }

    // Resolve trick winner
    const leadType = this.room.leadCombo.type;
    let winnerIdx = this.room.leadPlayerIdx;
    let bestStr = this.room.trickPlays[winnerIdx].combo!.strength;
    for (let step = 1; step < n; step++) {
      const idx = (this.room.leadPlayerIdx + step) % n;
      const pl = this.room.trickPlays[idx];
      if (pl && pl.status === 'revealed' && pl.combo && pl.combo.type === leadType && pl.combo.strength > bestStr) {
        bestStr = pl.combo.strength;
        winnerIdx = idx;
      }
    }

    const winner = this.room.players[winnerIdx];
    winner.wonCards += this.room.leadCombo.count;
    winner.wonCardsList.push(...this.room.trickPlays[winnerIdx].cards);
    this.room.dealerIdx = winnerIdx;
    if (this.room.firstTurnBanActive) this.room.firstTurnBanActive = false;

    const isFinal = this.room.players[0].hand.length === 0;
    if (isFinal) {
      this.scoreRound(winnerIdx);
    } else {
      this.room.trickNumber += 1;
      this.room.trickPlays = {};
      this.room.leadPlayerIdx = winnerIdx;
      this.room.turnIdx = winnerIdx;
      this.room.phase = 'lead';
    }
  }

  private scoreRound(winnerIdx: number) {
    if (!this.room) return;
    const n = this.room.players.length;
    const handSize = n === 3 ? 9 : (n === 2 ? 16 : 8);
    const avg = handSize / n;
    const lc = this.room.trickPlays[this.room.leadPlayerIdx]?.combo ?? null;
    const wc = this.room.trickPlays[winnerIdx]?.combo ?? null;
    const validKet = isEligibleKetCombo(lc) && isEligibleKetCombo(wc);

    if (!validKet) {
      this.room.players.forEach(p => {
        p.roundScore = p.wonCards - avg;
        p.totalScore += p.roundScore;
        p.note = 'Ván thường';
      });
      this.pushSystemChat(`Ván ${this.room.roundNumber}: Hết bài thường.`);
    } else {
      const kp = wc!.type === 'ketlon' ? (n === 3 ? this.room.adminCfg.tradLon3 : this.room.adminCfg.tradLon24)
        : wc!.type === 'pair' ? (wc!.rank === 1 && wc!.color === 'black' ? this.room.adminCfg.tradTotDen : this.room.adminCfg.tradDoiKhac)
        : wc!.type === 'triple' ? this.room.adminCfg.tradBoBa
        : wc!.type === 'quad' ? (wc!.color === 'black' ? this.room.adminCfg.tradTuDen : this.room.adminCfg.tradTuDo)
        : (wc!.color === 'black' ? this.room.adminCfg.tradNguDen : this.room.adminCfg.tradNguDo);

      let gain = 0;
      this.room.players.forEach(p => {
        if (p.seatIndex === winnerIdx) return;
        const diff = p.wonCards - kp;
        p.roundScore = diff;
        if (diff < 0) gain += -diff;
        p.totalScore += p.roundScore;
        p.note = diff >= 0 ? `Ăn dư (+${diff})` : `Thua Kết (${diff})`;
      });
      this.room.players[winnerIdx].roundScore = gain;
      this.room.players[winnerIdx].totalScore += gain;
      this.room.players[winnerIdx].note = `Thắng ${wc!.label} (${kp}đ)`;
      this.pushSystemChat(`Ván ${this.room.roundNumber}: ${this.room.players[winnerIdx].name} Kết ${wc!.label} (${kp}đ)!`);
    }
    this.room.phase = 'roundEnd';
  }

  private pushSystemChat(text: string) {
    if (!this.room) return;
    this.room.chat.push({ sender: 'Hệ thống', text, isSystem: true, ts: Date.now() });
    if (this.room.chat.length > 60) this.room.chat.shift();
  }

  private broadcastRaw(data: unknown) {
    const str = JSON.stringify(data);
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(str); } catch {}
    }
  }

  // Personalized state sync per socket: Anti-cheat (chỉ gửi bài trên tay cho đúng chủ nhân!)
  private broadcastState() {
    if (!this.room) return;
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() as { token: string } | null;
      const myToken = meta?.token || '';
      const myIdx = this.room.players.findIndex(p => p.sessionToken === myToken);

      const sanitized = {
        type: 'state_sync',
        youIndex: myIdx,
        isHost: myToken === this.room.hostToken,
        roomCode: this.room.roomCode,
        roundNumber: this.room.roundNumber,
        maxRounds: this.room.maxRounds,
        phase: this.room.phase,
        dealerIdx: this.room.dealerIdx,
        turnIdx: this.room.turnIdx,
        leadPlayerIdx: this.room.leadPlayerIdx,
        leadCombo: this.room.leadCombo,
        trickNumber: this.room.trickNumber,
        firstTurnBanActive: this.room.firstTurnBanActive,
        trashCount: this.room.trashCount,
        chat: this.room.chat.slice(-30),
        seatVote: this.room.seatVote,
        pendingApprovals: myToken === this.room.hostToken ? this.room.pendingApprovals : [],
        myHand: myIdx !== -1 ? this.room.players[myIdx].hand : [],
        players: this.room.players.map(p => ({
          seatIndex: p.seatIndex,
          name: p.name,
          connected: p.connected,
          handCount: p.hand.length,
          wonCards: p.wonCards,
          wonCardsList: p.wonCardsList,
          totalScore: p.totalScore,
          roundScore: p.roundScore,
          note: p.note
        })),
        trickPlays: Object.fromEntries(
          Object.entries(this.room.trickPlays).map(([idxStr, play]) => {
            const idx = Number(idxStr);
            const canSee = play.status === 'revealed' || idx === myIdx;
            return [idxStr, {
              status: play.status,
              count: play.cards.length,
              cards: canSee ? play.cards : [],
              combo: canSee ? play.combo : null
            }];
          })
        )
      };
      try { ws.send(JSON.stringify(sanitized)); } catch {}
    }
  }
}
