import type { Server, Socket } from 'socket.io';
import type { ClientEvents, JoinReply, Message, RoomSummary, ServerEvents } from '@xiangqi/shared';
import { isAdmin, issueToken, passwordMatches } from '../admin.ts';
import { RoomError, type Room } from '../rooms/Room.ts';
import { config } from '../config.ts';
import { RoomManager } from '../rooms/RoomManager.ts';
import type { Table } from '../rooms/Table.ts';
import { TableManager } from '../rooms/TableManager.ts';
import type { GemsTable } from '../rooms/GemsTable.ts';
import { GemsTableManager } from '../rooms/GemsTableManager.ts';
import type { FlightTable } from '../rooms/FlightTable.ts';
import { FlightTableManager } from '../rooms/FlightTableManager.ts';
import type { MahjongTable } from '../rooms/MahjongTable.ts';
import { MahjongTableManager } from '../rooms/MahjongTableManager.ts';
import { GuessLimit } from './GuessLimit.ts';
import { cleanBotLevel, cleanCode, cleanGame, cleanIdentity, cleanMove, cleanName, cleanPlace, cleanRules, cleanSeat, cleanTableSettings, cleanAction, cleanCount, cleanGemsSettings, cleanGemsAction, cleanFlightSettings, cleanFlightAction, cleanMahjongSettings, cleanMahjongAction, cleanKey, cleanChat } from './validate.ts';
import type { ChatPlace } from '../rooms/chat.ts';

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
  }, code => tables.peek(code) !== undefined || gems.peek(code) !== undefined || mahjong.peek(code) !== undefined || flight.peek(code) !== undefined);
  const tables: TableManager = new TableManager({
    onChange: table => { for (const { socketId, view } of table.audience()) io.to(socketId).emit('table:state', view); },
    onRemoved,
  }, code => rooms.peek(code) !== undefined || gems.peek(code) !== undefined || mahjong.peek(code) !== undefined || flight.peek(code) !== undefined);
  const gems: GemsTableManager = new GemsTableManager({
    onChange: table => { for (const { socketId, view } of table.audience()) io.to(socketId).emit('gems:state', view); },
    onRemoved,
  }, code => rooms.peek(code) !== undefined || tables.peek(code) !== undefined || mahjong.peek(code) !== undefined || flight.peek(code) !== undefined);
  const mahjong: MahjongTableManager = new MahjongTableManager({
    onChange: table => { for (const { socketId, view } of table.audience()) io.to(socketId).emit('mj:state', view); },
    onRemoved,
  }, code => rooms.peek(code) !== undefined || tables.peek(code) !== undefined || gems.peek(code) !== undefined || flight.peek(code) !== undefined);
  const flight: FlightTableManager = new FlightTableManager({
    onChange: table => { for (const { socketId, view } of table.audience()) io.to(socketId).emit('fly:state', view); },
    onRemoved,
  }, code => rooms.peek(code) !== undefined || tables.peek(code) !== undefined || gems.peek(code) !== undefined || mahjong.peek(code) !== undefined);
  const guesses = new GuessLimit(config.maxWrongCodes, 60_000);
  const logins = new GuessLimit(config.maxAdminTries, 60_000);
  io.on('connection', socket => {
    handle(socket, rooms, tables, gems, mahjong, flight, guesses);
    admin(socket, rooms, tables, gems, mahjong, flight, logins);
  });
  return rooms;
}

