/* Tam Cúc engine (tự sinh từ backend/src bằng tools/build-engine.mjs — không sửa tay) */
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // tools/cf-shim.js
  var DurableObject = class {
    constructor(ctx, env) {
      this.ctx = ctx;
      this.env = env;
    }
  };
  if (typeof globalThis.WebSocketRequestResponsePair === "undefined") {
    globalThis.WebSocketRequestResponsePair = class {
      constructor(a, b) {
        this.request = a;
        this.response = b;
      }
    };
  }

  // backend/src/rules.ts
  var DEFAULT_RULES = {
    bocCai: true,
    firstTurnBan: true,
    trinhLangCounts1: true,
    tuTuTrinh: true,
    vay: true,
    epKet: true,
    soQuanTu: true,
    den: true,
    anTrang: true
  };
  var KET_KEYS = ["totDen", "doiKhac", "boBa", "tuDen", "tuDo", "nguDen", "nguDo", "trangDen", "trangDo", "lon"];
  var DEFAULT_ADMIN_CFG = {
    version: 3,
    trad: {
      totDen: [12, 8, 8],
      doiKhac: [10, 5, 4],
      boBa: [12, 6, 6],
      tuDen: [16, 10, 10],
      tuDo: [12, 8, 8],
      nguDen: [16, 10, 10],
      nguDo: [12, 8, 8],
      trangDen: [16, 8, 8],
      trangDo: [12, 6, 6],
      lon: [12, 9, 8]
    },
    mod: { totDen: 4, doiKhac: 2, boBa: 3, tuDen: 5, tuDo: 4, nguDen: 5, nguDo: 4, trangDen: 4, trangDo: 3, lon: 4 }
  };
  var clampPts = (v, def) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(0, Math.min(99, n)) : def;
  };
  function normalizeAdminCfg(input) {
    var _a;
    const src = input && typeof input === "object" && input.version === 3 ? input : null;
    const out = JSON.parse(JSON.stringify(DEFAULT_ADMIN_CFG));
    if (!src) return out;
    for (const k of KET_KEYS) {
      const t = (_a = src.trad) == null ? void 0 : _a[k];
      if (Array.isArray(t)) out.trad[k] = [0, 1, 2].map((i) => clampPts(t[i], out.trad[k][i]));
      if (src.mod && k in src.mod) out.mod[k] = clampPts(src.mod[k], out.mod[k]);
    }
    return out;
  }
  var BINH = { 2: 8, 3: 3, 4: 2 };
  var THREE_PLAYER_SI_NAMES = { red: "S\u1EF9 \xF4ng", black: "S\u1EF9 b\xE0" };
  function ketName(label) {
    return /^kết\b/i.test(label) ? label : "K\u1EBFt " + label;
  }
  var RANKS = [
    { rank: 7, key: "tuong", han: "\u5C07", redName: "T\u01B0\u1EDBng \xF4ng", blackName: "T\u01B0\u1EDBng b\xE0", short: "T\u01B0\u1EDBng", count: 1 },
    { rank: 6, key: "si", han: "\u58EB", redName: "S\u1EF9 \u0111i\u1EC1u", blackName: "S\u1EF9 th\xE2m", short: "S\u1EF9", count: 2 },
    { rank: 5, key: "tuongv", han: "\u8C61", redName: "T\u01B0\u1EE3ng h\u1ED3ng", blackName: "T\u01B0\u1EE3ng th\xE2m", short: "T\u01B0\u1EE3ng", count: 2 },
    { rank: 4, key: "xe", han: "\u8ECA", redName: "Xe h\u1ED3ng", blackName: "Xe \u0111en", short: "Xe", count: 2 },
    { rank: 3, key: "phao", han: "\u7832", redName: "Ph\xE1o h\u1ED3ng", blackName: "Ph\xE1o \u0111en", short: "Ph\xE1o", count: 2 },
    { rank: 2, key: "ma", han: "\u99AC", redName: "M\xE3 h\u1ED3ng", blackName: "M\xE3 \u0111en", short: "M\xE3", count: 2 },
    { rank: 1, key: "tot", han: "\u5352", redName: "T\u1ED1t \u0111\u1ECF", blackName: "T\u1ED1t \u0111en", short: "T\u1ED1t", count: 5 }
  ];
  var THREE_PLAYER_REMOVED = [
    { rank: 7, color: "red" },
    { rank: 7, color: "black" },
    { rank: 6, color: "red" },
    { rank: 6, color: "black" },
    { rank: 1, color: "black" }
  ];
  function buildDeck(playerCount) {
    const deck = [];
    let uid = 1;
    for (const r of RANKS) {
      for (const color of ["red", "black"]) {
        for (let i = 0; i < r.count; i++) {
          deck.push({
            id: "c_" + uid++,
            rank: r.rank,
            key: r.key,
            han: r.han,
            color,
            short: r.short,
            name: playerCount === 3 && r.key === "si" ? THREE_PLAYER_SI_NAMES[color] : color === "red" ? r.redName : r.blackName,
            strength: r.rank * 2 + (color === "red" ? 1 : 0)
          });
        }
      }
    }
    if (playerCount === 3) {
      for (const spec of THREE_PLAYER_REMOVED) {
        const idx = deck.findIndex((c) => c.rank === spec.rank && c.color === spec.color);
        if (idx !== -1) deck.splice(idx, 1);
      }
    }
    return deck;
  }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function sortHand(cards) {
    return cards.slice().sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id));
  }
  function isKetLonPair(cards, playerCount) {
    if (cards.length !== 2) return false;
    const targetRank = playerCount === 3 ? 6 : 7;
    return cards[0].rank === targetRank && cards[1].rank === targetRank && cards[0].color !== cards[1].color;
  }
  function classifyCombo(cards, playerCount = 4, allowKetLon = false) {
    const n = cards.length;
    if (n === 0) return null;
    const c0 = cards[0];
    const sameColor = cards.every((c) => c.color === c0.color);
    const colorName = c0.color === "red" ? "\u0110\u1ECF" : "\u0110en";
    if (n === 1) {
      return { type: "single", count: 1, color: c0.color, rank: c0.rank, strength: c0.strength, label: c0.name };
    }
    if (n === 2) {
      if (allowKetLon && isKetLonPair(cards, playerCount)) {
        return { type: "ketlon", count: 2, color: "mixed", rank: c0.rank, strength: 99, label: "K\u1EBFt L\u1EE3n" };
      }
      if (sameColor && cards[1].rank === c0.rank) {
        return { type: "pair", count: 2, color: c0.color, rank: c0.rank, strength: c0.strength, label: "\u0110\xF4i " + c0.name };
      }
      return null;
    }
    if (n === 3 && sameColor) {
      const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
      if (ranks[0] === 7 && ranks[1] === 6 && ranks[2] === 5) {
        return { type: "triple", subType: "tst", count: 3, color: c0.color, strength: c0.color === "red" ? 4 : 3, label: c0.color === "red" ? "B\u1ED9 ba \xD4ng" : "B\u1ED9 ba B\xE0" };
      }
      if (ranks[0] === 4 && ranks[1] === 3 && ranks[2] === 2) {
        return { type: "triple", subType: "xpm", count: 3, color: c0.color, strength: c0.color === "red" ? 2 : 1, label: c0.color === "red" ? "B\u1ED9 ba \u0111\u1ECF" : "B\u1ED9 ba \u0111en" };
      }
      return null;
    }
    if (n === 4 && sameColor && cards.every((c) => c.rank === 1)) {
      return { type: "quad", count: 4, color: c0.color, strength: c0.color === "red" ? 2 : 1, label: "T\u1EE9 t\u1EED " + colorName };
    }
    if (n === 5 && sameColor && cards.every((c) => c.rank === 1)) {
      return { type: "quint", count: 5, color: c0.color, strength: c0.color === "red" ? 2 : 1, label: "Ng\u0169 t\u1EED " + colorName };
    }
    return null;
  }
  function isEligibleKetCombo(combo) {
    var _a;
    if (!combo) return false;
    if (combo.type === "ketlon") return true;
    if (combo.type === "pair") return ((_a = combo.rank) != null ? _a : 0) <= 4;
    if (combo.type === "triple") return combo.subType === "xpm";
    if (combo.type === "quad" || combo.type === "quint") return true;
    return false;
  }
  function maxAllowedRankOnFirstTurn(playerCount) {
    return playerCount === 3 ? 4 : 5;
  }
  function violatesFirstTurnBan(cards, playerCount, banActive) {
    if (!banActive) return false;
    const maxRank = maxAllowedRankOnFirstTurn(playerCount);
    return cards.some((c) => c.rank > maxRank);
  }
  function findSpecial(hand, playerCount, tuTuTrinh) {
    const red = hand.filter((c) => c.rank === 1 && c.color === "red");
    const black = hand.filter((c) => c.rank === 1 && c.color === "black");
    if (red.length === 5) return { kind: "quint", color: "red", cards: red, label: "Ng\u0169 t\u1EED \u0110\u1ECF", stealsDealer: true };
    if (black.length === 5) return { kind: "quint", color: "black", cards: black, label: "Ng\u0169 t\u1EED \u0110en", stealsDealer: true };
    if (playerCount === 3 && black.length === 4) return { kind: "quad", color: "black", cards: black, label: "T\u1EE9 t\u1EED \u0110en", stealsDealer: true };
    if (tuTuTrinh) {
      if (red.length === 4) return { kind: "quad", color: "red", cards: red, label: "T\u1EE9 t\u1EED \u0110\u1ECF", stealsDealer: false };
      if (black.length === 4) return { kind: "quad", color: "black", cards: black, label: "T\u1EE9 t\u1EED \u0110en", stealsDealer: false };
    }
    return null;
  }
  function validateSpecialSelection(cards, playerCount, tuTuTrinh) {
    const combo = classifyCombo(cards, playerCount, false);
    if (!combo || combo.type !== "quad" && combo.type !== "quint") return null;
    if (combo.type === "quint") return { combo, steals: true };
    if (playerCount === 3 && combo.color === "black") return { combo, steals: true };
    if (!tuTuTrinh) return null;
    return { combo, steals: false };
  }
  function hasAnySpecial(hand, playerCount, tuTuTrinh) {
    for (const color of ["red", "black"]) {
      const tots = hand.filter((c) => c.rank === 1 && c.color === color).length;
      if (tots >= 5) return true;
      if (tots >= 4 && (tuTuTrinh || playerCount === 3 && color === "black")) return true;
    }
    return false;
  }
  function comboStealsDealer(combo, playerCount) {
    if (!combo) return false;
    if (combo.type === "quint") return true;
    return playerCount === 3 && combo.type === "quad" && combo.color === "black";
  }
  function findVay(hand, playerCount) {
    if (hand.length === 3) {
      for (let i = 0; i < 3; i++) {
        for (let j = i + 1; j < 3; j++) {
          const pair = [hand[i], hand[j]];
          const combo = classifyCombo(pair, playerCount, false);
          if (combo && combo.type === "pair") return { cards: pair, combo, single: hand.find((_, k) => k !== i && k !== j) };
        }
      }
    }
    if (hand.length === 4) {
      for (let skip = 0; skip < 4; skip++) {
        const tri = hand.filter((_, k) => k !== skip);
        const combo = classifyCombo(tri, playerCount, false);
        if (combo && combo.type === "triple") return { cards: tri, combo, single: hand[skip] };
      }
    }
    return null;
  }
  function monoColorOf(cards) {
    if (!cards || cards.length === 0) return null;
    const c0 = cards[0].color;
    return cards.every((c) => c.color === c0) ? c0 : null;
  }
  function getAllCombosOfSize(hand, size, playerCount) {
    const results = [];
    if (size === 1) return hand.map((c) => ({ cards: [c], combo: classifyCombo([c], playerCount) }));
    if (size === 2) {
      const seen = /* @__PURE__ */ new Set();
      for (let i = 0; i < hand.length; i++) {
        for (let j = i + 1; j < hand.length; j++) {
          const pair = [hand[i], hand[j]];
          const combo = classifyCombo(pair, playerCount, false);
          if (combo) {
            const k = combo.rank + "_" + combo.color;
            if (!seen.has(k)) {
              seen.add(k);
              results.push({ cards: pair, combo });
            }
          }
        }
      }
      return results;
    }
    if (size === 3) {
      for (const color of ["red", "black"]) {
        for (const tr of [[7, 6, 5], [4, 3, 2]]) {
          const picked = tr.map((r) => hand.find((c) => c.color === color && c.rank === r)).filter(Boolean);
          if (picked.length === 3) results.push({ cards: picked, combo: classifyCombo(picked, playerCount) });
        }
      }
      return results;
    }
    if (size === 4 || size === 5) {
      for (const color of ["red", "black"]) {
        const tots = hand.filter((c) => c.rank === 1 && c.color === color);
        if (tots.length >= size) results.push({ cards: tots.slice(0, size), combo: classifyCombo(tots.slice(0, size), playerCount) });
      }
    }
    return results;
  }
  function pickWeakestCards(hand, count) {
    return hand.slice().sort((a, b) => a.strength - b.strength).slice(0, count);
  }
  function ketKeyOf(combo) {
    if (combo.type === "ketlon") return "lon";
    if (combo.type === "pair") return combo.rank === 1 && combo.color === "black" ? "totDen" : "doiKhac";
    if (combo.type === "triple") return "boBa";
    if (combo.type === "quad") return combo.color === "black" ? "tuDen" : "tuDo";
    if (combo.type === "quint") return combo.color === "black" ? "nguDen" : "nguDo";
    return null;
  }
  var pIdx = (n) => Math.max(0, Math.min(2, n - 2));
  function getTraditionalKetPoints(combo, playerCount, c) {
    const k = ketKeyOf(combo);
    return k ? c.trad[k][pIdx(playerCount)] : 0;
  }
  function getModernKetBonus(combo, playerCount, c) {
    const k = ketKeyOf(combo);
    return k ? c.mod[k] : 0;
  }
  function computeRoundScores(inp) {
    var _a;
    const { n, won, names, mode, cfg, ket, trang } = inp;
    const x = (_a = BINH[n]) != null ? _a : 2;
    const scores = won.map((c) => c - x);
    const notes = won.map((c) => `\u0102n ${c} \u2022 B\xECnh ${x}`);
    let summary = "";
    if (trang) {
      const w2 = trang.playerIdx;
      const key = trang.color === "black" ? "trangDen" : "trangDo";
      const colorName = trang.color === "black" ? "To\xE0n \u0110en" : "To\xE0n \u0110\u1ECF";
      if (mode === "traditional") {
        const k = cfg.trad[key][pIdx(n)];
        for (let i = 0; i < n; i++) {
          scores[i] = i === w2 ? (n - 1) * k : -k;
          notes[i] = i === w2 ? `\u0102n tr\u1EAFng ${colorName} (+${(n - 1) * k})` : `Tr\u1EA3 \u0103n tr\u1EAFng (-${k})`;
        }
        summary = `${names[w2]} \u0102N TR\u1EAENG ${colorName.toUpperCase()} (${k}\u0111/nh\xE0)`;
      } else {
        const b = cfg.mod[key];
        for (let i = 0; i < n; i++) {
          scores[i] = i === w2 ? (n - 1) * (x + b) : -(x + b);
          notes[i] = i === w2 ? `\u0102n tr\u1EAFng: B\xECnh +${(n - 1) * x}, th\u01B0\u1EDFng +${(n - 1) * b}` : `Tr\u1EA3 \u0103n tr\u1EAFng (-${x + b})`;
        }
        summary = `${names[w2]} \u0102N TR\u1EAENG ${colorName.toUpperCase()} (+${b}\u0111/nh\xE0)`;
      }
      return { scores, notes, summary };
    }
    if (!ket) return { scores, notes, summary: "" };
    const w = ket.winnerIdx;
    const label = ket.combo.label;
    if (mode === "traditional") {
      const k = getTraditionalKetPoints(ket.combo, n, cfg);
      if (ket.payerIdx === null) {
        let gain = 0;
        for (let i = 0; i < n; i++) {
          if (i === w) continue;
          const pay = k - won[i];
          scores[i] = -pay;
          notes[i] = pay >= 0 ? `Thua K\u1EBFt: ${k} \u2212 ${won[i]} = \u2212${pay}` : `\u0102n d\u01B0 K\u1EBFt (+${-pay})`;
          gain += pay;
        }
        scores[w] = gain;
        notes[w] = `Th\u1EAFng ${label} (k=${k}, +${gain})`;
        summary = `${names[w]} ${ket.isOverridden ? "\u0110\xE8 " + label : ketName(label)} (${k}\u0111)`;
      } else {
        const P = ket.payerIdx;
        const bonus = Math.max(0, (n - 1) * (k - x));
        scores[w] += bonus;
        scores[P] -= bonus;
        notes[w] = `Th\u1EAFng ${label}: B\xECnh ${won[w] - x >= 0 ? "+" : ""}${won[w] - x}, K\u1EBFt +${bonus}`;
        notes[P] = `${ket.payerKind === "de" ? "B\u1ECB \u0111\xE8, \u0111\u1EC1n" : "B\u1ECB \u0110\u1EC0N, tr\u1EA3"} K\u1EBFt c\u1EA3 b\xE0n \u2212${bonus} \u2022 B\xECnh ${won[P] - x >= 0 ? "+" : ""}${won[P] - x}`;
        for (let i = 0; i < n; i++) if (i !== w && i !== P) notes[i] = `\u0110\u01B0\u1EE3c \u0111\u1EC1n K\u1EBFt \u2022 B\xECnh ${won[i] - x >= 0 ? "+" : ""}${won[i] - x}`;
        summary = ket.payerKind === "de" ? `${names[w]} \u0110\xE8 ${label} \u2014 ${names[P]} \u0111\u1EC1n c\u1EA3 b\xE0n (${bonus}\u0111)` : `${names[w]} ${ketName(label)} \u2014 ${names[P]} b\u1ECB \u0110\u1EC0N (${bonus}\u0111)`;
      }
    } else {
      const b = getModernKetBonus(ket.combo, n, cfg);
      const total = b * (n - 1);
      scores[w] += total;
      notes[w] += ` \u2022 K\u1EBFt +${total}`;
      if (ket.payerIdx === null) {
        for (let i = 0; i < n; i++) if (i !== w) {
          scores[i] -= b;
          notes[i] += ` \u2022 K\u1EBFt \u2212${b}`;
        }
        summary = `${names[w]} ${ket.isOverridden ? "\u0110\xE8 " + label : ketName(label)} (+${b}\u0111/nh\xE0)`;
      } else {
        const P = ket.payerIdx;
        scores[P] -= total;
        notes[P] += ` \u2022 ${ket.payerKind === "de" ? "B\u1ECB \u0111\xE8" : "B\u1ECB \u0110\u1EC0N"} \u2212${total}`;
        summary = `${names[w]} ${ket.payerKind === "de" ? "\u0110\xE8 " + label : ketName(label)} \u2014 ${names[P]} ${ket.payerKind === "de" ? "\u0111\u1EC1n" : "b\u1ECB \u0110\u1EC0N"} ${total}\u0111`;
      }
    }
    return { scores, notes, summary };
  }
  function isDenBlocker(combo, isKetLon) {
    if (isKetLon) return true;
    if (combo.color !== "red") return false;
    if (combo.type === "single" && combo.rank === 5) return false;
    return true;
  }
  function isEarlyHighRed(combo) {
    var _a, _b;
    if (combo.color !== "red") return false;
    if (combo.type === "single") return ((_a = combo.rank) != null ? _a : 0) >= 6;
    if (combo.type === "pair") return ((_b = combo.rank) != null ? _b : 0) >= 5;
    return false;
  }
  function findDenPayer(n, ketWinner, isKetLon, log) {
    const streak = [];
    for (let i = log.length - 1; i >= 0; i--) {
      if (log[i].winnerIdx === ketWinner) streak.push(i);
      else break;
    }
    if (!streak.length) return null;
    const ccwDist = (pid, start) => {
      const d = (pid - start + n) % n;
      return d === 0 ? n : d;
    };
    for (const ti of streak) {
      const t = log[ti];
      const cands = [];
      for (let pid = 0; pid < n; pid++) {
        if (pid === ketWinner) continue;
        const snap = t.hands[pid] || [];
        const blockers = getAllCombosOfSize(snap, t.winCombo.count, n).filter((c) => c.combo.type === t.winCombo.type && c.combo.strength > t.winCombo.strength && isDenBlocker(c.combo, isKetLon) && !violatesFirstTurnBan(c.cards, n, t.banActive)).sort((a, b) => b.combo.strength - a.combo.strength);
        if (blockers.length) cands.push({ pid, strength: blockers[0].combo.strength, label: blockers[0].combo.label });
      }
      if (cands.length) {
        cands.sort((a, b) => b.strength - a.strength || ccwDist(a.pid, t.leadIdx) - ccwDist(b.pid, t.leadIdx));
        return { payerIdx: cands[0].pid, reason: `c\u1EA7m ${cands[0].label} kh\xF4ng b\u1EAFt ${t.winCombo.label} (l\u01B0\u1EE3t ${t.trick})` };
      }
    }
    for (const ti of streak) {
      const t = log[ti];
      const early = log.slice(0, ti).filter((e) => e.winnerIdx !== ketWinner && e.winCombo.type === t.winCombo.type && e.winCombo.strength > t.winCombo.strength && (isKetLon || isEarlyHighRed(e.winCombo))).sort((a, b) => b.winCombo.strength - a.winCombo.strength || ccwDist(a.winnerIdx, t.leadIdx) - ccwDist(b.winnerIdx, t.leadIdx));
      if (early.length) {
        return { payerIdx: early[0].winnerIdx, reason: `x\u1EA3 ${early[0].winCombo.label} s\u1EDBm (l\u01B0\u1EE3t ${early[0].trick}) \u0111\u1EC3 ${t.winCombo.label} gi\xE0nh C\xE1i` };
      }
    }
    return null;
  }

  // backend/src/room.ts
  var OPEN_DELAY_MS = 2e3;
  var TRICK_VIEW_MS = 3e3;
  var FINAL_SINGLE_OPEN_MS = 1500;
  var LEAD_TIMEOUT_MS = 3e4;
  var ACT_TIMEOUT_MS = 2e4;
  var REVEAL_TIMEOUT_MS = 15e3;
  var LEFT_ACT_MS = 4e3;
  var SUMMARY_VIEW_MS = 1e4;
  var AUTO_DEAL_MS = 6e4;
  var CHUI_LINES = ["Chui!", "Tr\u1EA9m!", "\u0110i!", "Cho \u0103n!", "B\u1ECF!"];
  var BEAT_LINES = ["{x} \u0111\xE2y!", "{x} \u0103n r\u1ED3i!", "\u0110\xE8 {x}!", "{x} nh\xE9!"];
  var pickLine = (arr, label = "") => arr[Math.floor(Math.random() * arr.length)].replace("{x}", label);
  var TamCucRoom = class extends DurableObject {
    constructor(ctx, env) {
      super(ctx, env);
      __publicField(this, "room", null);
      try {
        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
      } catch {
      }
      this.ctx.blockConcurrencyWhile(async () => {
        const saved = await this.ctx.storage.get("room");
        if (saved) this.room = this.migrate(saved);
      });
    }
    /** Bù trường mới cho phòng tạo từ phiên bản cũ */
    migrate(r) {
      var _a;
      r.rules = { ...DEFAULT_RULES, ...r.rules || {} };
      r.adminCfg = normalizeAdminCfg(r.adminCfg);
      r.locked = Boolean(r.locked);
      r.banned = r.banned || [];
      r.needApproval = r.needApproval || [];
      r.departedScores = r.departedScores || {};
      r.trickLog = r.trickLog || [];
      r.roundEndAt = r.roundEndAt || 0;
      r.autoDealAt = r.autoDealAt || 0;
      r.players = (r.players || []).map((p) => {
        var _a2;
        return { ...p, wonCardsList: p.wonCardsList || [], roundsPlayed: (_a2 = p.roundsPlayed) != null ? _a2 : r.roundNumber > 0 ? 1 : 0 };
      });
      r.actors = r.actors || [];
      r.fx = r.fx || [];
      r.fxSeq = r.fxSeq || 0;
      r.roundHistory = r.roundHistory || [];
      r.specialDeclared = r.specialDeclared || [];
      r.dealtHands = r.dealtHands || {};
      r.trickStartHands = r.trickStartHands || {};
      r.earlyHighRedEvents = r.earlyHighRedEvents || [];
      r.earlyWinningEvents = r.earlyWinningEvents || [];
      r.trickKind = r.trickKind || "normal";
      r.lastRoundWinnerIdx = (_a = r.lastRoundWinnerIdx) != null ? _a : 0;
      r.matchOver = Boolean(r.matchOver);
      const valid = ["lobby", "lead", "follow", "opening", "reveal_choice", "trick_end", "special_discard", "vay_counter", "roundEnd"];
      if (!valid.includes(r.phase)) r.phase = r.roundNumber > 0 ? "roundEnd" : "lobby";
      return r;
    }
    async save() {
      if (this.room) {
        this.room.updatedAt = Date.now();
        await this.ctx.storage.put("room", this.room);
      }
    }
    // ============================================================
    // HTTP + WEBSOCKET
    // ============================================================
    async fetch(request) {
      var _a, _b, _c, _d, _e, _f, _g;
      const url = new URL(request.url);
      if (request.method === "POST" && url.pathname.endsWith("/init")) {
        if (this.room && this.room.players.length > 0 && Date.now() - (this.room.updatedAt || 0) < 6 * 3600 * 1e3) {
          return Response.json({ ok: false, error: "room_in_use" }, { status: 409 });
        }
        const body = await request.json();
        const hostToken = typeof body.hostToken === "string" && body.hostToken.length >= 8 ? body.hostToken.slice(0, 64) : crypto.randomUUID();
        this.room = {
          roomCode: body.roomCode || "TC-0000",
          password: (body.password || "").slice(0, 12),
          hostToken,
          maxPlayers: Math.min(4, Math.max(2, Number(body.maxPlayers) || 4)),
          maxRounds: Math.max(0, Number((_a = body.maxRounds) != null ? _a : 5) || 0),
          scoreMode: body.scoreMode === "modern" ? "modern" : "traditional",
          rules: { ...DEFAULT_RULES, ...body.rules || {} },
          adminCfg: normalizeAdminCfg(body.adminCfg),
          roundNumber: 0,
          matchOver: false,
          phase: "lobby",
          players: [],
          pendingApprovals: [],
          waitingQueue: [],
          dealerIdx: 0,
          lastRoundWinnerIdx: 0,
          leadPlayerIdx: 0,
          leadCombo: null,
          trickNumber: 1,
          trickKind: "normal",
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
          roundEvent: "",
          roundHistory: [],
          bocCai: null,
          phaseStartedAt: Date.now(),
          hardDeadline: 0,
          fx: [],
          fxSeq: 0,
          chat: [{ sender: "H\u1EC7 th\u1ED1ng", text: "Ph\xF2ng Tam C\xFAc Online \u0111\xE3 s\u1EB5n s\xE0ng!", isSystem: true, ts: Date.now() }],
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
      if (request.headers.get("Upgrade") === "websocket") {
        if (!this.room) return new Response("Room not found", { status: 404 });
        const token = (url.searchParams.get("token") || crypto.randomUUID()).slice(0, 64);
        const name = (url.searchParams.get("name") || "Guest #" + Math.floor(1e3 + Math.random() * 9e3)).slice(0, 20);
        const pass = url.searchParams.get("pass") || "";
        const denied = this.joinDeniedReason(token, pass);
        if (denied) {
          const pair2 = new WebSocketPair();
          const [client2, server2] = Object.values(pair2);
          this.ctx.acceptWebSocket(server2, ["denied"]);
          server2.serializeAttachment({ token: "", name, denied: true });
          try {
            server2.send(JSON.stringify({ type: "join_denied", reason: denied }));
            server2.close(4003, denied);
          } catch {
          }
          return new Response(null, { status: 101, webSocket: client2 });
        }
        for (const old of this.ctx.getWebSockets(token)) {
          try {
            old.close(4e3, "replaced");
          } catch {
          }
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
        roomCode: (_b = this.room) == null ? void 0 : _b.roomCode,
        playerCount: (_d = (_c = this.room) == null ? void 0 : _c.players.length) != null ? _d : 0,
        maxPlayers: (_f = (_e = this.room) == null ? void 0 : _e.maxPlayers) != null ? _f : 4,
        locked: Boolean((_g = this.room) == null ? void 0 : _g.password)
      });
    }
    /** Lý do từ chối vào bàn (sai mật khẩu / bàn khóa / đủ người) — null nếu được vào */
    joinDeniedReason(token, pass) {
      const r = this.room;
      if (!r) return "missing";
      const isKnown = r.players.some((p) => p.sessionToken === token) || r.waitingQueue.some((q) => q.sessionToken === token) || r.pendingApprovals.some((q) => q.sessionToken === token);
      if (isKnown || token === r.hostToken) return null;
      if (r.password && r.password !== pass) return "password";
      if (r.locked) return "locked";
      if (r.players.length + r.waitingQueue.length >= 4) return "full";
      return null;
    }
    async handleJoin(token, name) {
      const r = this.room;
      if (!r) return;
      const existing = r.players.find((p) => p.sessionToken === token);
      if (existing) {
        const wasOffline = !existing.connected;
        existing.connected = true;
        existing.left = false;
        existing.name = name;
        if (wasOffline) this.pushSystemChat(`${name} \u0111\xE3 k\u1EBFt n\u1ED1i l\u1EA1i b\xE0n ch\u01A1i.`);
        await this.save();
        this.broadcastState();
        return;
      }
      if (r.players.length === 0) r.hostToken = token;
      const isHost = token === r.hostToken;
      const wasBanned = r.banned.includes(token) || r.needApproval.includes(token);
      const canSitNow = (r.phase === "lobby" || r.phase === "roundEnd") && r.players.length < r.maxPlayers && !wasBanned;
      if (canSitNow || isHost && r.players.length < 4) {
        this.addPlayer(token, name);
        this.pushSystemChat(`${name} v\u1EEBa v\xE0o b\xE0n.`);
      } else if (!r.pendingApprovals.some((q) => q.sessionToken === token) && !r.waitingQueue.some((q) => q.sessionToken === token)) {
        r.pendingApprovals.push({ sessionToken: token, name });
        this.pushSystemChat(`${name} \u0111ang xin Ch\u1EE7 b\xE0n duy\u1EC7t v\xE0o ph\xF2ng.`);
      }
      await this.save();
      this.broadcastState();
    }
    addPlayer(token, name) {
      var _a;
      const r = this.room;
      r.players.push({
        id: "p_" + token.slice(0, 8),
        sessionToken: token,
        name,
        seatIndex: r.players.length,
        connected: true,
        hand: [],
        wonCardsList: [],
        totalScore: (_a = r.departedScores[token]) != null ? _a : 0,
        roundScore: 0,
        note: "",
        roundsPlayed: 0
      });
      delete r.departedScores[token];
    }
    async webSocketMessage(ws, raw) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i;
      if (!this.room || typeof raw !== "string") return;
      if (raw === "ping") {
        try {
          ws.send("pong");
        } catch {
        }
        return;
      }
      const meta = ws.deserializeAttachment();
      if (!meta || meta.denied) return;
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      const r = this.room;
      const pIdx2 = r.players.findIndex((p) => p.sessionToken === meta.token);
      const isHost = meta.token === r.hostToken;
      const ids = Array.isArray((_a = msg.payload) == null ? void 0 : _a.cardIds) ? msg.payload.cardIds.map(String) : [];
      switch (msg.type) {
        case "host_deal":
          if (isHost && r.players.length >= 2 && (r.phase === "lobby" || r.phase === "roundEnd")) this.startRound();
          break;
        case "host_approve":
          if (isHost && typeof ((_b = msg.payload) == null ? void 0 : _b.token) === "string") {
            const reqIdx = r.pendingApprovals.findIndex((q) => {
              var _a2;
              return q.sessionToken === ((_a2 = msg.payload) == null ? void 0 : _a2.token);
            });
            if (reqIdx !== -1) {
              const [req] = r.pendingApprovals.splice(reqIdx, 1);
              if ((_c = msg.payload) == null ? void 0 : _c.accept) {
                r.needApproval = r.needApproval.filter((t) => t !== req.sessionToken);
                r.banned = r.banned.filter((t) => t !== req.sessionToken);
                if ((r.phase === "lobby" || r.phase === "roundEnd") && r.players.length < 4) {
                  this.addPlayer(req.sessionToken, req.name);
                  this.pushSystemChat(`Ch\u1EE7 b\xE0n \u0111\xE3 duy\u1EC7t ${req.name} v\xE0o b\xE0n (${r.players.length} ng\u01B0\u1EDDi).`);
                } else {
                  r.waitingQueue.push(req);
                  this.pushSystemChat(`Ch\u1EE7 b\xE0n \u0111\xE3 duy\u1EC7t ${req.name} (s\u1EBD v\xE0o b\xE0n \u1EDF v\xE1n m\u1EDBi).`);
                }
              }
            }
          }
          break;
        case "leave_room": {
          if (pIdx2 !== -1) {
            const p = r.players[pIdx2];
            if (r.phase === "lobby" || r.phase === "roundEnd") {
              if (p.roundsPlayed === 0 && p.sessionToken !== r.hostToken && !r.needApproval.includes(p.sessionToken)) r.needApproval.push(p.sessionToken);
              else r.departedScores[p.sessionToken] = p.totalScore;
              this.removePlayer(pIdx2);
            } else {
              p.left = true;
              p.connected = false;
              this.pushSystemChat(`${p.name} r\u1EDDi b\xE0n gi\u1EEFa v\xE1n (m\xE1y \u0111\xE1nh h\u1ED9, v\xE0o l\u1EA1i \u0111\u01B0\u1EE3c ngay).`);
            }
          } else {
            const wq = r.waitingQueue.findIndex((q) => q.sessionToken === meta.token);
            const pa = r.pendingApprovals.findIndex((q) => q.sessionToken === meta.token);
            if (wq !== -1) r.waitingQueue.splice(wq, 1);
            if (pa !== -1) r.pendingApprovals.splice(pa, 1);
            if ((wq !== -1 || pa !== -1) && !r.needApproval.includes(meta.token)) r.needApproval.push(meta.token);
          }
          break;
        }
        case "play_cards":
          if (pIdx2 !== -1) this.handlePlayCards(pIdx2, ids);
          break;
        case "reveal_decision":
          if (pIdx2 !== -1) this.handleRevealDecision(pIdx2, Boolean((_d = msg.payload) == null ? void 0 : _d.flip));
          break;
        case "declare_special":
          if (pIdx2 !== -1) this.declareSpecial(pIdx2, ids);
          break;
        case "update_settings":
          if (isHost && (r.phase === "lobby" || r.phase === "roundEnd")) this.applySettings(msg.payload || {});
          break;
        case "kick": {
          const t = Number((_e = msg.payload) == null ? void 0 : _e.targetIdx);
          if (isHost && r.players[t] && r.players[t].sessionToken !== r.hostToken && (r.phase === "lobby" || r.phase === "roundEnd")) {
            const tok = r.players[t].sessionToken;
            if (!r.banned.includes(tok)) r.banned.push(tok);
            for (const ws2 of this.ctx.getWebSockets(tok)) {
              try {
                ws2.send(JSON.stringify({ type: "kicked" }));
              } catch {
              }
            }
            this.removePlayer(t, 4004, "\u0111\xE3 \u0111\u01B0\u1EE3c Ch\u1EE7 b\xE0n m\u1EDDi r\u1EDDi b\xE0n");
          }
          break;
        }
        case "special_discard":
          if (pIdx2 !== -1) this.handleSpecialDiscard(pIdx2, ids);
          break;
        case "declare_trang":
          if (pIdx2 !== -1) this.declareTrang(pIdx2);
          break;
        case "vay":
          if (pIdx2 !== -1) this.declareVay(pIdx2);
          break;
        case "vay_counter":
          if (pIdx2 !== -1) this.handleVayCounter(pIdx2, ids);
          break;
        case "ha_quan":
          if (pIdx2 !== -1) this.declareHaQuan(pIdx2);
          break;
        case "chat":
          if (typeof ((_f = msg.payload) == null ? void 0 : _f.text) === "string" && msg.payload.text.trim()) {
            const sender = pIdx2 !== -1 ? r.players[pIdx2].name : meta.name;
            r.chat.push({ sender, text: msg.payload.text.trim().slice(0, 80), ts: Date.now() });
            if (r.chat.length > 60) r.chat.shift();
          }
          break;
        case "throw_item": {
          const targetIdx = Number((_g = msg.payload) == null ? void 0 : _g.targetIdx);
          const item = String(((_h = msg.payload) == null ? void 0 : _h.item) || "");
          if (pIdx2 !== -1 && r.players[targetIdx] && targetIdx !== pIdx2 && ["rose", "gift", "egg", "tomato"].includes(item)) {
            this.broadcastRaw({ type: "throw_fx", fromIdx: pIdx2, targetIdx, item, ts: Date.now() });
            return;
          }
          break;
        }
        case "request_seat_vote":
          if (pIdx2 !== -1) {
            const votes = {};
            r.players.forEach((p) => {
              votes[p.sessionToken] = p.sessionToken === meta.token ? "yes" : "pending";
            });
            r.seatVote = { requesterName: r.players[pIdx2].name, votes };
          }
          break;
        case "cast_seat_vote":
          if (r.seatVote && meta.token in r.seatVote.votes) {
            r.seatVote.votes[meta.token] = ((_i = msg.payload) == null ? void 0 : _i.agree) ? "yes" : "no";
          }
          break;
        default:
          return;
      }
      await this.commit();
    }
    async webSocketClose(ws) {
      await this.onSocketGone(ws);
    }
    async webSocketError(ws) {
      await this.onSocketGone(ws);
    }
    async onSocketGone(ws) {
      if (!this.room) return;
      const meta = ws.deserializeAttachment();
      if (!meta || meta.denied) return;
      const stillOpen = this.ctx.getWebSockets(meta.token).some((s) => s !== ws && s.readyState === 1);
      if (stillOpen) return;
      const p = this.room.players.find((x) => x.sessionToken === meta.token);
      if (p && p.connected) {
        p.connected = false;
        this.pushSystemChat(`${p.name} t\u1EA1m m\u1EA5t k\u1EBFt n\u1ED1i \u2014 ch\u1EDD n\u1ED1i l\u1EA1i (h\u1EBFt gi\u1EDD m\xE1y m\u1EDBi \u0111\xE1nh h\u1ED9).`);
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
    async commit() {
      await this.save();
      await this.syncAlarm();
      this.broadcastState();
    }
    // ============================================================
    // HẸN GIỜ (ALARM) — dùng 1 alarm duy nhất cho mọi pha
    // ============================================================
    setPhase(phase, actors, timeoutMs) {
      const r = this.room;
      r.phase = phase;
      r.actors = actors.slice();
      r.phaseStartedAt = Date.now();
      r.hardDeadline = timeoutMs > 0 ? Date.now() + timeoutMs : 0;
    }
    nextWakeAt() {
      const r = this.room;
      if (!r.hardDeadline) return 0;
      let at = r.hardDeadline;
      if (r.actors.some((i) => r.players[i] && r.players[i].left)) {
        at = Math.min(at, Math.max(Date.now() + 300, r.phaseStartedAt + LEFT_ACT_MS));
      }
      return at;
    }
    rescheduleForOffline() {
    }
    async syncAlarm() {
      const at = this.room ? this.nextWakeAt() : 0;
      if (at > 0) await this.ctx.storage.setAlarm(at);
      else await this.ctx.storage.deleteAlarm();
    }
    onTimer() {
      const r = this.room;
      const now = Date.now();
      const hard = r.hardDeadline > 0 && now >= r.hardDeadline - 50;
      switch (r.phase) {
        case "opening":
          if (hard) this.onOpeningDone();
          return;
        case "trick_end":
          if (hard) this.onTrickEndDone();
          return;
        case "roundEnd":
          if (hard && r.players.length >= 2 && !r.matchOver) {
            this.pushSystemChat("H\u1EBFt gi\u1EDD ch\u1EDD \u2014 h\u1EC7 th\u1ED1ng t\u1EF1 chia b\xE0i v\xE1n m\u1EDBi.");
            this.startRound();
          }
          return;
        case "lead":
        case "follow":
        case "reveal_choice":
        case "special_discard":
        case "vay_counter": {
          const startPhase = r.phase;
          const targets = r.actors.filter((i) => {
            var _a;
            return hard || ((_a = r.players[i]) == null ? void 0 : _a.left) && Date.now() >= r.phaseStartedAt + LEFT_ACT_MS - 50;
          });
          for (const i of targets) {
            if (r.phase !== startPhase) break;
            if (!r.actors.includes(i)) continue;
            this.autoAct(i);
          }
          if (r.actors.length > 0 && r.hardDeadline && Date.now() >= r.hardDeadline) {
            r.hardDeadline = Date.now() + 1e3;
          }
          return;
        }
        default:
          return;
      }
    }
    /** Đánh hộ người treo máy / mất kết nối — dùng agent (chỉ thấy thông tin công khai + bài của chính người đó) */
    autoAct(idx) {
      const r = this.room;
      const p = r.players[idx];
      if (!p) return;
      const agentLib = globalThis.TamCucAgent;
      if (agentLib) {
        try {
          const act = agentLib.create().decide(this.buildView(p.sessionToken));
          if (act) {
            const before = r.actors.includes(idx);
            this.applyAction(idx, act.type, act.payload || {});
            if (before && !r.actors.includes(idx)) return;
            if (r.phase !== "lead" && r.phase !== "follow" && r.phase !== "reveal_choice" && r.phase !== "special_discard" && r.phase !== "vay_counter") return;
          }
        } catch {
        }
      }
      if (!r.actors.includes(idx)) return;
      this.simpleAutoAct(idx);
    }
    /** Áp dụng 1 thao tác của người chơi (dùng cho agent đánh hộ) */
    applyAction(idx, type, payload) {
      const ids = Array.isArray(payload.cardIds) ? payload.cardIds.map(String) : [];
      switch (type) {
        case "play_cards":
          this.handlePlayCards(idx, ids);
          break;
        case "reveal_decision":
          this.handleRevealDecision(idx, Boolean(payload.flip));
          break;
        case "declare_special":
          this.declareSpecial(idx, ids);
          break;
        case "special_discard":
          this.handleSpecialDiscard(idx, ids);
          break;
        case "declare_trang":
          this.declareTrang(idx);
          break;
        case "vay":
          this.declareVay(idx);
          break;
        case "vay_counter":
          this.handleVayCounter(idx, ids);
          break;
        case "ha_quan":
          this.declareHaQuan(idx);
          break;
      }
    }
    simpleAutoAct(idx) {
      const r = this.room;
      const p = r.players[idx];
      const n = r.players.length;
      if (!p) return;
      if (r.phase === "lead") {
        if (r.rules.soQuanTu && p.hand.length === 2 && !classifyCombo(p.hand, n, true)) {
          this.declareHaQuan(idx);
          return;
        }
        const whole = classifyCombo(p.hand, n, p.hand.length === 2);
        if (p.hand.length === 2 && whole && whole.type !== "quint") {
          this.handlePlayCards(idx, p.hand.map((c) => c.id));
          return;
        }
        const singles = p.hand.filter((c) => !violatesFirstTurnBan([c], n, r.firstTurnBanActive)).sort((a, b) => a.strength - b.strength);
        const card = singles[0] || p.hand[0];
        if (card) this.handlePlayCards(idx, [card.id]);
        return;
      }
      if (r.phase === "follow" && r.leadCombo) {
        const need = r.leadCombo.count;
        const best = getAllCombosOfSize(p.hand, need, n).filter((c) => c.combo.type === r.leadCombo.type && !violatesFirstTurnBan(c.cards, n, r.firstTurnBanActive)).sort((a, b) => b.combo.strength - a.combo.strength)[0];
        const cards = best ? best.cards : pickWeakestCards(p.hand, need);
        this.handlePlayCards(idx, cards.map((c) => c.id));
        return;
      }
      if (r.phase === "reveal_choice") {
        const play = r.trickPlays[idx];
        const canBeat = !!play && this.canFlip(play) && play.combo.strength > this.bestRevealedStrength();
        this.handleRevealDecision(idx, canBeat);
        return;
      }
      if (r.phase === "special_discard" && r.pendingSpecial) {
        const ps = r.pendingSpecial;
        const mine = findSpecial(p.hand, n, true);
        const canCounter = mine && mine.cards.length === ps.count && this.isCounterAllowed(mine.color, ps);
        const cards = canCounter ? mine.cards : pickWeakestCards(p.hand, ps.count);
        this.handleSpecialDiscard(idx, cards.map((c) => c.id));
        return;
      }
      if (r.phase === "vay_counter" && r.leadCombo) {
        const need = r.leadCombo.count;
        const best = getAllCombosOfSize(p.hand, need, n).filter((c) => c.combo.type === r.leadCombo.type && c.combo.strength > r.leadCombo.strength).sort((a, b) => b.combo.strength - a.combo.strength)[0];
        const cards = best ? best.cards : pickWeakestCards(p.hand, need);
        this.handleVayCounter(idx, cards.map((c) => c.id));
      }
    }
    // ============================================================
    // VÁN MỚI, BỐC CÁI
    // ============================================================
    removePlayer(pIdx2, code = 4001, reason = "\u0111\xE3 r\u1EDDi b\xE0n") {
      const r = this.room;
      const [gone] = r.players.splice(pIdx2, 1);
      r.players.forEach((p, i) => {
        p.seatIndex = i;
      });
      if (gone.sessionToken === r.hostToken && r.players[0]) r.hostToken = r.players[0].sessionToken;
      if (r.dealerIdx >= r.players.length) r.dealerIdx = 0;
      if (r.lastRoundWinnerIdx >= r.players.length) r.lastRoundWinnerIdx = 0;
      while (r.waitingQueue.length > 0 && r.players.length < 4) {
        const q = r.waitingQueue.shift();
        this.addPlayer(q.sessionToken, q.name);
      }
      if (r.players.length < 2) {
        r.autoDealAt = 0;
        r.hardDeadline = 0;
      }
      this.pushSystemChat(`${gone.name} ${reason} (${r.players.length} ng\u01B0\u1EDDi).`);
      for (const ws of this.ctx.getWebSockets(gone.sessionToken)) {
        try {
          ws.close(code, "left");
        } catch {
        }
      }
    }
    /** Chủ bàn chỉnh cài đặt giữa các ván: chế độ điểm, số ván, luật, điểm Kết, khóa bàn, mật khẩu */
    applySettings(p) {
      const r = this.room;
      if (p.scoreMode === "modern" || p.scoreMode === "traditional") r.scoreMode = p.scoreMode;
      if (p.maxRounds !== void 0) r.maxRounds = Math.max(0, Math.min(99, Number(p.maxRounds) || 0));
      if (p.rules && typeof p.rules === "object") {
        const nr = { ...r.rules };
        for (const k of Object.keys(DEFAULT_RULES)) {
          const v = p.rules[k];
          if (typeof v === "boolean") nr[k] = v;
        }
        r.rules = nr;
      }
      if (p.adminCfg) r.adminCfg = normalizeAdminCfg(p.adminCfg);
      if (typeof p.locked === "boolean") r.locked = p.locked;
      if (typeof p.password === "string") r.password = p.password.slice(0, 12);
      if (r.matchOver && r.maxRounds > r.roundNumber) r.matchOver = false;
      this.pushSystemChat(`Ch\u1EE7 b\xE0n \u0111\xE3 c\u1EADp nh\u1EADt c\xE0i \u0111\u1EB7t b\xE0n${r.locked ? " (\u0111\xE3 kh\xF3a b\xE0n)" : ""}.`);
    }
    startRound() {
      const r = this.room;
      if (r.matchOver) {
        r.players.forEach((p) => {
          p.totalScore = 0;
        });
        r.roundHistory = [];
        r.roundNumber = 0;
        r.matchOver = false;
        this.pushSystemChat("B\u1EAFt \u0111\u1EA7u tr\u1EADn m\u1EDBi \u2014 \u0111i\u1EC3m \u0111\xE3 \u0111\u1EB7t l\u1EA1i v\u1EC1 0.");
      }
      while (r.waitingQueue.length > 0 && r.players.length < 4) {
        const q = r.waitingQueue.shift();
        this.addPlayer(q.sessionToken, q.name);
        this.pushSystemChat(`${q.name} v\xE0o b\xE0n \u2014 t\u1EF1 chuy\u1EC3n ch\u1EBF \u0111\u1ED9 ${r.players.length} ng\u01B0\u1EDDi.`);
      }
      const n = r.players.length;
      const deck = shuffle(buildDeck(n));
      const perPlayer = Math.floor(deck.length / n);
      r.roundNumber += 1;
      r.trickNumber = 1;
      r.trickKind = "normal";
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
      r.roundEvent = "";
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
        p.note = "";
        r.dealtHands[idx] = p.hand.slice();
      });
      if (r.lastRoundWinnerIdx >= n) r.lastRoundWinnerIdx = 0;
      if (r.rules.bocCai) {
        const picked = deck[Math.floor(Math.random() * deck.length)];
        const seq = n === 3 ? [6, 5, 4, 3, 2, 1] : [7, 6, 5, 4, 3, 2, 1];
        const steps = Math.max(0, seq.indexOf(picked.rank));
        r.dealerIdx = (r.lastRoundWinnerIdx + steps) % n;
        r.bocCai = { card: picked, dealerIdx: r.dealerIdx, fromIdx: r.lastRoundWinnerIdx };
        this.pushSystemChat(`V\xE1n ${r.roundNumber} \u2014 B\u1ED1c c\xE1i (${picked.name}): ${r.players[r.dealerIdx].name} c\u1EA7m C\xE1i!`);
      } else {
        r.dealerIdx = r.roundNumber === 1 ? Math.floor(Math.random() * n) : r.lastRoundWinnerIdx;
        r.bocCai = null;
        this.pushSystemChat(`V\xE1n ${r.roundNumber}: ${r.players[r.dealerIdx].name} c\u1EA7m C\xE1i.`);
      }
      this.pushFx("deal", `V\xE1n ${r.roundNumber}`, r.dealerIdx);
      this.beginLead();
    }
    beginLead() {
      const r = this.room;
      r.trickPlays = {};
      r.leadCombo = null;
      r.trickWinnerIdx = null;
      r.trickKind = "normal";
      r.pendingSpecial = null;
      r.leadPlayerIdx = r.dealerIdx;
      r.trickStartHands = {};
      r.players.forEach((p, i) => {
        r.trickStartHands[i] = p.hand.slice();
      });
      this.setPhase("lead", [r.dealerIdx], LEAD_TIMEOUT_MS);
    }
    // ============================================================
    // GỌI BÀI → ÚP ĐỒNG THỜI → 2s MỞ BÀI CÁI → NGỬA/CHUI ĐỒNG THỜI → 3s XEM → THU QUÂN
    // ============================================================
    pickFromHand(p, cardIds) {
      const unique = Array.from(new Set(cardIds));
      if (unique.length === 0 || unique.length !== cardIds.length) return null;
      const picked = p.hand.filter((c) => unique.includes(c.id));
      return picked.length === unique.length ? picked : null;
    }
    handlePlayCards(pIdx2, cardIds) {
      const r = this.room;
      const n = r.players.length;
      const player = r.players[pIdx2];
      if (!r.actors.includes(pIdx2)) return;
      const picked = this.pickFromHand(player, cardIds);
      if (!picked) return;
      const idSet = new Set(picked.map((c) => c.id));
      if (r.phase === "lead") {
        const isFinal = picked.length === player.hand.length;
        const combo = classifyCombo(picked, n, player.hand.length === 2 && picked.length === 2);
        if (!combo) return;
        if (violatesFirstTurnBan(picked, n, r.firstTurnBanActive)) return;
        if (r.rules.epKet && player.hand.length === 2 && picked.length !== 2 && isEligibleKetCombo(classifyCombo(player.hand, n, true))) return;
        if (r.rules.soQuanTu && player.hand.length === 2 && !classifyCombo(player.hand, n, true)) {
          this.declareHaQuan(pIdx2);
          return;
        }
        player.hand = player.hand.filter((c) => !idSet.has(c.id));
        r.leadCombo = combo;
        r.leadPlayerIdx = pIdx2;
        r.trickKind = "normal";
        r.trickPlays = { [pIdx2]: { cards: picked, combo, status: isFinal ? "revealed" : "facedown" } };
        if (isFinal) {
          const ketCall = isEligibleKetCombo(combo);
          this.pushFx(ketCall ? "ket" : "call", ketCall ? `${ketName(combo.label)}!` : `H\u1EA1 ${combo.label}!`, pIdx2);
          r.players.forEach((p, idx) => {
            if (idx === pIdx2) return;
            const rem = p.hand.splice(0, p.hand.length);
            r.trickPlays[idx] = { cards: rem, combo: classifyCombo(rem, n, rem.length === 2), status: "facedown" };
          });
          const others = r.players.map((_, i) => i).filter((i) => i !== pIdx2 && r.trickPlays[i] && r.trickPlays[i].cards.length > 0);
          this.setPhase("reveal_choice", others, REVEAL_TIMEOUT_MS);
          if (r.actors.length === 0) this.resolveTrick();
          return;
        }
        this.pushFx("call", this.callText(combo.count), pIdx2);
        this.setPhase("follow", r.players.map((_, i) => i).filter((i) => i !== pIdx2), ACT_TIMEOUT_MS);
        return;
      }
      if (r.phase === "follow") {
        if (!r.leadCombo || picked.length !== r.leadCombo.count || r.trickPlays[pIdx2]) return;
        player.hand = player.hand.filter((c) => !idSet.has(c.id));
        r.trickPlays[pIdx2] = { cards: picked, combo: classifyCombo(picked, n, false), status: "facedown" };
        r.actors = r.actors.filter((i) => i !== pIdx2);
        if (r.actors.length === 0) this.setPhase("opening", [], OPEN_DELAY_MS);
      }
    }
    callText(count) {
      const pools = {
        1: ["M\u1ED9t!", "M\u1ED9t c\xE2y!", "1 c\xE2y!"],
        2: ["\u0110\xF4i!", "Hai c\xE2y!", "2 c\xE2y!"],
        3: ["Ba!", "Ba c\xE2y!", "3 c\xE2y!"],
        4: ["B\u1ED1n c\xE2y!", "4 c\xE2y!"],
        5: ["N\u0103m c\xE2y!", "5 c\xE2y!"]
      };
      const pool = pools[count] || [`${count} c\xE2y!`];
      return pool[Math.floor(Math.random() * pool.length)];
    }
    onOpeningDone() {
      var _a, _b;
      const r = this.room;
      if (r.trickKind === "final_single") {
        Object.values(r.trickPlays).forEach((p) => {
          p.status = "revealed";
        });
        this.pushFx("open", "Ng\u1EEDa qu\xE2n cu\u1ED1i!", r.leadPlayerIdx);
        this.resolveTrick();
        return;
      }
      const lead = r.trickPlays[r.leadPlayerIdx];
      if (!lead) {
        this.beginLead();
        return;
      }
      lead.status = "revealed";
      this.pushFx("open", `C\xE1i m\u1EDF: ${(_b = (_a = lead.combo) == null ? void 0 : _a.label) != null ? _b : ""}`, r.leadPlayerIdx);
      const others = Object.keys(r.trickPlays).map(Number).filter((i) => i !== r.leadPlayerIdx);
      this.setPhase("reveal_choice", others, REVEAL_TIMEOUT_MS);
      if (r.actors.length === 0) this.resolveTrick();
    }
    canFlip(play) {
      const r = this.room;
      if (!play || !play.combo || !r.leadCombo) return false;
      if (play.combo.type !== r.leadCombo.type) return false;
      return !violatesFirstTurnBan(play.cards, r.players.length, r.firstTurnBanActive);
    }
    bestRevealedStrength() {
      const r = this.room;
      let best = -1;
      for (const play of Object.values(r.trickPlays)) {
        if (play.status === "revealed" && this.canFlip(play)) {
          best = Math.max(best, play.combo.strength);
        }
      }
      return best;
    }
    applyChui(idx, silent = false) {
      const r = this.room;
      const play = r.trickPlays[idx];
      if (play) {
        r.trashCount += play.cards.length;
        play.status = "chui";
      }
      r.actors = r.actors.filter((i) => i !== idx);
      if (!silent) this.pushFx("chui", pickLine(CHUI_LINES), idx);
    }
    handleRevealDecision(pIdx2, flip) {
      const r = this.room;
      if (r.phase !== "reveal_choice" || !r.actors.includes(pIdx2)) return;
      const play = r.trickPlays[pIdx2];
      if (flip && play) {
        const beats = this.canFlip(play) && play.combo.strength > this.bestRevealedStrength();
        play.status = "revealed";
        r.actors = r.actors.filter((i) => i !== pIdx2);
        const label = play.combo ? play.combo.label : play.cards.map((c) => c.name).join(" + ");
        if (beats) this.pushFx("counter", pickLine(BEAT_LINES, play.combo.label), pIdx2);
        else this.pushFx("show", label, pIdx2);
      } else {
        this.applyChui(pIdx2);
      }
      if (r.actors.length === 0) this.resolveTrick();
    }
    resolveTrick() {
      var _a, _b, _c, _d, _e, _f, _g;
      const r = this.room;
      const n = r.players.length;
      const leadType = (_a = r.leadCombo) == null ? void 0 : _a.type;
      let winnerIdx = r.leadPlayerIdx;
      let best = (_d = (_c = (_b = r.trickPlays[winnerIdx]) == null ? void 0 : _b.combo) == null ? void 0 : _c.strength) != null ? _d : -1;
      for (let step = 1; step < n; step++) {
        const idx = (r.leadPlayerIdx + step) % n;
        const play = r.trickPlays[idx];
        if (play && play.status === "revealed" && play.combo && play.combo.type === leadType && play.combo.strength > best && (r.trickKind !== "normal" || !violatesFirstTurnBan(play.cards, n, r.firstTurnBanActive))) {
          best = play.combo.strength;
          winnerIdx = idx;
        }
      }
      const winCombo = (_f = (_e = r.trickPlays[winnerIdx]) == null ? void 0 : _e.combo) != null ? _f : null;
      r.trickWinnerIdx = winnerIdx;
      r.dealerIdx = winnerIdx;
      const banBefore = r.firstTurnBanActive;
      if (r.trickKind === "normal" && r.firstTurnBanActive) r.firstTurnBanActive = false;
      const isFinal = r.players.every((p) => p.hand.length === 0);
      if (r.trickKind === "normal" && winCombo) {
        if (!isFinal) {
          r.lastNonFinalTrick = { leadPlayerIdx: r.leadPlayerIdx, winnerIdx, winCombo, handsSnapshot: r.trickStartHands };
          r.trickLog.push({ trick: r.trickNumber, leadIdx: r.leadPlayerIdx, winnerIdx, winCombo, hands: r.trickStartHands, banActive: banBefore });
          const ev = { playerIdx: winnerIdx, type: winCombo.type, strength: winCombo.strength, rank: winCombo.rank, color: String(winCombo.color), label: winCombo.label };
          r.earlyWinningEvents.push(ev);
          if (winCombo.color === "red" && ((_g = winCombo.rank) != null ? _g : 0) >= 5 && (winCombo.type === "single" || winCombo.type === "pair")) r.earlyHighRedEvents.push(ev);
        } else {
          r.ketResult = this.computeKetResult(winnerIdx, winCombo);
        }
      }
      const label = winCombo ? winCombo.label : "";
      this.pushFx("win", `${r.players[winnerIdx].name} \u0103n ${label}`, winnerIdx);
      this.setPhase("trick_end", [], TRICK_VIEW_MS);
    }
    computeKetResult(winnerIdx, winCombo) {
      var _a, _b;
      const r = this.room;
      const n = r.players.length;
      const lc = (_b = (_a = r.trickPlays[r.leadPlayerIdx]) == null ? void 0 : _a.combo) != null ? _b : null;
      if (!isEligibleKetCombo(lc)) return null;
      if (!isEligibleKetCombo(winCombo)) {
        this.pushSystemChat(`${r.players[winnerIdx].name} d\xF9ng ${winCombo.label} ph\xE1 K\u1EBFt \u2014 ch\u1EC9 \u0111\xE8 \u0103n th\u01B0\u1EDDng.`);
        return null;
      }
      const isOverridden = winnerIdx !== r.leadPlayerIdx;
      const isRedTotOverBlackTot = isOverridden && !!lc && (lc.type === "pair" && lc.rank === 1 && lc.color === "black" && winCombo.type === "pair" && winCombo.rank === 1 && winCombo.color === "red" || lc.type === "quad" && lc.color === "black" && winCombo.type === "quad" && winCombo.color === "red");
      let denPlayerIdx = null;
      let denReason = "";
      if (!isOverridden && r.rules.den) {
        const den = findDenPayer(n, winnerIdx, lc.type === "ketlon", r.trickLog);
        if (den) {
          denPlayerIdx = den.payerIdx;
          denReason = `${r.players[den.payerIdx].name} ${den.reason}!`;
        }
      }
      return { winnerIdx, loserIdx: isOverridden ? r.leadPlayerIdx : null, combo: winCombo, isOverridden, isRedTotOverBlackTot, denPlayerIdx, denReason };
    }
    onTrickEndDone() {
      var _a;
      const r = this.room;
      const w = (_a = r.trickWinnerIdx) != null ? _a : r.dealerIdx;
      for (const [idxStr, play] of Object.entries(r.trickPlays)) {
        const idx = Number(idxStr);
        if (play.status === "chui") continue;
        if (r.trickKind === "soquantu") {
          const winIds = new Set(play.winIds || []);
          play.cards.forEach((c) => {
            if (winIds.has(c.id)) r.players[idx].wonCardsList.push(c);
            else r.trashCount += 1;
          });
          continue;
        }
        if (idx === w && play.status === "revealed") r.players[idx].wonCardsList.push(...play.cards);
        else r.trashCount += play.cards.length;
      }
      r.trickPlays = {};
      if (r.trickKind === "vay") {
        this.startFinalSingle();
        return;
      }
      if (r.players.every((p) => p.hand.length === 0)) {
        this.finishRound();
        return;
      }
      r.trickNumber += 1;
      this.beginLead();
    }
    // ============================================================
    // TRÌNH LÀNG (chỉ nước đầu tiên, hoặc về sau khi đang cầm Cái)
    // ============================================================
    canDeclareSpecial(idx) {
      const r = this.room;
      const p = r.players[idx];
      if (!p) return false;
      if (!hasAnySpecial(p.hand, r.players.length, r.rules.tuTuTrinh)) return false;
      return r.trickNumber === 1 && (r.phase === "lead" || r.phase === "follow" || r.phase === "opening");
    }
    isCounterAllowed(color, ps) {
      if (ps.counterIdx !== null) return false;
      if (color !== "red" || ps.color !== "black") return false;
      return !(this.room.players.length === 3 && ps.kind === "quad");
    }
    declareSpecial(idx, cardIds) {
      const r = this.room;
      if (!this.canDeclareSpecial(idx)) return;
      const n = r.players.length;
      const chosen = cardIds.length ? this.pickFromHand(r.players[idx], cardIds) : null;
      const v = chosen ? validateSpecialSelection(chosen, n, r.rules.tuTuTrinh) : null;
      if (cardIds.length && !v) return;
      const fallback = findSpecial(r.players[idx].hand, n, r.rules.tuTuTrinh);
      if (!v && !fallback) return;
      if (r.phase === "follow" || r.phase === "opening") {
        for (const [idxStr, play] of Object.entries(r.trickPlays)) {
          const owner = r.players[Number(idxStr)];
          owner.hand = sortHand(owner.hand.concat(play.cards));
        }
        r.trickPlays = {};
      }
      const p = r.players[idx];
      const spCards = v ? chosen : fallback.cards;
      const combo = v ? v.combo : classifyCombo(spCards, n, false);
      const steals = v ? v.steals : fallback.stealsDealer;
      const sp = { kind: combo.type, color: combo.color, cards: spCards, label: combo.label, stealsDealer: steals };
      const ids = new Set(sp.cards.map((c) => c.id));
      p.hand = p.hand.filter((c) => !ids.has(c.id));
      r.specialDeclared.push(idx);
      r.trickKind = "special";
      r.leadPlayerIdx = idx;
      r.leadCombo = combo;
      r.trickPlays = { [idx]: { cards: sp.cards, combo, status: "revealed", isSpecial: true } };
      r.pendingSpecial = { declarerIdx: idx, kind: sp.kind, color: sp.color, count: sp.cards.length, label: sp.label, counterIdx: null };
      this.pushFx("special", sp.kind === "quint" || sp.stealsDealer ? `${sp.label} c\u01B0\u1EDBp c\xE1i!` : `${sp.label} tr\xECnh l\xE0ng!`, idx);
      this.pushSystemChat(`${p.name} TR\xCCNH L\xC0NG ${sp.label}${sp.stealsDealer ? " \u2014 C\u01AF\u1EDAP C\xC1I" : ""}!`);
      const responders = r.players.map((_, i) => i).filter((i) => i !== idx && r.players[i].hand.length >= sp.cards.length);
      this.setPhase("special_discard", responders, ACT_TIMEOUT_MS);
      if (responders.length === 0) this.finalizeSpecial();
    }
    handleSpecialDiscard(pIdx2, cardIds) {
      const r = this.room;
      const ps = r.pendingSpecial;
      if (r.phase !== "special_discard" || !ps || !r.actors.includes(pIdx2)) return;
      const p = r.players[pIdx2];
      const picked = this.pickFromHand(p, cardIds);
      if (!picked || picked.length !== ps.count) return;
      const ids = new Set(picked.map((c2) => c2.id));
      p.hand = p.hand.filter((c2) => !ids.has(c2.id));
      const c = classifyCombo(picked, r.players.length, false);
      if (c && c.type === ps.kind && this.isCounterAllowed(c.color, ps)) {
        ps.counterIdx = pIdx2;
        r.specialDeclared.push(pIdx2);
        r.trickPlays[pIdx2] = { cards: picked, combo: c, status: "revealed", isSpecial: true };
        this.pushFx("counter", `\u0110\xE8 tr\xECnh l\xE0ng b\u1EB1ng ${c.label}!`, pIdx2);
      } else {
        r.trashCount += picked.length;
      }
      r.actors = r.actors.filter((i) => i !== pIdx2);
      if (r.actors.length === 0) this.finalizeSpecial();
    }
    finalizeSpecial() {
      var _a, _b, _c;
      const r = this.room;
      const ps = r.pendingSpecial;
      const n = r.players.length;
      const winner = (_a = ps.counterIdx) != null ? _a : ps.declarerIdx;
      if (ps.counterIdx !== null) {
        const lost = r.trickPlays[ps.declarerIdx];
        if (lost) {
          r.trashCount += lost.cards.length;
          delete r.trickPlays[ps.declarerIdx];
        }
      }
      const winCombo = (_c = (_b = r.trickPlays[winner]) == null ? void 0 : _b.combo) != null ? _c : null;
      if (comboStealsDealer(winCombo, n)) r.dealerIdx = winner;
      if (r.rules.trinhLangCounts1 && r.firstTurnBanActive) r.firstTurnBanActive = false;
      r.trickWinnerIdx = winner;
      this.setPhase("trick_end", [], TRICK_VIEW_MS);
    }
    // ============================================================
    // ĂN TRẮNG ĐẶC BIỆT (toàn Đỏ / toàn Đen, giành Cái trong 3 lượt đầu)
    // ============================================================
    canDeclareTrang(idx) {
      const r = this.room;
      if (!r.rules.anTrang || r.trangResult) return false;
      if (r.phase !== "lead" || r.dealerIdx !== idx || !r.actors.includes(idx)) return false;
      if (r.trickNumber > 4) return false;
      return monoColorOf(r.dealtHands[idx]) !== null;
    }
    declareTrang(idx) {
      const r = this.room;
      if (!this.canDeclareTrang(idx)) return;
      const n = r.players.length;
      const dealt = sortHand(r.dealtHands[idx]);
      const color = monoColorOf(dealt);
      const handIds = new Set(r.players[idx].hand.map((c) => c.id));
      const recovered = dealt.filter((c) => !handIds.has(c.id));
      r.trangResult = { playerIdx: idx, color, cards: dealt, recovered };
      r.trickPlays = {
        [idx]: { cards: dealt, combo: { type: "trang", count: dealt.length, color, strength: 0, label: `\u0102n tr\u1EAFng To\xE0n ${color === "black" ? "\u0110en" : "\u0110\u1ECF"}` }, status: "revealed" }
      };
      r.trickWinnerIdx = idx;
      this.pushFx("trang", `\u0102n tr\u1EAFng To\xE0n ${color === "black" ? "\u0110en" : "\u0110\u1ECF"}!`, idx);
      this.finishRound();
    }
    // ============================================================
    // VẨY ĐÔI → LÁ CUỐI
    // ============================================================
    declareVay(idx) {
      const r = this.room;
      const p = r.players[idx];
      if (!r.rules.vay || r.phase !== "lead" || r.dealerIdx !== idx || !r.actors.includes(idx)) return;
      const vay = findVay(p.hand, r.players.length);
      if (!vay) return;
      const ids = new Set(vay.cards.map((c) => c.id));
      p.hand = p.hand.filter((c) => !ids.has(c.id));
      r.trickKind = "vay";
      r.leadPlayerIdx = idx;
      r.leadCombo = vay.combo;
      r.trickPlays = { [idx]: { cards: vay.cards, combo: vay.combo, status: "revealed" } };
      this.pushFx("vay", `V\u1EA9y ${vay.combo.label}!`, idx);
      this.setPhase("vay_counter", r.players.map((_, i) => i).filter((i) => i !== idx), ACT_TIMEOUT_MS);
    }
    handleVayCounter(pIdx2, cardIds) {
      const r = this.room;
      if (r.phase !== "vay_counter" || !r.actors.includes(pIdx2) || !r.leadCombo) return;
      const p = r.players[pIdx2];
      const picked = this.pickFromHand(p, cardIds);
      const need = r.leadCombo.count;
      if (!picked || picked.length !== need) return;
      const ids = new Set(picked.map((c2) => c2.id));
      p.hand = p.hand.filter((c2) => !ids.has(c2.id));
      const c = classifyCombo(picked, r.players.length, false);
      if (c && c.type === r.leadCombo.type && c.strength > r.leadCombo.strength) {
        r.trickPlays[pIdx2] = { cards: picked, combo: c, status: "revealed" };
        this.pushFx("counter", `\u0110\xE8 ${c.label}!`, pIdx2);
      } else {
        r.trickPlays[pIdx2] = { cards: picked, combo: null, status: "chui" };
        r.trashCount += need;
      }
      r.actors = r.actors.filter((i) => i !== pIdx2);
      if (r.actors.length === 0) this.resolveTrick();
    }
    startFinalSingle() {
      var _a, _b;
      const r = this.room;
      const n = r.players.length;
      r.trickNumber += 1;
      r.trickKind = "final_single";
      r.trickPlays = {};
      r.leadPlayerIdx = r.dealerIdx;
      r.players.forEach((p, idx) => {
        const c = p.hand.splice(0, p.hand.length);
        r.trickPlays[idx] = { cards: c, combo: classifyCombo(c.slice(0, 1), n), status: "facedown" };
      });
      r.leadCombo = (_b = (_a = r.trickPlays[r.dealerIdx]) == null ? void 0 : _a.combo) != null ? _b : null;
      this.pushFx("call", "H\u1EA1 qu\xE2n cu\u1ED1i!", r.dealerIdx);
      this.setPhase("opening", [], FINAL_SINGLE_OPEN_MS);
    }
    // ============================================================
    // SO QUÂN TỬ (HẠ QUÂN)
    // ============================================================
    declareHaQuan(idx) {
      const r = this.room;
      const n = r.players.length;
      const p = r.players[idx];
      if (!r.rules.soQuanTu || r.phase !== "lead" || r.dealerIdx !== idx || !r.actors.includes(idx)) return;
      if (p.hand.length !== 2 || classifyCombo(p.hand, n, true)) return;
      const ccw = (pid, start) => (pid - start + n) % n;
      const entries = [];
      r.trickPlays = {};
      r.players.forEach((pl, pid) => {
        const cards = sortHand(pl.hand.splice(0, pl.hand.length));
        r.trickPlays[pid] = { cards, combo: { type: "soquantu", count: cards.length, color: "mixed", strength: 0, label: cards.map((c) => c.short).join(" + ") }, status: "revealed", winIds: [] };
        cards.forEach((card) => entries.push({ playerIdx: pid, card }));
      });
      entries.sort((a, b) => b.card.strength - a.card.strength || ccw(a.playerIdx, idx) - ccw(b.playerIdx, idx));
      const top1 = entries[0];
      const rest = entries.filter((e) => e !== top1).sort((a, b) => b.card.strength - a.card.strength || ccw(a.playerIdx, top1.playerIdx) - ccw(b.playerIdx, top1.playerIdx));
      const top2 = rest[0];
      r.trickPlays[top1.playerIdx].winIds.push(top1.card.id);
      if (top2) r.trickPlays[top2.playerIdx].winIds.push(top2.card.id);
      r.trickKind = "soquantu";
      r.leadPlayerIdx = idx;
      r.leadCombo = null;
      r.trickWinnerIdx = top1.playerIdx;
      r.dealerIdx = top1.playerIdx;
      const msg = top2 && top1.playerIdx === top2.playerIdx ? `So qu\xE2n t\u1EED: ${r.players[top1.playerIdx].name} \u0103n c\u1EA3 2 qu\xE2n!` : `So qu\xE2n t\u1EED: ${r.players[top1.playerIdx].name} \u0103n qu\xE2n to nh\u1EA5t${top2 ? `, ${r.players[top2.playerIdx].name} \u0103n qu\xE2n l\u1EDBn nh\xEC` : ""}.`;
      this.pushFx("haquan", msg, idx);
      this.pushSystemChat(msg);
      this.setPhase("trick_end", [], TRICK_VIEW_MS);
    }
    // ============================================================
    // TÍNH ĐIỂM
    // ============================================================
    finishRound() {
      const r = this.room;
      const n = r.players.length;
      const ket = r.ketResult;
      const payerIdx = ket ? ket.isRedTotOverBlackTot ? ket.loserIdx : ket.denPlayerIdx : null;
      const res = computeRoundScores({
        n,
        won: r.players.map((p) => p.wonCardsList.length),
        names: r.players.map((p) => p.name),
        mode: r.scoreMode,
        cfg: r.adminCfg,
        ket: ket ? {
          winnerIdx: ket.winnerIdx,
          combo: ket.combo,
          isOverridden: ket.isOverridden,
          payerIdx: payerIdx != null ? payerIdx : null,
          payerKind: payerIdx === null || payerIdx === void 0 ? null : ket.isRedTotOverBlackTot ? "de" : "den"
        } : null,
        trang: r.trangResult ? { playerIdx: r.trangResult.playerIdx, color: r.trangResult.color } : null
      });
      r.players.forEach((p, i) => {
        p.roundScore = res.scores[i];
        p.note = res.notes[i];
        p.totalScore += p.roundScore;
      });
      const eventSummary = res.summary + (ket && ket.denReason ? ` \u2014 ${ket.denReason}` : "");
      const top = r.players.reduce((bi, p, i) => p.roundScore > r.players[bi].roundScore ? i : bi, 0);
      r.lastRoundWinnerIdx = ket ? ket.winnerIdx : r.trangResult ? r.trangResult.playerIdx : top;
      r.roundEvent = eventSummary;
      r.roundHistory.push({
        round: r.roundNumber,
        note: eventSummary || "V\xE1n th\u01B0\u1EDDng",
        scores: r.players.map((p) => ({ name: p.name, roundScore: p.roundScore, totalScore: p.totalScore }))
      });
      if (r.roundHistory.length > 99) r.roundHistory.shift();
      this.pushSystemChat(`V\xE1n ${r.roundNumber}: ${eventSummary || "H\u1EBFt b\xE0i th\u01B0\u1EDDng"}`);
      r.matchOver = r.maxRounds > 0 && r.roundNumber >= r.maxRounds;
      if (r.matchOver) {
        const champ = r.players.slice().sort((a, b) => b.totalScore - a.totalScore)[0];
        this.pushSystemChat(`\u{1F3C6} Chung cu\u1ED9c ${r.maxRounds} v\xE1n: ${champ.name} v\xF4 \u0111\u1ECBch (${champ.totalScore}\u0111)!`);
      }
      r.roundEndAt = Date.now();
      r.autoDealAt = r.matchOver ? 0 : r.roundEndAt + SUMMARY_VIEW_MS + AUTO_DEAL_MS;
      this.setPhase("roundEnd", [], r.matchOver ? 0 : SUMMARY_VIEW_MS + AUTO_DEAL_MS);
    }
    // ============================================================
    // TIỆN ÍCH
    // ============================================================
    pushFx(kind, text, playerIdx) {
      const r = this.room;
      r.fxSeq += 1;
      r.fx.push({ seq: r.fxSeq, kind, text, playerIdx, ts: Date.now() });
      if (r.fx.length > 12) r.fx.shift();
    }
    pushSystemChat(text) {
      const r = this.room;
      if (!r) return;
      r.chat.push({ sender: "H\u1EC7 th\u1ED1ng", text, isSystem: true, ts: Date.now() });
      if (r.chat.length > 60) r.chat.shift();
    }
    broadcastRaw(data) {
      const str = JSON.stringify(data);
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.send(str);
        } catch {
        }
      }
    }
    /** Gửi trạng thái riêng cho từng socket — bài trên tay chỉ gửi cho đúng chủ nhân (chống gian lận) */
    broadcastState() {
      const r = this.room;
      if (!r) return;
      for (const ws of this.ctx.getWebSockets()) {
        const meta = ws.deserializeAttachment();
        try {
          ws.send(JSON.stringify(this.buildView((meta == null ? void 0 : meta.token) || "")));
        } catch {
        }
      }
    }
    /** Gói trạng thái mà 1 người chơi được phép thấy (dùng cho socket & agent đánh hộ) */
    buildView(myToken) {
      const r = this.room;
      const n = r.players.length;
      const myIdx = r.players.findIndex((p) => p.sessionToken === myToken);
      const me = myIdx !== -1 ? r.players[myIdx] : null;
      const isLeadTurn = r.phase === "lead" && r.actors.includes(myIdx);
      const leadPlay = r.trickPlays[r.leadPlayerIdx];
      const leadVisible = !leadPlay || leadPlay.status !== "facedown" || r.leadPlayerIdx === myIdx;
      const payload = {
        type: "state_sync",
        serverNow: Date.now(),
        youIndex: myIdx,
        isHost: myToken === r.hostToken,
        roomCode: r.roomCode,
        locked: Boolean(r.password),
        tableLocked: r.locked,
        password: myToken === r.hostToken ? r.password : void 0,
        viewer: myIdx !== -1 ? "player" : r.waitingQueue.some((q) => q.sessionToken === myToken) ? "waiting" : r.pendingApprovals.some((q) => q.sessionToken === myToken) ? "pending" : "spectator",
        waitingList: r.waitingQueue.map((q) => q.name),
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
        ketResult: r.phase === "roundEnd" ? r.ketResult : null,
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
        players: r.players.map((p) => ({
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
          Object.entries(r.trickPlays).filter(([, play]) => play.status !== "chui").map(([idxStr, play]) => {
            const idx = Number(idxStr);
            const canSee = play.status === "revealed" || idx === myIdx;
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
  };

  // tools/engine-entry.ts
  globalThis.TamCucEngine = { TamCucRoom };
})();
