import { randomInt } from 'node:crypto';
import {
  DEFAULT_TABLE, newDeck, shuffle,
  type HandView, type LastHand, type Message, type PokerAction, type TablePerson, type TableSeat, type TableSettings, type TableView,
  type RoomSummary,
} from '@xiangqi/shared';
import { config } from '../config.ts';
import { ChatLog } from './chat.ts';
import { isAway, stopPresence, trackPresence } from './presence.ts';
import { Hand } from '../poker/Hand.ts';
import { RoomError } from './Room.ts';

interface Member {
  id: string; key: number; name: string; seat: number | null; socketId: string | null; holdTimer: NodeJS.Timeout | null;
  /** Straddles when next after the big blind. */
  straddle: boolean;
  /** Asked to stand up while still in a hand: gets up when it ends. */
  standing: boolean;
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
  readonly chat = new ChatLog();
  private nextKey = 1;
  private hostId = '';
  private settings: TableSettings;
  private phase: TableView['phase'] = 'waiting';
  /** Everyone's chips, by player ID. Kept when they stand up or leave, for as long as the table is open. */
  private chips = new Map<string, number>();
  /** For the scoreboard: each player's name as last seen and everything they bought in for, by player ID. */
  private ledger = new Map<string, { name: string; bought: number }>();
  /** The last hand that finished, with every player's cards; each person is shown only what they may see. */
  private last: { number: number; result: NonNullable<Hand['result']>; boards: LastHand['boards'];
    players: { id: string; seat: number; name: string; cards: string[]; folded: boolean }[] } | null = null;
  private hand: Hand | null = null;
  private handNumber = 0;
  private button: number | null = null;
  private clock: NodeJS.Timeout | null = null;
  /** When the player to act runs out of time, on the server's clock. */
  private deadline: number | null = null;
  private nextDeal: NodeJS.Timeout | null = null;
  /** When the next hand is dealt, on the server's clock, while that is set. */
  private nextDealAt: number | null = null;
  /** At a casual table: who has put in their blind for the next hand, by player ID. It deals once both blinds are in. */
  private blindsIn = new Set<string>();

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
  private get eligible() { return this.seated.filter(m => !isAway(m) && (this.chips.get(m.id) ?? 0) > 0); }
  /** Still holding cards in a hand being played. */
  private live(m: Member) {
    const p = this.hand && !this.hand.over ? this.hand.players.find(x => x.id === m.id) : undefined;
    return !!p && !p.folded;
  }

  /** Whose turn it is in the hand being played, to act or to choose the runs. */
  private isActing(m: Member) {
    const hand = this.hand;
    return !!hand && !hand.over && m.seat !== null && m.seat === (hand.street === 'runChoice' ? hand.chooserSeat() : hand.seatToAct());
  }

  has(id: string) { return this.members.some(m => m.id === id); }

