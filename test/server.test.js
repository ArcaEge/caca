import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createServer } from '../server/server.js';

let folder;
let server;
let port;
const visitors = [];
before(async () => {
    folder = await mkdtemp(join(tmpdir(), 'caca-'));
    await mkdir(join(folder, 'site', 'assets'), { recursive: true });
    await writeFile(join(folder, 'secret.txt'), 'secret');
    await writeFile(join(folder, 'site', 'index.html'), '<!doctype html><title>caca</title>');
    await writeFile(join(folder, 'site', 'assets', 'a-1.js'), 'let a;'.repeat(100));
    await writeFile(join(folder, 'site', 'assets', 'icon.svg'), '<svg/>');
    server = await createServer({ folder: join(folder, 'site'), hops: 1, proxy: async (request, response, visitor) => { visitors.push(visitor); response.end('proxied'); } });
    await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    ({ port } = server.address());
});
after(async () => { server.close(); await rm(folder, { recursive: true }); });

// (fetch tidies `..` away before it asks, so this asks by hand.)
const ask = (path, headers = {}) => new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port, path, headers }, (response) => {
        let body = '';
        response.on('data', (chunk) => { body += chunk; }).on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
    }).on('error', reject);
});

test('the page comes with a policy, and is checked for a new version', async () => {
    const { status, headers, body } = await ask('/');
    assert.equal(status, 200);
    assert.match(body, /<title>caca/);
    assert.match(headers['content-security-policy'], /default-src 'none'/);
    assert.equal(headers['cache-control'], 'no-cache');
});
test('built files are compressed and kept', async () => {
    const { headers } = await ask('/assets/a-1.js', { 'Accept-Encoding': 'gzip, br' });
    assert.equal(headers['content-encoding'], 'br');
    assert.match(headers['cache-control'], /immutable/);
});
test("an icon can have its own colours, and still runs nothing", async () => {
    const { headers } = await ask('/assets/icon.svg');
    assert.equal(headers['content-type'], 'image/svg+xml');
    assert.equal(headers['content-security-policy'], "default-src 'none'; style-src 'unsafe-inline'");
});
test('nothing outside the folder', async () => {
    for (const path of ['/../secret.txt', '/..%2fsecret.txt', '/assets/../../secret.txt', '/%2e%2e/secret.txt', '/nothing']) assert.equal((await ask(path)).status, 404, path);
});
test('the visitor is who the reverse proxy says, not what the visitor says', async () => {
    await ask('/proxy?url=x', { 'X-Forwarded-For': '6.6.6.6, 1.2.3.4' });
    assert.equal(visitors.at(-1), '1.2.3.4');
});
