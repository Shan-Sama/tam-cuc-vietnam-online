// ============================================================
// LUẬT TAM CÚC CHUẨN PHÍA SERVER (dùng chung cho Durable Object)
// ============================================================
export type CardColor = 'red' | 'black';

export interface Card {
  id: string;
  rank: number; // 7=Tướng, 6=Sỹ, 5=Tượng, 4=Xe, 3=Pháo, 2=Mã, 1=Tốt
  key: string;
  han: string;
  color: CardColor;
  short: string;
  name: string;
  strength: number;
}

export type ComboType = 'single' | 'pair' | 'triple' | 'quad' | 'quint' | 'ketlon' | 'soquantu' | 'trang';

export interface Combo {
  type: ComboType;
  subType?: 'tst' | 'xpm';
  count: number;
  color: CardColor | 'mixed';
  rank?: number;
  strength: number;
  label: string;
}

export interface RoomRules {
  bocCai: boolean;
  firstTurnBan: boolean;
  trinhLangCounts1: boolean;
  tuTuTrinh: boolean;
  vay: boolean;
  epKet: boolean;
  soQuanTu: boolean;
  den: boolean;
  anTrang: boolean;
}

export const DEFAULT_RULES: RoomRules = {
  bocCai: true, firstTurnBan: true, trinhLangCounts1: true, tuTuTrinh: true,
  vay: true, epKet: true, soQuanTu: true, den: true, anTrang: true
};

/** Bộ 3 giá trị theo số người: [Tay 2, Tay 3, Tay 4] */
export type ByPlayers = [number, number, number];

export type KetKey = 'totDen' | 'doiKhac' | 'boBa' | 'tuDen' | 'tuDo' | 'nguDen' | 'nguDo' | 'trangDen' | 'trangDo' | 'lon';
export const KET_KEYS: KetKey[] = ['totDen', 'doiKhac', 'boBa', 'tuDen', 'tuDo', 'nguDen', 'nguDo', 'trangDen', 'trangDo', 'lon'];

export interface AdminScoringConfig {
  version: 3;
  /** Truyền thống: điểm Kết k theo Tay 2 / Tay 3 / Tay 4 */
  trad: Record<KetKey, ByPlayers>;
  /** Hiện đại: điểm thưởng mỗi nhà (dùng chung cho mọi số người) */
  mod: Record<KetKey, number>;
}

export const DEFAULT_ADMIN_CFG: AdminScoringConfig = {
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

const clampPts = (v: unknown, def: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(99, n)) : def;
};

/** Chuẩn hoá cấu hình điểm (bỏ cấu hình cũ dạng phẳng, giữ giá trị hợp lệ) */
export function normalizeAdminCfg(input: unknown): AdminScoringConfig {
  const src = (input && typeof input === 'object' && (input as { version?: number }).version === 3) ? input as AdminScoringConfig : null;
  const out: AdminScoringConfig = JSON.parse(JSON.stringify(DEFAULT_ADMIN_CFG));
  if (!src) return out;
  for (const k of KET_KEYS) {
    const t = src.trad?.[k];
    if (Array.isArray(t)) out.trad[k] = [0, 1, 2].map(i => clampPts(t[i], out.trad[k][i])) as ByPlayers;
    if (src.mod && k in src.mod) out.mod[k] = clampPts(src.mod[k], out.mod[k]);
  }
  return out;
}

/** Mức Bình (trung bình) mỗi nhà để tính ván thường: Tay 2 = 8 lá, Tay 3 = 3 lá, Tay 4 = 2 lá */
export const BINH: Record<number, number> = { 2: 8, 3: 3, 4: 2 };
/** Số lá trên tay mỗi nhà */
export const HAND_SIZE: Record<number, number> = { 2: 16, 3: 9, 4: 8 };

/**
 * Tên gọi dân gian (dùng cho thoại & hiển thị ngẫu nhiên). Tên đầu tiên là tên hiển thị chính.
 * Tượng còn gọi là Tịnh. Bàn 3 người: Sỹ đỏ = Sỹ ông, Sỹ đen = Sỹ bà.
 */
