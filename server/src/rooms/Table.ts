import { randomInt } from 'node:crypto';
import {
  DEFAULT_TABLE, newDeck, shuffle,
  type HandView, type Message, type PokerAction, type TablePerson, type TableSeat, type TableSettings, type TableView,
} from '@xiangqi/shared';
import { config } from '../config.ts';
import { Hand } from '../poker/Hand.ts';
import { RoomError } from './Room.ts';

interface Member {
  id: string; key: number; name: string; seat: number | null; socketId: string | null; holdTimer: NodeJS.Timeout | null;
  /** Straddles when next after the big blind. */
  straddle: boolean;
}

export interface TableHooks {
  onChange: (table: Table) => void;
  onEmpty: (table: Table) => void;
  onRemoved: (socketId: string, message: Message) => void;
}

/**
 * A Texas Hold'em table. Before the host starts, people take seats and the host sets the stakes.
 * After that, hands are dealt one after another to everyone seated, connected and holding chips,
 * pausing while fewer than two can play.
 */
export class Table {
  private members: Member[] = [];
  private nextKey = 1;
  private hostId = '';
  private settings: TableSettings;
  private phase: TableView['phase'] = 'waiting';
  /** Everyone's chips, by player ID. Kept when they stand up or leave, for as long as the table is open. */
  private chips = new Map<string, number>();
  private hand: Hand | null = null;
  private handNumber = 0;
  private button: number | null = null;
  private clock: NodeJS.Timeout | null = null;
  /** When the player to act runs out of time, on the server's clock. */
  private deadline: number | null = null;
  private nextDeal: NodeJS.Timeout | null = null;

  constructor(readonly code: string, private hooks: TableHooks, settings: TableSettings = DEFAULT_TABLE) {
    this.settings = { ...settings };
  }

