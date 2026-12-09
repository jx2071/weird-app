import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { DEFAULT_TABLE, type ClientEvents, type JoinReply, type ServerEvents, type TableView } from '@xiangqi/shared';
import { createApp } from './app.ts';
import { Table } from './rooms/Table.ts';
import { config } from './config.ts';

describe('Table', () => {
  let table: Table; let emptied: boolean;
  const view = (id: string) => table.viewFor(id);
  const names = (id = 'a') => view(id).seats.map(s => s?.name ?? null);
  beforeEach(() => {
    vi.useFakeTimers();
    emptied = false;
    table = new Table('123456', { onChange: () => {}, onEmpty: () => { emptied = true; }, onRemoved: () => {} }, { ...DEFAULT_TABLE, seats: 6 });
    table.join('a', 'Ann', 's1');
    table.join('b', 'Bo', 's2');
  });
  afterEach(() => { vi.useRealTimers(); });

  it('seats people in order, with chips, and makes the first one host', () => {
    expect(names()).toEqual(['Ann', 'Bo', null, null, null, null]);
    expect(view('a')).toMatchObject({ youAreHost: true, yourSeat: 0 });
    expect(view('b')).toMatchObject({ youAreHost: false, yourSeat: 1 });
    expect(view('a').seats[1]?.stack).toBe(DEFAULT_TABLE.stack);
  });

  it('lets people move seats and stand up, but not into a taken seat', () => {
    table.sit('b', 4);
    expect(names()).toEqual(['Ann', null, null, null, 'Bo', null]);
    expect(() => table.sit('b', 0)).toThrow('That seat is taken');
    expect(() => table.sit('b', 6)).toThrow('There is no such seat');
    table.stand('b');
    expect(view('b').yourSeat).toBeNull();
    expect(view('a').watchers.map(w => w.name)).toEqual(['Bo']);
  });

  it('lets a full table watch, and seats them when a seat frees up', () => {
    for (const id of 'cdef') table.join(id, id, `s-${id}`);
    table.join('g', 'Gil', 's-g');
    expect(view('g').yourSeat).toBeNull();
    table.leave('c');
    table.sit('g', 2);
    expect(view('g').yourSeat).toBe(2);
  });

  it('only lets the host change the stakes, and moves people out of removed seats', () => {
    expect(() => table.setSettings('b', { ...DEFAULT_TABLE, seats: 2, stack: 500, bigBlind: 10 })).toThrow('Only the host can change the table');
    table.sit('b', 5);
    table.setSettings('a', { ...DEFAULT_TABLE, seats: 3, stack: 2000, bigBlind: 50, straddle: true });
    expect(names()).toEqual(['Ann', 'Bo', null]);
    expect(view('a').seats[0]?.stack).toBe(2000);
    expect(view('b').settings).toMatchObject({ rebuy: true, multiRun: true, straddle: true });
    table.join('c', 'Cy', 's3');
    expect(() => table.setSettings('a', { ...DEFAULT_TABLE, seats: 2, stack: 2000, bigBlind: 50 })).toThrow('More people are seated than that');
  });

  it('keeps a dropped seat for a while, hands the host on, and closes when everyone has gone', () => {
    table.disconnect('a', 's1');
    expect(view('b').seats[0]).toMatchObject({ name: 'Ann', connected: true });
    vi.advanceTimersByTime(config.awayMs);
    expect(view('b').seats[0]).toMatchObject({ name: 'Ann', connected: false });
    vi.advanceTimersByTime(config.seatHoldMs);
    expect(view('b')).toMatchObject({ youAreHost: true });
    expect(names('b')).toEqual([null, 'Bo', null, null, null, null]);
    table.leave('b');
    expect(emptied).toBe(true);
  });
});

