import {
  DEFAULT_RULES, other,
  type EndReason, type GameId, type Move, type Phase, type RoomRules, type RoomSummary, type RoomView, type Side,
  type Message,
} from '@xiangqi/shared';
import { config } from '../config.ts';
import { ChatLog } from './chat.ts';
import { isAway, stopPresence, trackPresence } from './presence.ts';
import { ENGINES, type Engine } from './engines.ts';
import { TurnTimer } from './TurnTimer.ts';

/** A problem worth telling the player about. */
export class RoomError extends Error {
  constructor(readonly text: Message) { super(text); }
}

interface Member { id: string; key: number; name: string; side: Side | null; socketId: string | null; holdTimer: NodeJS.Timeout | null }
interface Seated extends Member { side: Side }
interface Snapshot { pos: unknown; lastMove: Move | null }

export interface RoomHooks {
  onChange: (room: Room) => void;
  onEmpty: (room: Room) => void;
  onRemoved: (socketId: string, message: Message) => void;
}

export class Room {
  private members: Member[] = [];
  readonly chat = new ChatLog();
  private nextKey = 1;
  private hostId = '';
  private phase: Phase = 'waiting';
  private rules: RoomRules = { ...DEFAULT_RULES };
  private engine: Engine<unknown>;
  private now: Snapshot;
  private history: Snapshot[] = [];
  private result: RoomView['result'] = null;
  private undoBy: Side | null = null;
  /** History length at which a request was declined, so it can't be repeated until someone moves. */
  private undoDeclinedAt = -1;
  private rematchVotes = new Set<Side>();
  private timer = new TurnTimer();

  constructor(readonly code: string, private hooks: RoomHooks, readonly game: GameId = 'xiangqi') {
    this.engine = ENGINES[game];
    this.now = { pos: this.engine.start(), lastMove: null };
  }

  /** Whose move it is. */
  private get turn() { return this.engine.turn(this.now.pos); }
  /** How many squares a move in this game can name. */
  get squares() { return this.engine.squares; }

  private get players() { return this.members.filter((m): m is Seated => m.side !== null); }
  private get spectators() { return this.members.filter(m => m.side === null); }

  has(id: string) { return this.members.some(m => m.id === id); }

  /** Reconnects someone already here, seats a newcomer, or lets them watch if both seats are taken. */
  join(id: string, name: string, socketId: string) {
    let member = this.members.find(m => m.id === id);
    if (member) {
      if (member.socketId && member.socketId !== socketId) this.hooks.onRemoved(member.socketId, 'This game was opened in another tab');
      member.socketId = socketId;
      member.name = name;
    } else {
      if (this.players.length >= 2 && (!this.rules.allowSpectators || this.spectators.length >= config.maxSpectators)) throw new RoomError('Room is full');
      member = { id, key: this.nextKey++, name, side: null, socketId, holdTimer: null };
      this.members.push(member);
      if (this.members.length === 1) this.hostId = id;
      if (this.players.length < 2) this.seat(member);
    }
    this.updateHold(member);
    this.changed();
  }

  /** A spectator takes an empty seat. */
  sit(id: string) {
    const member = this.member(id);
    if (member.side) throw new RoomError('You already have a seat');
    if (this.players.length >= 2) throw new RoomError('Both seats are taken');
    this.seat(member);
    this.changed();
  }

  private seat(member: Member) {
    const rival = this.players[0];
    member.side = rival ? other(rival.side) : 'red';
    if (this.phase === 'finished') this.toWaiting(false);
  }

  /** The host seats someone or sends them to watch, swapping with whoever is there. */
  place(id: string, key: number, to: Side | null) {
    if (id !== this.hostId) throw new RoomError('Only the host can move people');
    if (this.phase !== 'waiting') throw new RoomError('People can only be moved before the game starts');
    const member = this.members.find(m => m.key === key);
    if (!member) throw new RoomError('That person has left');
    if (member.side === to) return;
    if (to === null) {
      if (!this.rules.allowSpectators) throw new RoomError('Spectators are not allowed in this room');
      if (this.spectators.length >= config.maxSpectators) throw new RoomError('There are too many spectators');
    }
    const occupant = to && this.players.find(p => p.side === to);
    if (occupant) {
      (occupant as Member).side = member.side;
      this.updateHold(occupant);
    }
    member.side = to;
    this.updateHold(member);
    this.changed();
  }

