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

export interface AdminScoringConfig {
  tradTotDen: number; tradDoiKhac: number; tradBoBa: number;
  tradTuDen: number; tradTuDo: number; tradNguDen: number; tradNguDo: number;
  tradLon24: number; tradLon3: number;
  modTotDen: number; modDoiKhac: number; modBoBa: number;
  modTuTu: number; modNguDen: number; modNguDo: number;
  modLon24: number; modLon3: number; modDeMult: number;
  // Ăn trắng đặc biệt: số lá mỗi nhà phải trả
  trangDen3: number; trangDen4: number; trangDo3: number; trangDo4: number;
}

export const DEFAULT_ADMIN_CFG: AdminScoringConfig = {
  tradTotDen: 8, tradDoiKhac: 4, tradBoBa: 6,
  tradTuDen: 8, tradTuDo: 6, tradNguDen: 10, tradNguDo: 8,
  tradLon24: 8, tradLon3: 9,
  modTotDen: 4, modDoiKhac: 2, modBoBa: 3,
  modTuTu: 4, modNguDen: 5, modNguDo: 4,
  modLon24: 4, modLon3: 5, modDeMult: 3,
  trangDen3: 6, trangDen4: 4, trangDo3: 4, trangDo4: 3
};

/** Mức Bình (trung bình) mỗi nhà để tính ván thường: Tay 2 = 8 lá, Tay 3 = 3 lá, Tay 4 = 2 lá */
export const BINH: Record<number, number> = { 2: 8, 3: 3, 4: 2 };
/** Số lá trên tay mỗi nhà */
export const HAND_SIZE: Record<number, number> = { 2: 16, 3: 9, 4: 8 };

const RANKS = [
  { rank: 7, key: 'tuong',  han: '將', redName: 'Tướng ông', blackName: 'Tướng bà',  short: 'Tướng', count: 1 },
  { rank: 6, key: 'si',     han: '士', redName: 'Sỹ điều',   blackName: 'Sỹ thâm',   short: 'Sỹ',    count: 2 },
  { rank: 5, key: 'tuongv', han: '象', redName: 'Tượng hồng',blackName: 'Tượng thâm',short: 'Tượng', count: 2 },
  { rank: 4, key: 'xe',     han: '車', redName: 'Xe đỏ',     blackName: 'Xe đen',    short: 'Xe',    count: 2 },
  { rank: 3, key: 'phao',   han: '砲', redName: 'Pháo đỏ',   blackName: 'Pháo đen',  short: 'Pháo',  count: 2 },
  { rank: 2, key: 'ma',     han: '馬', redName: 'Mã đỏ',     blackName: 'Mã đen',    short: 'Mã',    count: 2 },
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
          name: color === 'red' ? r.redName : r.blackName,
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
      return { type: 'ketlon', count: 2, color: 'mixed', rank: c0.rank, strength: 99, label: 'Kết Lợn (' + (playerCount === 3 ? 'Đôi Sỹ' : 'Đôi Tướng') + ')' };
    }
    if (sameColor && cards[1].rank === c0.rank) {
      return { type: 'pair', count: 2, color: c0.color, rank: c0.rank, strength: c0.strength, label: 'Đôi ' + c0.name };
    }
    return null;
  }
  if (n === 3 && sameColor) {
    const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
    if (ranks[0] === 7 && ranks[1] === 6 && ranks[2] === 5) {
      return { type: 'triple', subType: 'tst', count: 3, color: c0.color, strength: c0.color === 'red' ? 4 : 3, label: 'Bộ ba Tướng-Sỹ-Tượng ' + colorName };
    }
    if (ranks[0] === 4 && ranks[1] === 3 && ranks[2] === 2) {
      return { type: 'triple', subType: 'xpm', count: 3, color: c0.color, strength: c0.color === 'red' ? 2 : 1, label: 'Bộ ba Xe-Pháo-Mã ' + colorName };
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

export function comboStealsDealer(combo: Combo | null, playerCount: number): boolean {
  if (!combo) return false;
  if (combo.type === 'quint') return true;
  return playerCount === 3 && combo.type === 'quad' && combo.color === 'black';
}

export function findVayPair(hand: Card[], playerCount: number): { pair: Card[]; combo: Combo; single: Card } | null {
  if (hand.length !== 3) return null;
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const pair = [hand[i], hand[j]];
      const combo = classifyCombo(pair, playerCount, false);
      if (combo && combo.type === 'pair') {
        const single = hand.find((_, k) => k !== i && k !== j)!;
        return { pair, combo, single };
      }
    }
  }
  return null;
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

export function getTraditionalKetPoints(combo: Combo, playerCount: number, c: AdminScoringConfig): number {
  if (combo.type === 'ketlon') return playerCount === 3 ? c.tradLon3 : c.tradLon24;
  if (combo.type === 'pair') return (combo.rank === 1 && combo.color === 'black') ? c.tradTotDen : c.tradDoiKhac;
  if (combo.type === 'triple') return c.tradBoBa;
  if (combo.type === 'quad') return combo.color === 'black' ? c.tradTuDen : c.tradTuDo;
  if (combo.type === 'quint') return combo.color === 'black' ? c.tradNguDen : c.tradNguDo;
  return 0;
}

export function getModernKetBonus(combo: Combo, playerCount: number, c: AdminScoringConfig): number {
  if (combo.type === 'ketlon') return playerCount === 3 ? c.modLon3 : c.modLon24;
  if (combo.type === 'pair') return (combo.rank === 1 && combo.color === 'black') ? c.modTotDen : c.modDoiKhac;
  if (combo.type === 'triple') return c.modBoBa;
  if (combo.type === 'quad') return c.modTuTu;
  if (combo.type === 'quint') return combo.color === 'black' ? c.modNguDen : c.modNguDo;
  return 0;
}

/** Số lá mỗi nhà phải trả khi có người Ăn trắng (không áp dụng bàn 2 người) */
export function getTrangPerHouse(color: CardColor, playerCount: number, c: AdminScoringConfig): number {
  if (playerCount === 3) return color === 'black' ? c.trangDen3 : c.trangDo3;
  if (playerCount === 4) return color === 'black' ? c.trangDen4 : c.trangDo4;
  return 0;
}
