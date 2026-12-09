import { randomInt } from 'node:crypto';
import {
  DEFAULT_GEMS,
  type GemsAction, type GemsPlay, type GemsSettings, type GemsView, type Message, type TablePerson,
  type RoomSummary,
} from '@xiangqi/shared';
import { config } from '../config.ts';
import { ChatLog } from './chat.ts';
import { isAway, stopPresence, trackPresence } from './presence.ts';
import { GemsGame } from '../gems/GemsGame.ts';
import { RoomError } from './Room.ts';

interface Member { id: string; key: number; name: string; seat: number | null; socketId: string | null; holdTimer: NodeJS.Timeout | null }

export interface GemsHooks {
  onChange: (table: GemsTable) => void;
  onEmpty: (table: GemsTable) => void;
  onRemoved: (socketId: string, message: Message) => void;
}

/**
 * A table for Gems. People take seats and the host chooses the seats and the points to play to, then starts.
 * Seats are fixed while a game is played. Nobody has a clock, but a player who is away has their turn passed.
 */
export class GemsTable {
  private members: Member[] = [];
  readonly chat = new ChatLog();
  private nextKey = 1;
  private hostId = '';
  private settings: GemsSettings;
  private game: GemsGame | null = null;
  /** Names of everyone in the game, kept if they leave, so their seat still reads right. */
  private names = new Map<string, { key: number; name: string }>();
  private clock: NodeJS.Timeout | null = null;

  constructor(readonly code: string, private hooks: GemsHooks, settings: GemsSettings = DEFAULT_GEMS) {
    this.settings = { ...settings };
  }

  private get phase(): GemsView['phase'] { return !this.game ? 'waiting' : this.game.over ? 'finished' : 'playing'; }
  private get playing() { return this.phase === 'playing'; }
  private get seated() { return this.members.filter(m => m.seat !== null); }
  private get watchers() { return this.members.filter(m => m.seat === null); }
  private freeSeat() {
    for (let n = 0; n < this.settings.seats; n++) if (!this.seated.some(m => m.seat === n)) return n;
    return null;
  }

  has(id: string) { return this.members.some(m => m.id === id); }

  join(id: string, name: string, socketId: string) {
    let member = this.members.find(m => m.id === id);
    if (member) {
      if (member.socketId && member.socketId !== socketId) this.hooks.onRemoved(member.socketId, 'This game was opened in another tab');
      member.socketId = socketId;
      member.name = name;
    } else {
      // A game in progress keeps its seats: newcomers watch, unless they are coming back to their own seat.
      const back = this.game?.players.find(p => p.id === id);
      const seat = this.playing ? back?.seat ?? null : this.freeSeat();
      if (seat === null && this.watchers.length >= config.maxSpectators) throw new RoomError('Room is full');
      member = { id, key: this.names.get(id)?.key ?? this.nextKey++, name, seat, socketId, holdTimer: null };
      this.members.push(member);
      if (this.members.length === 1) this.hostId = id;
    }
    this.remember(member);
    this.updateHold(member);
    this.startClock();
    this.changed();
  }

  private remember(m: Member) {
    if (this.game?.players.some(p => p.id === m.id) || m.seat !== null) this.names.set(m.id, { key: m.key, name: m.name });
  }

  sit(id: string, seat: number) {
    const member = this.member(id);
    if (this.playing) throw new RoomError('The seats are fixed once the game starts');
    if (!Number.isInteger(seat) || seat < 0 || seat >= this.settings.seats) throw new RoomError('There is no such seat');
    if (member.seat === seat) return;
    if (this.seated.some(m => m.seat === seat)) throw new RoomError('That seat is taken');
    member.seat = seat;
    this.changed();
  }

  stand(id: string) {
    const member = this.member(id);
    if (member.seat === null) return;
    if (this.playing) throw new RoomError('The seats are fixed once the game starts');
    if (this.watchers.length >= config.maxSpectators) throw new RoomError('There are too many spectators');
    member.seat = null;
    this.changed();
  }

  setSettings(id: string, next: GemsSettings) {
    if (id !== this.hostId) throw new RoomError('Only the host can change the table');
    if (this.playing) throw new RoomError('Rules are locked during a game');
    if (this.seated.length > next.seats) throw new RoomError('More people are seated than that');
    this.settings = { ...next };
    const cut = this.seated.filter(m => m.seat! >= next.seats);
    for (const m of cut) m.seat = null;
    for (const m of cut) m.seat = this.freeSeat();
    this.changed();
  }

  /** Starts a game with everyone seated, or another one after a game ends. A random player goes first. */
  start(id: string) {
    if (id !== this.hostId) throw new RoomError('Only the host can start');
    if (this.playing) throw new RoomError('The game has already started');
    const players = this.seated.filter(m => !isAway(m));
    if (players.length < 2) throw new RoomError('Two connected players are needed to start');
    // Anyone seated but away sits this game out.
    for (const m of this.seated) if (isAway(m)) m.seat = null;
    this.game = new GemsGame(players.map(m => ({ id: m.id, seat: m.seat! })), this.settings.target, randomInt, randomInt(players.length));
    this.names.clear();
    for (const m of players) this.remember(m);
    this.afterPlay();
  }

  act(id: string, action: GemsAction) {
    const member = this.member(id);
    if (!this.game || !this.playing || member.seat === null) throw new RoomError('It is not your turn');
    this.game.act(member.seat, action);
    this.afterPlay();
  }

