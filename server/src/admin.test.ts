import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { scryptSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { DEFAULT_GEMS, type AdminReply, type ClientEvents, type JoinReply, type RoomsReply, type ServerEvents } from '@xiangqi/shared';
import { createApp } from './app.ts';
import { isAdmin, issueToken, passwordMatches } from './admin.ts';
import { config } from './config.ts';

// The tests log in with a throwaway password, so the real one never appears in the repository.
const PASSWORD = 'test-password-123';
const ACCOUNT = 'tester';
const real = { account: config.adminAccount, hash: config.adminPasswordHash };
beforeAll(() => { config.adminAccount = ACCOUNT; config.adminPasswordHash = `testsalt.${scryptSync(PASSWORD, 'testsalt', 32).toString('base64url')}`; });
afterAll(() => { config.adminAccount = real.account; config.adminPasswordHash = real.hash; });

describe('admin login', () => {
  it('accepts only the admin account and password', () => {
    expect(passwordMatches(ACCOUNT, PASSWORD)).toBe(true);
    expect(passwordMatches(ACCOUNT, `${PASSWORD}x`)).toBe(false);
    expect(passwordMatches('admin', PASSWORD)).toBe(false);
  });

  it('lets no one in when the login is not set', () => {
    const saved = config.adminAccount;
    config.adminAccount = '';
    try { expect(passwordMatches('', PASSWORD)).toBe(false); } finally { config.adminAccount = saved; }
  });

  it('trusts only its own unexpired tokens', () => {
    const token = issueToken();
    expect(isAdmin(token)).toBe(true);
    expect(isAdmin(token, Date.now() + 8 * 24 * 60 * 60_000)).toBe(false);
    const [head, , mac] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'admin', exp: 9e9 })).toString('base64url');
    expect(isAdmin(`${head}.${forged}.${mac}`)).toBe(false);
    expect(isAdmin('nonsense')).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });
});

describe('the status page over sockets', () => {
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

  it('lists public rooms to everyone, private ones only to an admin, and lets an admin close a room', async () => {
    const ann = client(), bo = client(), viewer = client();
    const open: JoinReply = await ann.emitWithAck('gems:create', { playerId: 'a'.repeat(32), name: 'Ann' });
    const shut: JoinReply = await bo.emitWithAck('table:create', { playerId: 'b'.repeat(32), name: 'Bo' });
    const openCode = open.ok ? open.code : '', shutCode = shut.ok ? shut.code : '';
    // Bo makes the poker table private.
    const state = new Promise(r => bo.once('table:state', r));
    bo.emit('table:settings', { seats: 8, stack: 200, bigBlind: 2, rebuy: true, multiRun: true, straddle: true, casual: false, listed: false });
    await state;

    const seen: RoomsReply = await viewer.emitWithAck('rooms:list', {});
    expect(seen.admin).toBe(false);
    expect(seen.rooms.map(r => r.code)).toEqual([openCode]);
    expect(seen.rooms[0]).toMatchObject({ kind: 'gems', phase: 'waiting', players: 1, seats: DEFAULT_GEMS.seats, host: 'Ann', listed: true, casual: true });

    const wrong: AdminReply = await viewer.emitWithAck('admin:login', { account: ACCOUNT, password: 'nope' });
    expect(wrong).toEqual({ ok: false, error: 'Wrong account or password' });
    expect(await viewer.emitWithAck('admin:close', { token: 'forged', code: openCode })).toEqual({ ok: false, error: 'Admin login has expired, log in again' });

    const login: AdminReply = await viewer.emitWithAck('admin:login', { account: ACCOUNT, password: PASSWORD });
    const token = login.ok ? login.token : '';
    const all: RoomsReply = await viewer.emitWithAck('rooms:list', { token });
    expect(all.admin).toBe(true);
    expect(all.rooms.map(r => r.code).sort()).toEqual([openCode, shutCode].sort());
    expect(all.rooms.find(r => r.code === shutCode)).toMatchObject({ kind: 'holdem', listed: false, casual: false });

    const removed = new Promise(r => ann.once('room:removed', r));
    expect(await viewer.emitWithAck('admin:close', { token, code: openCode })).toEqual({ ok: true });
    expect(await removed).toBe('An admin closed this room');
    const after: RoomsReply = await viewer.emitWithAck('rooms:list', { token });
    expect(after.rooms.map(r => r.code)).toEqual([shutCode]);
    expect(await ann.emitWithAck('gems:join', { playerId: 'a'.repeat(32), name: 'Ann', code: openCode })).toEqual({ ok: false, error: 'Room not found' });
  });

  it('stops guessing the password after a few tries', async () => {
    const s = client();
    for (let i = 0; i < 5; i++) await s.emitWithAck('admin:login', { account: ACCOUNT, password: `guess${i}` });
    const blocked: AdminReply = await s.emitWithAck('admin:login', { account: ACCOUNT, password: PASSWORD });
    expect(blocked).toEqual({ ok: false, error: 'Too many tries, wait a minute' });
  });
});

