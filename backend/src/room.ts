import { DurableObject } from 'cloudflare:workers';
// Agent dùng chung với chế độ Bot (chỉ đọc đúng gói state_sync của người chơi đó — không nhìn bài nhà khác)
import '../../frontend/bot-agent.js';
import {
  Card, Combo, CardColor, RoomRules, AdminScoringConfig, DEFAULT_RULES,
  buildDeck, shuffle, sortHand, classifyCombo, isEligibleKetCombo, violatesFirstTurnBan,
  findSpecial, comboStealsDealer, findVay, monoColorOf, getAllCombosOfSize, pickWeakestCards,
  normalizeAdminCfg, computeRoundScores, validateSpecialSelection, hasAnySpecial,
  findDenPayer, TrickLogEntry, ketName
} from './rules';

// ============================================================
// THỜI GIAN CHUẨN CỦA LUỒNG ĐÁNH ONLINE
// ============================================================
const OPEN_DELAY_MS = 2000;        // Người cuối úp xong → chờ 2s rồi lật bài Cái
const TRICK_VIEW_MS = 3000;        // Giữ bài trên chiếu 3s cho cả bàn xem rồi mới thu quân
const FINAL_SINGLE_OPEN_MS = 1500; // Sau Vẩy Đôi: hạ úp lá cuối rồi ngửa
// Mọi thao tác đều có thời gian mặc định — hết giờ máy tự quyết để bàn không bao giờ đứng
const LEAD_TIMEOUT_MS = 30000;     // Nhà Cái gọi bài
const ACT_TIMEOUT_MS = 20000;      // Úp bài / Bỏ bài khi Trình làng / Chọn bài Vẩy (đè hoặc bỏ)
const REVEAL_TIMEOUT_MS = 15000;   // Từ lúc Cái mở quân: 15s cho cả làng Ngửa / Chui
const LEFT_ACT_MS = 4000;          // Người chủ động rời bàn giữa ván → đánh hộ sau 4s (rớt mạng thì chờ hết giờ mặc định)
const SUMMARY_VIEW_MS = 10000;     // Xem bảng tổng kết ván cũ 10s
const AUTO_DEAL_MS = 60000;        // Sau đó đếm lùi 60s → tự chia bài, tránh treo bàn

const CHUI_LINES = ['Chui!', 'Trẩm!', 'Đi!', 'Cho ăn!', 'Bỏ!'];
const BEAT_LINES = ['{x} đây!', '{x} ăn rồi!', 'Đè {x}!', '{x} nhé!'];
const pickLine = (arr: string[], label = '') => arr[Math.floor(Math.random() * arr.length)].replace('{x}', label);

type Phase =
  | 'lobby' | 'lead' | 'follow' | 'opening' | 'reveal_choice' | 'trick_end'
  | 'special_discard' | 'vay_counter' | 'roundEnd';

type TrickKind = 'normal' | 'special' | 'vay' | 'final_single' | 'soquantu';

interface SeatPlayer {
  id: string;
  sessionToken: string;
  name: string;
  seatIndex: number;
  connected: boolean;
  hand: Card[];
  wonCardsList: Card[];
  totalScore: number;
  roundScore: number;
  note: string;
  roundsPlayed: number;   // số ván đã được chia bài
  left?: boolean;         // chủ động rời bàn giữa ván
}

interface PendingRequest { sessionToken: string; name: string; }

interface TrickPlay {
  cards: Card[];
  combo: Combo | null;
  status: 'facedown' | 'revealed' | 'chui';
  isSpecial?: boolean;
  winIds?: string[]; // So Quân Tử: id quân được ăn
}

interface WinEvent { playerIdx: number; type: string; strength: number; rank?: number; color: string; label: string; }

interface KetResult {
  winnerIdx: number;
  loserIdx: number | null;
  combo: Combo;
  isOverridden: boolean;
  isRedTotOverBlackTot: boolean;
  denPlayerIdx: number | null;
  denReason: string;
}

interface TrangResult {
  playerIdx: number;
  color: CardColor;
  cards: Card[];      // Toàn bộ bài được chia
  recovered: Card[];  // Các quân đã đánh ra trước đó (được truy hồi)
}

interface PendingSpecial {
  declarerIdx: number;
  kind: 'quad' | 'quint';
  color: CardColor;
  count: number;
  label: string;
  counterIdx: number | null;
}

interface FxEvent { seq: number; kind: string; text: string; playerIdx: number; ts: number; }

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
  matchOver: boolean;
  phase: Phase;
  players: SeatPlayer[];
  pendingApprovals: PendingRequest[];
  waitingQueue: PendingRequest[];
  dealerIdx: number;
  lastRoundWinnerIdx: number;
  leadPlayerIdx: number;
  leadCombo: Combo | null;
  trickNumber: number;
  trickKind: TrickKind;
  firstTurnBanActive: boolean;
  trickPlays: Record<number, TrickPlay>;
  actors: number[];
  trickWinnerIdx: number | null;
  trashCount: number;
  specialDeclared: number[];
  pendingSpecial: PendingSpecial | null;
  dealtHands: Record<number, Card[]>;
  trickStartHands: Record<number, Card[]>;
  lastNonFinalTrick: { leadPlayerIdx: number; winnerIdx: number; winCombo: Combo; handsSnapshot: Record<number, Card[]> } | null;
  earlyHighRedEvents: WinEvent[];
  earlyWinningEvents: WinEvent[];
  ketResult: KetResult | null;
  trangResult: TrangResult | null;
  roundEvent: string;
  roundHistory: Array<{ round: number; note: string; scores: Array<{ name: string; roundScore: number; totalScore: number }> }>;
  bocCai: { card: Card; dealerIdx: number; fromIdx: number } | null;
  phaseStartedAt: number;
  hardDeadline: number;
  fx: FxEvent[];
  fxSeq: number;
  chat: Array<{ sender: string; text: string; isSystem?: boolean; ts: number }>;
  seatVote: { requesterName: string; votes: Record<string, 'yes' | 'no' | 'pending'> } | null;
  locked: boolean;
  banned: string[];
  needApproval: string[];                 // rời phòng khi chưa chơi ván nào → vào lại phải được duyệt
  departedScores: Record<string, number>; // điểm của người đã rời (vào lại được giữ điểm)
  trickLog: TrickLogEntry[];              // các nước thường trong ván (truy hồi luật Đền)
  roundEndAt: number;
  autoDealAt: number;
  updatedAt: number;
}

export class TamCucRoom extends DurableObject {
  private room: RoomState | null = null;

