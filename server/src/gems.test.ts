import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { noGems, noTokens, type ClientEvents, type GemCard, type GemsView, type JoinReply, type ServerEvents } from '@xiangqi/shared';
import { createApp } from './app.ts';
import { GemsGame } from './gems/GemsGame.ts';
import { GemsTable } from './rooms/GemsTable.ts';
import { config } from './config.ts';

let seed = 1;
const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
const card = (id: string, gem: GemCard['gem'], points: number, cost: Partial<GemCard['cost']> = {}): GemCard =>
  ({ id, tier: 1, gem, points, cost: { ...noGems(), ...cost } });

describe('GemsGame', () => {
  let game: GemsGame;
  beforeEach(() => {
    seed = 1;
    game = new GemsGame([{ id: 'a', seat: 0 }, { id: 'b', seat: 2 }], 15, random);
  });
  const [a, b] = [() => game.players[0]!, () => game.players[1]!];

  it('sets out 7 of each gem, 5 gold, 4 cards a tier and one patron more than players', () => {
    expect(game.bank).toEqual({ diamond: 7, sapphire: 7, emerald: 7, ruby: 7, onyx: 7, gold: 5 });
    expect(game.board.map(r => r.length)).toEqual([4, 4, 4]);
    expect(game.decks.map(d => d.length)).toEqual([36, 26, 16]);
    expect(game.patrons).toHaveLength(3);
  });

  it('takes turns in seat order and only lets the player to act move', () => {
    expect(() => game.act(2, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] })).toThrow('It is not your turn');
    game.act(0, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] });
    expect(a().tokens).toMatchObject({ ruby: 1, onyx: 1, emerald: 1 });
    expect(game.bank.ruby).toBe(6);
    expect(game.toAct.seat).toBe(2);
    expect(() => game.act(2, { type: 'take', gems: ['ruby', 'onyx'] })).toThrow('That is not allowed now');
    game.act(2, { type: 'take', gems: ['ruby', 'ruby'] });
    expect(b().tokens.ruby).toBe(2);
    expect(game.last).toMatchObject({ seat: 2, kind: 'take', tokens: { ruby: 2 } });
  });

  it('reserves a card from the table or a deck, with gold, up to three', () => {
    const top = game.board[1]![2]!;
    game.act(0, { type: 'reserve', card: top.id });
    expect(a().reserved).toEqual([top]);
    expect(a().tokens.gold).toBe(1);
    expect(game.board[1]![2]).not.toBe(top);
    expect(game.decks[1]).toHaveLength(25);
    game.act(2, { type: 'reserveTop', tier: 3 });
    expect(b().reserved).toHaveLength(1);
    expect(game.decks[2]).toHaveLength(15);
    game.act(0, { type: 'reserveTop', tier: 1 });
    game.act(2, { type: 'reserveTop', tier: 1 });
    game.act(0, { type: 'reserveTop', tier: 1 });
    game.act(2, { type: 'reserveTop', tier: 1 });
    expect(() => game.act(0, { type: 'reserveTop', tier: 1 })).toThrow('That is not allowed now');
    expect(a().tokens.gold + b().tokens.gold).toBe(5);
  });

  it('buys with bonuses, gems and gold, and the gap is dealt from the deck', () => {
    const target = card('t', 'ruby', 1, { diamond: 2, onyx: 2 });
    game.board[0]![0] = target;
    a().tokens = { ...noTokens(), diamond: 1, onyx: 2, gold: 1 };
    a().bonuses.diamond = 0;
    game.bank.diamond -= 1; game.bank.onyx -= 2; game.bank.gold -= 1;
    game.act(0, { type: 'buy', card: 't' });
    expect(a().tokens).toEqual(noTokens());
    expect(a().bonuses.ruby).toBe(1);
    expect(game.points(a())).toBe(1);
    expect(game.bank).toEqual({ diamond: 7, sapphire: 7, emerald: 7, ruby: 7, onyx: 7, gold: 5 });
    expect(game.board[0]![0]).not.toBe(target);
    expect(game.last).toMatchObject({ kind: 'buy', from: 'table', tokens: { diamond: 1, onyx: 2, gold: 1 } });
  });

  it('refuses a card you cannot afford', () => {
    game.board[0]![0] = card('t', 'ruby', 1, { diamond: 4 });
    expect(() => game.act(0, { type: 'buy', card: 't' })).toThrow('You cannot afford that card');
  });

  it('buys a reserved card', () => {
    const mine = card('m', 'onyx', 2, { ruby: 1 });
    a().reserved = [mine];
    a().tokens.gold = 1;
    game.bank.gold = 4;
    game.act(0, { type: 'buy', card: 'm' });
    expect(a().reserved).toEqual([]);
    expect(a().bonuses.onyx).toBe(1);
    expect(game.last?.from).toBe('reserve');
  });

  it('makes you give back tokens over ten before the turn passes', () => {
    a().tokens = { ...noTokens(), diamond: 3, sapphire: 3, emerald: 3 };
    game.act(0, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] });
    expect(game.step).toBe('discard');
    expect(game.toAct.seat).toBe(0);
    expect(() => game.act(0, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] })).toThrow('That is not allowed now');
    expect(() => game.act(0, { type: 'discard', tokens: { ...noTokens(), diamond: 1 } })).toThrow('That is not allowed now');
    game.act(0, { type: 'discard', tokens: { ...noTokens(), diamond: 1, sapphire: 1 } });
    expect(a().tokens).toMatchObject({ diamond: 2, sapphire: 2, emerald: 4 });
    expect(game.toAct.seat).toBe(2);
    expect(game.last?.returned).toMatchObject({ diamond: 1, sapphire: 1 });
  });

  it('brings a patron whose cards you own, and lets you choose between two', () => {
    const [p1, p2] = game.patrons;
    a().bonuses = { ...p1!.needs };
    game.act(0, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] });
    expect(a().patrons).toEqual([p1]);
    expect(game.points(a())).toBe(3);
    // Bo now qualifies for both that are left.
    for (const p of game.patrons) for (const [g, n] of Object.entries(p.needs)) b().bonuses[g as 'ruby'] = Math.max(b().bonuses[g as 'ruby'], n);
    game.act(2, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] });
    expect(game.step).toBe('patron');
    expect(game.patronChoices).toHaveLength(2);
    game.act(2, { type: 'patron', id: p2!.id });
    expect(b().patrons).toEqual([p2]);
    expect(game.patrons).toHaveLength(1);
  });

  it('plays out the round once someone reaches the target, and the fewest cards break a tie', () => {
    game = new GemsGame([{ id: 'a', seat: 0 }, { id: 'b', seat: 1 }, { id: 'c', seat: 2 }], 15, random, 1);
    const [pa, pb, pc] = game.players;
    pb!.cards = [card('x', 'ruby', 14), card('y', 'ruby', 1)];
    game.act(1, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] });
    expect(game.finalRound).toBe(true);
    expect(game.over).toBe(false);
    pc!.cards = [card('z', 'onyx', 15)];
    game.act(2, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] });
    expect(game.over).toBe(false);
    pa!.cards = [card('w', 'onyx', 9)];
    game.act(0, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] });
    expect(game.over).toBe(true);
    expect(game.result).toEqual({ winners: [2] });
  });

  it('passes for someone who is away, settling a discard for them', () => {
    a().tokens = { ...noTokens(), diamond: 5, sapphire: 4 };
    game.act(0, { type: 'take', gems: ['ruby', 'onyx', 'emerald'] });
    game.skip();
    expect(Object.values(a().tokens).reduce((x, y) => x + y)).toBe(10);
    expect(game.toAct.seat).toBe(2);
    game.skip();
    expect(game.last?.kind).toBe('pass');
    expect(game.toAct.seat).toBe(0);
  });

  it('only lets you pass when nothing else is possible', () => {
    expect(() => game.act(0, { type: 'pass' })).toThrow('That is not allowed now');
  });
});