function handle(socket: Socket<ClientEvents, ServerEvents>, rooms: RoomManager, tables: TableManager, gems: GemsTableManager, mahjong: MahjongTableManager, flight: FlightTableManager, guesses: GuessLimit) {
  const address = addressOf(socket);
  // One socket is in one room or at one table at a time.
  let seat: { room: Room; playerId: string } | null = null;
  let chair: { table: Table; playerId: string } | null = null;
  let bench: { table: GemsTable; playerId: string } | null = null;
  let mat: { table: MahjongTable; playerId: string } | null = null;
  let strip: { table: FlightTable; playerId: string } | null = null;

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
  const leaveGems = () => { bench?.table.disconnect(bench.playerId, socket.id); bench = null; };
  const leaveMahjong = () => { mat?.table.disconnect(mat.playerId, socket.id); mat = null; };
  const leaveFlight = () => { strip?.table.disconnect(strip.playerId, socket.id); strip = null; };
  const enter = (find: () => Room, who: unknown, reply: unknown) => {
    const answer = (r: JoinReply) => { if (typeof reply === 'function') reply(r); };
    try {
      const { playerId, name } = cleanIdentity(who);
      const room = find();
      if (seat && (seat.room !== room || seat.playerId !== playerId)) seat.room.disconnect(seat.playerId, socket.id);
      seat = null;
      leaveTable();
      leaveGems();
      leaveMahjong();
      leaveFlight();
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
      leaveGems();
      leaveMahjong();
      leaveFlight();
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

  const gemsDown = (find: () => GemsTable, who: unknown, reply: unknown) => {
    const answer = (r: JoinReply) => { if (typeof reply === 'function') reply(r); };
    try {
      const { playerId, name } = cleanIdentity(who);
      const table = find();
      if (bench && (bench.table !== table || bench.playerId !== playerId)) bench.table.disconnect(bench.playerId, socket.id);
      bench = null;
      if (seat) { seat.room.disconnect(seat.playerId, socket.id); seat = null; }
      leaveTable();
      leaveMahjong();
      leaveFlight();
      table.join(playerId, name, socket.id);
      bench = { table, playerId };
      answer({ ok: true, code: table.code });
    } catch (err) {
      answer({ ok: false, error: message(err) });
    }
  };
  const atGems = (fn: (table: GemsTable, id: string) => void) => {
    try {
      if (!bench) throw new RoomError('You are not in a room');
      fn(bench.table, bench.playerId);
    } catch (err) {
      socket.emit('room:error', message(err));
    }
  };

  const mahjongDown = (find: () => MahjongTable, who: unknown, reply: unknown) => {
    const answer = (r: JoinReply) => { if (typeof reply === 'function') reply(r); };
    try {
      const { playerId, name } = cleanIdentity(who);
      const table = find();
      if (mat && (mat.table !== table || mat.playerId !== playerId)) mat.table.disconnect(mat.playerId, socket.id);
      mat = null;
      if (seat) { seat.room.disconnect(seat.playerId, socket.id); seat = null; }
      leaveTable();
      leaveGems();
      leaveFlight();
      table.join(playerId, name, socket.id);
      mat = { table, playerId };
      answer({ ok: true, code: table.code });
    } catch (err) {
      answer({ ok: false, error: message(err) });
    }
  };
  const atMahjong = (fn: (table: MahjongTable, id: string) => void) => {
    try {
      if (!mat) throw new RoomError('You are not in a room');
      fn(mat.table, mat.playerId);
    } catch (err) {
      socket.emit('room:error', message(err));
    }
  };

  const flightDown = (find: () => FlightTable, who: unknown, reply: unknown) => {
    const answer = (r: JoinReply) => { if (typeof reply === 'function') reply(r); };
    try {
      const { playerId, name } = cleanIdentity(who);
      const table = find();
      if (strip && (strip.table !== table || strip.playerId !== playerId)) strip.table.disconnect(strip.playerId, socket.id);
      strip = null;
      if (seat) { seat.room.disconnect(seat.playerId, socket.id); seat = null; }
      leaveTable();
      leaveGems();
      leaveMahjong();
      table.join(playerId, name, socket.id);
      strip = { table, playerId };
      answer({ ok: true, code: table.code });
    } catch (err) {
      answer({ ok: false, error: message(err) });
    }
  };
  const atFlight = (fn: (table: FlightTable, id: string) => void) => {
    try {
      if (!strip) throw new RoomError('You are not in a room');
      fn(strip.table, strip.playerId);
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
  socket.on('table:remove', key => atTable((t, id) => t.remove(id, cleanKey(key))));
  socket.on('table:settings', v => atTable((t, id) => t.setSettings(id, cleanTableSettings(v))));
  socket.on('table:rename', name => atTable((t, id) => t.rename(id, cleanName(name))));
  socket.on('table:start', () => atTable((t, id) => t.start(id)));
  socket.on('table:act', action => atTable((t, id) => t.act(id, cleanAction(action))));
  socket.on('table:runs', times => atTable((t, id) => t.chooseRuns(id, cleanCount(times))));
  socket.on('table:straddle', on => atTable((t, id) => t.setStraddle(id, on === true)));
  socket.on('table:rebuy', () => atTable((t, id) => t.rebuy(id)));
  socket.on('table:blind', () => atTable((t, id) => t.postBlind(id)));
  socket.on('gems:create', (who, reply) => gemsDown(() => {
    const { settings } = (typeof who === 'object' && who) || {};
    return gems.create(settings === undefined ? undefined : cleanGemsSettings(settings));
  }, who, reply));
  socket.on('gems:join', (who, reply) => gemsDown(() => find(gems, who), who, reply));
  socket.on('gems:leave', () => { bench?.table.leave(bench.playerId); bench = null; });
  socket.on('gems:sit', n => atGems((t, id) => t.sit(id, cleanSeat(n))));
  socket.on('gems:stand', () => atGems((t, id) => t.stand(id)));
  socket.on('gems:remove', key => atGems((t, id) => t.remove(id, cleanKey(key))));
  socket.on('gems:settings', v => atGems((t, id) => t.setSettings(id, cleanGemsSettings(v))));
  socket.on('gems:rename', name => atGems((t, id) => t.rename(id, cleanName(name))));
  socket.on('gems:start', () => atGems((t, id) => t.start(id)));
  socket.on('gems:addBot', seat => atGems((t, id) => t.addBot(id, cleanSeat(seat))));
  socket.on('gems:botLevel', (key, level) => atGems((t, id) => t.setBotLevel(id, cleanKey(key), cleanBotLevel(level))));
  socket.on('gems:act', action => atGems((t, id) => t.act(id, cleanGemsAction(action))));
  socket.on('fly:create', (who, reply) => flightDown(() => {
    const { settings } = (typeof who === 'object' && who) || {};
    return flight.create(settings === undefined ? undefined : cleanFlightSettings(settings));
  }, who, reply));
  socket.on('fly:join', (who, reply) => flightDown(() => find(flight, who), who, reply));
  socket.on('fly:leave', () => { strip?.table.leave(strip.playerId); strip = null; });
  socket.on('fly:sit', n => atFlight((t, id) => t.sit(id, cleanSeat(n))));
  socket.on('fly:stand', () => atFlight((t, id) => t.stand(id)));
  socket.on('fly:remove', key => atFlight((t, id) => t.remove(id, cleanKey(key))));
  socket.on('fly:settings', v => atFlight((t, id) => t.setSettings(id, cleanFlightSettings(v))));
  socket.on('fly:rename', name => atFlight((t, id) => t.rename(id, cleanName(name))));
  socket.on('fly:start', () => atFlight((t, id) => t.start(id)));
  socket.on('fly:addBot', seat => atFlight((t, id) => t.addBot(id, cleanSeat(seat))));
  socket.on('fly:botLevel', (key, level) => atFlight((t, id) => t.setBotLevel(id, cleanKey(key), cleanBotLevel(level))));
  socket.on('fly:act', action => atFlight((t, id) => t.act(id, cleanFlightAction(action))));
  socket.on('mj:create', (who, reply) => mahjongDown(() => {
    const { settings } = (typeof who === 'object' && who) || {};
    return mahjong.create(settings === undefined ? undefined : cleanMahjongSettings(settings));
  }, who, reply));
  socket.on('mj:join', (who, reply) => mahjongDown(() => find(mahjong, who), who, reply));
  socket.on('mj:leave', () => { mat?.table.leave(mat.playerId); mat = null; });
  socket.on('mj:sit', n => atMahjong((t, id) => t.sit(id, cleanSeat(n))));
  socket.on('mj:stand', () => atMahjong((t, id) => t.stand(id)));
  socket.on('mj:remove', key => atMahjong((t, id) => t.remove(id, cleanKey(key))));
  socket.on('mj:settings', v => atMahjong((t, id) => t.setSettings(id, cleanMahjongSettings(v))));
  socket.on('mj:rename', name => atMahjong((t, id) => t.rename(id, cleanName(name))));
  socket.on('mj:start', () => atMahjong((t, id) => t.start(id)));
  socket.on('mj:act', action => atMahjong((t, id) => t.act(id, cleanMahjongAction(action))));
  socket.on('mj:peek', n => atMahjong((t, id) => t.askPeek(id, cleanSeat(n))));
  socket.on('mj:peekAnswer', a => atMahjong((t, id) => t.answerPeek(id, cleanKey(a?.key), a?.allow === true)));
  socket.on('room:leave', () => { seat?.room.leave(seat.playerId); seat = null; });
  socket.on('room:sit', () => act((r, id) => r.sit(id)));
  socket.on('room:place', move => act((r, id) => { const { key, to } = cleanPlace(move); r.place(id, key, to); }));
  socket.on('room:remove', key => act((r, id) => r.remove(id, cleanKey(key))));
  socket.on('room:rules', rules => act((r, id) => r.setRules(id, cleanRules(rules))));
  socket.on('player:rename', name => act((r, id) => r.rename(id, cleanName(name))));
  socket.on('game:start', () => act((r, id) => r.start(id)));
  socket.on('game:move', move => act((r, id) => r.move(id, cleanMove(move, r.squares))));
  socket.on('game:resign', () => act((r, id) => r.resign(id)));
  socket.on('game:rematch', () => act((r, id) => r.rematch(id)));
  socket.on('undo:request', () => act((r, id) => r.requestUndo(id)));
  socket.on('undo:respond', allow => act((r, id) => r.respondUndo(id, allow === true)));
  // Chat goes to wherever this connection is: a room or one of the tables.
  const here = (): { place: ChatPlace; id: string } | null =>
    seat ? { place: seat.room, id: seat.playerId }
      : chair ? { place: chair.table, id: chair.playerId }
        : bench ? { place: bench.table, id: bench.playerId }
          : mat ? { place: mat.table, id: mat.playerId }
            : strip ? { place: strip.table, id: strip.playerId } : null;
  let lastSaid = 0;
  socket.on('chat:send', text => {
    try {
      const at = here();
      if (!at) throw new RoomError('You are not in a room');
      const now = Date.now();
      if (now - lastSaid < config.chatGapMs) throw new RoomError('Slow down a little');
      const { message: said, to } = at.place.say(at.id, cleanChat(text));
      lastSaid = now;
      if (to.length) socket.nsp.to(to).emit('chat:message', said);
    } catch (err) {
      socket.emit('room:error', message(err));
    }
  });
  socket.on('chat:history', reply => { if (typeof reply === 'function') reply(here()?.place.chat.all() ?? []); });
  socket.on('disconnect', () => { seat?.room.disconnect(seat.playerId, socket.id); leaveTable(); leaveGems(); leaveMahjong(); leaveFlight(); });
}

/** Waiting rooms first, then the fullest, so the rooms people can still join are at the top. */
const byOpenness = (a: RoomSummary, b: RoomSummary) =>
  Number(a.phase !== 'waiting') - Number(b.phase !== 'waiting') || b.players - a.players || a.code.localeCompare(b.code);

/** The status page: the list of open rooms, the admin login, and closing a room. */
function admin(socket: Socket<ClientEvents, ServerEvents>, rooms: RoomManager, tables: TableManager, gems: GemsTableManager, mahjong: MahjongTableManager, flight: FlightTableManager, logins: GuessLimit) {
  const address = addressOf(socket);
  const places = () => [...rooms.all(), ...tables.all(), ...gems.all(), ...mahjong.all(), ...flight.all()];
  const field = (v: unknown, key: string) => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[key] : undefined);

  socket.on('rooms:list', (who, reply) => {
    if (typeof reply !== 'function') return;
    const admin = isAdmin(field(who, 'token'));
    // Private rooms stay off the list, except for an admin.
    reply({ admin, rooms: places().map(p => p.summary()).filter(r => admin || r.listed).sort(byOpenness) });
  });

  socket.on('admin:login', (login, reply) => {
    if (typeof reply !== 'function') return;
    const account = field(login, 'account'), password = field(login, 'password');
    if (logins.blocked(address)) return reply({ ok: false, error: 'Too many tries, wait a minute' });
    if (typeof account !== 'string' || typeof password !== 'string' || account.length > 100 || password.length > 200) return reply({ ok: false, error: 'Bad request' });
    if (!passwordMatches(account, password)) {
      logins.miss(address);
      return reply({ ok: false, error: 'Wrong account or password' });
    }
    reply({ ok: true, token: issueToken() });
  });

  socket.on('admin:close', (req, reply) => {
    if (typeof reply !== 'function') return;
    if (!isAdmin(field(req, 'token'))) return reply({ ok: false, error: 'Admin login has expired, log in again' });
    try {
      const code = cleanCode(req);
      const place = rooms.peek(code) ?? tables.peek(code) ?? gems.peek(code) ?? mahjong.peek(code) ?? flight.peek(code);
      if (!place) throw new RoomError('Room not found');
      place.close();
      reply({ ok: true });
    } catch (err) {
      reply({ ok: false, error: err instanceof RoomError ? err.text : 'Something went wrong' });
    }
  });
}
