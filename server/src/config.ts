import { existsSync } from 'node:fs';

/*
 * Settings kept out of the repository (the admin login) come from the environment, or from server/.env when it exists.
 * That file is ignored by git and never sent by deploy.sh: on the server it lives in the app's server folder.
 */
const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const config = {
  port: Number(process.env.PORT ?? 3101),
  /** Local only by default. Set HOST=0.0.0.0 to accept other devices. */
  host: process.env.HOST ?? '127.0.0.1',
  /** How long a disconnected player keeps their seat. */
  seatHoldMs: 10 * 60_000,
  /** How long a spectator keeps their place: past `awayMs`, so the host sees them away first. */
  spectatorHoldMs: 5 * 60_000,
  /** How long a connection is lost before anyone is shown away or the game plays on without them. */
  awayMs: 2 * 60_000,
  /** The least time between two chat messages from one connection. */
  chatGapMs: 800,
  /** Wrong room codes allowed from one address per minute. */
  maxWrongCodes: 10,
  maxRooms: 10_000,
  maxSpectators: 50,
  /** Poker: time to act, time to choose how many runs, and the pause to see a hand's result. */
  actMs: 30_000,
  runChoiceMs: 10_000,
  /** How long the table waits on a player to act who has gone offline. */
  offlineActMs: 3_000,
  /** How long a computer player seems to think before it moves, so people can follow its turns. */
  botThinkMs: 1_200,
  betweenHandsMs: 5_000,
  /**
   * The admin account, and its password stored only as `salt.hash` (scrypt, 32 bytes, base64url).
   * Both come from ADMIN_ACCOUNT and ADMIN_PASSWORD_HASH; with either missing, no one can sign in as admin.
   */
  adminAccount: process.env.ADMIN_ACCOUNT ?? '',
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH ?? '',
  /** How long an admin login lasts. */
  adminTokenMs: 7 * 24 * 60 * 60_000,
  /** Admin login attempts allowed from one address per minute. */
  maxAdminTries: 5,
};
