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
    table = new Table('123456', { onChange: () => {}, onEmpty: () => { emptied = true; }, onRemoved: () => {} });
    table.join('a', 'Ann', 's1');
    table.join('b', 'Bo', 's2');
  });
  afterEach(() => { vi.useRealTimers(); });

  it('seats people in order, with chips, and makes the first one host', () => {
    expect(names()).toEqual(['Ann', 'Bo', null, null, null, null]);
    expect(view('a')).toMatchObject({ youAreHost: true, yourSeat: 0 });
    expect(view('b')).toMatchObject({ youAreHost: false, yourSeat: 1 });
    expect(view('a').seats[1]?.stack).toBe(1000);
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
    expect(view('b').seats[0]).toMatchObject({ name: 'Ann', connected: false });
    vi.advanceTimersByTime(config.seatHoldMs);
    expect(view('b')).toMatchObject({ youAreHost: true });
    expect(names('b')).toEqual([null, 'Bo', null, null, null, null]);
    table.leave('b');
    expect(emptied).toBe(true);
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
