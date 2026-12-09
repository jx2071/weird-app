import { randomInt } from 'node:crypto';
import {
  DEFAULT_MAHJONG, SEATS, kindOf,
  type MahjongAction, type MahjongSettings, type MahjongView, type Meld, type Message, type MjHand, type MjMeldView,
  type MjOptions, type MjPeek, type MjPlayer, type RoomSummary, type TablePerson,
} from '@xiangqi/shared';
import { config } from '../config.ts';
import { ChatLog } from './chat.ts';
import { isAway, stopPresence, trackPresence } from './presence.ts';
import { MahjongMatch } from '../mahjong/MahjongGame.ts';
import { RoomError } from './Room.ts';

interface Member { id: string; key: number; name: string; seat: number | null; socketId: string | null; holdTimer: NodeJS.Timeout | null }

export interface MahjongHooks {
  onChange: (table: MahjongTable) => void;
  onEmpty: (table: MahjongTable) => void;
  onRemoved: (socketId: string, message: Message) => void;
}

/** How long a duel answer waits, when the table has a clock at all. The time to claim is a table setting. */
export const DUEL_MS = 20_000;
/** How quickly someone sitting out a duel draws and discards. */
const OUT_MS = 900;

/**
 * A mahjong table: four seats, the host picks how many rounds and starts. Seats are fixed during a match. Turns have
 * no clock, but claims and duel answers do, and anyone away or sitting out a duel plays by themselves.
 */
export class MahjongTable {
  private members: Member[] = [];
  readonly chat = new ChatLog();
  private nextKey = 1;
  private hostId = '';
  private settings: MahjongSettings;
  private match: MahjongMatch | null = null;
  private names = new Map<string, { key: number; name: string }>();
  private clock: NodeJS.Timeout | null = null;
  /** Watcher id → seat → asked or allowed. Cleared when a match starts and when the watcher leaves. */
  private peeks = new Map<string, Map<number, 'asked' | 'allowed'>>();

  constructor(readonly code: string, private hooks: MahjongHooks, settings: MahjongSettings = DEFAULT_MAHJONG, private random = randomInt) {
    this.settings = { ...settings };
  }