  private get seated() { return this.members.filter(m => m.seat !== null); }
  private get watchers() { return this.members.filter(m => m.seat === null); }
  private freeSeat() {
    for (let n = 0; n < this.settings.seats; n++) if (!this.seated.some(m => m.seat === n)) return n;
    return null;
  }
  /** Who the next hand would be dealt to: seated, connected and with chips. */
  private get eligible() { return this.seated.filter(m => m.socketId && (this.chips.get(m.id) ?? 0) > 0); }
  /** Still holding cards in a hand being played. */
  private live(m: Member) {
    const p = this.hand && !this.hand.over ? this.hand.players.find(x => x.id === m.id) : undefined;
    return !!p && !p.folded;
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
      member = { id, key: this.nextKey++, name, seat, socketId, holdTimer: null, straddle: false };
      this.members.push(member);
      if (this.members.length === 1) this.hostId = id;
      if (seat !== null) this.buyIn(member);
    }
    this.updateHold(member);
    this.kick();
    this.changed();
  }

  /** Chips for someone sitting down for the first time. Anyone who has played here keeps what they had. */
  private buyIn(m: Member) {
    if (!this.chips.has(m.id)) this.chips.set(m.id, this.settings.stack);
  }

  /** Take an empty seat, or move to it. Someone still in a hand moves after it. */
  sit(id: string, seat: number) {
    const member = this.member(id);
    if (!Number.isInteger(seat) || seat < 0 || seat >= this.settings.seats) throw new RoomError('There is no such seat');
    if (member.seat === seat) return;
    if (this.seated.some(m => m.seat === seat)) throw new RoomError('That seat is taken');
    if (this.live(member)) throw new RoomError('Change seats between hands');
    member.seat = seat;
    this.buyIn(member);
    this.updateHold(member);
    this.kick();
    this.changed();
  }

  /** Get up to watch, keeping your chips. A hand you are in is folded. */
  stand(id: string) {
    const member = this.member(id);
    if (member.seat === null) return;
    if (this.watchers.length >= config.maxSpectators) throw new RoomError('There are too many spectators');
    this.foldOut(member);
    member.seat = null;
    this.updateHold(member);
    this.changed();
  }

  private foldOut(member: Member) {
    if (!this.live(member) || member.seat === null) return;
    this.hand!.fold(member.seat);
    this.afterPlay();
  }

  /** The host sets the stakes. Fewer seats moves anyone in a removed seat to a free one that stays. */
  setSettings(id: string, next: TableSettings) {
    if (id !== this.hostId) throw new RoomError('Only the host can change the table');
    if (this.phase === 'playing' && next.seats !== this.settings.seats) throw new RoomError('The seats are fixed once the game starts');
    if (this.seated.length > next.seats) throw new RoomError('More people are seated than that');
    this.settings = { ...next };
    // Before the first hand nobody has played, so everyone holds the new starting chips.
    if (this.phase === 'waiting') for (const id of this.chips.keys()) this.chips.set(id, next.stack);
    const cut = this.seated.filter(m => m.seat! >= next.seats);
    for (const m of cut) m.seat = null;
    for (const m of cut) m.seat = this.freeSeat();
    this.changed();
  }

  /** The host deals the first hand. */
  start(id: string) {
    if (id !== this.hostId) throw new RoomError('Only the host can start');
    if (this.phase === 'playing') throw new RoomError('The game has already started');
    if (this.eligible.length < 2) throw new RoomError('Two seated players with chips are needed');
    this.phase = 'playing';
    this.deal();
  }

  act(id: string, action: PokerAction) {
    const member = this.member(id);
    if (!this.hand || member.seat === null || !this.live(member)) throw new RoomError('It is not your turn');
    this.hand.act(member.seat, action);
    this.afterPlay();
  }

  chooseRuns(id: string, times: number) {
    const member = this.member(id);
    if (!this.hand || member.seat === null) throw new RoomError('That is not allowed now');
    this.hand.chooseRuns(member.seat, times);
    this.afterPlay();
  }

  setStraddle(id: string, on: boolean) {
    this.member(id).straddle = on;
    this.changed();
  }

  /** Add the starting chips again, when allowed and below them, between hands. */
  rebuy(id: string) {
    const member = this.member(id);
    if (!this.settings.rebuy) throw new RoomError('Buying back in is not allowed');
    if (this.live(member)) throw new RoomError('Buy back in between hands');
    const now = this.chips.get(id);
    if (now === undefined || now >= this.settings.stack) throw new RoomError('You can buy back in once you have fewer chips than the start');
    this.chips.set(id, now + this.settings.stack);
    this.kick();
    this.changed();
  }

  /** The next hand, if two or more can play. Otherwise the table waits for someone to sit, return or buy in. */
  private deal() {
    this.nextDeal = null;
    const players = this.eligible.sort((a, b) => a.seat! - b.seat!);
    if (players.length < 2) { this.changed(); return; }
    // The button moves to the next player clockwise.
    const after = (s: number) => players.find(m => m.seat! > s) ?? players[0]!;
    const button = this.button === null ? players[0]!.seat! : after(this.button).seat!;
    this.button = button;
    this.hand = new Hand({
      players: players.map(m => ({ id: m.id, seat: m.seat!, stack: this.chips.get(m.id)! })),
      button,
      bigBlind: this.settings.bigBlind,
      straddlers: this.settings.straddle ? players.filter(m => m.straddle).map(m => m.seat!) : [],
      multiRun: this.settings.multiRun,
      deck: shuffle(newDeck(), randomInt),
    });
    this.handNumber++;
    this.afterPlay();
  }

  /** After anything happens in the hand: chips in the ledger, the clock for whoever is next, or the next deal. */
  private afterPlay() {
    const hand = this.hand!;
    for (const p of hand.players) this.chips.set(p.id, p.stack);
    if (this.clock) clearTimeout(this.clock);
    this.clock = null;
    this.deadline = null;
    if (hand.over) {
      const runs = hand.result?.runs.length ?? 1;
      if (!this.nextDeal) this.nextDeal = setTimeout(() => this.deal(), config.betweenHandsMs + (runs - 1) * 2000);
    } else this.startClock();
    this.changed();
  }

  /** The clock for whoever is to act. Someone offline gets only a moment, so the table doesn't wait on them. */
  private startClock() {
    const hand = this.hand!;
    if (this.clock) clearTimeout(this.clock);
    const seat = hand.street === 'runChoice' ? hand.chooserSeat() : hand.seatToAct();
    const offline = this.seated.find(m => m.seat === seat)?.socketId === null;
    const ms = offline ? config.offlineActMs : hand.street === 'runChoice' ? config.runChoiceMs : config.actMs;
    this.deadline = Date.now() + ms;
    this.clock = setTimeout(() => { hand.timeout(); this.afterPlay(); }, ms);
  }

  /** A paused table deals again soon after someone can play. */
  private kick() {
    if (this.phase !== 'playing' || this.nextDeal || (this.hand && !this.hand.over)) return;
    if (this.eligible.length >= 2) this.nextDeal = setTimeout(() => this.deal(), 1500);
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
    const hand = this.hand;
    if (hand && !hand.over && member.seat !== null && member.seat === (hand.street === 'runChoice' ? hand.chooserSeat() : hand.seatToAct())) this.startClock();
    this.changed();
  }

  /** Keeps a disconnected person's place for a while: longer for the seated and the host. */
  private updateHold(member: Member) {
    if (member.holdTimer) clearTimeout(member.holdTimer);
    member.holdTimer = member.socketId ? null
      : setTimeout(() => this.leave(member.id), member.seat !== null || member.id === this.hostId ? config.seatHoldMs : config.spectatorHoldMs);
  }

  /** Leaving folds a hand you are in. Your chips wait for you if you come back to this table. */
  leave(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) return;
    if (member.holdTimer) clearTimeout(member.holdTimer);
    this.foldOut(member);
    this.members = this.members.filter(m => m !== member);
    if (id === this.hostId) {
      const people = [...this.seated, ...this.watchers];
      const next = people.find(m => m.socketId) ?? people[0];
      this.hostId = next?.id ?? '';
      if (next) this.updateHold(next);
    }
    if (this.members.length === 0) {
      if (this.clock) clearTimeout(this.clock);
      if (this.nextDeal) clearTimeout(this.nextDeal);
      this.hooks.onEmpty(this);
    } else this.changed();
  }

  private member(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) throw new RoomError('You are not in this room');
    return member;
  }

  private person(m: Member): TablePerson {
    return { key: m.key, name: m.name, connected: m.socketId !== null, isHost: m.id === this.hostId };
  }

  private handView(): HandView | null {
    const h = this.hand;
    if (!h) return null;
    return {
      number: this.handNumber,
      street: h.street,
      button: h.button,
      smallBlind: h.smallBlind,
      bigBlind: h.bigBlindSeat,
      straddle: h.straddle,
      boards: h.result && !h.result.uncontested ? h.result.runs.map(r => r.board) : [h.board],
      pot: h.pot,
      toAct: h.seatToAct(),
      msLeft: this.deadline === null ? null : Math.max(0, this.deadline - Date.now()),
      runChooser: h.chooserSeat(),
      result: h.result && { uncontested: h.result.uncontested, runs: h.result.runs },
    };
  }

  viewFor(id: string): TableView {
    const me = this.member(id);
    const h = this.hand;
    // Cards turn face up at a showdown, and as soon as everyone is all-in.
    const shown = (h?.result && !h.result.uncontested) || h?.street === 'runChoice';
    const seats: TableView['seats'] = Array.from({ length: this.settings.seats }, () => null);
    for (const m of this.seated) {
      const p = h?.players.find(x => x.id === m.id && x.seat === m.seat);
      const stack = this.chips.get(m.id) ?? this.settings.stack;
      const seat: TableSeat = {
        ...this.person(m),
        stack,
        inHand: !!p,
        folded: p?.folded ?? false,
        allIn: p?.allIn ?? false,
        bet: p?.bet ?? 0,
        cards: !p || p.folded ? null : m.id === id || shown ? p.cards : [null, null],
        last: p?.last ?? null,
        won: h?.result?.awards.get(m.seat!) ?? null,
        sittingOut: !p && (!m.socketId || stack === 0),
      };
      seats[m.seat!] = seat;
    }
    const mine = me.seat !== null && h?.players.find(x => x.id === id && x.seat === me.seat);
    const stack = this.chips.get(id);
    return {
      game: 'holdem',
      code: this.code,
      phase: this.phase,
      paused: this.phase === 'playing' && (!h || h.over) && this.eligible.length < 2,
      settings: { ...this.settings },
      seats,
      watchers: this.watchers.map(m => this.person(m)),
      hand: this.handView(),
      yourKey: me.key,
      youAreHost: id === this.hostId,
      yourSeat: me.seat,
      yourStack: stack ?? null,
      you: mine && h ? h.options(me.seat!) : null,
      yourStraddle: me.straddle,
      canRebuy: this.settings.rebuy && stack !== undefined && stack < this.settings.stack && !this.live(me),
    };
  }

  /** Everyone connected, with what each of them is told. */
  audience() {
    return this.members.flatMap(m => (m.socketId ? [{ socketId: m.socketId, view: this.viewFor(m.id) }] : []));
  }

  private changed() { this.hooks.onChange(this); }
}
