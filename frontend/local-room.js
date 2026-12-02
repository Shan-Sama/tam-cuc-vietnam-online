// ============================================================
// BÀN CHƠI VỚI BOT CHẠY NGAY TRÊN TRÌNH DUYỆT
// - Dùng ĐÚNG engine của server (engine.js đóng gói từ backend/src) → luật, thời gian, tính điểm y hệt Online.
// - Mỗi Bot là 1 "người chơi" riêng có socket giả: chỉ nhận gói state_sync của chính nó
//   (bài trên tay mình + bài đã ngửa / đã ăn), rồi agent (bot-agent.js) quyết định như người thật.
// - Giao diện kết nối giống TamCucOnlineClient nên màn chơi dùng chung code với chế độ Online.
// ============================================================
(function () {
  'use strict';
  if (typeof Response !== 'undefined' && typeof Response.json !== 'function') {
    Response.json = function (data, init) {
      init = init || {};
      return new Response(JSON.stringify(data), { status: init.status || 200, headers: { 'Content-Type': 'application/json' } });
    };
  }

  function makeCtx() {
    var store = new Map();
    var sockets = [];
    var ctx = {
      alarmAt: 0, alarmTimer: null, room: null, sockets: sockets,
      storage: {
        get: function (k) { return Promise.resolve(store.has(k) ? JSON.parse(store.get(k)) : undefined); },
        put: function (k, v) { store.set(k, JSON.stringify(v)); return Promise.resolve(); },
        setAlarm: function (t) { ctx.armAlarm(t); return Promise.resolve(); },
        deleteAlarm: function () { ctx.armAlarm(0); return Promise.resolve(); }
      },
      armAlarm: function (t) {
        ctx.alarmAt = t;
        if (ctx.alarmTimer) { clearTimeout(ctx.alarmTimer); ctx.alarmTimer = null; }
        if (!t) return;
        ctx.alarmTimer = setTimeout(function () {
          ctx.alarmTimer = null;
          if (!ctx.room || ctx.alarmAt !== t) return;
          ctx.alarmAt = 0;
          Promise.resolve(ctx.room.alarm()).catch(function (e) { console.error('[local-room] alarm', e); });
        }, Math.max(0, t - Date.now()));
      },
      blockConcurrencyWhile: function (fn) { return fn(); },
      acceptWebSocket: function (ws, tags) { ws.tags = tags; sockets.push(ws); },
      getWebSockets: function (tag) { return sockets.filter(function (s) { return s.readyState === 1 && (!tag || (s.tags || []).indexOf(tag) !== -1); }); },
      setWebSocketAutoResponse: function () {}
    };
    return ctx;
  }

  function makeSocket(onText) {
    var ws = {
      readyState: 1, att: null,
      serializeAttachment: function (v) { ws.att = v; },
      deserializeAttachment: function () { return ws.att; },
      send: function (s) { if (ws.readyState === 1) setTimeout(function () { onText(s); }, 0); },
      close: function () { ws.readyState = 3; }
    };
    return ws;
  }

  var BOT_DELAY = { lead: [1100, 2300], follow: [800, 2000], reveal_choice: [600, 1500], special_discard: [900, 1900], vay_counter: [900, 1900] };

  window.TamCucLocalRoom = class TamCucLocalRoom {
    /** options: { bots: string[] (tên), init: {...cài đặt bàn} } */
    constructor(options, handlers) {
      this.options = options || {};
      this.handlers = handlers || {};
      this.sessionToken = 'local-human';
      this.ws = null;
      this.ctx = null;
      this.room = null;
      this.bots = [];
      this.closed = false;
    }

    async connect(roomCode, name) {
      var self = this;
      if (!window.TamCucEngine || !window.TamCucAgent) throw new Error('Thiếu engine.js / bot-agent.js');
      this.ctx = makeCtx();
      this.room = new window.TamCucEngine.TamCucRoom(this.ctx, {});
      this.ctx.room = this.room;
      var body = Object.assign({}, this.options.init || {}, { roomCode: roomCode, hostToken: this.sessionToken, maxPlayers: (this.options.bots || []).length + 1 });
      await this.room.fetch(new Request('https://local/init', { method: 'POST', body: JSON.stringify(body) }));

      // Người chơi (chủ bàn)
      this.ws = makeSocket(function (s) { self.deliver(s); });
      this.ctx.acceptWebSocket(this.ws, [this.sessionToken]);
      this.ws.serializeAttachment({ token: this.sessionToken, name: name });
      await this.room.handleJoin(this.sessionToken, name);
      if (this.handlers.onStatus) this.handlers.onStatus('good', 0);
      if (this.handlers.onOpen) this.handlers.onOpen();

      // Các Bot: mỗi Bot 1 socket + 1 agent riêng
      (this.options.bots || []).forEach(function (botName, i) {
        var token = 'local-bot-' + (i + 1);
        var bot = { token: token, name: botName, agent: window.TamCucAgent.create(), last: null, timer: null, timerKey: '' };
        bot.ws = makeSocket(function (s) { self.onBotText(bot, s); });
        self.ctx.acceptWebSocket(bot.ws, [token]);
        bot.ws.serializeAttachment({ token: token, name: botName });
        self.bots.push(bot);
      });
      for (var b of this.bots) await this.room.handleJoin(b.token, b.name);
      // Đủ người → tự chia ván đầu
      setTimeout(function () { if (!self.closed) self.send('host_deal'); }, 400);
    }

    deliver(text) {
      if (this.closed || text === 'pong') return;
      var msg; try { msg = JSON.parse(text); } catch (_) { return; }
      if (this.handlers.onMessage) this.handlers.onMessage(msg);
    }

    onBotText(bot, text) {
      if (this.closed || text === 'pong') return;
      var msg; try { msg = JSON.parse(text); } catch (_) { return; }
      if (msg.type !== 'state_sync') return;
      bot.last = msg;
      var wants = msg.needAction || (msg.can && (msg.can.special || msg.can.trang));
      var key = [msg.roundNumber, msg.trickNumber, msg.phase, (msg.actors || []).join('.'), wants ? 1 : 0].join('|');
      if (!wants) { if (bot.timer) { clearTimeout(bot.timer); bot.timer = null; bot.timerKey = ''; } return; }
      if (bot.timer && bot.timerKey === key) return;
      if (bot.timer) clearTimeout(bot.timer);
      var range = BOT_DELAY[msg.phase] || [900, 1800];
      var delay = range[0] + Math.random() * (range[1] - range[0]);
      var self = this;
      bot.timerKey = key;
      bot.timer = setTimeout(function () {
        bot.timer = null; bot.timerKey = '';
        if (self.closed || !bot.last) return;
        var act = null;
        try { act = bot.agent.decide(bot.last); } catch (e) { console.error('[bot]', e); }
        if (act) self.sendAs(bot.ws, act.type, act.payload || {});
      }, delay);
    }

    sendAs(ws, type, payload) {
      if (this.closed || !this.room) return;
      Promise.resolve(this.room.webSocketMessage(ws, JSON.stringify({ type: type, payload: payload || {} }))).catch(function (e) { console.error('[local-room]', e); });
    }

    send(type, payload) { this.sendAs(this.ws, type, payload); return true; }

    disconnect() {
      this.closed = true;
      if (this.ctx) this.ctx.armAlarm(0);
      this.bots.forEach(function (b) { if (b.timer) clearTimeout(b.timer); });
      if (this.ctx) this.ctx.sockets.forEach(function (s) { s.readyState = 3; });
    }
  };
})();