  disconnect(id: string, socketId: string) {
    const member = this.members.find(m => m.id === id);
    if (!member || member.socketId !== socketId) return; // a newer tab took over
    member.socketId = null;
    this.updateHold(member);
    this.changed();
  }

  /** Keeps a disconnected person's place for a while: longer for players and the host. */
  private updateHold(member: Member) {
    trackPresence(member, () => this.changed());
    if (member.holdTimer) clearTimeout(member.holdTimer);
    member.holdTimer = member.socketId ? null
      : setTimeout(() => this.leave(member.id), member.side || member.id === this.hostId ? config.seatHoldMs : config.spectatorHoldMs);
  }

  leave(id: string) {
    const member = this.members.find(m => m.id === id);
    if (!member) return;
    if (member.side && this.phase === 'playing') this.finish(other(member.side), 'left');
    if (member.side) this.rematchVotes.clear();
    this.drop(member);
    if (id === this.hostId) {
      const people = [...this.players, ...this.spectators];
      const next = people.find(m => !isAway(m)) ?? people[0];
      this.hostId = next?.id ?? '';
      if (next) this.updateHold(next);
    }
    if (this.members.length === 0) this.hooks.onEmpty(this);
    else this.changed();
  }

  private drop(member: Member) {
    if (member.holdTimer) clearTimeout(member.holdTimer);
    stopPresence(member);
    this.members = this.members.filter(m => m !== member);
  }

  /** The host removes anyone before a game starts, and during one only someone who has been away (it counts as them leaving). */
  remove(id: string, key: number) {
    if (id !== this.hostId) throw new RoomError('Only the host can remove someone');
    const target = this.members.find(m => m.key === key);
    if (!target || target.id === id) throw new RoomError('That person is not here');
    if (this.phase === 'playing' && !isAway(target)) throw new RoomError('During a game, only someone who has been away can be removed');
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
    this.member(id).name = name;
    this.changed();
  }

  setRules(id: string, rules: RoomRules) {
    if (id !== this.hostId) throw new RoomError('Only the host can change the rules');
    if (this.phase !== 'waiting') throw new RoomError('Rules are locked during a game');
    if (!rules.allowSpectators) {
      if (this.member(id).side === null) throw new RoomError('Take a seat before turning off spectators');
      for (const m of this.spectators) {
        this.drop(m);
        if (m.socketId) this.hooks.onRemoved(m.socketId, 'The host turned off spectators');
      }
    }
    this.rules = rules;
    this.changed();
  }

  start(id: string) {
    if (id !== this.hostId) throw new RoomError('Only the host can start');
    if (this.phase !== 'waiting') throw new RoomError('The game has already started');
    if (this.players.filter(p => !isAway(p)).length < 2) throw new RoomError('Two connected players are needed');
    this.resetGame();
    this.phase = 'playing';
    this.startTurn();
    this.changed();
  }

  move(id: string, move: Move) {
    const { side } = this.playing(id);
    if (side !== this.turn) throw new RoomError('It is not your turn');
    const pos = this.engine.play(this.now.pos, move);
    if (pos === null) throw new RoomError('That move is not allowed');
    this.history.push(this.now);
    this.now = { pos, lastMove: move };
    this.undoBy = null;
    this.undoDeclinedAt = -1;
    const end = this.engine.outcome(pos, this.history.map(h => h.pos));
    if (end) this.finish(end.winner, end.reason);
    else this.startTurn();
    this.changed();
  }

  resign(id: string) {
    this.finish(other(this.playing(id).side), 'resign');
    this.changed();
  }

  requestUndo(id: string) {
    const { side } = this.playing(id);
    if (!this.canUndo(side)) throw new RoomError('You cannot undo right now');
    this.undoBy = side;
    this.changed();
  }

