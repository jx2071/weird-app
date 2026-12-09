import { randomInt } from 'node:crypto';
import type { MahjongSettings } from '@xiangqi/shared';
import { config } from '../config.ts';
import { RoomError } from './Room.ts';
import { MahjongTable, type MahjongHooks } from './MahjongTable.ts';

/** Mahjong tables by code. Codes are shared with every other kind of room, so `taken` checks those. */
export class MahjongTableManager {
  private tables = new Map<string, MahjongTable>();
  constructor(private hooks: Pick<MahjongHooks, 'onChange' | 'onRemoved'>, private taken: (code: string) => boolean = () => false) {}

  create(settings?: MahjongSettings): MahjongTable {
    if (this.tables.size >= config.maxRooms) throw new RoomError('The server is full, try again later');
    let code: string;
    do code = String(randomInt(1_000_000)).padStart(6, '0'); while (this.tables.has(code) || this.taken(code));
    const table = new MahjongTable(code, { ...this.hooks, onEmpty: t => this.tables.delete(t.code) }, settings);
    this.tables.set(code, table);
    return table;
  }
  get(code: string): MahjongTable {
    const table = this.tables.get(code);
    if (!table) throw new RoomError('Room not found');
    return table;
  }
  peek(code: string) { return this.tables.get(code); }
  /** Every open room, for the status page. */
  all() { return [...this.tables.values()]; }
}
