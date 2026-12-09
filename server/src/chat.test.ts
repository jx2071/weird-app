import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { CHAT_KEEP, MAX_CHAT, type ChatMessage, type ClientEvents, type JoinReply, type Message, type ServerEvents } from '@xiangqi/shared';
import { createApp } from './app.ts';
import { ChatLog } from './rooms/chat.ts';

describe('ChatLog', () => {
  it('keeps the most recent messages, oldest first', () => {
    const log = new ChatLog();
    for (let n = 0; n < CHAT_KEEP + 5; n++) log.add(1, 'Ann', `m${n}`);
    const all = log.all();
    expect(all).toHaveLength(CHAT_KEEP);
    expect(all[0]!.text).toBe('m5');
    expect(all.at(-1)!.text).toBe(`m${CHAT_KEEP + 4}`);
  });
});

describe('chat over sockets', () => {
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
  const heard = (s: Socket<ServerEvents, ClientEvents>) => new Promise<ChatMessage>(r => s.once('chat:message', r));

  it('sends to everyone in the room, keeps a history, and slows down a flood', async () => {
    const ann = client(), bo = client(), cy = client();
    const made: JoinReply = await ann.emitWithAck('room:create', { playerId: 'a'.repeat(32), name: 'Ann' });
    const code = made.ok ? made.code : '';
    await bo.emitWithAck('room:join', { playerId: 'b'.repeat(32), name: 'Bo', code });
    // Someone in another room hears nothing.
    await cy.emitWithAck('gems:create', { playerId: 'c'.repeat(32), name: 'Cy' });
    let strayed = false;
    cy.on('chat:message', () => { strayed = true; });

    const toAnn = heard(ann), toBo = heard(bo);
    ann.emit('chat:send', `  hello\n  there ${'!'.repeat(200)}`);
    const [a, b] = await Promise.all([toAnn, toBo]);
    expect(b).toEqual(a);
    expect(a).toMatchObject({ name: 'Ann', text: `hello there ${'!'.repeat(MAX_CHAT - 12)}` });

    const refused = new Promise<Message>(r => ann.once('room:error', r));
    ann.emit('chat:send', 'again');
    expect(await refused).toBe('Slow down a little');

    const history: ChatMessage[] = await bo.emitWithAck('chat:history');
    expect(history.map(m => m.name)).toEqual(['Ann']);
    expect(await cy.emitWithAck('chat:history')).toEqual([]);
    expect(strayed).toBe(false);
  });
});