  respondUndo(id: string, allow: boolean) {
    const { side } = this.playing(id);
    if (!this.undoBy || this.undoBy === side) throw new RoomError('There is no undo request to answer');
    if (allow) {
      // Go back to the requester's last turn, including the reply if there was one.
      const steps = this.turn === this.undoBy ? 2 : 1;
      this.now = this.history.splice(-steps)[0]!;
      this.startTurn();
    } else {
      this.undoDeclinedAt = this.history.length;
    }
    this.undoBy = null;
    this.changed();
  }

  rematch(id: string) {
    const { side } = this.player(id);
    if (this.phase !== 'finished') throw new RoomError('The game is not over');
    this.rematchVotes.add(side);
    if (this.rematchVotes.size >= this.players.length) this.toWaiting(true);
    this.changed();
  }

  /** Everyone connected, with what each should see. */
  /** This room as the status page lists it. */
  summary(): RoomSummary {
    return {
      kind: this.game, code: this.code, phase: this.phase,
      players: this.players.length, seats: 2, watching: this.spectators.length,
      host: this.members.find(m => m.id === this.hostId)?.name ?? '', listed: this.rules.listed, casual: !this.rules.timer,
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
    this.timer.stop();
    this.hooks.onEmpty(this);
  }

  audience(): { socketId: string; view: RoomView }[] {
    return this.members.flatMap(m => (m.socketId ? [{ socketId: m.socketId, view: this.viewFor(m.id) }] : []));
  }

  viewFor(id: string): RoomView {
    const { key, side } = this.member(id);
    const person = (m: Member) => ({ key: m.key, name: m.name, side: m.side, connected: !isAway(m), isHost: m.id === this.hostId });
    const { pos, lastMove } = this.now;
    return {
      ...this.engine.view(pos),
      code: this.code, phase: this.phase, rules: this.rules, you: side, yourKey: key, youAreHost: id === this.hostId,
      players: this.players.map(person), spectators: this.spectators.map(person),
      turn: this.turn, lastMove, moveCount: this.history.length, inCheck: this.engine.inCheck(pos), result: this.result,
      turnMsLeft: this.timer.msLeft, canUndo: side !== null && this.canUndo(side),
      undoRequestedBy: this.undoBy, rematchVotes: [...this.rematchVotes],
    } as RoomView;
  }

  private canUndo(side: Side) {
    return this.phase === 'playing' && this.rules.allowUndo && !this.undoBy
      && this.undoDeclinedAt !== this.history.length
      && this.history.length >= (this.turn === side ? 2 : 1);
  }

  private member(id: string): Member {
    const member = this.members.find(m => m.id === id);
    if (!member) throw new RoomError('You are not in this room');
    return member;
  }
  private player(id: string): Seated {
    const member = this.member(id);
    if (!member.side) throw new RoomError('Only players can do that');
    return member as Seated;
  }
  private playing(id: string): Seated {
    const player = this.player(id);
    if (this.phase !== 'playing') throw new RoomError('No game is being played');
    return player;
  }

  private startTurn() {
    this.timer.stop();
    if (!this.rules.timer) return;
    this.timer.start(this.rules.secondsPerTurn * 1000, () => {
      this.finish(other(this.turn), 'timeout');
      this.changed();
    });
  }
  private finish(winner: Side | null, reason: EndReason) {
    this.timer.stop();
    this.phase = 'finished';
    this.result = { winner, reason };
    this.undoBy = null;
  }
  private resetGame() {
    this.now = { pos: this.engine.start(), lastMove: null };
    this.history = [];
    this.result = null;
    this.undoBy = null;
    this.undoDeclinedAt = -1;
    this.rematchVotes.clear();
  }
  private toWaiting(swapSides: boolean) {
    this.resetGame();
    this.phase = 'waiting';
    if (swapSides) for (const p of this.players) p.side = other(p.side);
  }
  private changed() { this.hooks.onChange(this); }
}