  constructor(ctx: DurableObjectState, env: Record<string, unknown>) {
    super(ctx, env);
    // Ping/Pong tự động không đánh thức Durable Object → giữ kết nối rẻ & ổn định
    try { this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); } catch {}
    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get<RoomState>('room');
      if (saved) this.room = this.migrate(saved);
    });
  }

  /** Bù trường mới cho phòng tạo từ phiên bản cũ */
  private migrate(r: RoomState): RoomState {
    r.rules = { ...DEFAULT_RULES, ...(r.rules || {}) };
    r.adminCfg = normalizeAdminCfg(r.adminCfg);
    r.locked = Boolean(r.locked);
    r.banned = r.banned || [];
    r.needApproval = r.needApproval || [];
    r.departedScores = r.departedScores || {};
    r.trickLog = r.trickLog || [];
    r.roundEndAt = r.roundEndAt || 0;
    r.autoDealAt = r.autoDealAt || 0;
    r.players = (r.players || []).map(p => ({ ...p, wonCardsList: p.wonCardsList || [], roundsPlayed: p.roundsPlayed ?? (r.roundNumber > 0 ? 1 : 0) }));
    r.actors = r.actors || [];
    r.fx = r.fx || [];
    r.fxSeq = r.fxSeq || 0;
    r.roundHistory = r.roundHistory || [];
    r.specialDeclared = r.specialDeclared || [];
    r.dealtHands = r.dealtHands || {};
    r.trickStartHands = r.trickStartHands || {};
    r.earlyHighRedEvents = r.earlyHighRedEvents || [];
    r.earlyWinningEvents = r.earlyWinningEvents || [];
    r.trickKind = r.trickKind || 'normal';
    r.lastRoundWinnerIdx = r.lastRoundWinnerIdx ?? 0;
    r.matchOver = Boolean(r.matchOver);
    const valid: Phase[] = ['lobby', 'lead', 'follow', 'opening', 'reveal_choice', 'trick_end', 'special_discard', 'vay_counter', 'roundEnd'];
    if (!valid.includes(r.phase)) r.phase = r.roundNumber > 0 ? 'roundEnd' : 'lobby';
    return r;
  }

  private async save() {
    if (this.room) {
      this.room.updatedAt = Date.now();
      await this.ctx.storage.put('room', this.room);
    }
  }

  // ============================================================
  // HTTP + WEBSOCKET
  // ============================================================
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname.endsWith('/init')) {
      // Chống tạo trùng mã phòng đang có người chơi
      if (this.room && this.room.players.length > 0 && Date.now() - (this.room.updatedAt || 0) < 6 * 3600 * 1000) {
        return Response.json({ ok: false, error: 'room_in_use' }, { status: 409 });
      }
      const body = await request.json() as Partial<RoomState> & { rules?: Partial<RoomRules>; adminCfg?: Partial<AdminScoringConfig> };
      // Chủ bàn dùng luôn mã phiên cố định của trình duyệt (không đổi danh tính khi tạo bàn)
      const hostToken = (typeof (body as { hostToken?: unknown }).hostToken === 'string' && ((body as { hostToken?: string }).hostToken as string).length >= 8)
        ? ((body as { hostToken?: string }).hostToken as string).slice(0, 64) : crypto.randomUUID();
      this.room = {
        roomCode: body.roomCode || 'TC-0000',
        password: (body.password || '').slice(0, 12),
        hostToken,
        maxPlayers: Math.min(4, Math.max(2, Number(body.maxPlayers) || 4)),
        maxRounds: Math.max(0, Number(body.maxRounds ?? 5) || 0),
        scoreMode: body.scoreMode === 'modern' ? 'modern' : 'traditional',
        rules: { ...DEFAULT_RULES, ...(body.rules || {}) },
        adminCfg: normalizeAdminCfg(body.adminCfg),
        roundNumber: 0,
        matchOver: false,
        phase: 'lobby',
        players: [],
        pendingApprovals: [],
        waitingQueue: [],
        dealerIdx: 0,
        lastRoundWinnerIdx: 0,
        leadPlayerIdx: 0,
        leadCombo: null,
        trickNumber: 1,
        trickKind: 'normal',
        firstTurnBanActive: true,
        trickPlays: {},
        actors: [],
        trickWinnerIdx: null,
        trashCount: 0,
        specialDeclared: [],
        pendingSpecial: null,
        dealtHands: {},
        trickStartHands: {},
        lastNonFinalTrick: null,
        earlyHighRedEvents: [],
        earlyWinningEvents: [],
        ketResult: null,
        trangResult: null,
        roundEvent: '',
        roundHistory: [],
        bocCai: null,
        phaseStartedAt: Date.now(),
        hardDeadline: 0,
        fx: [],
        fxSeq: 0,
        chat: [{ sender: 'Hệ thống', text: 'Phòng Tam Cúc Online đã sẵn sàng!', isSystem: true, ts: Date.now() }],
        seatVote: null,
        locked: false,
        banned: [],
        needApproval: [],
        departedScores: {},
        trickLog: [],
        roundEndAt: 0,
        autoDealAt: 0,
        updatedAt: Date.now()
      };
      await this.ctx.storage.deleteAlarm();
      await this.save();
      return Response.json({ ok: true, roomCode: this.room.roomCode, hostToken });
    }

    if (request.headers.get('Upgrade') === 'websocket') {
      if (!this.room) return new Response('Room not found', { status: 404 });
      const token = (url.searchParams.get('token') || crypto.randomUUID()).slice(0, 64);
      const name = (url.searchParams.get('name') || 'Guest #' + Math.floor(1000 + Math.random() * 9000)).slice(0, 20);
      const pass = url.searchParams.get('pass') || '';
      const denied = this.joinDeniedReason(token, pass);
      if (denied) {
        // Báo lý do rồi đóng (client hiển thị thông báo, không tự nối lại)
        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);
        this.ctx.acceptWebSocket(server, ['denied']);
        server.serializeAttachment({ token: '', name, denied: true });
        try { server.send(JSON.stringify({ type: 'join_denied', reason: denied })); server.close(4003, denied); } catch {}
        return new Response(null, { status: 101, webSocket: client });
      }

      // Đóng các socket cũ của cùng phiên (tab cũ / mạng chập chờn)
      for (const old of this.ctx.getWebSockets(token)) {
        try { old.close(4000, 'replaced'); } catch {}
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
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

  /** Lý do từ chối vào bàn (sai mật khẩu / bàn khóa / đủ người) — null nếu được vào */
  joinDeniedReason(token: string, pass: string): string | null {
    const r = this.room;
    if (!r) return 'missing';
    const isKnown = r.players.some(p => p.sessionToken === token) || r.waitingQueue.some(q => q.sessionToken === token) || r.pendingApprovals.some(q => q.sessionToken === token);
    if (isKnown || token === r.hostToken) return null;
    if (r.password && r.password !== pass) return 'password';
    if (r.locked) return 'locked';
    if (r.players.length + r.waitingQueue.length >= 4) return 'full';
    return null;
  }

  private async handleJoin(token: string, name: string) {
    const r = this.room;
    if (!r) return;
    const existing = r.players.find(p => p.sessionToken === token);
    if (existing) {
      const wasOffline = !existing.connected;
      existing.connected = true;
      existing.left = false;
      existing.name = name;
      if (wasOffline) this.pushSystemChat(`${name} đã kết nối lại bàn chơi.`);
      await this.save();
      this.broadcastState();
      return;
    }

    if (r.players.length === 0) r.hostToken = token;
    const isHost = token === r.hostToken;
    const wasBanned = r.banned.includes(token) || r.needApproval.includes(token);
    const canSitNow = (r.phase === 'lobby' || r.phase === 'roundEnd') && r.players.length < r.maxPlayers && !wasBanned;

    if (canSitNow || (isHost && r.players.length < 4)) {
      this.addPlayer(token, name);
      this.pushSystemChat(`${name} vừa vào bàn.`);
    } else if (!r.pendingApprovals.some(q => q.sessionToken === token) && !r.waitingQueue.some(q => q.sessionToken === token)) {
      r.pendingApprovals.push({ sessionToken: token, name });
      this.pushSystemChat(`${name} đang xin Chủ bàn duyệt vào phòng.`);
    }
    await this.save();
    this.broadcastState();
  }

  private addPlayer(token: string, name: string) {
    const r = this.room!;
    r.players.push({
      id: 'p_' + token.slice(0, 8),
      sessionToken: token,
      name,
      seatIndex: r.players.length,
      connected: true,
      hand: [],
      wonCardsList: [],
      totalScore: r.departedScores[token] ?? 0,
      roundScore: 0,
      note: '',
      roundsPlayed: 0
    });
    delete r.departedScores[token];
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.room || typeof raw !== 'string') return;
    if (raw === 'ping') { try { ws.send('pong'); } catch {} return; }
    const meta = ws.deserializeAttachment() as { token: string; name: string; denied?: boolean } | null;
    if (!meta || meta.denied) return;

    let msg: { type: string; payload?: Record<string, unknown> };
    try { msg = JSON.parse(raw); } catch { return; }
    const r = this.room;
    const pIdx = r.players.findIndex(p => p.sessionToken === meta.token);
    const isHost = meta.token === r.hostToken;
    const ids = Array.isArray(msg.payload?.cardIds) ? (msg.payload!.cardIds as unknown[]).map(String) : [];

    switch (msg.type) {
      case 'host_deal':
        if (isHost && r.players.length >= 2 && (r.phase === 'lobby' || r.phase === 'roundEnd')) this.startRound();
        break;

      case 'host_approve':
        if (isHost && typeof msg.payload?.token === 'string') {
          const reqIdx = r.pendingApprovals.findIndex(q => q.sessionToken === msg.payload?.token);
          if (reqIdx !== -1) {
            const [req] = r.pendingApprovals.splice(reqIdx, 1);
            if (msg.payload?.accept) {
              r.needApproval = r.needApproval.filter(t => t !== req.sessionToken);
              r.banned = r.banned.filter(t => t !== req.sessionToken);
              if ((r.phase === 'lobby' || r.phase === 'roundEnd') && r.players.length < 4) {
                this.addPlayer(req.sessionToken, req.name);
                this.pushSystemChat(`Chủ bàn đã duyệt ${req.name} vào bàn (${r.players.length} người).`);
              } else {
                r.waitingQueue.push(req);
                this.pushSystemChat(`Chủ bàn đã duyệt ${req.name} (sẽ vào bàn ở ván mới).`);
              }
            }
          }
        }
        break;

      case 'leave_room': {
        if (pIdx !== -1) {
          const p = r.players[pIdx];
          if (r.phase === 'lobby' || r.phase === 'roundEnd') {
            // Chưa chơi ván nào mà rời → vào lại phải xin duyệt; đã chơi thì vào lại ngồi luôn (giữ điểm)
            if (p.roundsPlayed === 0 && p.sessionToken !== r.hostToken && !r.needApproval.includes(p.sessionToken)) r.needApproval.push(p.sessionToken);
            else r.departedScores[p.sessionToken] = p.totalScore;
            this.removePlayer(pIdx);
          } else {
            // Đang giữa ván: giữ ghế, máy đánh hộ nhanh; vào lại là ngồi tiếp không cần duyệt
            p.left = true;
            p.connected = false;
            this.pushSystemChat(`${p.name} rời bàn giữa ván (máy đánh hộ, vào lại được ngay).`);
          }
        } else {
          const wq = r.waitingQueue.findIndex(q => q.sessionToken === meta.token);
          const pa = r.pendingApprovals.findIndex(q => q.sessionToken === meta.token);
          if (wq !== -1) r.waitingQueue.splice(wq, 1);
          if (pa !== -1) r.pendingApprovals.splice(pa, 1);
          if ((wq !== -1 || pa !== -1) && !r.needApproval.includes(meta.token)) r.needApproval.push(meta.token);
        }
        break;
      }

      case 'play_cards':
        if (pIdx !== -1) this.handlePlayCards(pIdx, ids);
        break;

      case 'reveal_decision':
        if (pIdx !== -1) this.handleRevealDecision(pIdx, Boolean(msg.payload?.flip));
        break;

      case 'declare_special':
        if (pIdx !== -1) this.declareSpecial(pIdx, ids);
        break;

      case 'update_settings':
        if (isHost && (r.phase === 'lobby' || r.phase === 'roundEnd')) this.applySettings(msg.payload || {});
        break;

      case 'kick': {
        const t = Number(msg.payload?.targetIdx);
        if (isHost && r.players[t] && r.players[t].sessionToken !== r.hostToken && (r.phase === 'lobby' || r.phase === 'roundEnd')) {
          const tok = r.players[t].sessionToken;
          if (!r.banned.includes(tok)) r.banned.push(tok);
          for (const ws2 of this.ctx.getWebSockets(tok)) { try { ws2.send(JSON.stringify({ type: 'kicked' })); } catch {} }
          this.removePlayer(t, 4004, 'đã được Chủ bàn mời rời bàn');
        }
        break;
      }

      case 'special_discard':
        if (pIdx !== -1) this.handleSpecialDiscard(pIdx, ids);
        break;

      case 'declare_trang':
        if (pIdx !== -1) this.declareTrang(pIdx);
        break;

      case 'vay':
        if (pIdx !== -1) this.declareVay(pIdx);
        break;

      case 'vay_counter':
        if (pIdx !== -1) this.handleVayCounter(pIdx, ids);
        break;

      case 'ha_quan':
        if (pIdx !== -1) this.declareHaQuan(pIdx);
        break;

      case 'chat':
        if (typeof msg.payload?.text === 'string' && msg.payload.text.trim()) {
          const sender = pIdx !== -1 ? r.players[pIdx].name : meta.name;
          r.chat.push({ sender, text: msg.payload.text.trim().slice(0, 80), ts: Date.now() });
          if (r.chat.length > 60) r.chat.shift();
        }
        break;

      case 'throw_item': {
        const targetIdx = Number(msg.payload?.targetIdx);
        const item = String(msg.payload?.item || '');
        if (pIdx !== -1 && r.players[targetIdx] && targetIdx !== pIdx && ['rose', 'gift', 'egg', 'tomato'].includes(item)) {
          // Ném / tặng đồ chỉ là hiệu ứng, không ghi vào Chat
          this.broadcastRaw({ type: 'throw_fx', fromIdx: pIdx, targetIdx, item, ts: Date.now() });
          return;
        }
        break;
      }

      case 'request_seat_vote':
        if (pIdx !== -1) {
          const votes: Record<string, 'yes' | 'no' | 'pending'> = {};
          r.players.forEach(p => { votes[p.sessionToken] = p.sessionToken === meta.token ? 'yes' : 'pending'; });
          r.seatVote = { requesterName: r.players[pIdx].name, votes };
        }
        break;

      case 'cast_seat_vote':
        if (r.seatVote && meta.token in r.seatVote.votes) {
          r.seatVote.votes[meta.token] = msg.payload?.agree ? 'yes' : 'no';
        }
        break;

      default:
        return;
    }

    await this.commit();
  }

  async webSocketClose(ws: WebSocket) {
    await this.onSocketGone(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.onSocketGone(ws);
  }

  private async onSocketGone(ws: WebSocket) {
    if (!this.room) return;
    const meta = ws.deserializeAttachment() as { token: string; name: string; denied?: boolean } | null;
    if (!meta || meta.denied) return;
    // Nếu còn socket khác của cùng phiên (đã kết nối lại) thì không đánh dấu offline
    const stillOpen = this.ctx.getWebSockets(meta.token).some(s => s !== ws && s.readyState === 1);
    if (stillOpen) return;
    const p = this.room.players.find(x => x.sessionToken === meta.token);
    if (p && p.connected) {
      p.connected = false;
      this.pushSystemChat(`${p.name} tạm mất kết nối — chờ nối lại (hết giờ máy mới đánh hộ).`);
      this.rescheduleForOffline();
      await this.commit();
    }
  }

  async alarm() {
    if (!this.room) return;
    this.onTimer();
    await this.commit();
  }

  /** Lưu + đặt lại alarm + gửi state */
  private async commit() {
    await this.save();
    await this.syncAlarm();
    this.broadcastState();
  }

  // ============================================================
  // HẸN GIỜ (ALARM) — dùng 1 alarm duy nhất cho mọi pha
  // ============================================================
  private setPhase(phase: Phase, actors: number[], timeoutMs: number) {
    const r = this.room!;
    r.phase = phase;
    r.actors = actors.slice();
    r.phaseStartedAt = Date.now();
    r.hardDeadline = timeoutMs > 0 ? Date.now() + timeoutMs : 0;
  }

  private nextWakeAt(): number {
    const r = this.room!;
    if (!r.hardDeadline) return 0;
    let at = r.hardDeadline;
    // Rớt mạng: vẫn chờ hết thời gian mặc định (không cướp quyền sớm). Chỉ người chủ động rời bàn mới đánh hộ nhanh.
    if (r.actors.some(i => r.players[i] && r.players[i].left)) {
      at = Math.min(at, Math.max(Date.now() + 300, r.phaseStartedAt + LEFT_ACT_MS));
    }
    return at;
  }

  private rescheduleForOffline() { /* nextWakeAt() tự tính lại trong syncAlarm */ }

  private async syncAlarm() {
    const at = this.room ? this.nextWakeAt() : 0;
    if (at > 0) await this.ctx.storage.setAlarm(at);
    else await this.ctx.storage.deleteAlarm();
  }

  private onTimer() {
    const r = this.room!;
    const now = Date.now();
    const hard = r.hardDeadline > 0 && now >= r.hardDeadline - 50;
    switch (r.phase) {
      case 'opening':
        if (hard) this.onOpeningDone();
        return;
      case 'trick_end':
        if (hard) this.onTrickEndDone();
        return;
      case 'roundEnd':
        // Hết 10s xem + 60s đếm lùi mà Chủ bàn chưa chia → tự chia bài
        if (hard && r.players.length >= 2 && !r.matchOver) {
          this.pushSystemChat('Hết giờ chờ — hệ thống tự chia bài ván mới.');
          this.startRound();
        }
        return;
      case 'lead':
      case 'follow':
      case 'reveal_choice':
      case 'special_discard':
      case 'vay_counter': {
        const startPhase = r.phase as Phase;
        const targets = r.actors.filter(i => hard || (r.players[i]?.left && Date.now() >= r.phaseStartedAt + LEFT_ACT_MS - 50));
        for (const i of targets) {
          if ((r.phase as Phase) !== startPhase) break; // Pha đã chuyển (ví dụ mọi người đã úp xong)
          if (!r.actors.includes(i)) continue;
          this.autoAct(i);
        }
        if (r.actors.length > 0 && r.hardDeadline && Date.now() >= r.hardDeadline) {
          r.hardDeadline = Date.now() + 1000;
        }
        return;
      }
      default:
        return;
    }
  }

  /** Đánh hộ người treo máy / mất kết nối — dùng agent (chỉ thấy thông tin công khai + bài của chính người đó) */
  private autoAct(idx: number) {
    const r = this.room!;
    const p = r.players[idx];
    if (!p) return;
    const agentLib = (globalThis as { TamCucAgent?: { create: () => { decide: (v: unknown) => { type: string; payload?: Record<string, unknown> } | null } } }).TamCucAgent;
    if (agentLib) {
      try {
        const act = agentLib.create().decide(this.buildView(p.sessionToken));
        if (act) {
          const before = r.actors.includes(idx);
          this.applyAction(idx, act.type, act.payload || {});
          if (before && !r.actors.includes(idx)) return;
          if (r.phase !== 'lead' && r.phase !== 'follow' && r.phase !== 'reveal_choice' && r.phase !== 'special_discard' && r.phase !== 'vay_counter') return;
        }
      } catch { /* rơi về cách đánh hộ đơn giản */ }
    }
    if (!r.actors.includes(idx)) return;
    this.simpleAutoAct(idx);
  }

  /** Áp dụng 1 thao tác của người chơi (dùng cho agent đánh hộ) */
  private applyAction(idx: number, type: string, payload: Record<string, unknown>) {
    const ids = Array.isArray(payload.cardIds) ? (payload.cardIds as unknown[]).map(String) : [];
    switch (type) {
      case 'play_cards': this.handlePlayCards(idx, ids); break;
      case 'reveal_decision': this.handleRevealDecision(idx, Boolean(payload.flip)); break;
      case 'declare_special': this.declareSpecial(idx, ids); break;
      case 'special_discard': this.handleSpecialDiscard(idx, ids); break;
      case 'declare_trang': this.declareTrang(idx); break;
      case 'vay': this.declareVay(idx); break;
      case 'vay_counter': this.handleVayCounter(idx, ids); break;
      case 'ha_quan': this.declareHaQuan(idx); break;
    }
  }

  private simpleAutoAct(idx: number) {
    const r = this.room!;
    const p = r.players[idx];
    const n = r.players.length;
    if (!p) return;
    if (r.phase === 'lead') {
      if (r.rules.soQuanTu && p.hand.length === 2 && !classifyCombo(p.hand, n, true)) { this.declareHaQuan(idx); return; }
      const whole = classifyCombo(p.hand, n, p.hand.length === 2);
      if (p.hand.length === 2 && whole && whole.type !== 'quint') { this.handlePlayCards(idx, p.hand.map(c => c.id)); return; }
      const singles = p.hand.filter(c => !violatesFirstTurnBan([c], n, r.firstTurnBanActive)).sort((a, b) => a.strength - b.strength);
      const card = singles[0] || p.hand[0];
      if (card) this.handlePlayCards(idx, [card.id]);
      return;
    }
    if (r.phase === 'follow' && r.leadCombo) {
      const need = r.leadCombo.count;
      const best = getAllCombosOfSize(p.hand, need, n)
        .filter(c => c.combo.type === r.leadCombo!.type && !violatesFirstTurnBan(c.cards, n, r.firstTurnBanActive))
        .sort((a, b) => b.combo.strength - a.combo.strength)[0];
      const cards = best ? best.cards : pickWeakestCards(p.hand, need);
      this.handlePlayCards(idx, cards.map(c => c.id));
      return;
    }
    if (r.phase === 'reveal_choice') {
      const play = r.trickPlays[idx];
      const canBeat = !!play && this.canFlip(play) && (play.combo!.strength > this.bestRevealedStrength());
      this.handleRevealDecision(idx, canBeat);
      return;
    }
    if (r.phase === 'special_discard' && r.pendingSpecial) {
      const ps = r.pendingSpecial;
      const mine = findSpecial(p.hand, n, true);
      const canCounter = mine && mine.cards.length === ps.count && this.isCounterAllowed(mine.color, ps);
      const cards = canCounter ? mine!.cards : pickWeakestCards(p.hand, ps.count);
      this.handleSpecialDiscard(idx, cards.map(c => c.id));
      return;
    }
    if (r.phase === 'vay_counter' && r.leadCombo) {
      const need = r.leadCombo.count;
      const best = getAllCombosOfSize(p.hand, need, n)
        .filter(c => c.combo.type === r.leadCombo!.type && c.combo.strength > r.leadCombo!.strength)
        .sort((a, b) => b.combo.strength - a.combo.strength)[0];
      const cards = best ? best.cards : pickWeakestCards(p.hand, need);
      this.handleVayCounter(idx, cards.map(c => c.id));
    }
  }

  // ============================================================
  // VÁN MỚI, BỐC CÁI
  // ============================================================
  private removePlayer(pIdx: number, code = 4001, reason = 'đã rời bàn') {
    const r = this.room!;
    const [gone] = r.players.splice(pIdx, 1);
    r.players.forEach((p, i) => { p.seatIndex = i; });
    if (gone.sessionToken === r.hostToken && r.players[0]) r.hostToken = r.players[0].sessionToken;
    if (r.dealerIdx >= r.players.length) r.dealerIdx = 0;
    if (r.lastRoundWinnerIdx >= r.players.length) r.lastRoundWinnerIdx = 0;
    // Người chờ ván sau được ngồi vào ngay chỗ trống
    while (r.waitingQueue.length > 0 && r.players.length < 4) {
      const q = r.waitingQueue.shift()!;
      this.addPlayer(q.sessionToken, q.name);
    }
    if (r.players.length < 2) { r.autoDealAt = 0; r.hardDeadline = 0; }
    this.pushSystemChat(`${gone.name} ${reason} (${r.players.length} người).`);
    for (const ws of this.ctx.getWebSockets(gone.sessionToken)) { try { ws.close(code, 'left'); } catch {} }
  }

  /** Chủ bàn chỉnh cài đặt giữa các ván: chế độ điểm, số ván, luật, điểm Kết, khóa bàn, mật khẩu */
  private applySettings(p: Record<string, unknown>) {
    const r = this.room!;
    if (p.scoreMode === 'modern' || p.scoreMode === 'traditional') r.scoreMode = p.scoreMode;
    if (p.maxRounds !== undefined) r.maxRounds = Math.max(0, Math.min(99, Number(p.maxRounds) || 0));
    if (p.rules && typeof p.rules === 'object') {
      const nr = { ...r.rules };
      for (const k of Object.keys(DEFAULT_RULES) as Array<keyof RoomRules>) {
        const v = (p.rules as Record<string, unknown>)[k];
        if (typeof v === 'boolean') nr[k] = v;
      }
      r.rules = nr;
    }
    if (p.adminCfg) r.adminCfg = normalizeAdminCfg(p.adminCfg);
    if (typeof p.locked === 'boolean') r.locked = p.locked;
    if (typeof p.password === 'string') r.password = p.password.slice(0, 12);
    if (r.matchOver && r.maxRounds > r.roundNumber) r.matchOver = false;
    this.pushSystemChat(`Chủ bàn đã cập nhật cài đặt bàn${r.locked ? ' (đã khóa bàn)' : ''}.`);
  }

  private startRound() {
    const r = this.room!;
    if (r.matchOver) {
      r.players.forEach(p => { p.totalScore = 0; });
      r.roundHistory = [];
      r.roundNumber = 0;
      r.matchOver = false;
      this.pushSystemChat('Bắt đầu trận mới — điểm đã đặt lại về 0.');
    }
    while (r.waitingQueue.length > 0 && r.players.length < 4) {
      const q = r.waitingQueue.shift()!;
      this.addPlayer(q.sessionToken, q.name);
      this.pushSystemChat(`${q.name} vào bàn — tự chuyển chế độ ${r.players.length} người.`);
    }
    const n = r.players.length;
    const deck = shuffle(buildDeck(n));
    const perPlayer = Math.floor(deck.length / n);

    r.roundNumber += 1;
    r.trickNumber = 1;
    r.trickKind = 'normal';
    r.firstTurnBanActive = r.rules.firstTurnBan;
    r.trickPlays = {};
    r.trashCount = 0;
    r.leadCombo = null;
    r.trickWinnerIdx = null;
    r.specialDeclared = [];
    r.pendingSpecial = null;
    r.lastNonFinalTrick = null;
    r.earlyHighRedEvents = [];
    r.earlyWinningEvents = [];
    r.ketResult = null;
    r.trangResult = null;
    r.roundEvent = '';
    r.fx = [];
    r.dealtHands = {};
    r.roundEndAt = 0;
    r.autoDealAt = 0;

    r.trickLog = [];
    r.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.roundsPlayed = (p.roundsPlayed || 0) + 1;
      p.hand = sortHand(deck.slice(idx * perPlayer, (idx + 1) * perPlayer));
      p.wonCardsList = [];
      p.roundScore = 0;
      p.note = '';
      r.dealtHands[idx] = p.hand.slice();
    });

    if (r.lastRoundWinnerIdx >= n) r.lastRoundWinnerIdx = 0;
    if (r.rules.bocCai) {
      const picked = deck[Math.floor(Math.random() * deck.length)];
      const seq = n === 3 ? [6, 5, 4, 3, 2, 1] : [7, 6, 5, 4, 3, 2, 1];
      const steps = Math.max(0, seq.indexOf(picked.rank));
      r.dealerIdx = (r.lastRoundWinnerIdx + steps) % n;
      r.bocCai = { card: picked, dealerIdx: r.dealerIdx, fromIdx: r.lastRoundWinnerIdx };
      this.pushSystemChat(`Ván ${r.roundNumber} — Bốc cái (${picked.name}): ${r.players[r.dealerIdx].name} cầm Cái!`);
    } else {
      r.dealerIdx = r.roundNumber === 1 ? Math.floor(Math.random() * n) : r.lastRoundWinnerIdx;
      r.bocCai = null;
      this.pushSystemChat(`Ván ${r.roundNumber}: ${r.players[r.dealerIdx].name} cầm Cái.`);
    }
    this.pushFx('deal', `Ván ${r.roundNumber}`, r.dealerIdx);
    this.beginLead();
  }

  private beginLead() {
    const r = this.room!;
    r.trickPlays = {};
    r.leadCombo = null;
    r.trickWinnerIdx = null;
    r.trickKind = 'normal';
    r.pendingSpecial = null;
    r.leadPlayerIdx = r.dealerIdx;
    r.trickStartHands = {};
    r.players.forEach((p, i) => { r.trickStartHands[i] = p.hand.slice(); });
    this.setPhase('lead', [r.dealerIdx], LEAD_TIMEOUT_MS);
  }

  // ============================================================
  // GỌI BÀI → ÚP ĐỒNG THỜI → 2s MỞ BÀI CÁI → NGỬA/CHUI ĐỒNG THỜI → 3s XEM → THU QUÂN
  // ============================================================
  private pickFromHand(p: SeatPlayer, cardIds: string[]): Card[] | null {
    const unique = Array.from(new Set(cardIds));
    if (unique.length === 0 || unique.length !== cardIds.length) return null;
    const picked = p.hand.filter(c => unique.includes(c.id));
    return picked.length === unique.length ? picked : null;
  }

  private handlePlayCards(pIdx: number, cardIds: string[]) {
    const r = this.room!;
    const n = r.players.length;
    const player = r.players[pIdx];
    if (!r.actors.includes(pIdx)) return;
    const picked = this.pickFromHand(player, cardIds);
    if (!picked) return;
    const idSet = new Set(picked.map(c => c.id));

    if (r.phase === 'lead') {
      const isFinal = picked.length === player.hand.length;
      const combo = classifyCombo(picked, n, player.hand.length === 2 && picked.length === 2);
      if (!combo) return;
      if (violatesFirstTurnBan(picked, n, r.firstTurnBanActive)) return;
      if (r.rules.epKet && player.hand.length === 2 && picked.length !== 2 && isEligibleKetCombo(classifyCombo(player.hand, n, true))) return;
      if (r.rules.soQuanTu && player.hand.length === 2 && !classifyCombo(player.hand, n, true)) {
        // Còn 2 lá lẻ: phải Hạ Quân thay vì gọi 1–1
        this.declareHaQuan(pIdx);
        return;
      }

      player.hand = player.hand.filter(c => !idSet.has(c.id));
      r.leadCombo = combo;
      r.leadPlayerIdx = pIdx;
      r.trickKind = 'normal';
      r.trickPlays = { [pIdx]: { cards: picked, combo, status: isFinal ? 'revealed' : 'facedown' } };

      if (isFinal) {
        // Nước cuối: Nhà Cái hạ NGỬA luôn & hô Kết; bài cả làng tự hạ úp xuống, chỉ việc bấm Ngửa (đè) hoặc Chui
        const ketCall = isEligibleKetCombo(combo);
        this.pushFx(ketCall ? 'ket' : 'call', ketCall ? `${ketName(combo.label)}!` : `Hạ ${combo.label}!`, pIdx);
        r.players.forEach((p, idx) => {
          if (idx === pIdx) return;
          const rem = p.hand.splice(0, p.hand.length);
          r.trickPlays[idx] = { cards: rem, combo: classifyCombo(rem, n, rem.length === 2), status: 'facedown' };
        });
        const others = r.players.map((_, i) => i).filter(i => i !== pIdx && r.trickPlays[i] && r.trickPlays[i].cards.length > 0);
        this.setPhase('reveal_choice', others, REVEAL_TIMEOUT_MS);
        if (r.actors.length === 0) this.resolveTrick();
        return;
      }
      this.pushFx('call', this.callText(combo.count), pIdx);
      this.setPhase('follow', r.players.map((_, i) => i).filter(i => i !== pIdx), ACT_TIMEOUT_MS);
      return;
    }

    if (r.phase === 'follow') {
      if (!r.leadCombo || picked.length !== r.leadCombo.count || r.trickPlays[pIdx]) return;
      player.hand = player.hand.filter(c => !idSet.has(c.id));
      r.trickPlays[pIdx] = { cards: picked, combo: classifyCombo(picked, n, false), status: 'facedown' };
      r.actors = r.actors.filter(i => i !== pIdx);
      if (r.actors.length === 0) this.setPhase('opening', [], OPEN_DELAY_MS);
    }
  }

  private callText(count: number): string {
    // Chỉ hô Một / Đôi / Hai / Ba (+ "cây" hoặc số) — không dùng "Một đôi"
    const pools: Record<number, string[]> = {
      1: ['Một!', 'Một cây!', '1 cây!'],
      2: ['Đôi!', 'Hai cây!', '2 cây!'],
      3: ['Ba!', 'Ba cây!', '3 cây!'],
      4: ['Bốn cây!', '4 cây!'],
      5: ['Năm cây!', '5 cây!']
    };
    const pool = pools[count] || [`${count} cây!`];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private onOpeningDone() {
    const r = this.room!;
    if (r.trickKind === 'final_single') {
      Object.values(r.trickPlays).forEach(p => { p.status = 'revealed'; });
      this.pushFx('open', 'Ngửa quân cuối!', r.leadPlayerIdx);
      this.resolveTrick();
      return;
    }
    const lead = r.trickPlays[r.leadPlayerIdx];
    if (!lead) { this.beginLead(); return; }
    lead.status = 'revealed';
    this.pushFx('open', `Cái mở: ${lead.combo?.label ?? ''}`, r.leadPlayerIdx);

    const others = Object.keys(r.trickPlays).map(Number).filter(i => i !== r.leadPlayerIdx);
    // Ai cũng được chọn Ngửa (kể cả bộ không hợp lệ — ngửa cho vui, không tính ăn) hoặc Chui
    this.setPhase('reveal_choice', others, REVEAL_TIMEOUT_MS);
    if (r.actors.length === 0) this.resolveTrick();
  }

  private canFlip(play: TrickPlay | undefined): boolean {
    const r = this.room!;
    if (!play || !play.combo || !r.leadCombo) return false;
    if (play.combo.type !== r.leadCombo.type) return false;
    return !violatesFirstTurnBan(play.cards, r.players.length, r.firstTurnBanActive);
  }

  private bestRevealedStrength(): number {
    const r = this.room!;
    let best = -1;
    for (const play of Object.values(r.trickPlays)) {
      if (play.status === 'revealed' && this.canFlip(play)) {
        best = Math.max(best, play.combo!.strength);
      }
    }
    return best;
  }

  private applyChui(idx: number, silent = false) {
    const r = this.room!;
    const play = r.trickPlays[idx];
    if (play) {
      r.trashCount += play.cards.length;
      play.status = 'chui';
    }
    r.actors = r.actors.filter(i => i !== idx);
    if (!silent) this.pushFx('chui', pickLine(CHUI_LINES), idx);
  }

  private handleRevealDecision(pIdx: number, flip: boolean) {
    const r = this.room!;
    if (r.phase !== 'reveal_choice' || !r.actors.includes(pIdx)) return;
    const play = r.trickPlays[pIdx];
    if (flip && play) {
      const beats = this.canFlip(play) && play.combo!.strength > this.bestRevealedStrength();
      play.status = 'revealed';
      r.actors = r.actors.filter(i => i !== pIdx);
      const label = play.combo ? play.combo.label : play.cards.map(c => c.name).join(' + ');
      if (beats) this.pushFx('counter', pickLine(BEAT_LINES, play.combo!.label), pIdx);
      else this.pushFx('show', label, pIdx); // Chỉ ngửa cho xem, không hô "Đè"
    } else {
      this.applyChui(pIdx);
    }
    if (r.actors.length === 0) this.resolveTrick();
  }

  private resolveTrick() {
    const r = this.room!;
    const n = r.players.length;
    const leadType = r.leadCombo?.type;
    let winnerIdx = r.leadPlayerIdx;
    let best = r.trickPlays[winnerIdx]?.combo?.strength ?? -1;
    for (let step = 1; step < n; step++) {
      const idx = (r.leadPlayerIdx + step) % n;
      const play = r.trickPlays[idx];
      if (play && play.status === 'revealed' && play.combo && play.combo.type === leadType && play.combo.strength > best &&
          (r.trickKind !== 'normal' || !violatesFirstTurnBan(play.cards, n, r.firstTurnBanActive))) {
        best = play.combo.strength;
        winnerIdx = idx;
      }
    }
    const winCombo = r.trickPlays[winnerIdx]?.combo ?? null;
    r.trickWinnerIdx = winnerIdx;
    r.dealerIdx = winnerIdx;
    const banBefore = r.firstTurnBanActive;
    if (r.trickKind === 'normal' && r.firstTurnBanActive) r.firstTurnBanActive = false;

    const isFinal = r.players.every(p => p.hand.length === 0);
    if (r.trickKind === 'normal' && winCombo) {
      if (!isFinal) {
        r.lastNonFinalTrick = { leadPlayerIdx: r.leadPlayerIdx, winnerIdx, winCombo, handsSnapshot: r.trickStartHands };
        r.trickLog.push({ trick: r.trickNumber, leadIdx: r.leadPlayerIdx, winnerIdx, winCombo, hands: r.trickStartHands, banActive: banBefore });
        const ev: WinEvent = { playerIdx: winnerIdx, type: winCombo.type, strength: winCombo.strength, rank: winCombo.rank, color: String(winCombo.color), label: winCombo.label };
        r.earlyWinningEvents.push(ev);
        if (winCombo.color === 'red' && (winCombo.rank ?? 0) >= 5 && (winCombo.type === 'single' || winCombo.type === 'pair')) r.earlyHighRedEvents.push(ev);
      } else {
        r.ketResult = this.computeKetResult(winnerIdx, winCombo);
      }
    }

    const label = winCombo ? winCombo.label : '';
    this.pushFx('win', `${r.players[winnerIdx].name} ăn ${label}`, winnerIdx);
    this.setPhase('trick_end', [], TRICK_VIEW_MS);
  }

  private computeKetResult(winnerIdx: number, winCombo: Combo): KetResult | null {
    const r = this.room!;
    const n = r.players.length;
    const lc = r.trickPlays[r.leadPlayerIdx]?.combo ?? null;
    if (!isEligibleKetCombo(lc)) return null;
    if (!isEligibleKetCombo(winCombo)) {
      this.pushSystemChat(`${r.players[winnerIdx].name} dùng ${winCombo.label} phá Kết — chỉ đè ăn thường.`);
      return null;
    }
    const isOverridden = winnerIdx !== r.leadPlayerIdx;
    const isRedTotOverBlackTot = isOverridden && !!lc &&
      ((lc.type === 'pair' && lc.rank === 1 && lc.color === 'black' && winCombo.type === 'pair' && winCombo.rank === 1 && winCombo.color === 'red') ||
       (lc.type === 'quad' && lc.color === 'black' && winCombo.type === 'quad' && winCombo.color === 'red'));

    let denPlayerIdx: number | null = null;
    let denReason = '';
    if (!isOverridden && r.rules.den) {
      const den = findDenPayer(n, winnerIdx, lc!.type === 'ketlon', r.trickLog);
      if (den) { denPlayerIdx = den.payerIdx; denReason = `${r.players[den.payerIdx].name} ${den.reason}!`; }
    }
    return { winnerIdx, loserIdx: isOverridden ? r.leadPlayerIdx : null, combo: winCombo, isOverridden, isRedTotOverBlackTot, denPlayerIdx, denReason };
  }

  private onTrickEndDone() {
    const r = this.room!;
    const w = r.trickWinnerIdx ?? r.dealerIdx;
    // Thu quân: quân thắng vào ô "Đã ăn", quân thua vào Mô Rác
    for (const [idxStr, play] of Object.entries(r.trickPlays)) {
      const idx = Number(idxStr);
      if (play.status === 'chui') continue;
      if (r.trickKind === 'soquantu') {
        const winIds = new Set(play.winIds || []);
        play.cards.forEach(c => {
          if (winIds.has(c.id)) r.players[idx].wonCardsList.push(c);
          else r.trashCount += 1;
        });
        continue;
      }
      if (idx === w && play.status === 'revealed') r.players[idx].wonCardsList.push(...play.cards);
      else r.trashCount += play.cards.length;
    }
    r.trickPlays = {};

    if (r.trickKind === 'vay') {
      this.startFinalSingle();
      return;
    }
    if (r.players.every(p => p.hand.length === 0)) {
      this.finishRound();
      return;
    }
    r.trickNumber += 1;
    this.beginLead();
  }

  // ============================================================
  // TRÌNH LÀNG (chỉ nước đầu tiên, hoặc về sau khi đang cầm Cái)
  // ============================================================
  private canDeclareSpecial(idx: number): boolean {
    const r = this.room!;
    const p = r.players[idx];
    if (!p) return false;
    if (!hasAnySpecial(p.hand, r.players.length, r.rules.tuTuTrinh)) return false;
    // Trình làng chỉ ở nước đầu tiên. Về sau nhà cầm Cái còn Tứ/Ngũ tử thì GỌI như bình thường (úp 4/5 lá)
    return r.trickNumber === 1 && (r.phase === 'lead' || r.phase === 'follow' || r.phase === 'opening');
  }

  private isCounterAllowed(color: CardColor, ps: PendingSpecial): boolean {
    // Tứ tử/Ngũ tử Đỏ đè được bộ Đen cùng số lá; bàn 3 người Tứ tử Đen là đủ bộ nên không bị đè
    if (ps.counterIdx !== null) return false;
    if (color !== 'red' || ps.color !== 'black') return false;
    return !(this.room!.players.length === 3 && ps.kind === 'quad');
  }

  private declareSpecial(idx: number, cardIds: string[]) {
    const r = this.room!;
    if (!this.canDeclareSpecial(idx)) return;
    const n = r.players.length;
    const chosen = cardIds.length ? this.pickFromHand(r.players[idx], cardIds) : null;
    const v = chosen ? validateSpecialSelection(chosen, n, r.rules.tuTuTrinh) : null;
    if (cardIds.length && !v) return; // Chọn chưa đúng bộ Tứ tử / Ngũ tử
    const fallback = findSpecial(r.players[idx].hand, n, r.rules.tuTuTrinh);
    if (!v && !fallback) return;
    // Trình ngay nước 1 khi các nhà đã lỡ úp bài → trả bài úp về tay
    if (r.phase === 'follow' || r.phase === 'opening') {
      for (const [idxStr, play] of Object.entries(r.trickPlays)) {
        const owner = r.players[Number(idxStr)];
        owner.hand = sortHand(owner.hand.concat(play.cards));
      }
      r.trickPlays = {};
    }
    const p = r.players[idx];
    const spCards = v ? chosen! : fallback!.cards;
    const combo = v ? v.combo : classifyCombo(spCards, n, false)!;
    const steals = v ? v.steals : fallback!.stealsDealer;
    const sp = { kind: combo.type as 'quad' | 'quint', color: combo.color as CardColor, cards: spCards, label: combo.label, stealsDealer: steals };
    const ids = new Set(sp.cards.map(c => c.id));
    p.hand = p.hand.filter(c => !ids.has(c.id));
    r.specialDeclared.push(idx);
    r.trickKind = 'special';
    r.leadPlayerIdx = idx;
    r.leadCombo = combo;
    r.trickPlays = { [idx]: { cards: sp.cards, combo, status: 'revealed', isSpecial: true } };
    r.pendingSpecial = { declarerIdx: idx, kind: sp.kind, color: sp.color, count: sp.cards.length, label: sp.label, counterIdx: null };
    this.pushFx('special', sp.kind === 'quint' || sp.stealsDealer ? `${sp.label} cướp cái!` : `${sp.label} trình làng!`, idx);
    this.pushSystemChat(`${p.name} TRÌNH LÀNG ${sp.label}${sp.stealsDealer ? ' — CƯỚP CÁI' : ''}!`);
    const responders = r.players.map((_, i) => i).filter(i => i !== idx && r.players[i].hand.length >= sp.cards.length);
    this.setPhase('special_discard', responders, ACT_TIMEOUT_MS);
    if (responders.length === 0) this.finalizeSpecial();
  }

  private handleSpecialDiscard(pIdx: number, cardIds: string[]) {
    const r = this.room!;
    const ps = r.pendingSpecial;
    if (r.phase !== 'special_discard' || !ps || !r.actors.includes(pIdx)) return;
    const p = r.players[pIdx];
    const picked = this.pickFromHand(p, cardIds);
    if (!picked || picked.length !== ps.count) return;
    const ids = new Set(picked.map(c => c.id));
    p.hand = p.hand.filter(c => !ids.has(c.id));
    const c = classifyCombo(picked, r.players.length, false);
    if (c && c.type === ps.kind && this.isCounterAllowed(c.color as CardColor, ps)) {
      ps.counterIdx = pIdx;
      r.specialDeclared.push(pIdx);
      r.trickPlays[pIdx] = { cards: picked, combo: c, status: 'revealed', isSpecial: true };
      this.pushFx('counter', `Đè trình làng bằng ${c.label}!`, pIdx);
    } else {
      r.trashCount += picked.length;
    }
    r.actors = r.actors.filter(i => i !== pIdx);
    if (r.actors.length === 0) this.finalizeSpecial();
  }

  private finalizeSpecial() {
    const r = this.room!;
    const ps = r.pendingSpecial!;
    const n = r.players.length;
    const winner = ps.counterIdx ?? ps.declarerIdx;
    if (ps.counterIdx !== null) {
      // Bộ trình làng bị đè → vào Mô Rác
      const lost = r.trickPlays[ps.declarerIdx];
      if (lost) { r.trashCount += lost.cards.length; delete r.trickPlays[ps.declarerIdx]; }
    }
    const winCombo = r.trickPlays[winner]?.combo ?? null;
    if (comboStealsDealer(winCombo, n)) r.dealerIdx = winner;
    if (r.rules.trinhLangCounts1 && r.firstTurnBanActive) r.firstTurnBanActive = false;
    r.trickWinnerIdx = winner;
    this.setPhase('trick_end', [], TRICK_VIEW_MS);
  }

  // ============================================================
  // ĂN TRẮNG ĐẶC BIỆT (toàn Đỏ / toàn Đen, giành Cái trong 3 lượt đầu)
  // ============================================================
  private canDeclareTrang(idx: number): boolean {
    const r = this.room!;
    if (!r.rules.anTrang || r.trangResult) return false;
    if (r.phase !== 'lead' || r.dealerIdx !== idx || !r.actors.includes(idx)) return false;
    if (r.trickNumber > 4) return false; // Cầm cái từ đầu, hoặc giành cái ở lượt 1, 2, 3
    return monoColorOf(r.dealtHands[idx]) !== null;
  }

  private declareTrang(idx: number) {
    const r = this.room!;
    if (!this.canDeclareTrang(idx)) return;
    const n = r.players.length;
    const dealt = sortHand(r.dealtHands[idx]);
    const color = monoColorOf(dealt)!;
    const handIds = new Set(r.players[idx].hand.map(c => c.id));
    const recovered = dealt.filter(c => !handIds.has(c.id));
    r.trangResult = { playerIdx: idx, color, cards: dealt, recovered };
    r.trickPlays = {
      [idx]: { cards: dealt, combo: { type: 'trang', count: dealt.length, color, strength: 0, label: `Ăn trắng Toàn ${color === 'black' ? 'Đen' : 'Đỏ'}` }, status: 'revealed' }
    };
    r.trickWinnerIdx = idx;
    this.pushFx('trang', `Ăn trắng Toàn ${color === 'black' ? 'Đen' : 'Đỏ'}!`, idx);
    this.finishRound();
  }

  // ============================================================
  // VẨY ĐÔI → LÁ CUỐI
  // ============================================================
  private declareVay(idx: number) {
    const r = this.room!;
    const p = r.players[idx];
    if (!r.rules.vay || r.phase !== 'lead' || r.dealerIdx !== idx || !r.actors.includes(idx)) return;
    const vay = findVay(p.hand, r.players.length);
    if (!vay) return;
    const ids = new Set(vay.cards.map(c => c.id));
    p.hand = p.hand.filter(c => !ids.has(c.id));
    r.trickKind = 'vay';
    r.leadPlayerIdx = idx;
    r.leadCombo = vay.combo;
    r.trickPlays = { [idx]: { cards: vay.cards, combo: vay.combo, status: 'revealed' } };
    this.pushFx('vay', `Vẩy ${vay.combo.label}!`, idx);
    this.setPhase('vay_counter', r.players.map((_, i) => i).filter(i => i !== idx), ACT_TIMEOUT_MS);
  }

  private handleVayCounter(pIdx: number, cardIds: string[]) {
    const r = this.room!;
    if (r.phase !== 'vay_counter' || !r.actors.includes(pIdx) || !r.leadCombo) return;
    const p = r.players[pIdx];
    const picked = this.pickFromHand(p, cardIds);
    const need = r.leadCombo.count;
    if (!picked || picked.length !== need) return;
    const ids = new Set(picked.map(c => c.id));
    p.hand = p.hand.filter(c => !ids.has(c.id));
    const c = classifyCombo(picked, r.players.length, false);
    if (c && c.type === r.leadCombo.type && c.strength > r.leadCombo.strength) {
      r.trickPlays[pIdx] = { cards: picked, combo: c, status: 'revealed' };
      this.pushFx('counter', `Đè ${c.label}!`, pIdx);
    } else {
      r.trickPlays[pIdx] = { cards: picked, combo: null, status: 'chui' };
      r.trashCount += need;
    }
    r.actors = r.actors.filter(i => i !== pIdx);
    if (r.actors.length === 0) this.resolveTrick();
  }

  private startFinalSingle() {
    const r = this.room!;
    const n = r.players.length;
    r.trickNumber += 1;
    r.trickKind = 'final_single';
    r.trickPlays = {};
    r.leadPlayerIdx = r.dealerIdx;
    r.players.forEach((p, idx) => {
      const c = p.hand.splice(0, p.hand.length);
      r.trickPlays[idx] = { cards: c, combo: classifyCombo(c.slice(0, 1), n), status: 'facedown' };
    });
    r.leadCombo = r.trickPlays[r.dealerIdx]?.combo ?? null;
    this.pushFx('call', 'Hạ quân cuối!', r.dealerIdx);
    this.setPhase('opening', [], FINAL_SINGLE_OPEN_MS);
  }

  // ============================================================
  // SO QUÂN TỬ (HẠ QUÂN)
  // ============================================================
  private declareHaQuan(idx: number) {
    const r = this.room!;
    const n = r.players.length;
    const p = r.players[idx];
    if (!r.rules.soQuanTu || r.phase !== 'lead' || r.dealerIdx !== idx || !r.actors.includes(idx)) return;
    if (p.hand.length !== 2 || classifyCombo(p.hand, n, true)) return;

    const ccw = (pid: number, start: number) => (pid - start + n) % n;
    const entries: Array<{ playerIdx: number; card: Card }> = [];
    r.trickPlays = {};
    r.players.forEach((pl, pid) => {
      const cards = sortHand(pl.hand.splice(0, pl.hand.length));
      r.trickPlays[pid] = { cards, combo: { type: 'soquantu', count: cards.length, color: 'mixed', strength: 0, label: cards.map(c => c.short).join(' + ') }, status: 'revealed', winIds: [] };
      cards.forEach(card => entries.push({ playerIdx: pid, card }));
    });
    // Quân to nhất: bằng nhau → tính vòng ngược chiều từ nhà Cái hạ quân
    entries.sort((a, b) => b.card.strength - a.card.strength || ccw(a.playerIdx, idx) - ccw(b.playerIdx, idx));
    const top1 = entries[0];
    // Quân lớn nhì: bằng nhau → tính vòng từ chính nhà vừa ăn quân to nhất
    const rest = entries.filter(e => e !== top1)
      .sort((a, b) => b.card.strength - a.card.strength || ccw(a.playerIdx, top1.playerIdx) - ccw(b.playerIdx, top1.playerIdx));
    const top2 = rest[0];
    r.trickPlays[top1.playerIdx].winIds!.push(top1.card.id);
    if (top2) r.trickPlays[top2.playerIdx].winIds!.push(top2.card.id);

    r.trickKind = 'soquantu';
    r.leadPlayerIdx = idx;
    r.leadCombo = null;
    r.trickWinnerIdx = top1.playerIdx;
    r.dealerIdx = top1.playerIdx;
    const msg = top2 && top1.playerIdx === top2.playerIdx
      ? `So quân tử: ${r.players[top1.playerIdx].name} ăn cả 2 quân!`
      : `So quân tử: ${r.players[top1.playerIdx].name} ăn quân to nhất${top2 ? `, ${r.players[top2.playerIdx].name} ăn quân lớn nhì` : ''}.`;
    this.pushFx('haquan', msg, idx);
    this.pushSystemChat(msg);
    this.setPhase('trick_end', [], TRICK_VIEW_MS);
  }

  // ============================================================
  // TÍNH ĐIỂM
  // ============================================================
  private finishRound() {
    const r = this.room!;
    const n = r.players.length;
    const ket = r.ketResult;
    const payerIdx = ket ? (ket.isRedTotOverBlackTot ? ket.loserIdx : ket.denPlayerIdx) : null;
    const res = computeRoundScores({
      n,
      won: r.players.map(p => p.wonCardsList.length),
      names: r.players.map(p => p.name),
      mode: r.scoreMode,
      cfg: r.adminCfg,
      ket: ket ? {
        winnerIdx: ket.winnerIdx, combo: ket.combo, isOverridden: ket.isOverridden,
        payerIdx: payerIdx ?? null,
        payerKind: payerIdx === null || payerIdx === undefined ? null : (ket.isRedTotOverBlackTot ? 'de' : 'den')
      } : null,
      trang: r.trangResult ? { playerIdx: r.trangResult.playerIdx, color: r.trangResult.color } : null
    });
    r.players.forEach((p, i) => { p.roundScore = res.scores[i]; p.note = res.notes[i]; p.totalScore += p.roundScore; });
    const eventSummary = res.summary + (ket && ket.denReason ? ` — ${ket.denReason}` : '');

    const top = r.players.reduce((bi, p, i) => (p.roundScore > r.players[bi].roundScore ? i : bi), 0);
    r.lastRoundWinnerIdx = ket ? ket.winnerIdx : r.trangResult ? r.trangResult.playerIdx : top;
    r.roundEvent = eventSummary;
    r.roundHistory.push({
      round: r.roundNumber,
      note: eventSummary || 'Ván thường',
      scores: r.players.map(p => ({ name: p.name, roundScore: p.roundScore, totalScore: p.totalScore }))
    });
    if (r.roundHistory.length > 99) r.roundHistory.shift();
    this.pushSystemChat(`Ván ${r.roundNumber}: ${eventSummary || 'Hết bài thường'}`);
    r.matchOver = r.maxRounds > 0 && r.roundNumber >= r.maxRounds;
    if (r.matchOver) {
      const champ = r.players.slice().sort((a, b) => b.totalScore - a.totalScore)[0];
      this.pushSystemChat(`🏆 Chung cuộc ${r.maxRounds} ván: ${champ.name} vô địch (${champ.totalScore}đ)!`);
    }
    r.roundEndAt = Date.now();
    r.autoDealAt = r.matchOver ? 0 : r.roundEndAt + SUMMARY_VIEW_MS + AUTO_DEAL_MS;
    this.setPhase('roundEnd', [], r.matchOver ? 0 : SUMMARY_VIEW_MS + AUTO_DEAL_MS);
  }

  // ============================================================
  // TIỆN ÍCH
  // ============================================================
  private pushFx(kind: string, text: string, playerIdx: number) {
    const r = this.room!;
    r.fxSeq += 1;
    r.fx.push({ seq: r.fxSeq, kind, text, playerIdx, ts: Date.now() });
    if (r.fx.length > 12) r.fx.shift();
  }

  private pushSystemChat(text: string) {
    const r = this.room;
    if (!r) return;
    r.chat.push({ sender: 'Hệ thống', text, isSystem: true, ts: Date.now() });
    if (r.chat.length > 60) r.chat.shift();
  }

  private broadcastRaw(data: unknown) {
    const str = JSON.stringify(data);
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(str); } catch {}
    }
  }

  /** Gửi trạng thái riêng cho từng socket — bài trên tay chỉ gửi cho đúng chủ nhân (chống gian lận) */
  private broadcastState() {
    const r = this.room;
    if (!r) return;
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() as { token: string } | null;
      try { ws.send(JSON.stringify(this.buildView(meta?.token || ''))); } catch {}
    }
  }

  /** Gói trạng thái mà 1 người chơi được phép thấy (dùng cho socket & agent đánh hộ) */
  private buildView(myToken: string) {
      const r = this.room!;
      const n = r.players.length;
      const myIdx = r.players.findIndex(p => p.sessionToken === myToken);
      const me = myIdx !== -1 ? r.players[myIdx] : null;
      const isLeadTurn = r.phase === 'lead' && r.actors.includes(myIdx);
      const leadPlay = r.trickPlays[r.leadPlayerIdx];
      // Bài Cái úp chưa mở: chỉ cho biết số lá / loại bộ, không lộ quân (trừ chính Nhà Cái)
      const leadVisible = !leadPlay || leadPlay.status !== 'facedown' || r.leadPlayerIdx === myIdx;
      const payload = {
        type: 'state_sync',
        serverNow: Date.now(),
        youIndex: myIdx,
        isHost: myToken === r.hostToken,
        roomCode: r.roomCode,
        locked: Boolean(r.password),
        tableLocked: r.locked,
        password: myToken === r.hostToken ? r.password : undefined,
        viewer: myIdx !== -1 ? 'player' : r.waitingQueue.some(q => q.sessionToken === myToken) ? 'waiting' : r.pendingApprovals.some(q => q.sessionToken === myToken) ? 'pending' : 'spectator',
        waitingList: r.waitingQueue.map(q => q.name),
        pendingCount: r.pendingApprovals.length,
        roundEndAt: r.roundEndAt,
        summaryUntil: r.roundEndAt ? r.roundEndAt + SUMMARY_VIEW_MS : 0,
        autoDealAt: r.autoDealAt,
        roundNumber: r.roundNumber,
        maxRounds: r.maxRounds,
        matchOver: r.matchOver,
        scoreMode: r.scoreMode,
        rules: r.rules,
        adminCfg: r.adminCfg,
        phase: r.phase,
        dealerIdx: r.dealerIdx,
        leadPlayerIdx: r.leadPlayerIdx,
        leadCombo: r.leadCombo && !leadVisible ? { type: r.leadCombo.type, count: r.leadCombo.count } : r.leadCombo,
        trickNumber: r.trickNumber,
        trickKind: r.trickKind,
        trickWinnerIdx: r.trickWinnerIdx,
        firstTurnBanActive: r.firstTurnBanActive,
        trashCount: r.trashCount,
        actors: r.actors,
        deadline: r.hardDeadline,
        phaseStartedAt: r.phaseStartedAt,
        needAction: myIdx !== -1 && r.actors.includes(myIdx),
        can: {
          special: myIdx !== -1 && this.canDeclareSpecial(myIdx),
          trang: myIdx !== -1 && this.canDeclareTrang(myIdx),
          vay: isLeadTurn && r.rules.vay && r.dealerIdx === myIdx && !!me && !!findVay(me.hand, n),
          haQuan: isLeadTurn && r.rules.soQuanTu && !!me && me.hand.length === 2 && !classifyCombo(me.hand, n, true)
        },
        pendingSpecial: r.pendingSpecial,
        ketResult: r.phase === 'roundEnd' ? r.ketResult : null,
        trangResult: r.trangResult,
        roundEvent: r.roundEvent,
        roundHistory: r.roundHistory,
        bocCai: r.bocCai,
        fx: r.fx,
        chat: r.chat.slice(-30),
        seatVote: r.seatVote,
        pendingApprovals: myToken === r.hostToken ? r.pendingApprovals : [],
        waitingCount: r.waitingQueue.length,
        myHand: me ? me.hand : [],
        players: r.players.map(p => ({
          seatIndex: p.seatIndex,
          name: p.name,
          connected: p.connected,
          left: Boolean(p.left),
          handCount: p.hand.length,
          wonCards: p.wonCardsList.length,
          wonCardsList: p.wonCardsList,
          totalScore: p.totalScore,
          roundScore: p.roundScore,
          note: p.note
        })),
        trickPlays: Object.fromEntries(
          Object.entries(r.trickPlays)
            .filter(([, play]) => play.status !== 'chui')
            .map(([idxStr, play]) => {
              const idx = Number(idxStr);
              const canSee = play.status === 'revealed' || idx === myIdx;
              return [idxStr, {
                status: play.status,
                count: play.cards.length,
                cards: canSee ? play.cards : [],
                combo: canSee ? play.combo : null,
                isSpecial: Boolean(play.isSpecial),
                winIds: play.winIds || []
              }];
            })
        )
      };
      return payload;
  }
}
