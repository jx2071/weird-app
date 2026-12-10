import { createServer } from 'node:http';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '@xiangqi/shared';
import { attachHandlers } from './socket/handlers.ts';

export function createApp() {
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  const files = clientFiles(dist);
  const http = createServer((req, res) => {
    // Never let Cloudflare or the browser keep a 404: one served mid-deploy would outlive the fix.
    const notFound = () => { res.statusCode = 404; res.setHeader('Cache-Control', 'no-store'); res.end('Not found'); };
    if (req.url === '/health') res.end('ok');
    else {
      // sirv answers the request itself and returns nothing, so only a missing build falls through to here.
      const serve = files();
      if (serve) serve(req, res, notFound);
      else notFound();
    }
  });
  const io = new Server<ClientEvents, ServerEvents>(http, { maxHttpBufferSize: 10_000 });
  return { http, io, rooms: attachHandlers(io) };
}

/**
 * The built client, served by sirv. sirv lists the files once, so when a deploy sends a new build (its index.html is
 * written last) the list is made again, and a client-only deploy needs no restart. Checked at most once a second.
 * Old hashed files stay on disk, so pages still open on the previous build keep loading.
 */
export function clientFiles(dist: string, now = () => Date.now()) {
  let handler: ReturnType<typeof sirv> | null = null;
  let stamp = -1, checked = -Infinity;
  return () => {
    if (now() - checked < 1000) return handler;
    checked = now();
    let mtime = -1;
    try { mtime = statSync(join(dist, 'index.html')).mtimeMs; } catch { /* no build yet */ }
    if (mtime !== stamp) { stamp = mtime; handler = mtime < 0 ? null : sirv(dist, { single: true }); }
    return handler;
  };
}