export const CARD_ALIASES: Record<string, { red: string[]; black: string[] }> = {
  tuong:  { red: ['Tướng ông'], black: ['Tướng bà'] },
  si:     { red: ['Sỹ điều', 'Sỹ đỏ', 'Sỹ hồng'], black: ['Sỹ thâm', 'Sỹ đen', 'Sỹ mù'] },
  tuongv: { red: ['Tượng hồng', 'Tượng đỏ', 'Tượng vàng', 'Tịnh hồng'], black: ['Tượng thâm', 'Tượng đen', 'Tượng mù', 'Tịnh thâm'] },
  xe:     { red: ['Xe hồng', 'Xe đỏ'], black: ['Xe đen'] },
  phao:   { red: ['Pháo hồng', 'Pháo đỏ'], black: ['Pháo đen'] },
  ma:     { red: ['Mã hồng', 'Mã đỏ'], black: ['Mã đen', 'Mã mù'] },
  tot:    { red: ['Tốt đỏ'], black: ['Tốt đen'] }
};
export const THREE_PLAYER_SI_NAMES = { red: 'Sỹ ông', black: 'Sỹ bà' };

/** Ghép "Kết" trước tên bộ mà không bị lặp ("Kết Kết Lợn") */
export function ketName(label: string): string {
  return /^kết\b/i.test(label) ? label : 'Kết ' + label;
}

const RANKS = [
  { rank: 7, key: 'tuong',  han: '將', redName: 'Tướng ông', blackName: 'Tướng bà',  short: 'Tướng', count: 1 },
  { rank: 6, key: 'si',     han: '士', redName: 'Sỹ điều',   blackName: 'Sỹ thâm',   short: 'Sỹ',    count: 2 },
  { rank: 5, key: 'tuongv', han: '象', redName: 'Tượng hồng',blackName: 'Tượng thâm',short: 'Tượng', count: 2 },
  { rank: 4, key: 'xe',     han: '車', redName: 'Xe hồng',   blackName: 'Xe đen',    short: 'Xe',    count: 2 },
  { rank: 3, key: 'phao',   han: '砲', redName: 'Pháo hồng', blackName: 'Pháo đen',  short: 'Pháo',  count: 2 },
  { rank: 2, key: 'ma',     han: '馬', redName: 'Mã hồng',   blackName: 'Mã đen',    short: 'Mã',    count: 2 },
  { rank: 1, key: 'tot',    han: '卒', redName: 'Tốt đỏ',    blackName: 'Tốt đen',   short: 'Tốt',   count: 5 }
];

/**
 * Bàn 3 người bỏ đúng 5 lá: Tướng Đỏ, Tướng Đen, 1 Sỹ Đỏ, 1 Sỹ Đen, 1 Tốt Đen
 * → còn 27 lá, mỗi nhà 9 lá. Tốt Đen chỉ còn 4 lá (Tứ tử Đen = đủ bộ → Trình làng & Cướp cái),
 * Tốt Đỏ vẫn 5 lá (Tứ tử Đỏ không cướp cái, Ngũ tử Đỏ mới cướp cái).
 */
export const THREE_PLAYER_REMOVED: Array<{ rank: number; color: CardColor }> = [
  { rank: 7, color: 'red' },
  { rank: 7, color: 'black' },
  { rank: 6, color: 'red' },
  { rank: 6, color: 'black' },
  { rank: 1, color: 'black' }
];

export function buildDeck(playerCount: number): Card[] {
  const deck: Card[] = [];
  let uid = 1;
  for (const r of RANKS) {
    for (const color of ['red', 'black'] as CardColor[]) {
      for (let i = 0; i < r.count; i++) {
        deck.push({
          id: 'c_' + (uid++),
          rank: r.rank,
          key: r.key,
          han: r.han,
          color,
          short: r.short,
          name: (playerCount === 3 && r.key === 'si') ? THREE_PLAYER_SI_NAMES[color] : (color === 'red' ? r.redName : r.blackName),
          strength: r.rank * 2 + (color === 'red' ? 1 : 0)
        });
      }
    }
  }
  if (playerCount === 3) {
    for (const spec of THREE_PLAYER_REMOVED) {
      const idx = deck.findIndex(c => c.rank === spec.rank && c.color === spec.color);
      if (idx !== -1) deck.splice(idx, 1);
    }
  }
  return deck;
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function sortHand(cards: Card[]): Card[] {
  return cards.slice().sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id));
}

