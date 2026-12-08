import { DEFAULT_TABLE, type Message, type TablePerson, type TableSettings, type TableView } from '@xiangqi/shared';
import { config } from '../config.ts';
import { RoomError } from './Room.ts';

interface Member { id: string; key: number; name: string; seat: number | null; socketId: string | null; holdTimer: NodeJS.Timeout | null }

export interface TableHooks {
  onChange: (table: Table) => void;
  onEmpty: (table: Table) => void;
  onRemoved: (socketId: string, message: Message) => void;
}

/** A Texas Hold'em table before the first deal: people take seats around it and the host sets the stakes. */
export class Table {
  private members: Member[] = [];
  private nextKey = 1;
  private hostId = '';
  private settings: TableSettings;

  constructor(readonly code: string, private hooks: TableHooks, settings: TableSettings = DEFAULT_TABLE) {
    this.settings = { ...settings };
  }

  private get seated() { return this.members.filter(m => m.seat !== null); }
  private get watchers() { return this.members.filter(m => m.seat === null); }
  private freeSeat() {
    for (let n = 0; n < this.settings.seats; n++) if (!this.seated.some(m => m.seat === n)) return n;
    return null;
  }

  has(id: string) { return this.members.some(m => m.id === id); }

  /** Reconnects someone already here, or seats a newcomer at the first free seat, or lets them watch. */
  join(id: string, name: string, socketId: string) {
    let member = this.members.find(m => m.id === id);
    if (member) {
      if (member.socketId && member.socketId !== socketId) this.hooks.onRemoved(member.socketId, 'This game was opened in another tab');
      member.socketId = socketId;
      member.name = name;
    } else {
      const seat = this.freeSeat();
      if (seat === null && this.watchers.length >= config.maxSpectators) throw new RoomError('Room is full');
      member = { id, key: this.nextKey++, name, seat, socketId, holdTimer: null };
      this.members.push(member);
      if (this.members.length === 1) this.hostId = id;
    }
    this.updateHold(member);
    this.changed();
  }

  /** Take an empty seat, or move to it. */
  sit(id: string, seat: number) {
    const member = this.member(id);
    if (!Number.isInteger(seat) || seat < 0 || seat >= this.settings.seats) throw new RoomError('There is no such seat');
    if (member.seat === seat) return;
    if (this.seated.some(m => m.seat === seat)) throw new RoomError('That seat is taken');
    member.seat = seat;
    this.updateHold(member);
    this.changed();
  }

  stand(id: string) {
    const member = this.member(id);
    if (member.seat === null) return;
    if (this.watchers.length >= config.maxSpectators) throw new RoomError('There are too many spectators');
    member.seat = null;
    this.updateHold(member);
    this.changed();
  }

  /** The host sets the stakes. Fewer seats moves anyone in a removed seat to a free one that stays. */
  setSettings(id: string, next: TableSettings) {
    if (id !== this.hostId) throw new RoomError('Only the host can change the table');
    if (this.seated.length > next.seats) throw new RoomError('More people are seated than that');
    this.settings = { ...next };
    const cut = this.seated.filter(m => m.seat! >= next.seats);
    for (const m of cut) m.seat = null;
    for (const m of cut) m.seat = this.freeSeat();
    this.changed();
  }

  rename(id: string, name: string) {
    this.member(id).name = name;
    this.changed();
  }

  disconnect(id: string, socketId: string) {
    const member = this.members.find(m => m.id === id);
    if (!member || member.socketId !== socketId) return; // a newer tab took over
    member.socketId = null;
    this.updateHold(member);
    this.changed();
  }

  /** Keeps a disconnected person's place for a while: longer for the seated and the host. */
  private updateHold(member: Member) {
    if (member.holdTimer) clearTimeout(member.holdTimer);
    member.holdTimer = member.socketId ? null
      : setTimeout(() => this.leave(member.id), member.seat !== null || member.id === this.hostId ? config.seatHoldMs : config.spectatorHoldMs);
  }

  leave(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) return;
    if (member.holdTimer) clearTimeout(member.holdTimer);
    this.members = this.members.filter(m => m !== member);
    if (id === this.hostId) {
      const people = [...this.seated, ...this.watchers];
      const next = people.find(m => m.socketId) ?? people[0];
      this.hostId = next?.id ?? '';
      if (next) this.updateHold(next);
    }
    if (this.members.length === 0) this.hooks.onEmpty(this);
    else this.changed();
  }

  private member(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) throw new RoomError('You are not in this room');
    return member;
  }

  private person(m: Member): TablePerson {
    return { key: m.key, name: m.name, connected: m.socketId !== null, isHost: m.id === this.hostId };
  }

  viewFor(id: string): TableView {
    const me = this.member(id);
    const seats: TableView['seats'] = Array.from({ length: this.settings.seats }, () => null);
    for (const m of this.seated) seats[m.seat!] = { ...this.person(m), stack: this.settings.stack };
    return {
      game: 'holdem',
      code: this.code,
      phase: 'waiting',
      settings: { ...this.settings },
      seats,
      watchers: this.watchers.map(m => this.person(m)),
      yourKey: me.key,
      youAreHost: id === this.hostId,
      yourSeat: me.seat,
    };
  }

  /** Everyone connected, with what each of them is told. */
  audience() {
    return this.members.flatMap(m => (m.socketId ? [{ socketId: m.socketId, view: this.viewFor(m.id) }] : []));
  }

  private changed() { this.hooks.onChange(this); }
}