describe('Table play', () => {
  let table: Table;
  const view = (id: string) => table.viewFor(id);
  /** Whoever is to act, by player ID. */
  const actor = () => [...'abc'].find(id => table.has(id) && view(id).yourSeat !== null && view(id).yourSeat === view(id).hand?.toAct) ?? null;
  /** Folds round the table until the hand ends. */
  const foldOut = () => { for (let i = 0; i < 5 && !view('a').hand?.result; i++) { const id = actor(); if (id) table.act(id, { type: 'fold' }); } };
  beforeEach(() => {
    vi.useFakeTimers();
    table = new Table('123456', { onChange: () => {}, onEmpty: () => {}, onRemoved: () => {} }, { ...DEFAULT_TABLE, seats: 6, stack: 1000, bigBlind: 20 });
    table.join('a', 'Ann', 's1');
  });
  afterEach(() => { vi.useRealTimers(); });

  it('lets you keep seeing your own cards after you fold, and nobody else', () => {
    table.join('b', 'Bo', 's2');
    table.join('c', 'Cy', 's3');
    table.start('a');
    const folder = actor()!;
    const seat = view(folder).yourSeat!;
    table.act(folder, { type: 'fold' });
    expect(view(folder).seats[seat]?.folded).toBe(true);
    expect(view(folder).seats[seat]?.cards).toHaveLength(2);
    expect(view(folder).seats[seat]?.cards?.every(c => typeof c === 'string')).toBe(true);
    for (const other of ['a', 'b', 'c'].filter(id => id !== folder)) expect(view(other).seats[seat]?.cards).toBeNull();
  });

  it('starts with two of six seats taken, posts the blinds by itself, and deals the next hand after a pause', () => {
    expect(() => table.start('a')).toThrow('Two seated players with chips are needed');
    table.join('b', 'Bo', 's2');
    expect(() => table.start('b')).toThrow('Only the host can start');
    table.start('a');
    const v = view('a');
    expect(v.phase).toBe('playing');
    expect(v.hand?.number).toBe(1);
    expect(v.seats.filter(s => s?.bet).map(s => s!.bet).sort()).toEqual([10, 20]);
    expect(v.seats[0]?.cards).toHaveLength(2);
    expect(v.seats[1]?.cards).toEqual([null, null]); // someone else's cards stay face down
    foldOut();
    expect(view('a').hand?.result?.uncontested).toBe(true);
    vi.advanceTimersByTime(config.betweenHandsMs);
    expect(view('a').hand?.number).toBe(2);
    expect(view('a').hand?.button).toBe(1); // the button moved on
  });

  it('pauses with one player left, and deals again when someone sits', () => {
    table.join('b', 'Bo', 's2');
    table.start('a');
    table.stand('b'); // gets up once this hand ends
    expect(view('a').hand?.result).toBeNull();
    foldOut();
    expect(view('b').yourSeat).toBeNull();
    vi.advanceTimersByTime(config.betweenHandsMs);
    expect(view('a').paused).toBe(true);
    table.join('c', 'Cy', 's3');
    vi.advanceTimersByTime(1500);
    expect(view('a').paused).toBe(false);
    expect(view('a').hand?.number).toBe(2);
  });

  it('keeps chips through standing up and leaving, and lets a short stack buy back in between hands', () => {
    table.join('b', 'Bo', 's2');
    table.start('a');
    const blind = (id: string) => view(id).seats.find(s => s?.key === view(id).yourKey)!.bet;
    const bPaid = blind('b');
    table.leave('b'); // folds, loses the blind
    expect(table.has('b')).toBe(false);
    table.join('b', 'Bo', 's4');
    expect(view('b').yourStack).toBe(1000 - bPaid);
    expect(view('b').canRebuy).toBe(true);
    table.rebuy('b');
    expect(view('b').yourStack).toBe(2000 - bPaid);
    expect(() => table.rebuy('b')).toThrow('You can buy back in once you have fewer chips than the start');
  });

  it('keeps a scoreboard of chips and buy-ins, with those who left', () => {
    table.join('b', 'Bo', 's2');
    table.start('a');
    const bPaid = view('b').seats.find(s => s?.key === view('b').yourKey)!.bet;
    table.leave('b');
    let rows = view('a').scores;
    expect(rows).toHaveLength(2);
    expect(rows.find(r => r.name === 'Bo')).toMatchObject({ chips: 1000 - bPaid, bought: 1000, here: false, you: false });
    expect(rows[0]).toMatchObject({ name: 'Ann', you: true, chips: 1000 + bPaid }); // ahead, so first
    table.join('b', 'Bo', 's3');
    table.rebuy('b');
    rows = view('b').scores;
    expect(rows.find(r => r.you)).toMatchObject({ chips: 2000 - bPaid, bought: 2000, here: true });
  });

  it('shows the last hand: the board, your cards, and cards held to a showdown', () => {
    table.join('b', 'Bo', 's2');
    table.join('c', 'Cy', 's3');
    table.start('a');
    expect(view('a').lastHand).toBeNull();
    // One folds, the other two check it down to a showdown.
    table.act(actor()!, { type: 'fold' });
    for (let i = 0; i < 12 && !view('a').hand?.result; i++) {
      const id = actor()!;
      table.act(id, view(id).you!.canCheck ? { type: 'check' } : { type: 'call' });
    }
    const folder = view('a').lastHand!.players.find(p => p.folded)!;
    for (const id of ['a', 'b', 'c']) {
      const last = view(id).lastHand!;
      expect(last.number).toBe(1);
      expect(last.boards[0]).toHaveLength(5);
      for (const p of last.players) {
        if (p.you) expect(p.cards).toHaveLength(2);
        else expect(p.cards === null).toBe(p.folded);
      }
      expect(last.players.filter(p => p.won > 0).length).toBeGreaterThan(0);
    }
    expect(folder.cards === null || folder.you).toBe(true);
  });

  it('hides the cards of a hand won without a showdown, except your own', () => {
    table.join('b', 'Bo', 's2');
    table.start('a');
    table.act(actor()!, { type: 'fold' });
    const last = view('a').lastHand!;
    expect(last.uncontested).toBe(true);
    expect(last.players.find(p => p.you)!.cards).toHaveLength(2);
    expect(last.players.find(p => !p.you)!.cards).toBeNull();
  });

  it('stands you up only when the hand you are in ends, and counts down to the next hand', () => {
    table.join('b', 'Bo', 's2');
    table.join('c', 'Cy', 's3');
    table.start('a');
    table.stand('a');
    expect(view('a').yourSeat).toBe(0); // still playing this hand
    expect(view('a').yourStandPending).toBe(true);
    expect(view('a').seats[0]?.folded).toBe(false);
    table.stand('a'); // changed their mind
    expect(view('a').yourStandPending).toBe(false);
    table.stand('a');
    foldOut();
    expect(view('a').yourSeat).toBeNull();
    expect(view('b').nextDealMs).toBe(config.betweenHandsMs);
    vi.advanceTimersByTime(2000);
    expect(view('b').nextDealMs).toBe(config.betweenHandsMs - 2000);
    vi.advanceTimersByTime(config.betweenHandsMs);
    expect(view('b').hand?.number).toBe(2);
    expect(view('b').nextDealMs).toBeNull();
    expect(view('b').seats[0]).toBeNull();
  });

  it('times out a player who does not act', () => {
    table.join('b', 'Bo', 's2');
    table.start('a');
    expect(view('a').hand?.msLeft).toBe(config.actMs);
    vi.advanceTimersByTime(config.actMs);
    // Heads-up the button (small blind) faced the big blind and folded.
    expect(view('a').hand?.result?.uncontested).toBe(true);
  });

  it('keeps the usual clock for a player whose connection dropped only a moment ago', () => {
    table.join('b', 'Bo', 's2');
    table.start('a');
    const id = actor()!;
    table.disconnect(id, id === 'a' ? 's1' : 's2');
    const other = id === 'a' ? 'b' : 'a';
    expect(view(other).hand?.msLeft).toBe(config.actMs);
    vi.advanceTimersByTime(config.actMs);
    expect(view(other).hand?.result?.uncontested).toBe(true);
  });

  it('turns everyone\'s cards up once all are all-in, before the runs are chosen', () => {
    table.join('b', 'Bo', 's2');
    table.start('a');
    let id = actor()!;
    table.act(id, { type: 'raise', to: view(id).you!.maxRaiseTo });
    id = actor()!;
    table.act(id, { type: 'call' });
    expect(view('a').hand?.street).toBe('runChoice');
    expect(view('a').seats[1]?.cards?.every(Boolean)).toBe(true);
  });

  it('fixes the seat count once playing, but takes new blinds for the next hand', () => {
    table.join('b', 'Bo', 's2');
    table.start('a');
    expect(() => table.setSettings('a', { ...DEFAULT_TABLE, seats: 4 })).toThrow('The seats are fixed once the game starts');
    table.setSettings('a', { ...DEFAULT_TABLE, seats: 6, bigBlind: 100 });
    foldOut();
    vi.advanceTimersByTime(config.betweenHandsMs);
    expect(view('a').seats.filter(s => s?.bet).map(s => s!.bet).sort((x, y) => x - y)).toEqual([50, 100]);
  });
});

