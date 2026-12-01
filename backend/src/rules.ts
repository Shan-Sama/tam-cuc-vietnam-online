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

export interface Combo {
  type: 'single' | 'pair' | 'triple' | 'quad' | 'quint' | 'ketlon';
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
}

export interface AdminScoringConfig {
  tradTotDen: number;
  tradDoiKhac: number;
  tradBoBa: number;
  tradTuDen: number;
  tradTuDo: number;
  tradNguDen: number;
  tradNguDo: number;
  tradLon24: number;
  tradLon3: number;
  modTotDen: number;
  modDoiKhac: number;
  modBoBa: number;
  modTuTu: number;
  modNguDen: number;
  modNguDo: number;
  modLon24: number;
  modLon3: number;
  modDeMult: number;
}

export const DEFAULT_ADMIN_CFG: AdminScoringConfig = {
  tradTotDen: 8, tradDoiKhac: 4, tradBoBa: 6,
  tradTuDen: 8, tradTuDo: 6, tradNguDen: 10, tradNguDo: 8,
  tradLon24: 8, tradLon3: 9,
  modTotDen: 4, modDoiKhac: 2, modBoBa: 3,
  modTuTu: 4, modNguDen: 5, modNguDo: 4,
  modLon24: 4, modLon3: 5, modDeMult: 3
};

const RANKS = [
  { rank: 7, key: 'tuong',  han: '將', redName: 'Tướng ông', blackName: 'Tướng bà',  short: 'Tướng', count: 1 },
  { rank: 6, key: 'si',     han: '士', redName: 'Sỹ điều',   blackName: 'Sỹ thâm',   short: 'Sỹ',    count: 2 },
  { rank: 5, key: 'tuongv', han: '象', redName: 'Tượng hồng',blackName: 'Tượng thâm',short: 'Tượng', count: 2 },
  { rank: 4, key: 'xe',     han: '車', redName: 'Xe đỏ',     blackName: 'Xe đen',    short: 'Xe',    count: 2 },
  { rank: 3, key: 'phao',   han: '砲', redName: 'Pháo đỏ',   blackName: 'Pháo đen',  short: 'Pháo',  count: 2 },
  { rank: 2, key: 'ma',     han: '馬', redName: 'Mã đỏ',     blackName: 'Mã đen',    short: 'Mã',    count: 2 },
  { rank: 1, key: 'tot',    han: '卒', redName: 'Tốt đỏ',    blackName: 'Tốt đen',   short: 'Tốt',   count: 5 }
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
  // Bàn 3 người bỏ 5 lá: Tướng ông, Tướng bà, 1 Sỹ điều, 1 Tốt đỏ, 1 Tốt đen
  if (playerCount === 3) {
    const removeSpecs: Array<{ rank: number; color: CardColor }> = [
      { rank: 7, color: 'red' },
      { rank: 7, color: 'black' },
      { rank: 6, color: 'red' },
      { rank: 1, color: 'red' },
      { rank: 1, color: 'black' }
    ];
    for (const spec of removeSpecs) {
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

  if (n === 1) {
    return { type: 'single', count: 1, color: c0.color, rank: c0.rank, strength: c0.strength, label: c0.name };
  }
  if (n === 2) {
    if (allowKetLon && isKetLonPair(cards, playerCount)) {
      return {
        type: 'ketlon', count: 2, color: 'mixed', rank: c0.rank, strength: 99,
        label: 'Kết Lợn (' + (playerCount === 3 ? 'Đôi Sỹ' : 'Đôi Tướng') + ')'
      };
    }
    if (sameColor && cards[1].rank === c0.rank) {
      return { type: 'pair', count: 2, color: c0.color, rank: c0.rank, strength: c0.strength, label: 'Đôi ' + c0.name };
    }
  }
  if (n === 3 && sameColor) {
    const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
    if (ranks[0] === 7 && ranks[1] === 6 && ranks[2] === 5) {
      return { type: 'triple', subType: 'tst', count: 3, color: c0.color, strength: c0.color === 'red' ? 4 : 3, label: 'Bộ ba Tướng-Sỹ-Tượng ' + (c0.color === 'red' ? 'Đỏ' : 'Đen') };
    }
    if (ranks[0] === 4 && ranks[1] === 3 && ranks[2] === 2) {
      return { type: 'triple', subType: 'xpm', count: 3, color: c0.color, strength: c0.color === 'red' ? 2 : 1, label: 'Bộ ba Xe-Pháo-Mã ' + (c0.color === 'red' ? 'Đỏ' : 'Đen') };
    }
  }
  if (n === 4 && sameColor && cards.every(c => c.rank === 1)) {
    return { type: 'quad', count: 4, color: c0.color, strength: c0.color === 'red' ? 2 : 1, label: 'Tứ tử ' + (c0.color === 'red' ? 'Đỏ' : 'Đen') };
  }
  if (n === 5 && sameColor && cards.every(c => c.rank === 1)) {
    return { type: 'quint', count: 5, color: c0.color, strength: c0.color === 'red' ? 2 : 1, label: 'Ngũ tử ' + (c0.color === 'red' ? 'Đỏ' : 'Đen') };
  }
  return null;
}

export function isEligibleKetCombo(combo: Combo | null): boolean {
  if (!combo) return false;
  if (combo.type === 'ketlon') return true;
  if (combo.type === 'pair') return (combo.rank ?? 0) <= 4; // Chỉ kết từ Tốt đen đến Xe Hồng
  if (combo.type === 'triple') return combo.subType === 'xpm'; // Chỉ kết Xe-Pháo-Mã
  if (combo.type === 'quad' || combo.type === 'quint') return true;
  return false;
}

export function violatesFirstTurnBan(cards: Card[], playerCount: number, banActive: boolean): boolean {
  if (!banActive) return false;
  const maxRank = playerCount === 3 ? 4 : 5;
  return cards.some(c => c.rank > maxRank);
}
