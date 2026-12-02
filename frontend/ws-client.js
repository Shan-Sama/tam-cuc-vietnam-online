// Client WebSocket tới Cloudflare Workers Durable Objects
// - Ping mỗi 20s (server tự trả 'pong' không đánh thức DO) để đo độ trễ & giữ kết nối
// - Tự kết nối lại êm (backoff 1.2s → 6s), không bật popup chặn màn hình
// - Báo trạng thái sóng qua handlers.onStatus('good' | 'weak' | 'reconnecting', latencyMs)
window.TamCucOnlineClient = class TamCucOnlineClient {
  constructor(workerUrl, handlers = {}) {
    this.workerUrl = (workerUrl || '').replace(/\/+$/, '');
    this.handlers = handlers;
    this.ws = null;
    this.roomCode = null;
    this.playerName = '';
    this.password = '';
    this.sessionToken = this.loadOrCreateToken();
    this.manualClose = false;
    this.retryDelay = 1200;
    this.retryTimer = null;
    this.pingTimer = null;
    this.pingSentAt = 0;
    this.latency = 0;
    this.everOpened = false;
    this.failedAttempts = 0;
    this.outbox = [];
  }

  loadOrCreateToken() {
    try {
      let t = localStorage.getItem('tamcuc_session_token');
      if (!t) {
        t = (crypto.randomUUID ? crypto.randomUUID() : 'tok_' + Math.random().toString(36).slice(2));
        localStorage.setItem('tamcuc_session_token', t);
      }
      return t;
    } catch {
      return 'tok_' + Math.random().toString(36).slice(2);
    }
  }

  async createRoom(options) {
    const res = await fetch(`${this.workerUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
    if (!res.ok) throw new Error('Không tạo được phòng');
    const data = await res.json();
    if (data.hostToken) {
      this.sessionToken = data.hostToken;
      try { localStorage.setItem('tamcuc_session_token', data.hostToken); } catch {}
    }
    return data;
  }

  async roomInfo(roomCode) {
    try {
      const res = await fetch(`${this.workerUrl}/api/rooms/${encodeURIComponent(roomCode.toUpperCase())}`);
      return res.ok ? await res.json() : null;
    } catch { return null; }
  }

  status(kind) {
    this.handlers.onStatus?.(kind, this.latency);
  }

  connect(roomCode, playerName, password = '') {
    this.roomCode = roomCode.toUpperCase();
    this.playerName = playerName;
    this.password = password;
    this.manualClose = false;
    this.openSocket();
  }

  openSocket() {
    clearTimeout(this.retryTimer);
    if (this.ws) {
      try { this.ws.onclose = null; this.ws.close(); } catch {}
      this.ws = null;
    }
    const wsBase = this.workerUrl.replace(/^http/, 'ws');
    const qs = new URLSearchParams({ token: this.sessionToken, name: this.playerName, pass: this.password });
    let ws;
    try {
      ws = new WebSocket(`${wsBase}/api/rooms/${this.roomCode}/ws?${qs.toString()}`);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    if (this.everOpened) this.status('reconnecting');

    ws.onopen = () => {
      const first = !this.everOpened;
      this.everOpened = true;
      this.failedAttempts = 0;
      this.retryDelay = 1200;
      this.status('good');
      this.startPing();
      const queued = this.outbox.splice(0);
      queued.forEach(s => { try { ws.send(s); } catch {} });
      this.handlers.onOpen?.(this.roomCode, first);
    };
    ws.onmessage = (ev) => {
      if (ev.data === 'pong') {
        clearTimeout(this.pongWatch);
        this.latency = Date.now() - this.pingSentAt;
        this.status(this.latency > 700 ? 'weak' : 'good');
        return;
      }
      try { this.handlers.onMessage?.(JSON.parse(ev.data)); } catch {}
    };
    ws.onclose = (ev) => {
      this.stopPing();
      if (this.manualClose) return;
      if (ev && [4000, 4001, 4003, 4004].includes(ev.code)) {
        // 4000: phiên đã mở ở tab khác • 4001: đã rời bàn
        this.status('reconnecting');
        this.handlers.onKicked?.(ev.code);
        return;
      }
      if (!this.everOpened) this.failedAttempts += 1;
      this.handlers.onClose?.(this.failedAttempts);
      this.scheduleReconnect();
    };
    ws.onerror = () => { /* onclose sẽ xử lý reconnect */ };
  }

  scheduleReconnect() {
    if (this.manualClose) return;
    this.status('reconnecting');
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.openSocket(), this.retryDelay);
    this.retryDelay = Math.min(6000, Math.round(this.retryDelay * 1.6));
  }

  startPing() {
    this.stopPing();
    const ping = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.pingSentAt = Date.now();
        try { this.ws.send('ping'); } catch {}
        // Không nhận pong trong 8s → coi như sóng yếu
        clearTimeout(this.pongWatch);
        this.pongWatch = setTimeout(() => this.status('weak'), 8000);
      }
    };
    ping();
    this.pingTimer = setInterval(ping, 20000);
  }

  stopPing() {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongWatch);
    this.pingTimer = null;
  }

  send(type, payload = {}) {
    const s = JSON.stringify({ type, payload });
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(s);
    } else if (this.outbox.length < 10) {
      this.outbox.push(s); // Gửi lại ngay khi nối lại được
    }
  }

  disconnect(leave = false) {
    if (leave) { try { this.send('leave_room'); } catch {} }
    this.manualClose = true;
    clearTimeout(this.retryTimer);
    this.stopPing();
    if (this.ws) { try { this.ws.close(); } catch {} this.ws = null; }
  }
};