  private get phase(): MahjongView['phase'] { return !this.match ? 'waiting' : this.match.over ? 'finished' : 'playing'; }
  private get playing() { return this.phase === 'playing'; }
  private get seated() { return this.members.filter(m => m.seat !== null); }
  private get watchers() { return this.members.filter(m => m.seat === null); }
  private freeSeat() {
    for (let n = 0; n < SEATS; n++) if (!this.seated.some(m => m.seat === n)) return n;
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
      const back = this.match?.ids.indexOf(id) ?? -1;
      const seat = this.playing ? (back >= 0 ? back : null) : this.freeSeat();
      if (seat === null && this.watchers.length >= config.maxSpectators) throw new RoomError('Room is full');
      member = { id, key: this.names.get(id)?.key ?? this.nextKey++, name, seat, socketId, holdTimer: null };
      this.members.push(member);
      if (this.members.length === 1) this.hostId = id;
    }
    this.remember(member);
    this.updateHold(member);
    this.afterPlay();
  }

  private remember(m: Member) {
    if (this.match?.ids.includes(m.id) || m.seat !== null) this.names.set(m.id, { key: m.key, name: m.name });
  }

  sit(id: string, seat: number) {
    const member = this.member(id);
    if (this.playing) throw new RoomError('The seats are fixed once the game starts');
    if (!Number.isInteger(seat) || seat < 0 || seat >= SEATS) throw new RoomError('There is no such seat');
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

  setSettings(id: string, next: MahjongSettings) {
    if (id !== this.hostId) throw new RoomError('Only the host can change the table');
    if (this.playing) throw new RoomError('Rules are locked during a game');
    this.settings = { ...next };
    this.changed();
  }

  /** Starts a match with four people seated; seat 0 deals first. */
  start(id: string) {
    if (id !== this.hostId) throw new RoomError('Only the host can start');
    if (this.playing) throw new RoomError('The game has already started');
    const players = this.seated.filter(m => !isAway(m));
    if (players.length < SEATS) throw new RoomError('Four connected players are needed to start');
    const ids = Array.from({ length: SEATS }, (_, s) => players.find(m => m.seat === s)!.id);
    this.match = new MahjongMatch(ids, this.settings.rounds, this.random);
    this.peeks.clear();
    this.names.clear();
    for (const m of players) this.remember(m);
    this.afterPlay();
  }

  act(id: string, action: MahjongAction) {
    const member = this.member(id);
    if (!this.match || !this.playing || member.seat === null) throw new RoomError('It is not your turn');
    this.match.act(member.seat, action);
    this.afterPlay();
  }

  private afterPlay() {
    this.startClock();
    this.changed();
  }

  private online(seat: number) {
    const id = this.match?.ids[seat];
    const m = this.members.find(x => x.id === id);
    return !!m && !isAway(m);
  }

  /**
   * Plays on for whoever cannot: those sitting out a duel straight away, anyone away after a moment.
   * Claims and duel answers run out on their own clocks; ordinary turns have none.
   */
  private startClock() {
    if (this.clock) clearTimeout(this.clock);
    this.clock = null;
    const match = this.match;
    if (!match || match.over) return;
    const hand = match.hand;
    const waiting = match.waitingOn();
    if (!waiting.length) return;
    const run = (ms: number, fn: () => void) => { this.clock = setTimeout(() => { fn(); this.afterPlay(); }, ms); };
    const stuck = waiting.filter(s => hand.isOut(s) || !this.online(s));
    if (stuck.length === waiting.length) {
      return run(waiting.every(s => hand.isOut(s)) ? OUT_MS : config.offlineActMs, () => match.autoAct(waiting));
    }
    // Someone away while others decide a claim or a duel passes for themselves, so nobody waits on them.
    if (stuck.length && !hand.over && (hand.step === 'claim' || hand.step === 'duel')) return run(config.offlineActMs, () => match.autoAct(stuck));
    const seconds = this.settings.claimSeconds;
    if (!seconds) return;
    if (!hand.over && hand.step === 'claim') return run(seconds * 1000, () => match.expireClaims());
    if (!hand.over && hand.step === 'duel') return run(DUEL_MS, () => match.autoAct(waiting));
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
    this.afterPlay();
  }

  private updateHold(member: Member) {
    trackPresence(member, () => this.afterPlay());
    if (member.holdTimer) clearTimeout(member.holdTimer);
    member.holdTimer = member.socketId ? null
      : setTimeout(() => this.leave(member.id), member.seat !== null || member.id === this.hostId ? config.seatHoldMs : config.spectatorHoldMs);
  }

  /** Leaving during a match keeps your seat: you play by yourself until you come back or the match ends. */
  leave(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) return;
    if (member.holdTimer) clearTimeout(member.holdTimer);
    stopPresence(member);
    this.members = this.members.filter(m => m !== member);
    this.peeks.delete(id);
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
    this.afterPlay();
  }

  private member(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) throw new RoomError('You are not in this room');
    return member;
  }

  private person(m: Member): TablePerson {
    return { key: m.key, name: m.name, connected: !isAway(m), isHost: m.id === this.hostId };
  }

  private meldView(m: Meld, shown: boolean): MjMeldView {
    return { type: m.type, tiles: [...m.tiles], from: m.from, claimed: m.claimed, concealed: m.concealed };
  }

  private handView(): MjHand {
    const match = this.match!;
    const h = match.hand;
    const r = h.result;
    return {
      number: match.handsPlayed + (h.counted ? 0 : 1),
      dealer: h.dealer,
      roundWind: h.roundWind,
      dice: h.dice,
      wildTile: h.wildTile,
      wall: h.wallCounts(),
      wildStack: h.plan?.wildStack ?? null,
      live: h.live.length,
      kongLeft: h.kongLeft(),
      turn: h.turn,
      step: h.step,
      discard: h.latest && { ...h.latest },
      claim: h.claim && { tile: h.claim.tile, from: h.claim.from, deciding: [...h.claim.deciding], rob: h.claim.rob },
      duel: h.duel && { members: [...h.duel.members], asking: [...h.duel.asking], out: [...h.duel.out] },
      last: h.last,
      result: r && {
        winner: r.winner, hand: r.hand, winTile: r.winTile, score: r.score, deltas: r.deltas, robbedFrom: r.robbedFrom,
        melds: r.melds.map(m => this.meldView(m, true)),
      },
    };
  }

  private players(viewerSeat: number | null, viewerId: string): MjPlayer[] {
    const match = this.match!;
    const h = match.hand;
    const allowed = this.peeks.get(viewerId);
    return h.players.map(p => {
      const m = this.members.find(x => x.id === p.id);
      const known = this.names.get(p.id);
      const shown = p.seat === viewerSeat || h.over || allowed?.get(p.seat) === 'allowed';
      return {
        key: m?.key ?? known?.key ?? 0,
        name: m?.name ?? known?.name ?? '',
        connected: !!m && !isAway(m),
        isHost: p.id === this.hostId,
        seat: p.seat,
        wind: h.seatWind(p.seat),
        hand: shown ? [...p.tiles].sort((a, b) => kindOf(a) - kindOf(b) || a - b) : null,
        handCount: p.tiles.length + (p.drawn === null ? 0 : 1),
        drawn: shown ? p.drawn : null,
        melds: p.melds.map(x => this.meldView(x, shown)),
        discards: [...p.discards],
        score: match.scores[p.seat]!,
        auto: h.isOut(p.seat) || !m || isAway(m),
      };
    });
  }

  private options(seat: number | null): MjOptions | null {
    const match = this.match;
    if (!match || match.over || seat === null) return null;
    const h = match.hand;
    const c = h.step === 'claim' && h.claim?.deciding.has(seat) ? h.claim : null;
    const claim = !c ? null
      : c.rob ? { pung: false, kong: false, chows: [], rob: h.robScore(seat, c.tile) }
      : { ...h.claimOptions(seat, c.tile, c.from), rob: null };
    return {
      roll: match.waitingOn().includes(seat) && (h.over || h.step === 'roll'),
      discard: !h.over && h.step === 'act' && h.turn === seat && !h.isOut(seat),
      win: h.winScore(seat),
      kongs: h.kongChoices(seat),
      claim,
      duel: h.step === 'duel' && !!h.duel?.asking.includes(seat),
    };
  }

  viewFor(id: string): MahjongView {
    const me = this.member(id);
    const seats: MahjongView['seats'] = Array.from({ length: SEATS }, () => null);
    for (const m of this.seated) seats[m.seat!] = this.person(m);
    const match = this.match;
    const mySeat = match ? (match.ids.indexOf(id) >= 0 ? match.ids.indexOf(id) : null) : me.seat;
    return {
      game: 'mahjong',
      code: this.code,
      phase: this.phase,
      settings: { ...this.settings },
      seats,
      watchers: this.watchers.map(m => this.person(m)),
      yourKey: me.key,
      youAreHost: id === this.hostId,
      yourSeat: me.seat,
      play: match && { hand: this.handView(), players: this.players(mySeat, id), handsPlayed: match.handsPlayed, over: match.over },
      options: this.options(mySeat),
      peek: this.peekView(id),
    };
  }

  /** A watcher asks the player in a seat to see their hand. Asking again while waiting changes nothing. */
  askPeek(id: string, seat: number) {
    this.member(id);
    const match = this.match;
    if (!match || !this.playing || match.ids.includes(id)) throw new RoomError('Only someone watching can ask to see a hand');
    if (!Number.isInteger(seat) || seat < 0 || seat >= SEATS) throw new RoomError('There is no such seat');
    const mine = this.peeks.get(id) ?? new Map<number, 'asked' | 'allowed'>();
    if (mine.has(seat)) return;
    mine.set(seat, 'asked');
    this.peeks.set(id, mine);
    this.changed();
  }

  /** A player answers a watcher who asked, or with allow false takes back a yes. */
  answerPeek(id: string, key: number, allow: boolean) {
    const seat = this.match?.ids.indexOf(id) ?? -1;
    if (seat < 0) throw new RoomError('That is not allowed now');
    const watcher = this.members.find(m => m.key === key);
    const mine = watcher && this.peeks.get(watcher.id);
    if (!mine?.has(seat)) return;
    if (allow && mine.get(seat) === 'asked') mine.set(seat, 'allowed');
    else if (!allow) mine.delete(seat);
    this.changed();
  }

  private peekView(id: string): MjPeek | null {
    const match = this.match;
    if (!match || !this.playing) return null;
    const seat = match.ids.indexOf(id);
    const mine = this.peeks.get(id);
    const by = (state: 'asked' | 'allowed') => this.members
      .filter(m => this.peeks.get(m.id)?.get(seat) === state)
      .map(m => ({ key: m.key, name: m.name }));
    return {
      watching: seat >= 0 || !mine ? [] : [...mine].map(([s, state]) => ({ seat: s, state })),
      asking: seat >= 0 ? by('asked') : [],
      showing: seat >= 0 ? by('allowed') : [],
    };
  }

  summary(): RoomSummary {
    return {
      kind: 'mahjong', code: this.code, phase: this.phase,
      players: this.seated.length, seats: SEATS, watching: this.watchers.length,
      host: this.members.find(m => m.id === this.hostId)?.name ?? '', listed: this.settings.listed, casual: this.settings.claimSeconds === 0,
    };
  }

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