type Client = Socket<ServerEvents, ClientEvents>;
const id = (who: string) => who.repeat(32);

describe('tables over sockets', () => {
  it('creates a table with settings, joins it by code, and checks what is sent', async () => {
    const app = createApp();
    await new Promise<void>(r => app.http.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
    const [a, b] = [1, 2].map(() => connect(url, { forceNew: true }) as Client) as [Client, Client];
    let seen: TableView | undefined;
    b.on('table:state', v => { seen = v; });
    try {
      const made = await new Promise<JoinReply>(r => a.emit('table:create', { playerId: id('a'), name: 'Ann', settings: { ...DEFAULT_TABLE, seats: 4, stack: 500, bigBlind: 10 } }, r));
      if (!made.ok) throw new Error(made.error);
      expect(await new Promise<JoinReply>(r => b.emit('table:join', { playerId: id('b'), name: 'Bo', code: made.code }, r))).toEqual({ ok: true, code: made.code });
      await vi.waitFor(() => expect(seen?.seats.map(s => s?.name ?? null)).toEqual(['Ann', 'Bo', null, null]));
      expect(JSON.stringify(seen)).not.toContain(id('a'));
      b.emit('table:sit', 3);
      await vi.waitFor(() => expect(seen?.yourSeat).toBe(3));
      const err = new Promise<string>(r => b.once('room:error', r));
      b.emit('table:settings', { ...DEFAULT_TABLE, seats: 4, stack: 123, bigBlind: 10 });
      expect(await err).toBe('Bad request');
      // A table's code is not a chess room's.
      expect(await new Promise<JoinReply>(r => b.emit('room:join', { playerId: id('b'), name: 'Bo', code: made.code }, r))).toEqual({ ok: false, error: 'Room not found' });
    } finally {
      for (const s of [a, b]) s.disconnect();
      await app.io.close();
    }
  });
});

describe('A casual table', () => {
  let table: Table;
  const view = (id: string) => table.viewFor(id);
  const actor = () => [...'abc'].find(id => view(id).yourSeat !== null && view(id).yourSeat === view(id).hand?.toAct) ?? null;
  const seatOf = (seat: number) => [...'abc'].find(id => view(id).yourSeat === seat)!;
  beforeEach(() => {
    vi.useFakeTimers();
    table = new Table('123456', { onChange: () => {}, onEmpty: () => {}, onRemoved: () => {} }, { ...DEFAULT_TABLE, seats: 6, casual: true });
    for (const [id, name, s] of [['a', 'Ann', 's1'], ['b', 'Bo', 's2'], ['c', 'Cy', 's3']]) table.join(id!, name!, s!);
  });
  afterEach(() => { vi.useRealTimers(); });

  it('deals each hand once both blinds are in, and puts no clock on a turn', () => {
    table.start('a');
    expect(view('a').hand).toBeNull();
    const { small, big } = view('a').blinds!;
    expect(() => table.postBlind(seatOf(3 - small - big))).toThrow('That is not allowed now');
    table.postBlind(seatOf(small));
    expect(view('a').blinds!.ready).toEqual([small]);
    expect(view('a').hand).toBeNull();
    table.postBlind(seatOf(big));
    expect(view('a').hand?.number).toBe(1);
    expect(view('a').hand?.smallBlind).toBe(small);
    expect(view('a').blinds).toBeNull();
    expect(view('a').hand?.msLeft).toBeNull();
    vi.advanceTimersByTime(10 * config.actMs);
    expect(view('a').hand?.result).toBeNull(); // nobody was timed out
    for (let i = 0; i < 3 && !view('a').hand?.result; i++) table.act(actor()!, { type: 'fold' });
    vi.advanceTimersByTime(10 * config.betweenHandsMs);
    expect(view('a').hand?.number).toBe(1); // waits for the next blinds
    expect(view('a').blinds?.ready).toEqual([]);
  });

  it('still moves on quickly from a player who has gone offline', () => {
    table.start('a');
    const { small, big } = view('a').blinds!;
    table.postBlind(seatOf(small));
    table.postBlind(seatOf(big));
    const id = actor()!;
    table.disconnect(id, `s${'abc'.indexOf(id) + 1}`);
    vi.advanceTimersByTime(config.awayMs + config.offlineActMs);
    expect(view(id === 'a' ? 'b' : 'a').seats[view(id).yourSeat!]?.folded).toBe(true);
  });
});
