import { randomInt } from 'node:crypto';
import type { GameId } from '@xiangqi/shared';
import { config } from '../config.ts';
import { Room, RoomError, type RoomHooks } from './Room.ts';

export class RoomManager {
  private rooms = new Map<string, Room>();
  constructor(private hooks: Pick<RoomHooks, 'onChange' | 'onRemoved'>) {}

  create(game: GameId): Room {
    if (this.rooms.size >= config.maxRooms) throw new RoomError('The server is full, try again later');
    let code: string;
    do code = String(randomInt(1_000_000)).padStart(6, '0'); while (this.rooms.has(code));
    const room = new Room(code, { ...this.hooks, onEmpty: r => this.rooms.delete(r.code) }, game);
    this.rooms.set(code, room);
    return room;
  }
  get(code: string): Room {
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('Room not found');
    return room;
  }
  peek(code: string) { return this.rooms.get(code); }
  get size() { return this.rooms.size; }
}
