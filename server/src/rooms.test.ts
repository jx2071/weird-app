import { GuessLimit } from './socket/GuessLimit.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from './config.ts';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import type { ClientEvents, JoinReply, RoomView, ServerEvents } from '@xiangqi/shared';
import { createApp } from './app.ts';
import { Room } from './rooms/Room.ts';

const at = (c: number, r: number) => r * 9 + c;
const rules = { allowUndo: true, allowSpectators: true, timer: false, secondsPerTurn: 30, listed: true };

describe('Room', () => {
  let room: Room; let emptied: boolean; let removed: string[];
  const view = (id = 'a') => room.viewFor(id);
  const redMove = () => room.move('a', { from: at(1, 7), to: at(4, 7) });
  const blackMove = () => room.move('b', { from: at(1, 0), to: at(2, 2) });
  beforeEach(() => {
    vi.useFakeTimers();
    emptied = false; removed = [];
    room = new Room('004217', { onChange: () => {}, onEmpty: () => { emptied = true; }, onRemoved: s => { removed.push(s); } });
    room.join('a', 'Momo', 's1');
    room.join('b', 'Momo', 's2');
  });
  afterEach(() => { vi.useRealTimers(); });

  it('seats two players and lets a third watch without acting', () => {
    expect(view('a').you).toBe('red');
    expect(view('b').you).toBe('black');
    room.join('c', 'Momo', 's3');
    expect(room.audience().map(a => [a.socketId, a.view.you])).toEqual([['s1', 'red'], ['s2', 'black'], ['s3', null]]);
    room.start('a');
    for (const act of [() => room.move('c', { from: at(1, 7), to: at(4, 7) }), () => room.resign('c'), () => room.requestUndo('c'), () => room.respondUndo('c', true)]) expect(act).toThrow('Only players');
    expect(() => room.sit('c')).toThrow('taken');
    room.rename('c', 'Cy');
    expect(view().spectators.map(s => s.name)).toEqual(['Cy']);
    room.disconnect('c', 's3');
    vi.advanceTimersByTime(config.awayMs);
    expect(view().spectators.map(s => s.connected)).toEqual([false]);
    vi.advanceTimersByTime(config.spectatorHoldMs);
    expect(view().spectators).toEqual([]);
    expect(view().phase).toBe('playing');
  });
  it('lets a spectator take a seat that opens up', () => {
    room.join('c', 'Cy', 's3');
    room.start('a');
    room.leave('b');
    expect(view('c').result).toEqual({ winner: 'red', reason: 'left' });
    room.sit('c');
    expect(view('c').you).toBe('black');
    expect(view('c').phase).toBe('waiting');
    expect(view('c').spectators).toEqual([]);
  });
  it('stays open for spectators when both players leave', () => {
    room.join('c', 'Cy', 's3');
    room.leave('a'); room.leave('b');
    expect(emptied).toBe(false);
    room.sit('c');
    expect(view('c').players[0]?.isHost).toBe(true);
    room.leave('c');
    expect(emptied).toBe(true);
  });
  it('gives the seat to the newest tab and ignores the old one closing', () => {
    room.start('a');
    room.join('a', 'Momo', 's7');
    expect(removed).toEqual(['s1']);
    room.disconnect('a', 's1');
    expect(view('a').you).toBe('red');
    expect(view('a').players.every(p => p.connected)).toBe(true);
  });
  it('lets the host move people, swapping with whoever is there', () => {
    room.join('c', 'Cy', 's3');
    const key = (id: string) => view(id).yourKey;
    const sides = () => ['a', 'b', 'c'].map(id => view(id).you);
    expect(() => room.place('b', key('b'), 'red')).toThrow('Only the host');
    room.place('a', key('a'), 'black');
    expect(sides()).toEqual(['black', 'red', null]);
    room.place('a', key('c'), 'black');
    expect(sides()).toEqual([null, 'red', 'black']);
    room.place('a', key('b'), null);
    expect(sides()).toEqual([null, null, 'black']);
    expect(() => room.start('a')).toThrow('Two connected');
    room.place('a', key('b'), 'red');
    room.start('a'); // the host may watch
    expect(() => room.place('a', key('a'), 'red')).toThrow('before the game');
  });
  it('keeps a watching host through a refresh, and passes the role on when they leave', () => {
    room.join('c', 'Cy', 's3');
    room.place('a', view('c').yourKey, 'red');
    room.disconnect('a', 's1');
    vi.advanceTimersByTime(5 * 60_000);
    room.join('a', 'Momo', 's9');
    expect(view('a')).toMatchObject({ you: null, youAreHost: true });
    room.leave('a');
    expect(view('b').youAreHost || view('c').youAreHost).toBe(true);
  });
  it('removes spectators and refuses new ones when the rule is off', () => {
    room.join('c', 'Cy', 's3');
    room.setRules('a', { ...rules, allowSpectators: false });
    expect(removed).toEqual(['s3']);
    expect(() => room.join('c', 'Cy', 's3')).toThrow('Room is full');
    expect(() => room.place('a', view('b').yourKey, null)).toThrow('not allowed');
    room.setRules('a', rules);
    room.join('c', 'Cy', 's3');
    room.place('a', view('a').yourKey, null);
    expect(() => room.setRules('a', { ...rules, allowSpectators: false })).toThrow('Take a seat');
  });
  it('limits how many can watch', () => {
    for (let i = 0; i < 50; i++) room.join(`w${i}`, 'Momo', `x${i}`);
    expect(() => room.join('late', 'Momo', 'y')).toThrow('Room is full');
    room.join('w3', 'Momo', 'new');
    expect(removed).toEqual(['x3']);
  });
  it('lets only the host edit rules, and only before the game', () => {
    expect(() => room.setRules('b', rules)).toThrow('Only the host');
    room.start('a');
    expect(() => room.setRules('a', rules)).toThrow('locked');
  });
  it('rejects illegal and out-of-turn moves', () => {
    room.start('a');
    expect(blackMove).toThrow('not your turn');
    expect(() => room.move('a', { from: at(0, 9), to: at(5, 5) })).toThrow('not allowed');
    expect(() => room.move('a', { from: at(0, 0), to: at(0, 1) })).toThrow('not allowed');
  });
  it('undoes one move before a reply and two after it', () => {
    room.start('a');
    const start = view().board;
    redMove();
    room.requestUndo('a'); room.respondUndo('b', true);
    expect(view().board).toBe(start);
    expect(view().turn).toBe('red');
    redMove(); blackMove();
    room.requestUndo('a'); room.respondUndo('b', true);
    expect(view().board).toBe(start);
    expect(view().canUndo).toBe(false);
  });
  it('needs the opponent to agree, and blocks asking again until a move', () => {
    room.start('a'); redMove();
    room.requestUndo('a');
    expect(() => room.respondUndo('a', true)).toThrow();
    room.respondUndo('b', false);
    expect(() => room.requestUndo('a')).toThrow('cannot undo');
    blackMove();
    expect(view().canUndo).toBe(true);
  });
  it('refuses undo when the rule is off', () => {
    room.setRules('a', { ...rules, allowUndo: false });
    room.start('a'); redMove();
    expect(() => room.requestUndo('a')).toThrow('cannot undo');
  });
  it('ends the game when time runs out, and restarts the clock each turn and after an undo', () => {
    room.setRules('a', { ...rules, timer: true });
    room.start('a');
    vi.advanceTimersByTime(20_000); redMove();
    expect(view().turnMsLeft).toBe(30_000);
    vi.advanceTimersByTime(20_000);
    room.requestUndo('a');
    expect(view().turnMsLeft).toBe(10_000);
    room.respondUndo('b', true);
    expect(view().turnMsLeft).toBe(30_000);
    vi.advanceTimersByTime(30_000);
    expect(view().result).toEqual({ winner: 'black', reason: 'timeout' });
  });
  it('swaps sides when both want a rematch', () => {
    room.start('a'); room.resign('a');
    expect(view().result).toEqual({ winner: 'black', reason: 'resign' });
    room.rematch('a');
    expect(view().phase).toBe('finished');
    room.rematch('b');
    expect(view().phase).toBe('waiting');
    expect(view('a').you).toBe('black');
  });
  it('holds a seat through a reconnect, then gives it up', () => {
    room.start('a');
    room.disconnect('b', 's2');
    vi.advanceTimersByTime(9 * 60_000);
    room.join('b', 'Momo', 's9');
    vi.advanceTimersByTime(9 * 60_000);
    expect(view().phase).toBe('playing');
    room.disconnect('b', 's9');
    vi.advanceTimersByTime(10 * 60_000);
    expect(view().result).toEqual({ winner: 'red', reason: 'left' });
    room.leave('a');
    expect(emptied).toBe(true);
  });
});