export function isKetLonPair(cards: Card[], playerCount: number): boolean {
  if (cards.length !== 2) return false;
  const targetRank = playerCount === 3 ? 6 : 7;
  return cards[0].rank === targetRank && cards[1].rank === targetRank && cards[0].color !== cards[1].color;
}

export function classifyCombo(cards: Card[], playerCount = 4, allowKetLon = false): Combo | null {
  const n = cards.length;
  if (n === 0) return null;
  const c0 = cards[0];
  const sameColor = cards.every(c => c.color === c0.color);
  const colorName = c0.color === 'red' ? 'Đỏ' : 'Đen';

  if (n === 1) {
    return { type: 'single', count: 1, color: c0.color, rank: c0.rank, strength: c0.strength, label: c0.name };
  }
  if (n === 2) {
    if (allowKetLon && isKetLonPair(cards, playerCount)) {
      return { type: 'ketlon', count: 2, color: 'mixed', rank: c0.rank, strength: 99, label: 'Kết Lợn' };
    }
    if (sameColor && cards[1].rank === c0.rank) {
      return { type: 'pair', count: 2, color: c0.color, rank: c0.rank, strength: c0.strength, label: 'Đôi ' + c0.name };
    }
    return null;
  }
  if (n === 3 && sameColor) {
    const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
    if (ranks[0] === 7 && ranks[1] === 6 && ranks[2] === 5) {
      return { type: 'triple', subType: 'tst', count: 3, color: c0.color, strength: c0.color === 'red' ? 4 : 3, label: c0.color === 'red' ? 'Bộ ba Ông' : 'Bộ ba Bà' };
    }
    if (ranks[0] === 4 && ranks[1] === 3 && ranks[2] === 2) {
      return { type: 'triple', subType: 'xpm', count: 3, color: c0.color, strength: c0.color === 'red' ? 2 : 1, label: c0.color === 'red' ? 'Bộ ba đỏ' : 'Bộ ba đen' };
    }
    return null;
  }
  if (n === 4 && sameColor && cards.every(c => c.rank === 1)) {
    return { type: 'quad', count: 4, color: c0.color, strength: c0.color === 'red' ? 2 : 1, label: 'Tứ tử ' + colorName };
  }
  if (n === 5 && sameColor && cards.every(c => c.rank === 1)) {
    return { type: 'quint', count: 5, color: c0.color, strength: c0.color === 'red' ? 2 : 1, label: 'Ngũ tử ' + colorName };
  }
  return null;
}

/** Chỉ tính Kết từ Xe Hồng trở xuống (Đôi Tốt đen → Đôi Xe hồng, Bộ ba Xe-Pháo-Mã, Tứ/Ngũ tử) và Kết Lợn */
export function isEligibleKetCombo(combo: Combo | null): boolean {
  if (!combo) return false;
  if (combo.type === 'ketlon') return true;
  if (combo.type === 'pair') return (combo.rank ?? 0) <= 4;
  if (combo.type === 'triple') return combo.subType === 'xpm';
  if (combo.type === 'quad' || combo.type === 'quint') return true;
  return false;
}

export function maxAllowedRankOnFirstTurn(playerCount: number): number {
  return playerCount === 3 ? 4 : 5;
}

export function violatesFirstTurnBan(cards: Card[], playerCount: number, banActive: boolean): boolean {
  if (!banActive) return false;
  const maxRank = maxAllowedRankOnFirstTurn(playerCount);
  return cards.some(c => c.rank > maxRank);
}

export interface SpecialInfo {
  kind: 'quad' | 'quint';
  color: CardColor;
  cards: Card[];
  label: string;
  stealsDealer: boolean;
}

/**
 * Tìm bộ Trình làng trên tay:
 * - Ngũ tử (Đỏ/Đen): luôn được trình & cướp cái.
 * - Bàn 3 người: Tứ tử Đen là đủ bộ (chỉ còn 4 Tốt Đen) → luôn được trình & cướp cái.
 * - Tứ tử khác: chỉ khi bật "Tứ tử trình làng" và không cướp cái.
 */
