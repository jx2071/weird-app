import type { Server, Socket } from 'socket.io';
import type { ClientEvents, JoinReply, Message, ServerEvents } from '@xiangqi/shared';
import { RoomError, type Room } from '../rooms/Room.ts';
import { config } from '../config.ts';
import { RoomManager } from '../rooms/RoomManager.ts';
import { GuessLimit } from './GuessLimit.ts';
import { cleanCode, cleanGame, cleanIdentity, cleanMove, cleanName, cleanPlace, cleanRules } from './validate.ts';

type IO = Server<ClientEvents, ServerEvents>;

/** The visitor's address. nginx on this machine passes it on; nobody else is trusted to. */
function addressOf({ handshake }: Socket): string {
  const real = handshake.headers['x-real-ip'];
  return /^(::ffff:)?127\.|^::1$/.test(handshake.address) && typeof real === 'string' ? real : handshake.address;
}

export function attachHandlers(io: IO): RoomManager {
  const rooms = new RoomManager({
    onChange: room => { for (const { socketId, view } of room.audience()) io.to(socketId).emit('room:state', view); },
    onRemoved: (socketId, message) => io.to(socketId).emit('room:removed', message),
  });
  const guesses = new GuessLimit(config.maxWrongCodes, 60_000);
  io.on('connection', socket => handle(socket, rooms, guesses));
  return rooms;
}

function handle(socket: Socket<ClientEvents, ServerEvents>, rooms: RoomManager, guesses: GuessLimit) {
  const address = addressOf(socket);
  let seat: { room: Room; playerId: string } | null = null;

  const message = (err: unknown): Message => {
    if (err instanceof RoomError) return err.text;
    console.error(err);
    return 'Something went wrong';
  };
  const find = (who: unknown) => {
    const code = cleanCode(who);
    const room = rooms.peek(code);
    // People already in the room can always come back.
    if (room?.has(cleanIdentity(who).playerId)) return room;
    if (guesses.blocked(address)) throw new RoomError('Too many wrong codes, wait a minute');
    if (!room) guesses.miss(address);
    return rooms.get(code);
  };
  const enter = (find: () => Room, who: unknown, reply: unknown) => {
    const answer = (r: JoinReply) => { if (typeof reply === 'function') reply(r); };
    try {
      const { playerId, name } = cleanIdentity(who);
      const room = find();
      if (seat && (seat.room !== room || seat.playerId !== playerId)) seat.room.disconnect(seat.playerId, socket.id);
      seat = null;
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

  socket.on('room:create', (who, reply) => enter(() => rooms.create(cleanGame(who)), who, reply));
  socket.on('room:join', (who, reply) => enter(() => find(who), who, reply));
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
  socket.on('disconnect', () => seat?.room.disconnect(seat.playerId, socket.id));
}