describe('over sockets', () => {
  type Client = Socket<ServerEvents, ClientEvents>;
  const id = (c: string) => c.repeat(32);
  it('creates, joins, plays, and survives bad input', async () => {
    const app = createApp();
    await new Promise<void>(r => app.http.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
    const [a, b, c] = [1, 2, 3].map(() => connect(url, { forceNew: true }) as Client) as [Client, Client, Client];
    let seen: RoomView | undefined;
    b.on('room:state', v => { seen = v; });
    const join = (s: Client, who: string, code: string) => new Promise<JoinReply>(r => s.emit('room:join', { playerId: id(who), name: ' ', code }, r));
    const errorFrom = (s: Client) => new Promise<string>(r => s.once('room:error', r));
    try {
      const made = await new Promise<JoinReply>(r => a.emit('room:create', { playerId: id('a'), name: 'Ann' }, r));
      if (!made.ok) throw new Error(made.error);
      expect(made.code).toMatch(/^\d{6}$/);
      expect((await join(b, 'b', made.code)).ok).toBe(true);
      let watched: RoomView | undefined;
      c.on('room:state', v => { watched = v; });
      expect((await join(c, 'c', made.code)).ok).toBe(true);
      a.emit('game:start');
      a.emit('game:move', { from: at(1, 7), to: at(4, 7) });
      await vi.waitFor(() => expect(seen?.turn).toBe('black'));
      await vi.waitFor(() => expect(watched?.turn).toBe('black'));
      expect(watched?.you).toBeNull();
      expect(seen?.players.map(p => p.name)).toEqual(['Ann', 'Momo']);
      expect(JSON.stringify(seen)).not.toContain(id('a'));
      const err = errorFrom(b);
      b.emit('game:move', null as never);
      expect(await err).toBe('Bad request');
      c.emit('room:create', null as never, null as never);
      expect(await join(c, 'c', '12')).toEqual({ ok: false, error: 'Room codes are 6 digits' });
    } finally {
      for (const s of [a, b, c]) s.disconnect();
      await app.io.close();
    }
  });
});

it('too many wrong room codes block one address until the minute is over', () => {
  const limit = new GuessLimit(2, 60_000);
  limit.miss('a', 0); expect(limit.blocked('a', 1)).toBe(false);
  limit.miss('a', 1); expect(limit.blocked('a', 2)).toBe(true);
  expect(limit.blocked('b', 2)).toBe(false);
  expect(limit.blocked('a', 60_001)).toBe(false);
});

describe('Chess room', () => {
  const sq = (name: string) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]!);
  let room: Room;
  const play = (id: string, from: string, to: string) => room.move(id, { from: sq(from), to: sq(to) });
  beforeEach(() => {
    room = new Room('112358', { onChange: () => {}, onEmpty: () => {}, onRemoved: () => {} }, 'chess');
    room.join('a', 'Momo', 's1');
    room.join('b', 'Lily', 's2');
    room.start('a');
  });

  it('plays chess, with White in the red seat moving first', () => {
    const v = room.viewFor('a');
    expect(v.game).toBe('chess');
    expect(v.board).toHaveLength(64);
    expect(() => play('b', 'e7', 'e5')).toThrow('not your turn');
    expect(() => room.move('a', { from: sq('e2'), to: sq('e4'), promote: 'queen' })).toThrow('not allowed');
    // Fool's mate.
    play('a', 'f2', 'f3'); play('b', 'e7', 'e5'); play('a', 'g2', 'g4'); play('b', 'd8', 'h4');
    expect(room.viewFor('a').result).toEqual({ winner: 'black', reason: 'checkmate' });
  });

  it('ends in a draw when a position comes up a third time', () => {
    for (let i = 0; i < 2; i++) { play('a', 'g1', 'f3'); play('b', 'g8', 'f6'); play('a', 'f3', 'g1'); play('b', 'f6', 'g8'); }
    expect(room.viewFor('a').result).toEqual({ winner: null, reason: 'repetition' });
  });
});

