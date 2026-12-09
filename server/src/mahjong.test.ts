import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from './config.ts';
import { TILE_COUNT, kindOf, planWall } from '@xiangqi/shared';
import { MahjongHand, MahjongMatch, type Rig } from './mahjong/MahjongGame.ts';
import { MahjongTable } from './rooms/MahjongTable.ts';
const CLAIM_MS = 8_000;

/** Kinds from short names: '1m' 萬, '1p' 筒, '1s' 條, and E S W N C F P for 東南西北中發白. */
const K = (s: string) => s.trim().split(/\s+/).filter(Boolean).map(t => {
  const honor = 'ESWNCFP'.indexOf(t);
  if (honor >= 0) return 27 + honor;
  return (Number(t[0]) - 1) + 9 * 'mps'.indexOf(t[1]!);
});
const IDS = ['a', 'b', 'c', 'd'];
const never = () => 0;

/**
 * A wall laid so the deal gives these hands (13 kinds a seat), the dealer's 14th tile and later draws come in order,
 * kong replacements come in order, and the tile turned up names the wild.
 */
function rig(o: { dice?: [number, number]; dealer?: number; hands: Record<number, string>; draws?: string; kongs?: string; wild: string }): Rig {
  const dice = o.dice ?? [2, 3];
  const dealer = o.dealer ?? 0;
  const plan = planWall(dice);
  const pool = new Map<number, number[]>();
  for (let t = 0; t < TILE_COUNT; t++) (pool.get(kindOf(t)) ?? pool.set(kindOf(t), []).get(kindOf(t))!).push(t);
  const grab = (k: number) => {
    const t = pool.get(k)?.shift();
    if (t === undefined) throw new Error(`no tile of kind ${k} left`);
    return t;
  };
  const slots = Array<number>(TILE_COUNT).fill(-1);
  slots[plan.wildStack * 2] = grab(K(o.wild)[0]!);
  const hands = [0, 1, 2, 3].map(s => K(o.hands[s] ?? ''));
  for (let j = 0; j < 52; j++) {
    const k = j < 48 ? Math.floor((j % 16) / 4) : j - 48;
    const seat = (dealer + k) % 4;
    const want = hands[seat]!.shift();
    if (want !== undefined) slots[plan.live[j]!] = grab(want);
  }
  K(o.draws ?? '').forEach((k, i) => { slots[plan.live[52 + i]!] = grab(k); });
  K(o.kongs ?? '').forEach((k, i) => { slots[plan.kong[i]!] = grab(k); });
  // Everything else from what is left, in order.
  const rest = [...pool.values()].flat();
  for (let s = 0; s < TILE_COUNT; s++) if (slots[s] === -1) slots[s] = rest.shift()!;
  return { dice, slots };
}

function dealt(o: Parameters<typeof rig>[0]) {
  const h = new MahjongHand(IDS, o.dealer ?? 0, 0, never, rig(o));
  h.act(o.dealer ?? 0, { type: 'roll' });
  return h;
}
const tileOf = (h: MahjongHand, seat: number, name: string) => {
  const p = h.players[seat]!;
  return [...p.tiles, ...(p.drawn === null ? [] : [p.drawn])].find(t => kindOf(t) === K(name)[0])!;
};

const slots = (h: MahjongHand) => (h as unknown as { slots: number[] }).slots;
const has = (h: MahjongHand, seat: number, name: string) => tileOf(h, seat, name);
/** A tile id of this kind that no hand holds. */
function fresh(h: MahjongHand, name: string) {
  const k = K(name)[0]!;
  const used = new Set(h.players.flatMap(p => [...p.tiles, ...(p.drawn === null ? [] : [p.drawn])]));
  for (let c = 0; c < 4; c++) if (!used.has(k * 4 + c)) return k * 4 + c;
  throw new Error(`no ${name} left`);
}
/**
 * A dealt hand (白 wild, the dealer at seat 0 to act) with the given seats' tiles replaced: 13 tiles and, for whoever
 * is to act, the tile just drawn. Other seats get filler hands that claim nothing.
 */