export function findSpecial(hand: Card[], playerCount: number, tuTuTrinh: boolean): SpecialInfo | null {
  const red = hand.filter(c => c.rank === 1 && c.color === 'red');
  const black = hand.filter(c => c.rank === 1 && c.color === 'black');
  if (red.length === 5) return { kind: 'quint', color: 'red', cards: red, label: 'Ngũ tử Đỏ', stealsDealer: true };
  if (black.length === 5) return { kind: 'quint', color: 'black', cards: black, label: 'Ngũ tử Đen', stealsDealer: true };
  if (playerCount === 3 && black.length === 4) return { kind: 'quad', color: 'black', cards: black, label: 'Tứ tử Đen', stealsDealer: true };
  if (tuTuTrinh) {
    if (red.length === 4) return { kind: 'quad', color: 'red', cards: red, label: 'Tứ tử Đỏ', stealsDealer: false };
    if (black.length === 4) return { kind: 'quad', color: 'black', cards: black, label: 'Tứ tử Đen', stealsDealer: false };
  }
  return null;
}

/**
 * Kiểm tra bộ người chơi tự chọn để Trình làng: phải là Tứ tử / Ngũ tử cùng màu.
 * - Ngũ tử: luôn được trình & cướp cái.
 * - Bàn 3 người: Tứ tử Đen (đủ 4 Tốt Đen) luôn được trình & cướp cái.
 * - Tứ tử khác: cần bật "Tứ tử trình làng", không cướp cái (kể cả khi tách 4 lá từ Ngũ tử).
 */
export function validateSpecialSelection(cards: Card[], playerCount: number, tuTuTrinh: boolean): { combo: Combo; steals: boolean } | null {
  const combo = classifyCombo(cards, playerCount, false);
  if (!combo || (combo.type !== 'quad' && combo.type !== 'quint')) return null;
  if (combo.type === 'quint') return { combo, steals: true };
  if (playerCount === 3 && combo.color === 'black') return { combo, steals: true };
  if (!tuTuTrinh) return null;
  return { combo, steals: false };
}

/** Trên tay có ít nhất 1 bộ được phép Trình làng không */
export function hasAnySpecial(hand: Card[], playerCount: number, tuTuTrinh: boolean): boolean {
  for (const color of ['red', 'black'] as CardColor[]) {
    const tots = hand.filter(c => c.rank === 1 && c.color === color).length;
    if (tots >= 5) return true;
    if (tots >= 4 && (tuTuTrinh || (playerCount === 3 && color === 'black'))) return true;
  }
  return false;
}

export function comboStealsDealer(combo: Combo | null, playerCount: number): boolean {
  if (!combo) return false;
  if (combo.type === 'quint') return true;
  return playerCount === 3 && combo.type === 'quad' && combo.color === 'black';
}

/**
 * Vẩy: Nhà Cái còn đúng 1 bộ + 1 lá lẻ.
 * - 3 lá = Đôi + 1 lẻ → Vẩy Đôi
 * - 4 lá = Bộ ba (Tướng-Sỹ-Tượng hoặc Xe-Pháo-Mã) + 1 lẻ → Vẩy Ba
 */
export function findVay(hand: Card[], playerCount: number): { cards: Card[]; combo: Combo; single: Card } | null {
  if (hand.length === 3) {
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        const pair = [hand[i], hand[j]];
        const combo = classifyCombo(pair, playerCount, false);
        if (combo && combo.type === 'pair') return { cards: pair, combo, single: hand.find((_, k) => k !== i && k !== j)! };
      }
    }
  }
  if (hand.length === 4) {
    for (let skip = 0; skip < 4; skip++) {
      const tri = hand.filter((_, k) => k !== skip);
      const combo = classifyCombo(tri, playerCount, false);
      if (combo && combo.type === 'triple') return { cards: tri, combo, single: hand[skip] };
    }
  }
  return null;
}
/** Giữ tên cũ cho tương thích */
export function findVayPair(hand: Card[], playerCount: number) {
  const v = findVay(hand, playerCount);
  return v ? { pair: v.cards, combo: v.combo, single: v.single } : null;
}

/** Toàn bộ bài chia ra cùng 1 màu (toàn Đỏ hoặc toàn Đen) */
export function monoColorOf(cards: Card[] | undefined): CardColor | null {
  if (!cards || cards.length === 0) return null;
  const c0 = cards[0].color;
  return cards.every(c => c.color === c0) ? c0 : null;
}

