export const config = {
  port: Number(process.env.PORT ?? 3101),
  /** Local only by default. Set HOST=0.0.0.0 to accept other devices. */
  host: process.env.HOST ?? '127.0.0.1',
  /** How long a disconnected player keeps their seat. */
  seatHoldMs: 10 * 60_000,
  /** Long enough for a spectator to refresh. */
  spectatorHoldMs: 60_000,
  /** Wrong room codes allowed from one address per minute. */
  maxWrongCodes: 10,
  maxRooms: 10_000,
  maxSpectators: 50,
};