const FILLERS = ['', '1p 2p 4p 5p 7p 1s 2s 4s 6s 8s 6m 7m 1m', '1p 3p 4p 6p 8p 1s 3s 5s 6s 8s 2m 4m 8m', '2p 3p 5p 6p 8p 2s 3s 4s 7s 7m 8m 1m 2m'];
function table(seats: Record<number, [string, string?]>) {
  const h = new MahjongHand(IDS, 0, 0, never);
  h.act(0, { type: 'roll' });
  h.wild = K('P')[0]!;
  for (const p of h.players) { p.tiles = []; p.drawn = null; }
  for (let s = 0; s < 4; s++) {
    const [tiles, drawn] = seats[s] ?? [FILLERS[s] ?? FILLERS[1]!];
    const p = h.players[s]!;
    for (const name of tiles.split(/\s+/)) p.tiles.push(fresh(h, name));
    if (drawn) p.drawn = fresh(h, drawn);
  }
  return h;
}

// Filler hands that claim nothing from each other.
const FILL = {
  1: '1p 4p 7p 2s 5s 8s 3m 6m 9m E S W N',
  2: '2p 5p 8p 3s 6s 9s 1m 4m 7m E S W N',
  3: '3p 6p 9p 1s 4s 7s 2m 5m 8m C F 1p 2s',
};