export function getAllCombosOfSize(hand: Card[], size: number, playerCount: number): Array<{ cards: Card[]; combo: Combo }> {
  const results: Array<{ cards: Card[]; combo: Combo }> = [];
  if (size === 1) return hand.map(c => ({ cards: [c], combo: classifyCombo([c], playerCount)! }));
  if (size === 2) {
    const seen = new Set<string>();
    for (let i = 0; i < hand.length; i++) {
      for (let j = i + 1; j < hand.length; j++) {
        const pair = [hand[i], hand[j]];
        const combo = classifyCombo(pair, playerCount, false);
        if (combo) {
          const k = combo.rank + '_' + combo.color;
          if (!seen.has(k)) { seen.add(k); results.push({ cards: pair, combo }); }
        }
      }
    }
    return results;
  }
  if (size === 3) {
    for (const color of ['red', 'black'] as CardColor[]) {
      for (const tr of [[7, 6, 5], [4, 3, 2]]) {
        const picked = tr.map(r => hand.find(c => c.color === color && c.rank === r)).filter(Boolean) as Card[];
        if (picked.length === 3) results.push({ cards: picked, combo: classifyCombo(picked, playerCount)! });
      }
    }
    return results;
  }
  if (size === 4 || size === 5) {
    for (const color of ['red', 'black'] as CardColor[]) {
      const tots = hand.filter(c => c.rank === 1 && c.color === color);
      if (tots.length >= size) results.push({ cards: tots.slice(0, size), combo: classifyCombo(tots.slice(0, size), playerCount)! });
    }
  }
  return results;
}

export function pickWeakestCards(hand: Card[], count: number): Card[] {
  return hand.slice().sort((a, b) => a.strength - b.strength).slice(0, count);
}

export function ketKeyOf(combo: Combo): KetKey | null {
  if (combo.type === 'ketlon') return 'lon';
  if (combo.type === 'pair') return (combo.rank === 1 && combo.color === 'black') ? 'totDen' : 'doiKhac';
  if (combo.type === 'triple') return 'boBa';
  if (combo.type === 'quad') return combo.color === 'black' ? 'tuDen' : 'tuDo';
  if (combo.type === 'quint') return combo.color === 'black' ? 'nguDen' : 'nguDo';
  return null;
}

const pIdx = (n: number) => Math.max(0, Math.min(2, n - 2));

export function getTraditionalKetPoints(combo: Combo, playerCount: number, c: AdminScoringConfig): number {
  const k = ketKeyOf(combo);
  return k ? c.trad[k][pIdx(playerCount)] : 0;
}

export function getModernKetBonus(combo: Combo, playerCount: number, c: AdminScoringConfig): number {
  const k = ketKeyOf(combo);
  return k ? c.mod[k] : 0;
}

export interface ScoreInput {
  n: number;
  won: number[];                 // số quân ăn của từng nhà
  names: string[];
  mode: 'traditional' | 'modern';
  cfg: AdminScoringConfig;
  ket: { winnerIdx: number; combo: Combo; payerIdx: number | null; payerKind: 'de' | 'den' | null; isOverridden: boolean } | null;
  trang: { playerIdx: number; color: CardColor } | null;
}

export interface ScoreResult { scores: number[]; notes: string[]; summary: string; }

/**
 * Tính điểm 1 ván — luôn zero-sum (tổng cả bàn = 0).
 * Truyền thống: mỗi nhà thua trả (k − số quân ăn) cho nhà thắng → S_thắng = (n−1)k + a − T = (n−1)(k−x) + (a−x).
 * Đè Tốt Đỏ / Đền: nhà bị phạt trả thay cả bàn phần Kết (n−1)(k−x); các nhà khác chỉ tính được/thiếu so với Bình.
 * Hiện đại: (quân ăn − Bình) ± điểm thưởng; nhà bị phạt trả thay (n−1)×thưởng.
 */
