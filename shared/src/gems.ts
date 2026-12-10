// Gems (寶石): collect gem tokens, buy cards that give lasting gem bonuses, and attract patrons. 2 to 4 players.
import type { TablePerson } from './poker.ts';

export const GEMS = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as const;
export type Gem = (typeof GEMS)[number];
/** A token: one of the five gems, or gold, which stands in for any of them. */
export type Token = Gem | 'gold';
export const TOKENS: readonly Token[] = [...GEMS, 'gold'];
export type Gems = Record<Gem, number>;
export type Tokens = Record<Token, number>;

export type Tier = 1 | 2 | 3;
export const TIERS: readonly Tier[] = [1, 2, 3];
export interface GemCard { id: string; tier: Tier; gem: Gem; points: number; cost: Gems }
/** A patron visits whoever first owns the cards it asks for, and brings 3 points. */
export interface Patron { id: string; points: number; needs: Gems }

export interface GemsSettings {
  seats: number;
  /** Points that end the game: once someone has them, the round is played out and the most points win. */
  target: number;
  /** Shown on the public list of open rooms. Off makes the table private: only its code lets people in. */
  listed: boolean;
}
export const GEM_SEATS = [2, 3, 4] as const;
export const TARGETS = [10, 12, 15, 18, 21] as const;
export const DEFAULT_GEMS: GemsSettings = { seats: 4, target: 15, listed: true };

/** Tokens of each gem in the bank, whatever the number of players, and of gold. */
export const TOKENS_PER_GEM = 7;
export const GOLD_TOKENS = 5;
/** Most tokens a player may keep at the end of their turn. */
export const HAND_LIMIT = 10;
export const RESERVE_LIMIT = 3;
/** Cards face up in each tier. */
export const ROW = 4;

export const noGems = (): Gems => ({ diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0 });
export const noTokens = (): Tokens => ({ ...noGems(), gold: 0 });
export const tokenCount = (t: Tokens) => TOKENS.reduce((n, k) => n + t[k], 0);

/**
 * What a card costs someone with these tokens and card bonuses, or null when they cannot afford it.
 * Each gem is paid with its own tokens first, and gold covers what is left.
 */
export function payment(card: GemCard, tokens: Tokens, bonuses: Gems): Tokens | null {
  const pay = noTokens();
  for (const g of GEMS) {
    const need = Math.max(0, card.cost[g] - bonuses[g]);
    pay[g] = Math.min(need, tokens[g]);
    pay.gold += need - pay[g];
  }
  return pay.gold <= tokens.gold ? pay : null;
}

/** Whether `gems` is a take the bank allows: three different gems, or two of one gem from a pile of four or more. */
export function canTake(gems: readonly Gem[], bank: Tokens): boolean {
  if (gems.some(g => !GEMS.includes(g) || bank[g] < 1)) return false;
  if (gems.length === 2 && gems[0] === gems[1]) return bank[gems[0]!] >= 4;
  if (new Set(gems).size !== gems.length) return false;
  // Fewer than three only when fewer gems than that are left to take.
  const available = GEMS.filter(g => bank[g] > 0).length;
  return gems.length === Math.min(3, available) && gems.length > 0;
}

export const meets = (needs: Gems, bonuses: Gems) => GEMS.every(g => bonuses[g] >= needs[g]);

export type GemsAction =
  | { type: 'take'; gems: Gem[] }
  /** Reserve a card on the table by id, or the top card of a tier's deck. */
  | { type: 'reserve'; card: string }
  | { type: 'reserveTop'; tier: Tier }
  /** Buy a card on the table or one of your reserved cards. */
  | { type: 'buy'; card: string }
  /** Over the token limit: give these back. */
  | { type: 'discard'; tokens: Tokens }
  /** More than one patron would visit: choose which. */
  | { type: 'patron'; id: string }
  /** Only when nothing else is possible. */
  | { type: 'pass' };

/** A seated player during a game. */
export interface GemsPlayer extends TablePerson {
  seat: number;
  points: number;
  tokens: Tokens;
  bonuses: Gems;
  cards: number;
  /** The cards bought, most recent first. Everyone sees them. */
  bought: GemCard[];
  /** Reserved cards, which everyone sees. */
  reserved: GemCard[];
  patrons: Patron[];
}

/** What happened on the last turn, for the motion and the sounds. */
export interface GemsLast {
  turn: number;
  seat: number;
  kind: 'take' | 'reserve' | 'buy' | 'pass';
  /** Tokens taken (take, reserve) or paid (buy). */
  tokens: Tokens;
  /** Tokens given back for the limit. */
  returned: Tokens;
  /** The card bought or reserved. */
  card: GemCard | null;
  tier: Tier | null;
  /** Where the card was: on the table, at the top of a deck, or in the player's reserve. */
  from: 'table' | 'deck' | 'reserve' | null;
  patron: Patron | null;
}

export interface GemsPlay {
  bank: Tokens;
  /** Cards left in each tier's deck, tier 1 first. */
  decks: number[];
  /** Face-up cards, tier 1 first. Null is a gap the deck could not fill. */
  board: (GemCard | null)[][];
  patrons: Patron[];
  players: GemsPlayer[];
  /** Whose turn it is, by seat. */
  turn: number;
  /** Turns played so far. */
  turnNumber: number;
  /** The player to act must give tokens back, or choose a patron, before the turn passes. */
  step: 'act' | 'discard' | 'patron';
  /** Patrons the player to act may choose between. */
  patronChoices: string[];
  /** Someone has reached the target: these are the last turns. */
  finalRound: boolean;
  last: GemsLast | null;
  /** Every turn of the game so far, oldest first. */
  log: GemsLast[];
  result: { winners: number[] } | null;
}

/** What one person is told about a gems table. */
export interface GemsView {
  game: 'gems';
  code: string;
  phase: 'waiting' | 'playing' | 'finished';
  settings: GemsSettings;
  /** One entry per seat. */
  seats: (TablePerson | null)[];
  watchers: TablePerson[];
  yourKey: number;
  youAreHost: boolean;
  yourSeat: number | null;
  /** The game being played, or the one just finished. */
  play: GemsPlay | null;
  /** On your turn: nothing at all is possible, so you may pass. */
  youCanPass: boolean;
}