describe('a mahjong hand', () => {
  it('rolls, deals 13 each and gives the dealer a 14th', () => {
    const h = dealt({ hands: { 0: '1m 2m 3m 4m 5m 6m 7m 8m 9m 1m 2m 3m 4m', ...FILL }, draws: '5m', wild: 'P' });
    expect(h.players.map(p => p.tiles.length)).toEqual([13, 13, 13, 13]);
    expect(h.players[0]!.drawn).not.toBeNull();
    expect(h.wild).toBe(K('P')[0]);
    expect(h.wallCounts().reduce((a, b) => a + b, 0)).toBe(136 - 53);
    expect(h.step).toBe('act');
  });

  it('wins on the dealer\'s own draw: 清一色, paid by all three', () => {
    const h = dealt({ hands: { 0: '1m 2m 3m 4m 5m 6m 7m 8m 9m 2m 3m 4m 5m', ...FILL }, draws: '5m', wild: 'P' });
    const score = h.winScore(0)!;
    expect(score.lines.map(l => l.key).sort()).toEqual(['noWild', 'qingyise']);
    h.act(0, { type: 'win' });
    expect(h.result!.deltas).toEqual([15, -5, -5, -5]);
  });

  it('lets a pung beat a chow, and lets only 下家 chow', () => {
    const h = table({ 0: ['3m E C C C S S S W W W N N', 'P'], 1: ['1m 2m 4p 7p 2s 5s 8s 6m 9m 1s 3p 6s 9s'], 2: ['3m 3m 8p 3s 6s 9s 1p 4s 7s 2p 5p 7m 8m'] });
    h.act(0, { type: 'discard', tile: has(h, 0, '3m') });
    expect(h.step).toBe('claim');
    expect(h.claimOptions(1, h.claim!.tile, 0).chows.length).toBe(1);
    expect(h.claimOptions(3, h.claim!.tile, 0).chows.length).toBe(0);
    h.act(1, { type: 'claim', claim: 'chow', tiles: h.claimOptions(1, h.claim!.tile, 0).chows[0]! });
    expect(h.step).toBe('claim');
    h.act(2, { type: 'claim', claim: 'pung' });
    expect(h.turn).toBe(2);
    expect(h.players[2]!.melds[0]!.type).toBe('pung');
    expect(h.players[0]!.discards).toEqual([]);
  });

  it('allows only a kong once 4 tiles or fewer are left to draw', () => {
    const chowPung = () => table({ 0: ['3m E C C C S S S W W W N N', 'P'], 1: ['1m 2m 4p 7p 2s 5s 8s 6m 9m 1s 3p 6s 9s'], 2: ['3m 3m 8p 3s 6s 9s 1p 4s 7s 2p 5p 7m 8m'] });
    const five = chowPung();
    five.live.splice(5);
    five.act(0, { type: 'discard', tile: has(five, 0, '3m') });
    expect(five.claimOptions(2, five.claim!.tile, 0).pung).toBe(true);

    const four = chowPung();
    four.live.splice(4);
    four.act(0, { type: 'discard', tile: has(four, 0, '3m') });
    // Nobody may chow or pong, so play just moves on to 下家.
    expect(four.step).toBe('act');
    expect(four.turn).toBe(1);
    expect(four.claimOptions(1, has(four, 1, '1m'), 0)).toEqual({ pung: false, kong: false, chows: [] });

    const kong = table({ 0: ['1p 4p 7p 2m 5m 8m E S W N C F F', '9s'], 1: ['9s 9s 9s 1s 2s 3s 4s 5s 6s 7s 7s C C'] });
    kong.live.splice(4);
    kong.act(0, { type: 'discard', tile: has(kong, 0, '9s') });
    expect(kong.claimOptions(1, kong.claim!.tile, 0)).toEqual({ pung: false, kong: true, chows: [] });
    kong.act(1, { type: 'claim', claim: 'kong' });
    expect(kong.players[1]!.melds[0]!.type).toBe('kong');
  });

  it('offers no set that would leave the hand unable to win', () => {
    // Seat 1 has chowed 條 already, so only 條 and honour sets can still make a winning hand.
    const h = table({ 1: ['1p 1p 2m 4m 7s 8s F F 9m 9m'] });
    h.players[1]!.melds.push({ type: 'chow', tiles: [fresh(h, '1s'), fresh(h, '2s'), fresh(h, '3s')], from: 0, claimed: 0, concealed: false });
    const options = (name: string) => h.claimOptions(1, fresh(h, name), 0);
    expect(options('1p').pung).toBe(false);
    expect(options('3m').chows).toEqual([]);
    expect(options('6s').chows).toHaveLength(1);
    expect(options('F').pung).toBe(true);

    // Without that chow, the same tiles are all offered.
    h.players[1]!.melds = [];
    expect(options('1p').pung).toBe(true);
    expect(options('3m').chows).toHaveLength(1);
  });

  describe('搶槓', () => {
    // Seat 0 has 碰 3條 and draws the fourth; seat 2 wins on 3條.
    const robbable = () => {
      const h = table({ 0: ['1p 4p 7p 2m 5m 8m S W N C', '3s'], 2: ['1s 2s 4s 5s 6s 7s 8s 9s 9s 9s E E E'], 3: [FILL[3]] });
      const drawn = h.players[0]!.drawn!;
      const pung = [0, 1, 2, 3].map(c => K('3s')[0]! * 4 + c).filter(t => t !== drawn);
      h.players[0]!.melds.push({ type: 'pung', tiles: pung, from: 3, claimed: null, concealed: false });
      return h;
    };

    it('lets a player who wins on the added tile rob the kong, and the konger pays for everyone', () => {
      const h = robbable();
      const tile = h.players[0]!.drawn!;
      h.act(0, { type: 'kong', kind: K('3s')[0]! });
      expect(h.step).toBe('claim');
      expect(h.claim).toMatchObject({ tile, from: 0, rob: true, deciding: new Set([2]) });
      const score = h.robScore(2, tile)!;
      h.act(2, { type: 'rob' });
      expect(h.result).toMatchObject({ winner: 2, winTile: tile, robbedFrom: 0 });
      expect(h.result!.deltas).toEqual([-score.total * 3, 0, score.total * 3, 0]);
      expect(h.players[0]!.melds[0]!.type).toBe('pung');
    });

    it('makes the kong when nobody robs it', () => {
      const h = robbable();
      h.act(0, { type: 'kong', kind: K('3s')[0]! });
      h.act(2, { type: 'pass' });
      expect(h.step).toBe('act');
      expect(h.turn).toBe(0);
      expect(h.players[0]!.melds[0]!.type).toBe('kong');
      expect(h.players[0]!.melds[0]!.tiles).toHaveLength(4);
      expect(h.players[0]!.drawn).not.toBeNull();
    });

    it('never offers to rob a concealed kong', () => {
      const h = table({ 0: ['3s 3s 3s 1p 4p 7p 2m 5m 8m S W N C', '3s'], 2: ['1s 2s 4s 5s 6s 7s 8s 9s 9s 9s E E E'], 3: [FILL[3]] });
      h.act(0, { type: 'kong', kind: K('3s')[0]! });
      expect(h.step).toBe('act');
      expect(h.players[0]!.melds[0]).toMatchObject({ type: 'kong', concealed: true });
      expect(() => h.act(2, { type: 'rob' })).toThrow();
    });
  });

  it('nobody claims a wild', () => {
    const h = table({ 0: ['P E C C C S S S W W W N N', '9p'], 2: ['P P 8p 3s 6s 9s 1p 4s 7s F S W N'] });
    h.act(0, { type: 'discard', tile: has(h, 0, 'P') });
    expect(h.step).toBe('act');
    expect(h.turn).toBe(1);
  });

  it('claims a kong, draws from beside the wild, and wins on it: 杠開 ×2', () => {
    const h = table({ 0: ['1p 4p 7p 2m 5m 8m E S W N C F F', '9s'], 1: ['9s 9s 9s 1s 2s 3s 4s 5s 6s 7s 7s C C'] });
    const c = fresh(h, 'C');
    slots(h)[h.kong[0]!] = c;
    h.act(0, { type: 'discard', tile: has(h, 0, '9s') });
    h.act(1, { type: 'claim', claim: 'kong' });
    expect(h.players[1]!.drawn).toBe(c);
    const score = h.winScore(1)!;
    expect(score.mults).toEqual(['gangkai']);
    // 混一色 2 + 中 pung 1 + no wild 1 = 4, ×2.
    expect(score.total).toBe(8);
  });

  it('runs kongs on past the kong stacks into a reserved stack, then the tile under the wild', () => {
    const h = dealt({ dice: [1, 1], hands: { 0: '1m 2m 3m 4m 5m 6m 7m 8m 9m 1m 2m 3m 4m', ...FILL }, draws: '5m', wild: 'P' });
    const plan = planWall([1, 1]);
    const tail = h.live.slice(-2);
    const order: number[] = [];
    const k = h as unknown as { kongSlot: () => number | null };
    for (let i = 0; i < 5; i++) order.push(k.kongSlot()!);
    expect(order).toEqual([...plan.kong, ...tail, plan.wildStack * 2 + 1]);
    expect(k.kongSlot()).toBeNull();
  });

  it('ends with no winner when the wall runs out', () => {
    const h = table({ 0: ['3m E C C C S S S W W W N N', '9p'] });
    h.live.length = 0;
    h.act(0, { type: 'discard', tile: has(h, 0, '9p') });
    let guard = 0;
    while (!h.over && guard++ < 20) h.autoAct();
    expect(h.over).toBe(true);
    expect(h.result!.winner).toBeNull();
    expect(h.result!.deltas).toEqual([0, 0, 0, 0]);
  });

  it('scores 海底撈月 on the last tile of the wall', () => {
    const h = table({ 0: ['1m 2m 3m 4m 5m 6m 7m 8m 9m 2m 3m 4m 5m'], 3: ['1p 4p 7p 2s 5s 8s 6m 9m E S W N F', 'C'] });
    h.turn = 3;
    h.live.splice(1);
    slots(h)[h.live[0]!] = fresh(h, '5m');
    h.act(3, { type: 'discard', tile: has(h, 3, 'C') });
    expect(h.turn).toBe(0);
    expect(h.winScore(0)!.mults).toEqual(['haidi']);
  });

  it('scores 大吊車 when every set is down and a real tile is matched', () => {
    const h = dealt({ hands: { 0: '1m 2m 3m 4m 5m 6m 7m 8m 9m 2m 3m 4m 5m', ...FILL }, draws: '5m', wild: 'P' });
    const p = h.players[0]!;
    const take = (n: number) => p.tiles.splice(0, n);
    p.melds = [0, 1, 2, 3].map(() => ({ type: 'chow' as const, tiles: take(3), from: 3, claimed: null, concealed: false }));
    expect(p.tiles.length).toBe(1);
    // 5m in hand, 5m drawn: a natural pair.
    const s = h.winScore(0)!;
    expect(s.mults).toEqual(['diaoche']);
    expect(s.lines.map(l => l.key)).toContain('noWild');
  });

  it('starts a duel after three claims off the same player, and settles it ×5 among its members', () => {
    const h = table({ 0: ['9p 9p 3m 4m 5m 6m 7m 8m E S W N C'], 3: ['1p 4p 7p 2s 5s 8s 6m 1m E S W N F', '9p'] });
    h.turn = 3;
    (h as unknown as { claims: number[][] }).claims[0]![3] = 2;
    h.act(3, { type: 'discard', tile: has(h, 3, '9p') });
    h.act(0, { type: 'claim', claim: 'pung' });
    expect(h.step).toBe('duel');
    expect(h.duel!.members).toEqual([0, 3]);
    h.act(1, { type: 'duel', join: true });
    h.act(2, { type: 'duel', join: false });
    expect(h.step).toBe('act');
    expect(h.turn).toBe(0);
    expect(h.isOut(2)).toBe(true);
    expect(h.payers(0)).toEqual([1, 3]);
    expect(h.claimOptions(2, has(h, 0, '3m'), 0)).toEqual({ pung: false, kong: false, chows: [] });
  });
});

