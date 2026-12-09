// Mahjong (麻將), Jiaxing house rules: four players, a wild tile set by the dice, and only a handful of winning hands,
// always on your own draw.
import type { TablePerson } from './poker.ts';

/*
 * Tiles. Each of the 136 tiles has an id from 0 to 135, and four ids share each of the 34 kinds:
 *   0–8 萬 (characters) 1–9, 9–17 筒 (circles), 18–26 條 (bamboo), then 27 東 28 南 29 西 30 北 31 中 32 發 33 白.
 */
export type Kind = number;
export const TILE_COUNT = 136;
export const KIND_COUNT = 34;
export const kindOf = (tile: number): Kind => tile >> 2;
/** 0 萬, 1 筒, 2 條, or 3 for an honour. */
export const mjSuit = (k: Kind) => (k < 27 ? Math.floor(k / 9) : 3);
/** 1–9 within a suit. */
export const mjRank = (k: Kind) => (k % 9) + 1;
export const isHonor = (k: Kind) => k >= 27;
export const EAST = 27;
/** The wind tile for a wind: 0 東, 1 南, 2 西, 3 北. */
export const windKind = (wind: number): Kind => EAST + wind;
export const DRAGONS: readonly Kind[] = [31, 32, 33];
export const HONOR_NAMES = ['東', '南', '西', '北', '中', '發', '白'] as const;
export const WIND_NAMES = ['東', '南', '西', '北'] as const;
export const SUIT_NAMES = ['萬', '筒', '條'] as const;

/*
 * The wall. Four walls of 17 stacks, two tiles high, make a ring of 68 stacks. Stacks are numbered in drawing order
 * starting from the dealer's wall: 0–16 the dealer's, 17–33 下家's, 34–50 對家's, 51–67 上家's, each wall counted from
 * the corner where drawing comes into it. A tile's slot is its stack × 2, plus 1 for the bottom tile.
 */
export const WALL = 17;
export const WALL_STACKS = 68;
export const SEATS = 4;
/** With this many tiles or fewer left to draw, a discard can no longer be chowed or punged, only konged. */
export const KONG_ONLY_LEFT = 4;
const ring = (n: number) => ((n % WALL_STACKS) + WALL_STACKS) % WALL_STACKS;

export interface WallPlan {
  dice: [number, number];
  /** Which wall drawing starts from, counted from the dealer: 0 the dealer's, 1 下家, 2 對家, 3 上家. */
  startWall: number;
  /** The first stack drawn. */
  start: number;
  /** The stack whose top tile is turned face up to name the wild. */
  wildStack: number;
  /** Slots for normal draws, in order. */
  live: number[];
  /** Slots for kong replacements, in order: from beside the wild back toward the start, top then bottom. */
  kong: number[];
}

/**
 * Where drawing starts, where the wild is, and the order of every draw, for one roll of the dice.
 * The total picks the starting wall (5 and 9 the dealer's, 2, 6, 10 下家's and so on round the table); the smaller die
 * is how many stacks are skipped on it; the larger counts back into the wall before it to the wild's stack.
 * Normal drawing goes on round the table and stops at the stack just before the wild.
 */
export function planWall(dice: [number, number]): WallPlan {
  const [a, b] = dice;
  const small = Math.min(a, b), big = Math.max(a, b);
  const startWall = (a + b - 1) % SEATS;
  const start = startWall * WALL + small;
  const wildStack = ring(startWall * WALL - big);
  const slots = (stack: number) => [stack * 2, stack * 2 + 1];
  const kong: number[] = [];
  for (let s = ring(wildStack + 1); s !== start; s = ring(s + 1)) kong.push(...slots(s));
  const live: number[] = [];
  for (let s = start; s !== wildStack; s = ring(s + 1)) live.push(...slots(s));
  return { dice: [a, b], startWall, start, wildStack, live, kong };
}

/** The seat whose wall a stack is in, given the dealer's seat. Seats go round in turn order: 下家 is the next seat. */
export const wallOwner = (stack: number, dealer: number) => (dealer + Math.floor(stack / WALL)) % SEATS;

/*
 * Hands. A winning hand is four sets and a pair: sets already claimed and laid down (melds), and the rest made from
 * the tiles in hand, with wilds filling any gaps. Only four kinds of hand win, and they add up.
 */
