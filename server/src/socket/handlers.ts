import type { Server, Socket } from 'socket.io';
import type { ClientEvents, JoinReply, Message, ServerEvents } from '@xiangqi/shared';
import { RoomError, type Room } from '../rooms/Room.ts';
import { config } from '../config.ts';
import { RoomManager } from '../rooms/RoomManager.ts';
import type { Table } from '../rooms/Table.ts';
import { TableManager } from '../rooms/TableManager.ts';
import { GuessLimit } from './GuessLimit.ts';
import { cleanCode, cleanGame, cleanIdentity, cleanMove, cleanName, cleanPlace, cleanRules, cleanSeat, cleanTableSettings, cleanAction, cleanCount } from './validate.ts';

type IO = Server<ClientEvents, ServerEvents>;

/** The visitor's address. nginx on this machine passes it on; nobody else is trusted to. */
function addressOf({ handshake }: Socket): string {
  const real = handshake.headers['x-real-ip'];
  return /^(::ffff:)?127\.|^::1$/.test(handshake.address) && typeof real === 'string' ? real : handshake.address;
}

export function attachHandlers(io: IO): RoomManager {
  const onRemoved = (socketId: string, message: Message) => io.to(socketId).emit('room:removed', message);
  const rooms: RoomManager = new RoomManager({
    onChange: room => { for (const { socketId, view } of room.audience()) io.to(socketId).emit('room:state', view); },
    onRemoved,
  }, code => tables.peek(code) !== undefined);
  const tables: TableManager = new TableManager({
    onChange: table => { for (const { socketId, view } of table.audience()) io.to(socketId).emit('table:state', view); },
    onRemoved,
  }, code => rooms.peek(code) !== undefined);
  const guesses = new GuessLimit(config.maxWrongCodes, 60_000);
  io.on('connection', socket => handle(socket, rooms, tables, guesses));
  return rooms;
}

function handle(socket: Socket<ClientEvents, ServerEvents>, rooms: RoomManager, tables: TableManager, guesses: GuessLimit) {
  const address = addressOf(socket);
  // One socket is in one room or at one table at a time.
  let seat: { room: Room; playerId: string } | null = null;
  let chair: { table: Table; playerId: string } | null = null;

  const message = (err: unknown): Message => {
    if (err instanceof RoomError) return err.text;
    console.error(err);
    return 'Something went wrong';
  };
  /** A room or table by the code in `who`, counting wrong codes against this address. */
  const find = <T extends { has: (id: string) => boolean }>(places: { peek: (c: string) => T | undefined; get: (c: string) => T }, who: unknown): T => {
    const code = cleanCode(who);
    const place = places.peek(code);
    // People already there can always come back.
    if (place?.has(cleanIdentity(who).playerId)) return place;
    if (guesses.blocked(address)) throw new RoomError('Too many wrong codes, wait a minute');
    if (!place) guesses.miss(address);
    return places.get(code);
  };
  const leaveTable = () => { chair?.table.disconnect(chair.playerId, socket.id); chair = null; };
  const enter = (find: () => Room, who: unknown, reply: unknown) => {
    const answer = (r: JoinReply) => { if (typeof reply === 'function') reply(r); };
    try {
      const { playerId, name } = cleanIdentity(who);
      const room = find();
      if (seat && (seat.room !== room || seat.playerId !== playerId)) seat.room.disconnect(seat.playerId, socket.id);
      seat = null;
      leaveTable();
      room.join(playerId, name, socket.id);
      seat = { room, playerId };
      answer({ ok: true, code: room.code });
    } catch (err) {
      answer({ ok: false, error: message(err) });
    }
  };
  const act = (fn: (room: Room, id: string) => void) => {
    try {
      if (!seat) throw new RoomError('You are not in a room');
      fn(seat.room, seat.playerId);
    } catch (err) {
      socket.emit('room:error', message(err));
    }
  };

  const sitDown = (find: () => Table, who: unknown, reply: unknown) => {
    const answer = (r: JoinReply) => { if (typeof reply === 'function') reply(r); };
    try {
      const { playerId, name } = cleanIdentity(who);
      const table = find();
      if (chair && (chair.table !== table || chair.playerId !== playerId)) chair.table.disconnect(chair.playerId, socket.id);
      chair = null;
      if (seat) { seat.room.disconnect(seat.playerId, socket.id); seat = null; }
      table.join(playerId, name, socket.id);
      chair = { table, playerId };
      answer({ ok: true, code: table.code });
    } catch (err) {
      answer({ ok: false, error: message(err) });
    }
  };
  const atTable = (fn: (table: Table, id: string) => void) => {
    try {
      if (!chair) throw new RoomError('You are not in a room');
      fn(chair.table, chair.playerId);
    } catch (err) {
      socket.emit('room:error', message(err));
    }
  };

  socket.on('room:create', (who, reply) => enter(() => rooms.create(cleanGame(who)), who, reply));
  socket.on('room:join', (who, reply) => enter(() => find(rooms, who), who, reply));
  socket.on('table:create', (who, reply) => sitDown(() => {
    const { settings } = (typeof who === 'object' && who) || {};
    return tables.create(settings === undefined ? undefined : cleanTableSettings(settings));
  }, who, reply));
  socket.on('table:join', (who, reply) => sitDown(() => find(tables, who), who, reply));
  socket.on('table:leave', () => { chair?.table.leave(chair.playerId); chair = null; });
  socket.on('table:sit', n => atTable((t, id) => t.sit(id, cleanSeat(n))));
  socket.on('table:stand', () => atTable((t, id) => t.stand(id)));
  socket.on('table:settings', v => atTable((t, id) => t.setSettings(id, cleanTableSettings(v))));
  socket.on('table:rename', name => atTable((t, id) => t.rename(id, cleanName(name))));
  socket.on('table:start', () => atTable((t, id) => t.start(id)));
  socket.on('table:act', action => atTable((t, id) => t.act(id, cleanAction(action))));
  socket.on('table:runs', times => atTable((t, id) => t.chooseRuns(id, cleanCount(times))));
  socket.on('table:straddle', on => atTable((t, id) => t.setStraddle(id, on === true)));
  socket.on('table:rebuy', () => atTable((t, id) => t.rebuy(id)));
  socket.on('table:blind', () => atTable((t, id) => t.postBlind(id)));
  socket.on('room:leave', () => { seat?.room.leave(seat.playerId); seat = null; });
  socket.on('room:sit', () => act((r, id) => r.sit(id)));
  socket.on('room:place', move => act((r, id) => { const { key, to } = cleanPlace(move); r.place(id, key, to); }));
  socket.on('room:rules', rules => act((r, id) => r.setRules(id, cleanRules(rules))));
  socket.on('player:rename', name => act((r, id) => r.rename(id, cleanName(name))));
  socket.on('game:start', () => act((r, id) => r.start(id)));
  socket.on('game:move', move => act((r, id) => r.move(id, cleanMove(move, r.squares))));
  socket.on('game:resign', () => act((r, id) => r.resign(id)));
  socket.on('game:rematch', () => act((r, id) => r.rematch(id)));
  socket.on('undo:request', () => act((r, id) => r.requestUndo(id)));
  socket.on('undo:respond', allow => act((r, id) => r.respondUndo(id, allow === true)));
  socket.on('disconnect', () => { seat?.room.disconnect(seat.playerId, socket.id); leaveTable(); });
}