describe('a mahjong match', () => {
  it('keeps the dealer on a drawn hand, moves on when someone else wins, and ends after a round', () => {
    const m = new MahjongMatch(IDS, 1, never);
    m.act(0, { type: 'roll' });
    // Play the wall out with everyone discarding what they draw.
    let guard = 0;
    while (!m.hand.over && guard++ < 2000) m.autoAct();
    expect(m.hand.result!.winner).toBeNull();
    expect(m.dealer).toBe(0);
    expect(m.handsPlayed).toBe(1);
    // Pretend seat 2 won the next three hands and seat 1 the fourth: the deal moves four times.
    for (const winner of [2, 3, 0, 1]) {
      m.act(m.dealer, { type: 'roll' });
      const h = m.hand;
      h.step = 'done';
      h.result = { winner, hand: [], melds: [], winTile: null, score: null, deltas: [0, 0, 0, 0], robbedFrom: null };
      (m as unknown as { afterPlay: () => void }).afterPlay();
      if (m.over) break;
    }
    expect(m.over).toBe(true);
  });
});

describe('MahjongTable', () => {
  let table: MahjongTable;
  const view = (id: string) => table.viewFor(id);
  const people = ['a', 'b', 'c', 'd'];
  beforeEach(() => {
    vi.useFakeTimers();
    table = new MahjongTable('123456', { onChange: () => {}, onEmpty: () => {}, onRemoved: () => {} }, undefined, never);
    people.forEach((id, i) => table.join(id, id.toUpperCase(), `s${i}`));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('needs four connected players, and only the host starts', () => {
    table.leave('d');
    expect(() => table.start('a')).toThrow('Four connected players are needed to start');
    table.join('d', 'D', 's3');
    expect(() => table.start('b')).toThrow('Only the host can start');
    table.start('a');
    expect(view('a').phase).toBe('playing');
    expect(view('a').options!.roll).toBe(true);
    expect(view('b').options!.roll).toBe(false);
  });

  it('shows you your own tiles and only counts of everyone else\'s; watchers see no hands', () => {
    table.join('e', 'E', 's4');
    table.start('a');
    table.act('a', { type: 'roll' });
    const v = view('b');
    expect(v.play!.players[1]!.hand!.length).toBe(13);
    expect(v.play!.players[0]!.hand).toBeNull();
    expect(v.play!.players[0]!.handCount).toBe(14);
    expect(view('e').play!.players.every(p => p.hand === null)).toBe(true);
    expect(view('e').options).toBeNull();
    expect(v.play!.hand.wildTile).not.toBeNull();
    expect(v.play!.hand.wall.reduce((x, y) => x + y, 0)).toBe(136 - 53);
  });

  it('shows a concealed kong to everyone', () => {
    table.start('a');
    const h = (table as unknown as { match: MahjongMatch }).match.hand;
    h.act(h.dealer, { type: 'roll' });
    const p = h.players[h.turn]!;
    const kind = kindOf(p.tiles[0]!);
    const four = [0, 1, 2, 3].map(c => kind * 4 + c);
    for (const q of h.players) { q.tiles = q.tiles.filter(x => !four.includes(x)); if (q.drawn !== null && four.includes(q.drawn)) q.drawn = null; }
    p.tiles.push(four[0]!, four[1]!, four[2]!);
    p.drawn = four[3]!;
    if (h.wild === kind) h.wild = (kind + 1) % 34;
    h.act(h.turn, { type: 'kong', kind });
    const seen = (id: string) => view(id).play!.players.find(x => x.seat === p.seat)!.melds[0]!;
    for (const id of people) expect(seen(id)).toMatchObject({ type: 'kong', concealed: true, tiles: four });
  });

  it('lets a watcher see the hands of players who allow it, until they take it back', () => {
    table.join('e', 'E', 's4');
    table.join('f', 'F', 's5');
    expect(() => table.askPeek('e', 1)).toThrow('Only someone watching can ask to see a hand');
    table.start('a');
    table.act('a', { type: 'roll' });
    expect(() => table.askPeek('b', 0)).toThrow('Only someone watching can ask to see a hand');
    const e = () => view('e');
    const eKey = e().yourKey;
    table.askPeek('e', 1);
    table.askPeek('e', 2);
    expect(e().peek!.watching).toEqual([{ seat: 1, state: 'asked' }, { seat: 2, state: 'asked' }]);
    expect(view('b').peek!.asking).toEqual([{ key: eKey, name: 'E' }]);
    expect(view('a').peek!.asking).toEqual([]);
    expect(e().play!.players[1]!.hand).toBeNull();

    table.answerPeek('b', eKey, true);
    table.answerPeek('c', eKey, false);
    expect(e().play!.players[1]!.hand!.length).toBe(13);
    expect(e().play!.players[2]!.hand).toBeNull();
    expect(e().peek!.watching).toEqual([{ seat: 1, state: 'allowed' }]);
    expect(view('b').peek!.showing).toEqual([{ key: eKey, name: 'E' }]);
    // Only the watcher who asked sees it; another watcher does not, and a player cannot allow for someone else.
    expect(view('f').play!.players[1]!.hand).toBeNull();
    table.answerPeek('d', eKey, true);
    expect(e().play!.players[3]!.hand).toBeNull();
    // Several hands at once, and taking one back.
    table.askPeek('e', 0);
    table.answerPeek('a', eKey, true);
    expect(e().play!.players.filter(p => p.hand !== null).map(p => p.seat)).toEqual([0, 1]);
    table.answerPeek('b', eKey, false);
    expect(e().play!.players[1]!.hand).toBeNull();
    expect(view('b').peek!.showing).toEqual([]);
    // Leaving forgets it all.
    table.leave('e');
    table.join('e', 'E', 's6');
    expect(view('e').play!.players.every(p => p.hand === null)).toBe(true);
  });

  describe('time to claim', () => {
    /** Starts a match and opens a claim that seats 1 and 2 are deciding. */
    const claiming = (claimSeconds: number) => {
      table.setSettings('a', { rounds: 1, claimSeconds, listed: true });
      table.start('a');
      table.act('a', { type: 'roll' });
      const h = (table as unknown as { match: MahjongMatch }).match.hand;
      h.claim = { tile: h.players[0]!.tiles[0]!, from: 0, deciding: new Set([1, 2]), picks: new Map(), rob: false };
      h.step = 'claim';
      (table as unknown as { startClock: () => void }).startClock();
      return h;
    };

    it('runs out after the chosen time', () => {
      const h = claiming(5);
      vi.advanceTimersByTime(4_999);
      expect(h.step).toBe('claim');
      vi.advanceTimersByTime(1);
      expect(h.step).not.toBe('claim');
    });

    it('waits as long as it takes in a casual game', () => {
      const h = claiming(0);
      vi.advanceTimersByTime(60 * 60_000);
      expect(h.step).toBe('claim');
      expect(view('a').settings.claimSeconds).toBe(0);
    });

    it('still passes for someone away, so nobody waits on them', () => {
      const h = claiming(0);
      table.disconnect('c', 's2');
      vi.advanceTimersByTime(config.awayMs + config.offlineActMs + 10);
      expect(h.step).toBe('claim');
      expect([...h.claim!.deciding]).toEqual([1]);
    });
  });

  it('plays for someone who is away, and gives their seat back when they return', () => {
    table.start('a');
    table.act('a', { type: 'roll' });
    table.disconnect('a', 's0');
    vi.advanceTimersByTime(config.awayMs - 1);
    expect(view('b').play!.players[0]).toMatchObject({ auto: false, connected: true });
    vi.advanceTimersByTime(1 + config.offlineActMs + CLAIM_MS);
    const v = view('b');
    expect(v.play!.players[0]!.auto).toBe(true);
    expect(v.play!.players[0]!.discards.length).toBeGreaterThan(0);
    table.join('a', 'A', 's9');
    expect(view('a').yourSeat).toBe(0);
    expect(view('a').play!.players[0]!.hand).not.toBeNull();
  });
});
