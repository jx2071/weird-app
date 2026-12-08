import { randomInt } from 'node:crypto';
import type { TableSettings } from '@xiangqi/shared';
import { config } from '../config.ts';
import { RoomError } from './Room.ts';
import { Table, type TableHooks } from './Table.ts';

/** Poker tables by code. Codes are shared with two-player rooms, so `taken` checks those. */
export class TableManager {
  private tables = new Map<string, Table>();
  constructor(private hooks: Pick<TableHooks, 'onChange' | 'onRemoved'>, private taken: (code: string) => boolean = () => false) {}

  create(settings?: TableSettings): Table {
    if (this.tables.size >= config.maxRooms) throw new RoomError('The server is full, try again later');
    let code: string;
    do code = String(randomInt(1_000_000)).padStart(6, '0'); while (this.tables.has(code) || this.taken(code));
    const table = new Table(code, { ...this.hooks, onEmpty: t => this.tables.delete(t.code) }, settings);
    this.tables.set(code, table);
    return table;
  }
  get(code: string): Table {
    const table = this.tables.get(code);
    if (!table) throw new RoomError('Room not found');
    return table;
  }
  peek(code: string) { return this.tables.get(code); }
  /** Every open room, for the status page. */
  all() { return [...this.tables.values()]; }
}
