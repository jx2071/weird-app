import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '@xiangqi/shared';
import { attachHandlers } from './socket/handlers.ts';

export function createApp() {
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  const files = existsSync(dist) ? sirv(dist, { single: true }) : null;
  const http = createServer((req, res) => {
    // Never let Cloudflare or the browser keep a 404: one served mid-deploy would outlive the fix.
    const notFound = () => { res.statusCode = 404; res.setHeader('Cache-Control', 'no-store'); res.end('Not found'); };
    if (req.url === '/health') res.end('ok');
    else if (files) files(req, res, notFound);
    else notFound();
  });
  const io = new Server<ClientEvents, ServerEvents>(http, { maxHttpBufferSize: 10_000 });
  return { http, io, rooms: attachHandlers(io) };
}
