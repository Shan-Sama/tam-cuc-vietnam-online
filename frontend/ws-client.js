// Client WebSocket kết nối tới Cloudflare Workers Durable Objects (hỗ trợ tự kết nối lại)
window.TamCucOnlineClient = class TamCucOnlineClient {
  constructor(workerUrl, handlers = {}) {
    this.workerUrl = (workerUrl || '').replace(/\/+$/, '');
    this.handlers = handlers;
    this.ws = null;
    this.roomCode = null;
    this.sessionToken = this.loadOrCreateToken();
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

  connect(roomCode, playerName, password = '') {
    this.roomCode = roomCode.toUpperCase();
    const wsBase = this.workerUrl.replace(/^http/, 'ws');
    const qs = new URLSearchParams({
      token: this.sessionToken,
      name: playerName,
      pass: password
    });
    this.ws = new WebSocket(`${wsBase}/api/rooms/${this.roomCode}/ws?${qs.toString()}`);
    this.ws.onopen = () => this.handlers.onOpen?.(this.roomCode);
    this.ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        this.handlers.onMessage?.(msg);
      } catch {}
    };
    this.ws.onclose = () => this.handlers.onClose?.();
    this.ws.onerror = (err) => this.handlers.onError?.(err);
  }

  send(type, payload = {}) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload }));
    }
  }

  disconnect() {
    if (this.ws) { this.ws.close(); this.ws = null; }
  }
};