export type MeldType = 'chow' | 'pung' | 'kong';
export interface Meld {
  type: MeldType;
  tiles: number[];
  /** The seat a tile was claimed from, or null for a kong made from your own hand. */
  from: number | null;
  /** The claimed tile, shown turned sideways. */
  claimed: number | null;
  /** A kong made entirely from your own tiles: the others see its backs. */
  concealed: boolean;
}

export type FanKey = 'qingfeng' | 'qingyise' | 'hunyise' | 'pengpeng' | 'dragon' | 'seatWind' | 'roundWind' | 'noWild';
export interface FanLine { key: FanKey; fan: number; kind?: Kind }
export type MultKey = 'duel' | 'gangkai' | 'haidi' | 'diaoche';
export const MULTIPLIERS: Record<MultKey, number> = { duel: 5, gangkai: 2, haidi: 2, diaoche: 2 };
export const FAN: Record<'qingfeng' | 'qingyise' | 'hunyise' | 'pengpeng', number> = { qingfeng: 16, qingyise: 4, hunyise: 2, pengpeng: 2 };

/** A scored winning hand: the 番 lines and their sum, then the multipliers, and what each payer pays. */
export interface Score { lines: FanLine[]; base: number; mults: MultKey[]; total: number }

interface Group { type: 'pung' | 'chow' | 'pair' | 'free3' | 'free2'; kind?: Kind }

/**
 * Every way to split tiles in hand into `sets` sets and a pair, with `w` wilds filling gaps. `c` counts the natural
 * tiles by kind; it is changed while searching and restored before returning. A group made only of wilds is free:
 * it can be whatever set the hand needs, and counts as a pung.
 */
function* splits(c: number[], w: number, sets: number, pair: boolean, acc: Group[]): Generator<Group[]> {
  const i = c.findIndex(n => n > 0);
  if (i < 0) {
    if (w !== sets * 3 + (pair ? 0 : 2)) return;
    yield [...acc, ...Array.from({ length: sets }, (): Group => ({ type: 'free3' })), ...(pair ? [] : [{ type: 'free2' } as Group])];
    return;
  }
  const use = (g: Group, wilds: number, take: Kind[], nextSets: number, nextPair: boolean) => {
    for (const k of take) c[k]!--;
    acc.push(g);
    const out = [...splits(c, w - wilds, nextSets, nextPair, acc)];
    acc.pop();
    for (const k of take) c[k]!++;
    return out;
  };
  const found: Group[][] = [];
  if (!pair) {
    for (const nat of [2, 1]) if (c[i]! >= nat && w >= 2 - nat) found.push(...use({ type: 'pair', kind: i }, 2 - nat, Array(nat).fill(i), sets, true));
  }
  if (sets > 0) {
    for (const nat of [3, 2, 1]) if (c[i]! >= nat && w >= 3 - nat) found.push(...use({ type: 'pung', kind: i }, 3 - nat, Array(nat).fill(i), sets - 1, pair));
    if (!isHonor(i)) {
      const first = i - (i % 9);
      // This tile is the lowest natural one left, so in a run it may sit first, second or third, with wilds below it.
      for (let s = Math.max(first, i - 2); s <= i && s + 2 <= first + 8; s++) {
        const above = [s, s + 1, s + 2].filter(k => k > i);
        const below = [s, s + 1, s + 2].filter(k => k < i).length;
        for (let mask = 0; mask < 1 << above.length; mask++) {
          const take = [i, ...above.filter((_, b) => mask >> b & 1)];
          const wilds = below + above.length - (take.length - 1);
          if (w < wilds || take.some(k => c[k]! < take.filter(x => x === k).length)) continue;
          found.push(...use({ type: 'chow', kind: s }, wilds, take, sets - 1, pair));
        }
      }
    }
  }
  yield* found;
}

export interface HandInput {
  /** Kinds of the tiles in hand, the winning tile included. */
  hand: Kind[];
  melds: { type: MeldType; kind: Kind }[];
  wild: Kind;
  seatWind: number;
  roundWind: number;
}