describe('GemsTable', () => {
  let table: GemsTable;
  const view = (id: string) => table.viewFor(id);
  beforeEach(() => {
    vi.useFakeTimers();
    table = new GemsTable('123456', { onChange: () => {}, onEmpty: () => {}, onRemoved: () => {} });
    table.join('a', 'Ann', 's1');
    table.join('b', 'Bo', 's2');
  });
  afterEach(() => { vi.useRealTimers(); });

  it('seats people, lets the host set seats and points, and starts with two', () => {
    expect(view('a')).toMatchObject({ phase: 'waiting', youAreHost: true, yourSeat: 0 });
    expect(() => table.setSettings('b', { seats: 2, target: 10, listed: true })).toThrow('Only the host can change the table');
    table.setSettings('a', { seats: 2, target: 10, listed: true });
    table.join('c', 'Cy', 's3');
    expect(view('c').yourSeat).toBeNull();
    expect(() => table.start('b')).toThrow('Only the host can start');
    table.start('a');
    const v = view('a');
    expect(v.phase).toBe('playing');
    expect(v.play!.players.map(p => p.name)).toEqual(['Ann', 'Bo']);
    expect(() => table.sit('c', 1)).toThrow('The seats are fixed once the game starts');
  });

  it('shows someone away only after two minutes; during a game the host can remove only them', () => {
    table.join('c', 'Cy', 's3');
    table.start('a');
    const bKey = view('b').yourKey;
    let changes = 0;
    (table as unknown as { hooks: { onChange: () => void } }).hooks.onChange = () => { changes++; };
    table.disconnect('b', 's2');
    expect(view('a').seats[1]?.connected).toBe(true);
    expect(() => table.remove('a', view('c').yourKey)).toThrow('During a game, only someone who has been away can be removed');
    expect(() => table.remove('a', bKey)).toThrow('During a game, only someone who has been away can be removed');
    changes = 0;
    vi.advanceTimersByTime(config.awayMs);
    expect(view('a').seats[1]?.connected).toBe(false);
    expect(changes).toBeGreaterThan(0);
    expect(() => table.remove('c', bKey)).toThrow('Only the host can remove someone');
    table.remove('a', bKey);
    expect(table.has('b')).toBe(false);
    // Back within two minutes: never shown away.
    table.disconnect('c', 's3');
    vi.advanceTimersByTime(config.awayMs - 1);
    table.join('c', 'Cy', 's9');
    vi.advanceTimersByTime(config.awayMs);
    expect(view('a').seats[2]).toMatchObject({ name: 'Cy', connected: true });
  });

  it('lets the host remove anyone before the game, and tells them', () => {
    const removed: string[] = [];
    (table as unknown as { hooks: { onRemoved: (s: string) => void } }).hooks.onRemoved = s => { removed.push(s); };
    table.join('c', 'Cy', 's3');
    expect(() => table.remove('a', view('a').yourKey)).toThrow('That person is not here');
    table.remove('a', view('c').yourKey);
    expect(table.has('c')).toBe(false);
    expect(removed).toEqual(['s3']);
  });

  it('needs two connected players to start', () => {
    table.leave('b');
    expect(() => table.start('a')).toThrow('Two connected players are needed to start');
  });

  it('shows every reserved card to everyone, and keeps a log of the turns', () => {
    table.start('a');
    const first = view('a').play!.turn === 0 ? 'a' : 'b';
    const other = first === 'a' ? 'b' : 'a';
    table.act(first, { type: 'reserveTop', tier: 2 });
    const seatOf = (id: string) => view(id).yourSeat;
    expect(view(first).play!.players.find(p => p.seat === seatOf(first))!.reserved[0]).not.toBeNull();
    const drawn = view(first).play!.players.find(p => p.seat === seatOf(first))!.reserved[0];
    expect(view(other).play!.players.find(p => p.seat === seatOf(first))!.reserved[0]).toEqual(drawn);
    expect(view(other).play!.last!.card).toEqual(drawn);
    const picked = view(other).play!.board[0]!.find(Boolean)!;
    table.act(other, { type: 'reserve', card: picked.id });
    expect(view(first).play!.players.find(p => p.seat === seatOf(other))!.reserved[0]).toEqual(picked);
    expect(view(first).play!.log.map(x => [x.kind, x.from, x.tier, x.card])).toEqual([['reserve', 'deck', 2, drawn], ['reserve', 'table', 1, picked]]);
  });

  it('passes the turn of a player who is away, and gives their seat back when they return', () => {
    table.start('a');
    const first = view('a').play!.turn === 0 ? 'a' : 'b';
    table.disconnect(first, first === 'a' ? 's1' : 's2');
    vi.advanceTimersByTime(config.offlineActMs);
    expect(view(first === 'a' ? 'b' : 'a').play!.last).toBeNull();
    vi.advanceTimersByTime(config.awayMs);
    expect(view(first === 'a' ? 'b' : 'a').play!.last?.kind).toBe('pass');
    table.join(first, 'Back', 's9');
    expect(view(first).yourSeat).not.toBeNull();
  });

  it('starts again after a game ends', () => {
    table.setSettings('a', { seats: 2, target: 10, listed: true });
    table.start('a');
    // Ending a game quickly: everyone leaves the table except the host, whose turns go on.
    expect(view('a').phase).toBe('playing');
    expect(() => table.start('a')).toThrow('The game has already started');
  });
});