  private afterPlay() {
    this.startClock();
    this.changed();
  }

  /** Someone away, or gone, has only a moment before their turn is passed. Nobody here has a clock. */
  private startClock() {
    if (this.clock) clearTimeout(this.clock);
    this.clock = null;
    const game = this.game;
    if (!game || game.over) return;
    const actor = this.members.find(m => m.id === game.toAct.id);
    if (actor && !isAway(actor)) return;
    this.clock = setTimeout(() => { game.skip(); this.afterPlay(); }, config.offlineActMs);
  }

  /** The host removes anyone before a game starts, and during one only someone who has been away (it counts as them leaving). */
  remove(id: string, key: number) {
    if (id !== this.hostId) throw new RoomError('Only the host can remove someone');
    const target = this.members.find(m => m.key === key);
    if (!target || target.id === id) throw new RoomError('That person is not here');
    if (this.playing && !isAway(target)) throw new RoomError('During a game, only someone who has been away can be removed');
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
    this.remember(member);
    this.changed();
  }

  disconnect(id: string, socketId: string) {
    const member = this.members.find(m => m.id === id);
    if (!member || member.socketId !== socketId) return;
    member.socketId = null;
    this.updateHold(member);
    this.startClock();
    this.changed();
  }

  private updateHold(member: Member) {
    trackPresence(member, () => { this.startClock(); this.changed(); });
    if (member.holdTimer) clearTimeout(member.holdTimer);
    member.holdTimer = member.socketId ? null
      : setTimeout(() => this.leave(member.id), member.seat !== null || member.id === this.hostId ? config.seatHoldMs : config.spectatorHoldMs);
  }

  /** Leaving during a game keeps your place in it: your turns pass until the game ends, or you come back. */
  leave(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) return;
    if (member.holdTimer) clearTimeout(member.holdTimer);
    stopPresence(member);
    this.members = this.members.filter(m => m !== member);
    if (id === this.hostId) {
      const next = this.members.find(m => !isAway(m)) ?? this.members[0];
      this.hostId = next?.id ?? '';
      if (next) this.updateHold(next);
    }
    if (this.members.length === 0) {
      if (this.clock) clearTimeout(this.clock);
      this.hooks.onEmpty(this);
      return;
    }
    this.startClock();
    this.changed();
  }

  private member(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) throw new RoomError('You are not in this room');
    return member;
  }

  private person(m: Member): TablePerson {
    return { key: m.key, name: m.name, connected: !isAway(m), isHost: m.id === this.hostId };
  }

  private playView(viewer: string): GemsPlay | null {
    const g = this.game;
    if (!g) return null;
    return {
      bank: { ...g.bank },
      decks: g.decks.map(d => d.length),
      board: g.board.map(row => [...row]),
      patrons: [...g.patrons],
      players: g.players.map(p => {
        const m = this.members.find(x => x.id === p.id);
        const known = this.names.get(p.id);
        const shown = p.id === viewer || g.over;
        return {
          key: m?.key ?? known?.key ?? 0,
          name: m?.name ?? known?.name ?? '',
          connected: !!m && !isAway(m),
          isHost: p.id === this.hostId,
          seat: p.seat,
          points: g.points(p),
          tokens: { ...p.tokens },
          bonuses: { ...p.bonuses },
          cards: p.cards.length,
          bought: [...p.cards].reverse(),
          // A card taken face up from the board was seen by everyone, so it stays visible; one drawn blind is hidden.
          reserved: p.reserved.map(c => (shown || !p.blind.includes(c.id) ? c : null)),
          patrons: [...p.patrons],
        };
      }),
      turn: g.toAct.seat,
      turnNumber: g.turnNumber,
      step: g.step,
      patronChoices: g.patronChoices.map(x => x.id),
      finalRound: g.finalRound,
      // A card reserved from the top of a deck stays hidden from everyone else.
      last: g.last && (g.last.from === 'deck' && g.players.find(p => p.seat === g.last!.seat)?.id !== viewer && !g.over
        ? { ...g.last, card: null } : g.last),
      result: g.result,
    };
  }

  viewFor(id: string): GemsView {
    const me = this.member(id);
    const seats: GemsView['seats'] = Array.from({ length: this.settings.seats }, () => null);
    for (const m of this.seated) seats[m.seat!] = this.person(m);
    const g = this.game;
    const mine = g && !g.over && me.seat !== null ? g.players.find(p => p.id === id) : undefined;
    return {
      game: 'gems',
      code: this.code,
      phase: this.phase,
      settings: { ...this.settings },
      seats,
      watchers: this.watchers.map(m => this.person(m)),
      yourKey: me.key,
      youAreHost: id === this.hostId,
      yourSeat: me.seat,
      play: this.playView(id),
      youCanPass: !!mine && g!.toAct === mine && g!.step === 'act' && g!.stuck(mine),
    };
  }

  /** This room as the status page lists it. */
  summary(): RoomSummary {
    return {
      kind: 'gems', code: this.code, phase: this.phase,
      players: this.seated.length, seats: this.settings.seats, watching: this.watchers.length,
      host: this.members.find(m => m.id === this.hostId)?.name ?? '', listed: this.settings.listed, casual: true,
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
    this.hooks.onEmpty(this);
  }

  audience() {
    return this.members.filter(m => m.socketId).map(m => ({ socketId: m.socketId!, view: this.viewFor(m.id) }));
  }

  private changed() { this.hooks.onChange(this); }
}