export function computeRoundScores(inp: ScoreInput): ScoreResult {
  const { n, won, names, mode, cfg, ket, trang } = inp;
  const x = BINH[n] ?? 2;
  const scores = won.map(c => c - x);
  const notes = won.map(c => `Ăn ${c} • Bình ${x}`);
  let summary = '';

  if (trang) {
    const w = trang.playerIdx;
    const key: KetKey = trang.color === 'black' ? 'trangDen' : 'trangDo';
    const colorName = trang.color === 'black' ? 'Toàn Đen' : 'Toàn Đỏ';
    if (mode === 'traditional') {
      const k = cfg.trad[key][pIdx(n)];
      for (let i = 0; i < n; i++) { scores[i] = i === w ? (n - 1) * k : -k; notes[i] = i === w ? `Ăn trắng ${colorName} (+${(n - 1) * k})` : `Trả ăn trắng (-${k})`; }
      summary = `${names[w]} ĂN TRẮNG ${colorName.toUpperCase()} (${k}đ/nhà)`;
    } else {
      const b = cfg.mod[key];
      for (let i = 0; i < n; i++) { scores[i] = i === w ? (n - 1) * (x + b) : -(x + b); notes[i] = i === w ? `Ăn trắng: Bình +${(n - 1) * x}, thưởng +${(n - 1) * b}` : `Trả ăn trắng (-${x + b})`; }
      summary = `${names[w]} ĂN TRẮNG ${colorName.toUpperCase()} (+${b}đ/nhà)`;
    }
    return { scores, notes, summary };
  }

  if (!ket) return { scores, notes, summary: '' };

  const w = ket.winnerIdx;
  const label = ket.combo.label;
  if (mode === 'traditional') {
    const k = getTraditionalKetPoints(ket.combo, n, cfg);
    if (ket.payerIdx === null) {
      let gain = 0;
      for (let i = 0; i < n; i++) {
        if (i === w) continue;
        const pay = k - won[i];
        scores[i] = -pay;
        notes[i] = pay >= 0 ? `Thua Kết: ${k} − ${won[i]} = −${pay}` : `Ăn dư Kết (+${-pay})`;
        gain += pay;
      }
      scores[w] = gain;
      notes[w] = `Thắng ${label} (k=${k}, +${gain})`;
      summary = `${names[w]} ${ket.isOverridden ? 'Đè ' + label : ketName(label)} (${k}đ)`;
    } else {
      const P = ket.payerIdx;
      const bonus = Math.max(0, (n - 1) * (k - x));
      scores[w] += bonus;
      scores[P] -= bonus;
      notes[w] = `Thắng ${label}: Bình ${won[w] - x >= 0 ? '+' : ''}${won[w] - x}, Kết +${bonus}`;
      notes[P] = `${ket.payerKind === 'de' ? 'Bị đè, đền' : 'Bị ĐỀN, trả'} Kết cả bàn −${bonus} • Bình ${won[P] - x >= 0 ? '+' : ''}${won[P] - x}`;
      for (let i = 0; i < n; i++) if (i !== w && i !== P) notes[i] = `Được đền Kết • Bình ${won[i] - x >= 0 ? '+' : ''}${won[i] - x}`;
      summary = ket.payerKind === 'de'
        ? `${names[w]} Đè ${label} — ${names[P]} đền cả bàn (${bonus}đ)`
        : `${names[w]} ${ketName(label)} — ${names[P]} bị ĐỀN (${bonus}đ)`;
    }
  } else {
    const b = getModernKetBonus(ket.combo, n, cfg);
    const total = b * (n - 1);
    scores[w] += total; notes[w] += ` • Kết +${total}`;
    if (ket.payerIdx === null) {
      for (let i = 0; i < n; i++) if (i !== w) { scores[i] -= b; notes[i] += ` • Kết −${b}`; }
      summary = `${names[w]} ${ket.isOverridden ? 'Đè ' + label : ketName(label)} (+${b}đ/nhà)`;
    } else {
      const P = ket.payerIdx;
      scores[P] -= total; notes[P] += ` • ${ket.payerKind === 'de' ? 'Bị đè' : 'Bị ĐỀN'} −${total}`;
      summary = `${names[w]} ${ket.payerKind === 'de' ? 'Đè ' + label : ketName(label)} — ${names[P]} ${ket.payerKind === 'de' ? 'đền' : 'bị ĐỀN'} ${total}đ`;
    }
  }
  return { scores, notes, summary };
}