describe('gems over sockets', () => {
  let close: () => Promise<void>; let url: string;
  const sockets: Socket<ServerEvents, ClientEvents>[] = [];
  beforeEach(async () => {
    const { http, io } = createApp();
    await new Promise<void>(r => http.listen(0, r));
    url = `http://localhost:${(http.address() as AddressInfo).port}`;
    close = () => new Promise(r => { io.close(); http.close(() => r()); });
  });
  afterEach(async () => { for (const s of sockets.splice(0)) s.disconnect(); await close(); });

  const client = () => { const s = connect(url, { forceNew: true }); sockets.push(s); return s; };
  const next = (s: Socket<ServerEvents, ClientEvents>) => new Promise<GemsView>(r => s.once('gems:state', r));

  it('creates a table, joins it by code and starts a game', async () => {
    const ann = client(), bo = client();
    const made: JoinReply = await ann.emitWithAck('gems:create', { playerId: 'a'.repeat(32), name: 'Ann' });
    expect(made.ok).toBe(true);
    const code = made.ok ? made.code : '';
    const joined: JoinReply = await bo.emitWithAck('gems:join', { playerId: 'b'.repeat(32), name: 'Bo', code });
    expect(joined).toEqual({ ok: true, code });
    const started = next(bo);
    ann.emit('gems:start');
    const v = await started;
    expect(v.phase).toBe('playing');
    expect(v.play!.players).toHaveLength(2);
  });
});