  /** Reconnects someone already here, or seats a newcomer at the first free seat, or lets them watch. */
  join(id: string, name: string, socketId: string) {
    let member = this.members.find(m => m.id === id);
    if (member) {
      if (member.socketId && member.socketId !== socketId) this.hooks.onRemoved(member.socketId, 'This game was opened in another tab');
      member.socketId = socketId;
      member.name = name;
      this.note(member);
      // Back in time for their turn: the full clock again, or none at a casual table.
      if (this.isActing(member)) this.startClock();
    } else {
      const seat = this.freeSeat();
      if (seat === null && this.watchers.length >= config.maxSpectators) throw new RoomError('Room is full');
      member = { id, key: this.nextKey++, name, seat, socketId, holdTimer: null, straddle: false, standing: false };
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
    if (!this.chips.has(m.id)) {
      this.chips.set(m.id, this.settings.stack);
      this.ledger.set(m.id, { name: m.name, bought: this.settings.stack });
    }
  }

  /** Keeps the scoreboard's name for a player up to date. */
  private note(m: Member) {
    const line = this.ledger.get(m.id);
    if (line) line.name = m.name;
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

  /**
   * Get up to watch, keeping your chips. Someone still in a hand plays it out and gets up when it ends;
   * asking again before then stays seated.
   */
  stand(id: string) {
    const member = this.member(id);
    if (member.seat === null) return;
    if (this.watchers.length >= config.maxSpectators) throw new RoomError('There are too many spectators');
    if (this.live(member)) member.standing = !member.standing;
    else this.getUp(member);
    this.changed();
  }

  private getUp(member: Member) {
    member.seat = null;
    member.standing = false;
    this.updateHold(member);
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
    if (this.phase === 'waiting') {
      for (const id of this.chips.keys()) this.chips.set(id, next.stack);
      for (const line of this.ledger.values()) line.bought = next.stack;
    }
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
    if (this.settings.casual) this.changed(); // the first hand waits for its blinds too
    else this.deal();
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
    this.ledger.get(id)!.bought += this.settings.stack;
    this.kick();
    this.changed();
  }

  /** Deals the next hand after `ms`, unless one is already on its way. */
  private dealIn(ms: number) {
    if (this.nextDeal) return;
    this.nextDealAt = Date.now() + ms;
    this.nextDeal = setTimeout(() => this.deal(), ms);
  }

  /** The next hand, if two or more can play. Otherwise the table waits for someone to sit, return or buy in. */
  private deal() {
    this.nextDeal = null;
    this.nextDealAt = null;
    const next = this.upcoming();
    if (!next) { this.changed(); return; }
    const { players, button } = next;
    this.button = button;
    this.blindsIn.clear();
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
      if (this.last?.number !== this.handNumber) this.remember(hand);
      for (const m of this.seated) if (m.standing) this.getUp(m);
      const runs = hand.result?.runs.length ?? 1;
      if (this.settings.casual) this.blindsIn.clear();
      else this.dealIn(config.betweenHandsMs + (runs - 1) * 2000);
    } else this.startClock();
    this.changed();
  }

  /** A finished hand, kept to look back on until the next one finishes. */
  private remember(hand: Hand) {
    const result = hand.result!;
    this.last = {
      number: this.handNumber,
      result,
      boards: result.uncontested ? [hand.board] : result.runs.map(r => r.board),
      players: hand.players.map(p => ({
        id: p.id, seat: p.seat, cards: [...p.cards], folded: p.folded,
        name: this.members.find(m => m.id === p.id)?.name ?? this.ledger.get(p.id)?.name ?? '',
      })),
    };
  }

  /**
   * The clock for whoever is to act. Someone offline gets only a moment, so the table doesn't wait on them.
   * A casual table puts no clock on anyone who is here.
   */
  private startClock() {
    const hand = this.hand!;
    if (this.clock) clearTimeout(this.clock);
    this.clock = null;
    this.deadline = null;
    const seat = hand.street === 'runChoice' ? hand.chooserSeat() : hand.seatToAct();
    const actor = this.seated.find(m => m.seat === seat);
    const offline = !!actor && isAway(actor);
    if (this.settings.casual && !offline) return;
    const ms = offline ? config.offlineActMs : hand.street === 'runChoice' ? config.runChoiceMs : config.actMs;
    this.deadline = Date.now() + ms;
    this.clock = setTimeout(() => { hand.timeout(); this.afterPlay(); }, ms);
  }

  /**
   * Who the next hand goes to, and where its button and blinds fall: the button moves to the next player
   * clockwise; heads-up the button posts the small blind. Null while fewer than two can play.
   */
  private upcoming() {
    const players = this.eligible.sort((a, b) => a.seat! - b.seat!);
    if (players.length < 2) return null;
    const after = (s: number) => players.find(m => m.seat! > s) ?? players[0]!;
    const button = this.button === null ? players[0]!.seat! : after(this.button).seat!;
    const small = players.length === 2 ? players.find(m => m.seat === button)! : after(button);
    const big = after(small.seat!);
    return { players, button, small, big };
  }

  /** Between hands at a casual table, the next hand's blinds still to go in. Null when not waiting on them. */
  private waitingBlinds() {
    if (!this.settings.casual || this.phase !== 'playing' || (this.hand && !this.hand.over)) return null;
    return this.upcoming();
  }

  /** At a casual table, a blind of the next hand says they are ready. When both blinds are in, it deals. */
  postBlind(id: string) {
    const member = this.member(id);
    const next = this.waitingBlinds();
    if (!next || (next.small !== member && next.big !== member)) throw new RoomError('That is not allowed now');
    this.blindsIn.add(id);
    if (this.blindsIn.has(next.small.id) && this.blindsIn.has(next.big.id)) this.deal();
    else this.changed();
  }

  /** A paused table deals again soon after someone can play. A casual table waits for the blinds instead. */
  private kick() {
    if (this.settings.casual || this.phase !== 'playing' || this.nextDeal || (this.hand && !this.hand.over)) return;
    if (this.eligible.length >= 2) this.dealIn(1500);
  }

  /** The host removes anyone before a game starts, and during one only someone who has been away (it counts as them leaving). */
  remove(id: string, key: number) {
    if (id !== this.hostId) throw new RoomError('Only the host can remove someone');
    const target = this.members.find(m => m.key === key);
    if (!target || target.id === id) throw new RoomError('That person is not here');
    if (this.phase !== 'waiting' && !isAway(target)) throw new RoomError('During a game, only someone who has been away can be removed');
    const socketId = target.socketId;
    this.leave(target.id);
    if (socketId) this.hooks.onRemoved(socketId, 'The host removed you from the room');
  }

  /** Someone here says something: kept for the history and sent to everyone connected. */
  say(id: string, text: string) {
    const member = this.member(id);
    const message = this.chat.add(member.key, member.name, text);
    return { message, to: this.members.flatMap(m => (m.socketId ? [m.socketId] : [])) };
  }

  rename(id: string, name: string) {
    const member = this.member(id);
    member.name = name;
    this.note(member);
    this.changed();
  }

  disconnect(id: string, socketId: string) {
    const member = this.members.find(m => m.id === id);
    if (!member || member.socketId !== socketId) return; // a newer tab took over
    member.socketId = null;
    this.updateHold(member);
    if (this.isActing(member)) this.startClock();
    this.changed();
  }

  /** Keeps a disconnected person's place for a while: longer for the seated and the host. */
  private updateHold(member: Member) {
    trackPresence(member, () => {
      if (this.isActing(member)) this.startClock();
      this.kick();
      this.changed();
    });
    if (member.holdTimer) clearTimeout(member.holdTimer);
    member.holdTimer = member.socketId ? null
      : setTimeout(() => this.leave(member.id), member.seat !== null || member.id === this.hostId ? config.seatHoldMs : config.spectatorHoldMs);
  }

  /** Leaving folds a hand you are in. Your chips wait for you if you come back to this table. */
  leave(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) return;
    if (member.holdTimer) clearTimeout(member.holdTimer);
    stopPresence(member);
    this.foldOut(member);
    this.members = this.members.filter(m => m !== member);
    if (id === this.hostId) {
      const people = [...this.seated, ...this.watchers];
      const next = people.find(m => !isAway(m)) ?? people[0];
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
    return { key: m.key, name: m.name, connected: !isAway(m), isHost: m.id === this.hostId };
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
        // You keep seeing your own cards after folding; everyone else's folded cards are gone.
        cards: !p ? null : m.id === id ? p.cards : p.folded ? null : shown ? p.cards : [null, null],
        last: p?.last ?? null,
        won: h?.result?.awards.get(m.seat!) ?? null,
        sittingOut: !p && (isAway(m) || stack === 0),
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
      yourStandPending: me.standing,
      nextDealMs: this.nextDealAt === null || this.eligible.length < 2 ? null : Math.max(0, this.nextDealAt - Date.now()),
      canRebuy: this.settings.rebuy && stack !== undefined && stack < this.settings.stack && !this.live(me),
      scores: [...this.ledger].map(([pid, line]) => ({
        name: this.members.find(m => m.id === pid)?.name ?? line.name,
        chips: this.chips.get(pid) ?? 0,
        bought: line.bought,
        here: this.has(pid),
        you: pid === id,
      })).sort((a, b) => (b.chips - b.bought) - (a.chips - a.bought)),
      lastHand: this.lastHandFor(id),
      blinds: this.blindsView(),
    };
  }

