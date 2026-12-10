import {
  FUEL_NEEDED, FUEL_ROLL, HANGAR, HOME, PLANES, SIX, SIX_LIMIT, movablePlanes, movePlane, planesOut,
  type FlightAction, type FlightLast,
} from '@xiangqi/shared';
import { RoomError } from '../rooms/Room.ts';

export interface FlightSeat { id: string; seat: number; colour: number }

/**
 * One game of 飛行棋, apart from the people playing it. Players take turns in seat order, starting from `first`.
 * A turn is a roll and then, if any plane can move, a choice of plane, even when there is only one. A six earns another
 * roll, up to the third six in a row, which moves but ends the turn. With no plane out, each 1 fills a fuel can, and a 1
 * with two cans takes a plane off. The first to bring all four planes home wins.
 */
export class FlightGame {
  readonly players: FlightSeat[];
  /** Each colour's planes, by place along its route; null for colours nobody plays. */
  readonly fleet: (number[] | null)[] = [null, null, null, null];
  /** Index into `players` of whoever is to act. */
  current: number;
  step: 'roll' | 'move' = 'roll';
  dice: number | null = null;
  sixes = 0;
  last: FlightLast | null = null;
  readonly log: FlightLast[] = [];
  result: { winner: number } | null = null;
  /** Fuel cans by colour. */
  readonly fuel = [0, 0, 0, 0];
  private rolls = 0;

  constructor(seats: FlightSeat[], private random: (below: number) => number, first = 0) {
    this.players = [...seats].sort((a, b) => a.seat - b.seat);
    for (const p of this.players) this.fleet[p.colour] = Array.from({ length: PLANES }, () => HANGAR);
    this.current = first % this.players.length;
  }

  get over() { return this.result !== null; }
  get toAct() { return this.players[this.current]!; }
  /** The planes the player to act may move with the roll waiting. */
  get movable() { return this.step === 'move' && this.dice !== null ? movablePlanes(this.fleet, this.toAct.colour, this.dice, this.fuelled) : []; }
  /** Whether the player to act has the fuel for a 1 to take a plane off. */
  get fuelled() { return this.fuel[this.toAct.colour]! >= FUEL_NEEDED; }

  act(seat: number, action: FlightAction) {
    if (this.over || this.toAct.seat !== seat) throw new RoomError('It is not your turn');
    if (action.type === 'roll') this.roll();
    else this.move(action.plane);
  }

  /** Someone away, or gone: their turn is played for them, rolling and then moving the plane `choose` picks. */
  skip(choose?: (movable: number[]) => number) {
    if (this.over) return;
    if (this.step === 'roll') this.roll();
    if (this.over || this.step !== 'move') return;
    const movable = this.movable;
    this.move(choose ? choose(movable) : movable[0]!);
  }

  private roll() {
    if (this.step !== 'roll') throw new RoomError('Move a plane first');
    const roll = this.random(6) + 1;
    const me = this.toAct;
    this.sixes = roll === SIX ? this.sixes + 1 : 0;
    const planes = this.fleet[me.colour]!;
    if (roll === FUEL_ROLL && !planesOut(planes) && planes.includes(HANGAR)) this.fuel[me.colour] = Math.min(FUEL_NEEDED, this.fuel[me.colour]! + 1);
    this.dice = roll;
    this.step = 'move';
    const movable = this.movable;
    if (movable.length === 0) {
      this.record({ roll, plane: null, from: HANGAR, path: [], captured: [] });
      this.afterMove();
    }
  }

  private move(plane: number) {
    if (this.step !== 'move' || this.dice === null) throw new RoomError('Roll first');
    if (!Number.isInteger(plane) || !this.movable.includes(plane) && !this.sameAsMovable(plane)) throw new RoomError('That plane cannot move');
    const me = this.toAct;
    const from = this.fleet[me.colour]![plane]!;
    const out = movePlane(this.fleet, me.colour, plane, this.dice, this.fuelled);
    out.fleet.forEach((planes, c) => { if (this.fleet[c]) this.fleet[c] = planes; });
    this.record({ roll: this.dice, plane, from, path: out.path, captured: out.captured });
    // The cans empty once a plane is out, whether it took off on fuel or on a six.
    if (planesOut(this.fleet[me.colour]!)) this.fuel[me.colour] = 0;
    if (this.fleet[me.colour]!.every(p => p === HOME)) {
      this.result = { winner: me.seat };
      this.step = 'roll';
      this.dice = null;
      return;
    }
    this.afterMove();
  }

  /** A plane in the same place as one listed as movable moves just the same. */
  private sameAsMovable(plane: number) {
    const planes = this.fleet[this.toAct.colour]!;
    return planes[plane] !== undefined && this.movable.some(i => planes[i] === planes[plane]);
  }

  /** A six rolls again, unless it is the third in a row; anything else passes the turn. */
  private afterMove() {
    const again = this.dice === SIX && this.sixes < SIX_LIMIT;
    this.dice = null;
    this.step = 'roll';
    if (!again) this.endTurn();
  }

  private endTurn() {
    this.sixes = 0;
    this.dice = null;
    this.step = 'roll';
    this.current = (this.current + 1) % this.players.length;
  }

  private record(r: Omit<FlightLast, 'turn' | 'seat' | 'colour' | 'fuel' | 'thirdSix'>) {
    const me = this.toAct;
    this.last = { turn: ++this.rolls, seat: me.seat, colour: me.colour, ...r,
      fuel: r.roll === FUEL_ROLL ? this.fuel[me.colour]! : 0, thirdSix: r.roll === SIX && this.sixes >= SIX_LIMIT };
    this.log.push(this.last);
  }
}
