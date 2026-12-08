import { io, type Socket } from 'socket.io-client';
import type { ClientEvents, ServerEvents } from '@xiangqi/shared';

/** One connection for the app, opened when a player creates or enters a room. */
export const socket: Socket<ServerEvents, ClientEvents> = io({ autoConnect: false });