describe('A 五子棋 room', () => {
  const pt = (r: number, c: number) => r * 15 + c;
  let room: Room;
  const place = (id: string, point: number) => room.move(id, { from: point, to: point });
  beforeEach(() => {
    room = new Room('271828', { onChange: () => {}, onEmpty: () => {}, onRemoved: () => {} }, 'gomoku');
    room.join('a', 'Momo', 's1');
    room.join('b', 'Lily', 's2');
    room.start('a');
  });

  it('plays to five in a row, Black in the red seat first', () => {
    const v = room.viewFor('a');
    expect(v.game).toBe('gomoku');
    expect(v.board).toHaveLength(225);
    expect(() => place('b', pt(7, 7))).toThrow('not your turn');
    expect(() => room.move('a', { from: pt(7, 7), to: pt(7, 8) })).toThrow('not allowed');
    for (let i = 0; i < 4; i++) { place('a', pt(7, 3 + i)); place('b', pt(8, 3 + i)); }
    expect(() => place('a', pt(8, 3))).toThrow('not allowed');
    place('a', pt(7, 7));
    expect(room.viewFor('b').result).toEqual({ winner: 'red', reason: 'five' });
    expect(room.viewFor('b').lastMove).toEqual({ from: pt(7, 7), to: pt(7, 7) });
  });

  it('takes a stone back with undo', () => {
    place('a', pt(7, 7));
    room.requestUndo('a');
    room.respondUndo('b', true);
    expect(room.viewFor('a').board.every(s => s === null)).toBe(true);
    expect(room.viewFor('a').turn).toBe('red');
  });
});