/**
 * Whether sets laid down could still be part of a winning hand. Every winning hand is one suit at most (混一色, 清一色,
 * 清風牌) or has no chow (碰碰胡), so a chow with sets of two suits, or sets of two suits with a chow, can never win.
 */
export function setsCanWin(sets: readonly { type: MeldType; kind: Kind }[]): boolean {
  const suits = new Set(sets.filter(s => !isHonor(s.kind)).map(s => mjSuit(s.kind)));
  return suits.size <= 1 || sets.every(s => s.type !== 'chow');
}

/** The best way to read a winning hand, with its 番 lines, or null when it is not one of the winning hands. */
export function bestHand({ hand, melds, wild, seatWind, roundWind }: HandInput): { lines: FanLine[]; base: number } | null {
  const sets = 4 - melds.length;
  if (sets < 0 || hand.length !== sets * 3 + 2) return null;
  const c = Array<number>(KIND_COUNT).fill(0);
  let w = 0;
  for (const k of hand) if (k === wild) w++; else c[k]!++;
  let best: { lines: FanLine[]; base: number } | null = null;
  for (const groups of splits(c, w, sets, false, [])) {
    const read = scoreGroups(groups, melds, w, seatWind, roundWind);
    if (read && (!best || read.base > best.base)) best = read;
  }
  return best;
}

function scoreGroups(groups: Group[], melds: HandInput['melds'], wilds: number, seatWind: number, roundWind: number) {
  const suits = new Set<number>();
  let honors = false;
  const note = (k: Kind) => { if (isHonor(k)) honors = true; else suits.add(mjSuit(k)); };
  for (const g of groups) if (g.kind !== undefined) note(g.kind);
  for (const m of melds) note(m.kind);
  const allPungs = groups.every(g => g.type !== 'chow') && melds.every(m => m.type !== 'chow');
  const lines: FanLine[] = [];
  if (suits.size === 0) lines.push({ key: 'qingfeng', fan: FAN.qingfeng });
  else {
    if (suits.size === 1) lines.push(honors ? { key: 'hunyise', fan: FAN.hunyise } : { key: 'qingyise', fan: FAN.qingyise });
    if (allPungs) lines.push({ key: 'pengpeng', fan: FAN.pengpeng });
  }
  if (!lines.length) return null;
  // Only a pung with a real tile in it names its kind; one made only of wilds earns nothing extra.
  const pungs = [...groups.filter(g => g.type === 'pung').map(g => g.kind!), ...melds.filter(m => m.type !== 'chow').map(m => m.kind)];
  for (const k of pungs) {
    if (DRAGONS.includes(k)) lines.push({ key: 'dragon', fan: 1, kind: k });
    if (k === windKind(seatWind)) lines.push({ key: 'seatWind', fan: 1, kind: k });
    if (k === windKind(roundWind)) lines.push({ key: 'roundWind', fan: 1, kind: k });
  }
  if (wilds === 0) lines.push({ key: 'noWild', fan: 1 });
  return { lines, base: lines.reduce((n, l) => n + l.fan, 0) };
}

export const multiply = (base: number, mults: MultKey[]) => mults.reduce((n, m) => n * MULTIPLIERS[m], base);

/* Tables, seats and what each person is told. */

export interface MahjongSettings {
  /** 1 plays the 東 round only; 4 plays 東, 南, 西 and 北. */
  rounds: 1 | 4;
  /** Seconds to claim a discard (吃, 碰, 槓), rob a kong or answer a duel; 0 is a casual game with no clock at all. */
  claimSeconds: number;
  listed: boolean;
}
export const CLAIM_SECONDS = [0, 5, 8, 15] as const;
export const DEFAULT_MAHJONG: MahjongSettings = { rounds: 1, claimSeconds: 8, listed: true };

export type ClaimKind = 'pung' | 'kong' | 'chow';
export type MahjongAction =
  /** The dealer rolls the dice to start a hand. */
  | { type: 'roll' }
  | { type: 'discard'; tile: number }
  /** Declare a win on your own draw. */
  | { type: 'win' }
  /** On your turn: a kong of four from your hand, or the fourth tile onto a pung you laid down. */
  | { type: 'kong'; kind: Kind }
  /** 搶槓: win on the tile another player is adding to their pung. */
  | { type: 'rob' }
  /** Claim the tile just discarded. A chow names the two tiles from your hand. */
  | { type: 'claim'; claim: ClaimKind; tiles?: number[] }
  | { type: 'pass' }
  /** Join the duel, or stay out of it. */
  | { type: 'duel'; join: boolean };

