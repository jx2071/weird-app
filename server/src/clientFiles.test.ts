import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync, utimesSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { clientFiles, createApp } from './app.ts';

describe('clientFiles', () => {
  let dir: string; let server: Server;
  afterEach(() => { server?.close(); rmSync(dir, { recursive: true, force: true }); });

  it('serves a new build after it lands, without a restart, and keeps the old files', async () => {
    dir = mkdtempSync(join(tmpdir(), 'dist-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'assets', 'old.js'), 'old');
    writeFileSync(join(dir, 'index.html'), '<script src="/assets/old.js"></script>');
    utimesSync(join(dir, 'index.html'), 1000, 1000);
    let clock = 0;
    const files = clientFiles(dir, () => clock);
    server = createServer((req, res) => files()?.(req, res, () => { res.statusCode = 404; res.end(); }));
    await new Promise<void>(r => server.listen(0, r));
    const get = (path: string) => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`).then(async r => [r.status, await r.text()]);

    expect(await get('/assets/old.js')).toEqual([200, 'old']);
    // A deploy sends the new assets, then index.html last.
    writeFileSync(join(dir, 'assets', 'new.js'), 'new');
    writeFileSync(join(dir, 'index.html'), '<script src="/assets/new.js"></script>');
    utimesSync(join(dir, 'index.html'), 2000, 2000);
    expect((await get('/assets/new.js'))[0]).toBe(404); // looked at less than a second ago
    clock += 1000;
    expect(await get('/assets/new.js')).toEqual([200, 'new']);
    expect(await get('/assets/old.js')).toEqual([200, 'old']); // pages still on the old build keep working
    expect((await get('/'))[1]).toContain('new.js');
  });

  it('answers each request once through the real app, file or not', async () => {
    dir = mkdtempSync(join(tmpdir(), 'dist-'));
    const { http, io } = createApp();
    server = http;
    await new Promise<void>(r => http.listen(0, r));
    const get = (path: string) => fetch(`http://127.0.0.1:${(http.address() as AddressInfo).port}${path}`).then(async r => [r.status, await r.text()] as const);
    // Served or not, nothing may try to answer a second time (that throws, and takes the whole server down).
    expect((await get('/'))[0]).toBeLessThan(500);
    expect((await get('/no-such-file.js'))[0]).toBeLessThan(500);
    expect((await get('/game/gems'))[0]).toBeLessThan(500);
    expect(await get('/health')).toEqual([200, 'ok']);
    io.close();
  });
});
