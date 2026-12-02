/*
 * TAM CÚC AGENT — trí tuệ bot dùng chung (chế độ Bot trên trình duyệt + server đánh hộ khi hết giờ).
 *
 * NGUYÊN TẮC CÔNG BẰNG: agent CHỈ nhận đúng gói state_sync mà một người chơi thật nhận được:
 *   - bài trên tay mình (myHand) và lá mình đã úp,
 *   - các lá đã ngửa trên chiếu, quân các nhà đã ăn (công khai), số lá trên tay mỗi nhà.
 * Agent KHÔNG đọc bài của nhà khác, không đọc bài úp / bài chui của người khác.
 * Mọi suy luận (loại trừ, xác suất nhà khác giữ quân to) đều dựa trên các lá chưa lộ.
 *
 * Dùng: const a = TamCucAgent.create(); const act = a.decide(view); // { type, payload } | null
 *       TamCucAgent.sortHand(cards, n) → thứ tự xếp bài gợi ý (bộ ba, đôi, tốt, lẻ)
 */
(function (root) {
  'use strict';

  // ---------------- Bộ bài & bộ hợp lệ (tự chứa, không phụ thuộc engine) ----------------
  var RANKS = [7, 6, 5, 4, 3, 2, 1];
  function deckCounts(n) {
    var m = {};
    RANKS.forEach(function (r) {
      ['red', 'black'].forEach(function (c) { m[r + c] = r === 7 ? 1 : r === 1 ? 5 : 2; });
    });
    if (n === 3) { m['7red'] = 0; m['7black'] = 0; m['6red'] = 1; m['6black'] = 1; m['1black'] = 4; }
    return m;
  }
  function strengthOf(rank, color) { return rank * 2 + (color === 'red' ? 1 : 0); }
  function keyOf(c) { return c.rank + c.color; }

  function classify(cards, n, allowLon) {
    var k = cards.length;
    if (!k) return null;
    var c0 = cards[0];
    var same = cards.every(function (c) { return c.color === c0.color; });
    if (k === 1) return { type: 'single', count: 1, color: c0.color, rank: c0.rank, strength: c0.strength };
    if (k === 2) {
      var lonRank = n === 3 ? 6 : 7;
      if (allowLon && cards[0].rank === lonRank && cards[1].rank === lonRank && cards[0].color !== cards[1].color) return { type: 'ketlon', count: 2, color: 'mixed', rank: lonRank, strength: 99 };
      if (same && cards[1].rank === c0.rank) return { type: 'pair', count: 2, color: c0.color, rank: c0.rank, strength: c0.strength };
      return null;
    }
    if (k === 3 && same) {
      var rs = cards.map(function (c) { return c.rank; }).sort(function (a, b) { return b - a; }).join('');
      if (rs === '765') return { type: 'triple', subType: 'tst', count: 3, color: c0.color, strength: c0.color === 'red' ? 4 : 3 };
      if (rs === '432') return { type: 'triple', subType: 'xpm', count: 3, color: c0.color, strength: c0.color === 'red' ? 2 : 1 };
      return null;
    }
    if ((k === 4 || k === 5) && same && cards.every(function (c) { return c.rank === 1; })) {
      return { type: k === 4 ? 'quad' : 'quint', count: k, color: c0.color, strength: c0.color === 'red' ? 2 : 1 };
    }
    return null;
  }
  function eligibleKet(combo) {
    if (!combo) return false;
    if (combo.type === 'ketlon' || combo.type === 'quad' || combo.type === 'quint') return true;
    if (combo.type === 'pair') return combo.rank <= 4;
    if (combo.type === 'triple') return combo.subType === 'xpm';
    return false;
  }
  function banned(cards, n, banActive) {
    if (!banActive) return false;
    var max = n === 3 ? 4 : 5;
    return cards.some(function (c) { return c.rank > max; });
  }

  /** Mọi bộ cùng số lá có trong tay (không trùng loại) */
  function combosOfSize(hand, size, n) {
    var out = [];
    if (size === 1) return hand.map(function (c) { return { cards: [c], combo: classify([c], n) }; });
    if (size === 2) {
      var seen = {};
      for (var i = 0; i < hand.length; i++) for (var j = i + 1; j < hand.length; j++) {
        var cb = classify([hand[i], hand[j]], n, false);
        if (cb && !seen[cb.rank + cb.color]) { seen[cb.rank + cb.color] = 1; out.push({ cards: [hand[i], hand[j]], combo: cb }); }
      }
      return out;
    }
    if (size === 3) {
      ['red', 'black'].forEach(function (color) {
        [[7, 6, 5], [4, 3, 2]].forEach(function (tr) {
          var picked = tr.map(function (r) { return hand.find(function (c) { return c.color === color && c.rank === r; }); }).filter(Boolean);
          if (picked.length === 3) out.push({ cards: picked, combo: classify(picked, n) });
        });
      });
      return out;
    }
    if (size === 4 || size === 5) {
      ['red', 'black'].forEach(function (color) {
        var tots = hand.filter(function (c) { return c.rank === 1 && c.color === color; });
        if (tots.length >= size) out.push({ cards: tots.slice(0, size), combo: classify(tots.slice(0, size), n) });
      });
    }
    return out;
  }

  // ---------------- XẾP BÀI THEO KINH NGHIỆM ----------------
  // Bộ ba ưu tiên xếp cùng nhau; bộ ba Xe-Pháo-Mã dính đôi: đôi Mã → giữ bộ ba, đôi Xe → giữ đôi Xe, đôi Pháo → 50/50.
  function stableCoin(cards) {
    var h = 0; cards.forEach(function (c) { for (var i = 0; i < c.id.length; i++) h = (h * 31 + c.id.charCodeAt(i)) | 0; });
    return (Math.abs(h) % 2) === 0;
  }
  function groupHand(cards, n) {
    var pool = cards.slice().sort(function (a, b) { return b.strength - a.strength || String(a.id).localeCompare(String(b.id)); });
    var take = function (pred) { var i = pool.findIndex(pred); return i === -1 ? null : pool.splice(i, 1)[0]; };
    var count = function (r, col) { return pool.filter(function (c) { return c.rank === r && c.color === col; }).length; };
    var groups = [];
    ['red', 'black'].forEach(function (col) {
      // Bộ ba Ông / Bà (Tướng-Sỹ-Tượng)
      if (count(7, col) && count(6, col) && count(5, col)) {
        var dupS = count(6, col) >= 2, dupT = count(5, col) >= 2;
        if (!(dupS && dupT)) groups.push({ kind: 'triple', cards: [take(function (c) { return c.rank === 7 && c.color === col; }), take(function (c) { return c.rank === 6 && c.color === col; }), take(function (c) { return c.rank === 5 && c.color === col; })] });
      }
      // Bộ ba đỏ / đen (Xe-Pháo-Mã)
      if (count(4, col) && count(3, col) && count(2, col)) {
        var keepTriple = true;
        if (count(4, col) >= 2) keepTriple = false;                 // dính đôi Xe → ưu tiên đôi Xe
        else if (count(3, col) >= 2) keepTriple = stableCoin(pool);  // dính đôi Pháo → 50/50
        if (keepTriple) groups.push({ kind: 'triple', cards: [take(function (c) { return c.rank === 4 && c.color === col; }), take(function (c) { return c.rank === 3 && c.color === col; }), take(function (c) { return c.rank === 2 && c.color === col; })] });
      }
    });
    // Tốt: Ngũ / Tứ tử để liền, còn lại ghép đôi
    var totGroups = [];
    ['red', 'black'].forEach(function (col) {
      var t = pool.filter(function (c) { return c.rank === 1 && c.color === col; });
      if (t.length >= 4) { t.forEach(function (c) { take(function (x) { return x === c; }); }); totGroups.push({ kind: t.length === 5 ? 'quint' : 'quad', cards: t }); }
    });
    // Đôi (to → nhỏ), kể cả đôi Tốt
    var pairs = [];
    RANKS.forEach(function (r) {
      ['red', 'black'].forEach(function (col) {
        while (count(r, col) >= 2) pairs.push({ kind: 'pair', cards: [take(function (c) { return c.rank === r && c.color === col; }), take(function (c) { return c.rank === r && c.color === col; })] });
      });
    });
    var tots = pool.filter(function (c) { return c.rank === 1; });
    var singles = pool.filter(function (c) { return c.rank !== 1; });
    var out = groups.concat(pairs.filter(function (p) { return p.cards[0].rank !== 1; }), totGroups, pairs.filter(function (p) { return p.cards[0].rank === 1; }));
    if (tots.length) out.push({ kind: 'tots', cards: tots });
    singles.forEach(function (c) { out.push({ kind: 'single', cards: [c] }); });
    return out;
  }
  function sortHand(cards, n) {
    var out = [];
    groupHand(cards, n || 4).forEach(function (g) { g.cards.forEach(function (c) { out.push(c); }); });
    return out;
  }

  // ---------------- ĐÁNH GIÁ TỪ THÔNG TIN CÔNG KHAI ----------------
  function buildKnowledge(view, memory) {
    var n = view.players.length;
    var me = view.youIndex;
    var counts = deckCounts(n);
    var hand = (view.myHand || []).slice();
    var known = {};
    var mark = function (c) { if (c && c.id && c.rank) known[c.id] = c; };
    hand.forEach(mark);
    view.players.forEach(function (p) { (p.wonCardsList || []).forEach(mark); });
    Object.keys(view.trickPlays || {}).forEach(function (k) { (view.trickPlays[k].cards || []).forEach(mark); });
    if (memory) {
      if (memory.round !== view.roundNumber) { memory.round = view.roundNumber; memory.seen = {}; }
      Object.keys(known).forEach(function (id) { memory.seen[id] = known[id]; });
      Object.keys(memory.seen).forEach(function (id) { known[id] = memory.seen[id]; });
    }
    var unseen = {};
    Object.keys(counts).forEach(function (k) { unseen[k] = counts[k]; });
    Object.keys(known).forEach(function (id) { var k = keyOf(known[id]); if (unseen[k] > 0) unseen[k] -= 1; });
    var U = 0; Object.keys(unseen).forEach(function (k) { U += unseen[k]; });
    var oppHands = [];
    view.players.forEach(function (p, i) {
      if (i === me) return;
      var tp = (view.trickPlays || {})[i];
      var hidden = (tp && tp.status === 'facedown' && !(tp.cards || []).length) ? (tp.count || 0) : 0;
      oppHands.push((p.handCount || 0) + hidden);
    });
    var O = oppHands.reduce(function (a, b) { return a + b; }, 0);
    return { n: n, me: me, hand: hand, unseen: unseen, U: Math.max(1, U), O: O, oppHands: oppHands };
  }

  /** Xác suất không nhà nào giữ bộ cùng loại to hơn */
  function winProb(combo, K) {
    if (!combo) return 0;
    if (combo.type === 'ketlon') return 1;
    var pIn = Math.min(1, K.O / K.U);
    var p = 1;
    if (combo.type === 'single') {
      Object.keys(K.unseen).forEach(function (k) {
        var r = Number(k[0]), col = k.slice(1);
        if (strengthOf(r, col) > combo.strength) p *= Math.pow(1 - pIn, K.unseen[k]);
      });
      return p;
    }
    var need = combo.type === 'pair' ? 2 : combo.type === 'triple' ? 3 : combo.count;
    var holdAll = function (copiesNeeded, avail) {
      if (avail < copiesNeeded) return 0;
      var q = 0;
      K.oppHands.forEach(function (h) { q += Math.pow(h / K.U, copiesNeeded); });
      return Math.min(1, q * (avail >= copiesNeeded + 1 ? 1.6 : 1));
    };
    if (combo.type === 'pair') {
      Object.keys(K.unseen).forEach(function (k) {
        var r = Number(k[0]), col = k.slice(1);
        if (strengthOf(r, col) > combo.strength) p *= 1 - holdAll(2, K.unseen[k]);
      });
      return p;
    }
    if (combo.type === 'triple') {
      [['red', [7, 6, 5], 4], ['black', [7, 6, 5], 3], ['red', [4, 3, 2], 2], ['black', [4, 3, 2], 1]].forEach(function (t) {
        if (t[2] <= combo.strength) return;
        var ok = t[1].every(function (r) { return (K.unseen[r + t[0]] || 0) > 0; });
        if (ok) p *= 1 - holdAll(3, 3);
      });
      return p;
    }
    if (combo.type === 'quad' || combo.type === 'quint') {
      if (combo.color === 'red') return 1;
      var avail = K.unseen['1red'] || 0;
      return 1 - holdAll(need, avail);
    }
    return p;
  }

  /** Xác suất bộ của mình to hơn bộ (chưa biết) Nhà Cái úp ra */
  function beatUnknownProb(combo, K) {
    var weaker = 0, total = 0;
    if (combo.type === 'single') {
      Object.keys(K.unseen).forEach(function (k) {
        var s = strengthOf(Number(k[0]), k.slice(1));
        total += K.unseen[k]; if (s < combo.strength) weaker += K.unseen[k];
      });
    } else if (combo.type === 'pair') {
      Object.keys(K.unseen).forEach(function (k) {
        if (K.unseen[k] < 2) return;
        var s = strengthOf(Number(k[0]), k.slice(1));
        total += 1; if (s < combo.strength) weaker += 1;
      });
    } else {
      return combo.color === 'red' ? 0.85 : 0.35;
    }
    return total ? weaker / total : 0.5;
  }

  function cardValue(c) { return c.strength / 15; }

  // ---------------- KẾ HOẠCH KẾT ----------------
  function bestKetPlan(hand, K, view) {
    var n = K.n, best = null;
    var cands = [];
    if (hand.length >= 2) {
      var lonRank = n === 3 ? 6 : 7;
      var lr = hand.find(function (c) { return c.rank === lonRank && c.color === 'red'; });
      var lb = hand.find(function (c) { return c.rank === lonRank && c.color === 'black'; });
      if (lr && lb) cands.push({ cards: [lr, lb], combo: classify([lr, lb], n, true), pts: 12 });
    }
    [2, 3, 4, 5].forEach(function (sz) {
      combosOfSize(hand, sz, n).forEach(function (c) {
        if (!eligibleKet(c.combo)) return;
        var pts = c.combo.type === 'pair' ? (c.combo.rank === 1 && c.combo.color === 'black' ? 9 : 8) : c.combo.type === 'triple' ? 10 : 13;
        cands.push({ cards: c.cards, combo: c.combo, pts: pts });
      });
    });
    cands.forEach(function (c) {
      var safe = winProb(c.combo, K);
      // Kết đôi Tốt đen dễ bị Tốt đỏ đè (bị đè phải đền cả bàn)
      var score = c.pts * (0.35 + 0.65 * safe);
      if (!best || score > best.score) best = { cards: c.cards, combo: c.combo, score: score };
    });
    return best;
  }

  function idsOf(cards) { var s = {}; cards.forEach(function (c) { s[c.id] = 1; }); return s; }
  function overlaps(cards, set) { return cards.some(function (c) { return set[c.id]; }); }

  // ---------------- QUYẾT ĐỊNH ----------------
  function Agent() { this.memory = { round: -1, seen: {} }; }

  Agent.prototype.decide = function (view) {
    if (!view || view.youIndex < 0 || view.viewer && view.viewer !== 'player') return null;
    var can = view.can || {};
    var K = buildKnowledge(view, this.memory);
    var hand = K.hand;
    var n = K.n;
    if (!hand.length && view.phase !== 'reveal_choice') return null;

    // Ăn trắng / Trình làng (nước đầu) — luôn tận dụng
    if (can.trang) return { type: 'declare_trang' };
    if (can.special) {
      var sp = pickSpecial(hand, n, view.rules || {});
      if (sp) return { type: 'declare_special', payload: { cardIds: sp.map(function (c) { return c.id; }) } };
    }
    if (!view.needAction) return null;

    switch (view.phase) {
      case 'lead': return this.lead(view, K);
      case 'follow': return this.follow(view, K);
      case 'reveal_choice': return this.reveal(view, K);
      case 'special_discard': return this.specialDiscard(view, K);
      case 'vay_counter': return this.vayCounter(view, K);
    }
    return null;
  };

  function pickSpecial(hand, n, rules) {
    var red = hand.filter(function (c) { return c.rank === 1 && c.color === 'red'; });
    var black = hand.filter(function (c) { return c.rank === 1 && c.color === 'black'; });
    if (red.length === 5) return red;
    if (black.length === 5) return black;
    if (n === 3 && black.length === 4) return black;
    if (rules.tuTuTrinh !== false) {
      if (red.length === 4) return red;
      if (black.length === 4) return black;
    }
    return null;
  }

  Agent.prototype.lead = function (view, K) {
    var hand = K.hand, n = K.n, can = view.can || {};
    var ban = !!view.firstTurnBanActive;
    var play = function (cards) { return { type: 'play_cards', payload: { cardIds: cards.map(function (c) { return c.id; }) } }; };

    // Nước cuối: cả tay là 1 bộ → hạ Kết luôn
    var whole = classify(hand, n, hand.length === 2);
    if (whole && !banned(hand, n, ban)) return play(hand);
    if (hand.length === 2 && can.haQuan) return { type: 'ha_quan' };

    var plan = bestKetPlan(hand, K, view);
    var planIds = plan ? idsOf(plan.cards) : {};
    var rest = plan ? hand.filter(function (c) { return !planIds[c.id]; }) : hand;

    // Vẩy (Đôi + 1 lẻ / Ba + 1 lẻ)
    if (can.vay) {
      var vay = findVay(hand, n);
      if (vay) {
        var single = vay.single;
        var singleP = winProb(classify([single], n), K);
        // Có Kết và lá lẻ chắc ăn → đánh lẻ trước giữ Cái rồi Kết; còn lại thì Vẩy cho chắc
        if (!(eligibleKet(vay.combo) && singleP > 0.8)) return { type: 'vay' };
      }
    }

    // Còn đúng 1 lá ngoài bộ Kết: đánh lá đó để giữ Cái
    if (plan && rest.length === 1 && !banned(rest, n, ban)) return play(rest);

    var cands = [];
    [1, 2, 3, 4, 5].forEach(function (sz) {
      combosOfSize(hand, sz, n).forEach(function (c) { if (!banned(c.cards, n, ban)) cands.push(c); });
    });
    if (!cands.length) return play([hand.slice().sort(function (a, b) { return a.strength - b.strength; })[0]]);

    var hasTuongRed = hand.some(function (c) { return c.rank === 7 && c.color === 'red'; });
    var hasTuongBlack = hand.some(function (c) { return c.rank === 7 && c.color === 'black'; });
    var hasLon = plan && plan.combo.type === 'ketlon';
    var lonPossibleForOthers = n !== 3 && !hasTuongRed && !hasTuongBlack && (K.unseen['7red'] || 0) > 0 && (K.unseen['7black'] || 0) > 0;
    var late = hand.length <= 4;
    var best = null;
    cands.forEach(function (c) {
      var p = winProb(c.combo, K);
      var score = p * (c.cards.length + 0.6) - (1 - p) * c.cards.reduce(function (a, x) { return a + cardValue(x); }, 0) * 0.35;
      if (plan && overlaps(c.cards, planIds)) score -= 1.6;                  // giữ bộ để Kết về sau
      if (c.combo.type === 'single' && c.cards[0].rank === 7) {
        if (c.cards[0].color === 'red' && !late) score -= 0.9;               // Tướng ông để gần cuối giành Cái
        if (c.cards[0].color === 'black' && !late) score += 0.5;             // Tướng bà đi sớm lấy quyền
      }
      if (c.combo.type === 'single' && c.cards[0].rank === 6 && (lonPossibleForOthers || hasLon) && !late) score -= 0.7; // giữ Sỹ chống/hỗ trợ Kết Lợn
      score += (Math.random() - 0.5) * 0.08;
      if (!best || score > best.score) best = { cards: c.cards, score: score };
    });
    return play(best.cards);
  };

  function findVay(hand, n) {
    if (hand.length === 3) {
      for (var i = 0; i < 3; i++) for (var j = i + 1; j < 3; j++) {
        var cb = classify([hand[i], hand[j]], n, false);
        if (cb && cb.type === 'pair') return { cards: [hand[i], hand[j]], combo: cb, single: hand.filter(function (_, k) { return k !== i && k !== j; })[0] };
      }
    }
    if (hand.length === 4) {
      for (var s = 0; s < 4; s++) {
        var tri = hand.filter(function (_, k) { return k !== s; });
        var c3 = classify(tri, n, false);
        if (c3 && c3.type === 'triple') return { cards: tri, combo: c3, single: hand[s] };
      }
    }
    return null;
  }

  Agent.prototype.follow = function (view, K) {
    var hand = K.hand, n = K.n;
    var lc = view.leadCombo || {};
    var need = lc.count || 1;
    var type = lc.type || (need === 1 ? 'single' : need === 2 ? 'pair' : need === 3 ? 'triple' : need === 4 ? 'quad' : 'quint');
    var ban = !!view.firstTurnBanActive;
    var play = function (cards) { return { type: 'play_cards', payload: { cardIds: cards.map(function (c) { return c.id; }) } }; };
    if (hand.length <= need) return play(hand.slice(0, need));

    var plan = bestKetPlan(hand, K, view);
    var planIds = plan ? idsOf(plan.cards) : {};
    var leader = view.leadPlayerIdx;
    var leaderLeft = view.players[leader] ? view.players[leader].handCount : 9;
    var ketThreat = leaderLeft > 0 && leaderLeft <= 3;               // Nhà Cái sắp Kết → bắt bằng Hàng Đỏ kẻo bị Đền
    var afterMine = hand.length - need;
    var lonThreat = n !== 3 && leaderLeft === 2 && (K.unseen['7red'] || 0) > 0 && (K.unseen['7black'] || 0) > 0;

    var options = [];
    combosOfSize(hand, need, n).forEach(function (c) {
      if (c.combo.type !== type || banned(c.cards, n, ban)) return;
      var p = beatUnknownProb(c.combo, K);
      var gain = need + 0.6;
      if (plan && afterMine === plan.cards.length && !overlaps(c.cards, planIds)) gain += 3; // giành Cái đúng lúc để Kết
      var cost = (1 - p) * c.cards.reduce(function (a, x) { return a + cardValue(x); }, 0) * 0.6;
      if (plan && overlaps(c.cards, planIds) && afterMine > 0) cost += 1.4;
      var score = p * gain - cost;
      var redBlocker = c.combo.color === 'red' && !(c.combo.type === 'single' && c.combo.rank === 5);
      if ((ketThreat && redBlocker) || lonThreat) score += 2.2;
      score += (Math.random() - 0.5) * 0.06;
      options.push({ cards: c.cards, score: score });
    });
    // Phương án bỏ rác: lá giá trị thấp, ngoài bộ Kết, ưu tiên giữ đôi/bộ
    var groups = groupHand(hand, n);
    var inGroup = {};
    groups.forEach(function (g) { if (g.kind !== 'single' && g.kind !== 'tots') g.cards.forEach(function (c) { inGroup[c.id] = g.kind; }); });
    var junk = hand.slice().sort(function (a, b) {
      var pa = (planIds[a.id] ? 3 : 0) + (inGroup[a.id] ? 1 : 0) + cardValue(a);
      var pb = (planIds[b.id] ? 3 : 0) + (inGroup[b.id] ? 1 : 0) + cardValue(b);
      return pa - pb;
    }).slice(0, need);
    var junkScore = -junk.reduce(function (a, x) { return a + cardValue(x) * 0.25 + (planIds[x.id] ? 1.5 : 0); }, 0);
    options.push({ cards: junk, score: junkScore });
    options.sort(function (a, b) { return b.score - a.score; });
    return play(options[0].cards);
  };

  Agent.prototype.reveal = function (view, K) {
    var me = K.me, n = K.n;
    var tp = (view.trickPlays || {})[me];
    var lc = view.leadCombo;
    if (!tp || !tp.cards || !tp.cards.length || !lc) return { type: 'reveal_decision', payload: { flip: false } };
    var mine = classify(tp.cards, n, tp.cards.length === 2);
    var ok = mine && mine.type === lc.type && !banned(tp.cards, n, !!view.firstTurnBanActive);
    var best = -1;
    Object.keys(view.trickPlays).forEach(function (k) {
      var p = view.trickPlays[k];
      if (Number(k) === me || p.status !== 'revealed' || !p.combo) return;
      if (p.combo.type === lc.type && p.combo.strength > best) best = p.combo.strength;
    });
    return { type: 'reveal_decision', payload: { flip: !!(ok && mine.strength > best) } };
  };

  Agent.prototype.specialDiscard = function (view, K) {
    var hand = K.hand, n = K.n, ps = view.pendingSpecial || {};
    var need = ps.count || 4;
    if (ps.color === 'black' && !(n === 3 && ps.kind === 'quad')) {
      var red = hand.filter(function (c) { return c.rank === 1 && c.color === 'red'; });
      if (red.length >= need && ps.counterIdx === null) return { type: 'special_discard', payload: { cardIds: red.slice(0, need).map(function (c) { return c.id; }) } };
    }
    var plan = bestKetPlan(hand, K, view);
    var planIds = plan ? idsOf(plan.cards) : {};
    var junk = hand.slice().sort(function (a, b) { return (planIds[a.id] ? 2 : 0) + cardValue(a) - ((planIds[b.id] ? 2 : 0) + cardValue(b)); }).slice(0, need);
    return { type: 'special_discard', payload: { cardIds: junk.map(function (c) { return c.id; }) } };
  };

  Agent.prototype.vayCounter = function (view, K) {
    var hand = K.hand, n = K.n, lc = view.leadCombo || {};
    var need = lc.count || 2;
    var top = hand.slice().sort(function (a, b) { return b.strength - a.strength; })[0];
    var beats = combosOfSize(hand, need, n).filter(function (c) { return c.combo.type === lc.type && c.combo.strength > (lc.strength || 0); });
    if (beats.length) {
      // Ưu tiên bộ đè không dùng lá mạnh nhất (giữ lá mạnh nhất cho nước cuối)
      beats.sort(function (a, b) { return (a.cards.indexOf(top) === -1 ? 0 : 1) - (b.cards.indexOf(top) === -1 ? 0 : 1) || a.combo.strength - b.combo.strength; });
      return { type: 'vay_counter', payload: { cardIds: beats[0].cards.map(function (c) { return c.id; }) } };
    }
    var keep = top;
    var drop = hand.filter(function (c) { return c !== keep; }).slice(0, need);
    return { type: 'vay_counter', payload: { cardIds: drop.map(function (c) { return c.id; }) } };
  };

  root.TamCucAgent = {
    version: '2.4.0',
    create: function () { return new Agent(); },
    sortHand: sortHand,
    groupHand: groupHand,
    classify: classify
  };
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