  private blindsView(): TableView['blinds'] {
    const next = this.waitingBlinds();
    if (!next) return null;
    return {
      small: next.small.seat!, big: next.big.seat!,
      ready: [next.small, next.big].filter(m => this.blindsIn.has(m.id)).map(m => m.seat!),
    };
  }

  /** The last finished hand as one person may see it: cards held to a showdown, and their own. */
  private lastHandFor(id: string): LastHand | null {
    const last = this.last;
    if (!last) return null;
    const { uncontested, runs, awards } = last.result;
    return {
      number: last.number,
      boards: last.boards,
      uncontested,
      runs,
      players: last.players.map(p => ({
        seat: p.seat, name: p.name, folded: p.folded, won: awards.get(p.seat) ?? 0, you: p.id === id,
        cards: p.id === id || (!uncontested && !p.folded) ? p.cards : null,
      })),
    };
  }

  /** Everyone connected, with what each of them is told. */
  /** This room as the status page lists it. */
  summary(): RoomSummary {
    return {
      kind: 'holdem', code: this.code, phase: this.phase,
      players: this.seated.length, seats: this.settings.seats, watching: this.watchers.length,
      host: this.members.find(m => m.id === this.hostId)?.name ?? '', listed: this.settings.listed, casual: this.settings.casual,
    };
  }

  /** An admin closes the room: everyone here is sent away, every timer stops, and the room is gone. */
  close() {
    for (const m of this.members) {
      if (m.holdTimer) clearTimeout(m.holdTimer);
      stopPresence(m);
      if (m.socketId) this.hooks.onRemoved(m.socketId, 'An admin closed this room');
    }
    this.members = [];
    if (this.clock) clearTimeout(this.clock);
    if (this.nextDeal) clearTimeout(this.nextDeal);
    this.hooks.onEmpty(this);
  }

  audience() {
    return this.members.flatMap(m => (m.socketId ? [{ socketId: m.socketId, view: this.viewFor(m.id) }] : []));
  }

  private changed() { this.hooks.onChange(this); }
}