/** A set laid down. Everyone sees every set, a concealed kong (暗槓) too; it just cannot be robbed. */
export interface MjMeldView { type: MeldType; tiles: (number | null)[]; from: number | null; claimed: number | null; concealed: boolean }

export interface MjPlayer extends TablePerson {
  seat: number;
  /** Seat wind this hand: 0 東 … 3 北. */
  wind: number;
  /** Your own tiles in hand; null for everyone else's. */
  hand: number[] | null;
  handCount: number;
  /** The tile you just drew, kept apart at the end of your hand. */
  drawn: number | null;
  melds: MjMeldView[];
  discards: number[];
  score: number;
  /** Drawing and discarding by itself: away, or staying out of a duel. */
  auto: boolean;
}

export interface MjLast {
  n: number;
  kind: 'roll' | 'draw' | 'discard' | 'claim' | 'kong' | 'win';
  seat: number;
  /** The tile discarded, claimed or laid down, when everyone saw it. */
  tile: number | null;
  claim?: ClaimKind;
  from?: number;
  /** The draw came from the kong end of the wall. */
  kongDraw?: boolean;
}

export interface MjResult {
  /** No winner is a drawn hand. */
  winner: number | null;
  hand: number[] | null;
  melds: MjMeldView[];
  winTile: number | null;
  score: Score | null;
  /** Points won or lost this hand, by seat. */
  deltas: number[];
  /** 搶槓: the seat whose kong was robbed, who pays for everyone. */
  robbedFrom: number | null;
}

export interface MjHand {
  number: number;
  dealer: number;
  roundWind: number;
  dice: [number, number] | null;
  /** The tile turned face up on the wall; its kind is wild. */
  wildTile: number | null;
  /** Tiles left in each stack, by stack number (see `planWall`). */
  wall: number[];
  wildStack: number | null;
  /** Tiles left to draw, and kong replacements left. */
  live: number;
  kongLeft: number;
  turn: number;
  step: 'roll' | 'act' | 'claim' | 'duel' | 'done';
  /** The latest discard still on the table, and who threw it; null once claimed. */
  discard: { tile: number; seat: number } | null;
  /** The discard others may claim, and who is still deciding. With `rob`, the tile is one being added to a pung, and it can only be robbed to win (搶槓). */
  claim: { tile: number; from: number; deciding: number[]; rob: boolean } | null;
  duel: { members: number[]; asking: number[]; out: number[] } | null;
  last: MjLast | null;
  result: MjResult | null;
}

/** What you can do right now. */
export interface MjOptions {
  roll: boolean;
  discard: boolean;
  /** You may declare a win; this is what it scores. */
  win: Score | null;
  kongs: Kind[];
  /** What you may claim; `rob` is what robbing the kong would score. */
  claim: { pung: boolean; kong: boolean; chows: number[][]; rob: Score | null } | null;
  duel: boolean;
}

export interface MahjongView {
  game: 'mahjong';
  code: string;
  phase: 'waiting' | 'playing' | 'finished';
  settings: MahjongSettings;
  seats: (TablePerson | null)[];
  watchers: TablePerson[];
  yourKey: number;
  youAreHost: boolean;
  yourSeat: number | null;
  play: { hand: MjHand; players: MjPlayer[]; handsPlayed: number; over: boolean } | null;
  options: MjOptions | null;
  /** Watchers asking to see hands, during a match. */
  peek: MjPeek | null;
}

/**
 * Seeing someone's hand while watching. A watcher asks a player; the player allows or refuses, and can take it back.
 * A watcher sees every hand they were allowed, for as long as they keep watching this match.
 */
export interface MjPeek {
  /** As a watcher: the seats you asked, and which of them said yes. */
  watching: { seat: number; state: 'asked' | 'allowed' }[];
  /** As a player: watchers waiting for your answer. */
  asking: { key: number; name: string }[];
  /** As a player: watchers you let see your hand. */
  showing: { key: number; name: string }[];
}
