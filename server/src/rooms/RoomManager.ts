import { randomInt } from 'node:crypto';
import type { GameId } from '@xiangqi/shared';
import { config } from '../config.ts';
import { Room, RoomError, type RoomHooks } from './Room.ts';

export class RoomManager {
  private rooms = new Map<string, Room>();
  /** `taken` says whether a code is in use elsewhere, by a poker table, so one code never means two places. */
  constructor(private hooks: Pick<RoomHooks, 'onChange' | 'onRemoved'>, private taken: (code: string) => boolean = () => false) {}

  create(game: GameId): Room {
    if (this.rooms.size >= config.maxRooms) throw new RoomError('The server is full, try again later');
    let code: string;
    do code = String(randomInt(1_000_000)).padStart(6, '0'); while (this.rooms.has(code) || this.taken(code));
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
  /** Every open room, for the status page. */
  all() { return [...this.rooms.values()]; }
  get size() { return this.rooms.size; }
}