// ============================================================
// LUẬT ĐỀN (truy hồi từ nước gần Kết nhất)
// ============================================================
export interface TrickLogEntry {
  trick: number;
  leadIdx: number;
  winnerIdx: number;
  winCombo: Combo;
  /** Bài trên tay từng nhà lúc bắt đầu lượt (trước khi đánh) */
  hands: Record<number, Card[]>;
  banActive: boolean;
}

/** Bộ chặn được tính Đền: Hàng Đỏ (riêng đơn Tượng đỏ không tính; Đôi Tượng đỏ vẫn tính). Kết Lợn: mọi quân. */
export function isDenBlocker(combo: Combo, isKetLon: boolean): boolean {
  if (isKetLon) return true;
  if (combo.color !== 'red') return false;
  if (combo.type === 'single' && combo.rank === 5) return false;
  return true;
}

/** Quân Hàng Đỏ cao đã xả sớm (Tướng ông, Sỹ đỏ; Đôi Tượng đỏ / Đôi Sỹ đỏ). Đơn Tượng đỏ không tính. */
function isEarlyHighRed(combo: Combo): boolean {
  if (combo.color !== 'red') return false;
  if (combo.type === 'single') return (combo.rank ?? 0) >= 6;
  if (combo.type === 'pair') return (combo.rank ?? 0) >= 5;
  return false;
}

/**
 * Tìm nhà bị Đền khi Nhà B Kết thành công (không bị đè).
 * 1) Truy hồi từ nước gần Kết nhất trở về trước (chỉ trong chuỗi các nước B liên tục giữ Cái):
 *    ở mỗi nước, nhà nào cầm bộ chặn (to hơn bộ B dùng giành Cái) mà không ra bắt → bị đền.
 *    Nhiều nhà cùng nước: ai giữ bộ to hơn bị đền trước; bằng nhau tính vòng từ nhà gọi nước đó.
 * 2) Không có thì xét nhà đã xả Hàng Đỏ cao ăn sớm ở các nước trước, để B dùng bộ cùng loại nhỏ hơn giành Cái.
 */
export function findDenPayer(n: number, ketWinner: number, isKetLon: boolean, log: TrickLogEntry[]): { payerIdx: number; reason: string } | null {
  const streak: number[] = [];
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].winnerIdx === ketWinner) streak.push(i); else break;
  }
  if (!streak.length) return null;
  const ccwDist = (pid: number, start: number) => { const d = (pid - start + n) % n; return d === 0 ? n : d; };
  for (const ti of streak) {
    const t = log[ti];
    const cands: Array<{ pid: number; strength: number; label: string }> = [];
    for (let pid = 0; pid < n; pid++) {
      if (pid === ketWinner) continue;
      const snap = t.hands[pid] || [];
      const blockers = getAllCombosOfSize(snap, t.winCombo.count, n)
        .filter(c => c.combo.type === t.winCombo.type && c.combo.strength > t.winCombo.strength && isDenBlocker(c.combo, isKetLon) && !violatesFirstTurnBan(c.cards, n, t.banActive))
        .sort((a, b) => b.combo.strength - a.combo.strength);
      if (blockers.length) cands.push({ pid, strength: blockers[0].combo.strength, label: blockers[0].combo.label });
    }
    if (cands.length) {
      cands.sort((a, b) => b.strength - a.strength || ccwDist(a.pid, t.leadIdx) - ccwDist(b.pid, t.leadIdx));
      return { payerIdx: cands[0].pid, reason: `cầm ${cands[0].label} không bắt ${t.winCombo.label} (lượt ${t.trick})` };
    }
  }
  for (const ti of streak) {
    const t = log[ti];
    const early = log.slice(0, ti)
      .filter(e => e.winnerIdx !== ketWinner && e.winCombo.type === t.winCombo.type && e.winCombo.strength > t.winCombo.strength && (isKetLon || isEarlyHighRed(e.winCombo)))
      .sort((a, b) => b.winCombo.strength - a.winCombo.strength || ccwDist(a.winnerIdx, t.leadIdx) - ccwDist(b.winnerIdx, t.leadIdx));
    if (early.length) {
      return { payerIdx: early[0].winnerIdx, reason: `xả ${early[0].winCombo.label} sớm (lượt ${early[0].trick}) để ${t.winCombo.label} giành Cái` };
    }
  }
  return null;
}
