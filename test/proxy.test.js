import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, test } from 'node:test';
import { isPublic } from '../server/addresses.js';
import { createProxy } from '../server/proxy.js';

// Each server here listens on this machine, which the proxy refuses to reach.
// So the tests that need a file to come through give it names of their own
// and allow this one address; every other test uses the real rules.

const listen = (handler) => new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, '127.0.0.1', () => resolve({ server, port: String(server.address().port) }));
});
const SAME = { 'Sec-Fetch-Site': 'same-origin' };
const open = [];
after(() => open.forEach((server) => { server.closeAllConnections(); server.close(); }));

// A proxy on a port, and ask(link) to use it as the site's page does.
async function running(options) {
    const proxy = createProxy(options);
    const { server, port } = await listen(proxy);
    open.push(server);
    const ask = (link, init = {}) => fetch(`http://127.0.0.1:${port}/proxy?url=${encodeURIComponent(link)}`, { headers: SAME, ...init });
    return { ask, port };
}
const refusal = async (response) => ({ status: response.status, error: (await response.json()).error });

let site;
const seen = [];
before(async () => {
    site = await listen((request, response) => {
        seen.push(request);
        const { pathname } = new URL(request.url, 'http://x');
        const send = (status, headers, body = '') => response.writeHead(status, headers).end(body);
        if (pathname === '/part.step') return send(200, { 'Content-Type': 'model/step', 'Set-Cookie': 'a=b', 'Access-Control-Allow-Origin': '*' }, 'ISO-10303-21;');
        if (pathname === '/named') return send(200, { 'Content-Disposition': "attachment; filename=\"x.stl\"; filename*=UTF-8''br%C3%A4cket.stl" }, 'solid');
        if (pathname === '/page') return send(200, { 'Content-Type': 'text/html; charset=utf-8' }, '<script>alert(1)</script>');
        if (pathname === '/svg') return send(200, { 'Content-Type': 'image/svg+xml' }, '<svg/>');
        if (pathname === '/loop') return send(302, { Location: '/loop' });
        if (pathname.startsWith('/to/')) return send(302, { Location: decodeURIComponent(pathname.slice(4)) });
        if (pathname === '/big') return send(200, { 'Content-Length': 5000 }, Buffer.alloc(5000));
        if (pathname === '/endless') {
            response.writeHead(200);
            const more = setInterval(() => response.write(Buffer.alloc(1000)), 1);
            return response.on('close', () => clearInterval(more));
        }
        if (pathname === '/silent') return undefined;
        if (pathname === '/drip') {
            response.writeHead(200);
            const more = setInterval(() => response.write('.'), 20);
            return response.on('close', () => clearInterval(more));
        }
        if (pathname === '/secret') return send(403, {});
        return send(404, {});
    });
    open.push(site.server);
});
// Names that lead to the test site, as a public site's name would.
const lookup = (name, options, done) => done(null, [{ address: name.startsWith('private') ? '10.0.0.7' : '127.0.0.1', family: 4 }]);
const reachable = (more = {}) => running({ isPublic: (address) => address === '127.0.0.1', ports: ['', site.port], lookup, ...more });
const at = (path) => `http://files.example:${site.port}${path}`;

describe('addresses', () => {
    const PRIVATE = ['127.0.0.1', '127.8.8.8', '0.0.0.0', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '198.18.0.1', '224.0.0.1', '255.255.255.255',
        '::1', '::', 'fe80::1', 'fe80::1%eth0', 'fc00::1', 'fd00:ec2::254', 'ff02::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:a9fe:a9fe', '64:ff9b::a00:1', '2002:7f00:1::', '2001:0:1::', '2001:db8::1', 'localhost', ''];
    for (const address of PRIVATE) test(`${address || '(nothing)'} is refused`, () => assert.equal(isPublic(address), false));
    for (const address of ['1.1.1.1', '140.82.121.3', '172.32.0.1', '2606:4700::1111', '2a00:1450:4009::1']) test(`${address} is allowed`, () => assert.equal(isPublic(address), true));
});

describe('links it refuses', () => {
    let ask;
    before(async () => { ({ ask } = await running({ ports: ['', '80', '443', site.port] })); });
    const never = async (link, status = 403) => {
        const before_ = seen.length;
        const answer = await refusal(await ask(link));
        assert.equal(answer.status, status, answer.error);
        assert.equal(seen.length, before_, 'the site was reached');
    };
    test('this machine by address', () => never(`http://127.0.0.1:${site.port}/part.step`));
    test('this machine by name', () => never(`http://localhost:${site.port}/part.step`));
    test('this machine by IPv6', () => never(`http://[::1]:${site.port}/part.step`));
    test('this machine as IPv6 with IPv4 inside', () => never(`http://[::ffff:127.0.0.1]:${site.port}/part.step`));
    test('an address as one number', () => never(`http://2130706433:${site.port}/part.step`));
    test('an address in hex', () => never(`http://0x7f000001:${site.port}/part.step`));
    test('an address in octal', () => never(`http://0177.0.0.1:${site.port}/part.step`));
    test('a short address', () => never(`http://127.1:${site.port}/part.step`));
    test('a cloud\'s metadata', () => never('http://169.254.169.254/latest/meta-data/'));
    test('a file: link', () => never('file:///etc/passwd', 400));
    test('other kinds of link', async () => { for (const link of ['ftp://example.com/a.stl', 'data:text/plain,hi', 'gopher://example.com/', '', 'nonsense']) await never(link, 400); });
    test('a user name and password', () => never('https://me:secret@example.com/a.stl', 400));
    test('an unusual port', () => never('http://example.com:22/', 400));
});

describe('names and redirects', () => {
    test('a name that leads to a private address', async () => {
        const { ask } = await reachable();
        assert.equal((await ask(`http://private.example:${site.port}/part.step`)).status, 403);
    });
    test('a name with one public and one private address', async () => {
        const { ask } = await reachable({ lookup: (name, options, done) => done(null, [{ address: '127.0.0.1', family: 4 }, { address: '10.0.0.7', family: 4 }]) });
        assert.equal((await ask(at('/part.step'))).status, 403);
    });
    test('a name is looked up once, so a second answer is never used', async () => {
        let asked = 0;
        const { ask } = await reachable({ lookup: (name, options, done) => done(null, [{ address: asked++ ? '10.0.0.7' : '127.0.0.1', family: 4 }]) });
        assert.equal((await ask(at('/part.step'))).status, 200);
        assert.equal(asked, 1);
        assert.equal((await ask(at('/part.step'))).status, 403);
    });
    test('the address connected to is checked too', async () => {
        // As if the lookup's answer had been swapped after it was checked.
        let checks = 0;
        const { ask } = await reachable({ isPublic: () => checks++ === 0 });
        assert.equal((await ask(at('/part.step'))).status, 403);
    });
    test('a redirect to a private address', async () => {
        const { ask } = await reachable();
        for (const to of ['http://169.254.169.254/', `http://private.example:${site.port}/`, `http://[::1]:${site.port}/`]) {
            assert.equal((await ask(at(`/to/${encodeURIComponent(to)}`))).status, 403, to);
        }
    });
    test('a redirect to another kind of link or port', async () => {
        const { ask } = await reachable();
        for (const to of ['file:///etc/passwd', 'http://files.example:22/', 'http://a:b@files.example/']) assert.equal((await ask(at(`/to/${encodeURIComponent(to)}`))).status, 400, to);
    });
    test('a redirect to a public file is followed', async () => {
        const { ask } = await reachable();
        const response = await ask(at(`/to/${encodeURIComponent('/part.step')}`));
        assert.equal(await response.text(), 'ISO-10303-21;');
    });
    test('a redirect that never ends', async () => {
        const { ask } = await reachable();
        assert.deepEqual(await refusal(await ask(at('/loop'))), { status: 502, error: 'That link redirects too many times.' });
    });
});

describe('who may ask, and how much', () => {
    test("another site's page", async () => {
        const { ask, port } = await reachable();
        for (const headers of [{ 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }, { 'Sec-Fetch-Site': 'none' }, {}, { Origin: 'https://elsewhere.example' }, { Referer: 'https://elsewhere.example/a' }]) {
            const response = await ask(at('/part.step'), { headers });
            assert.equal(response.status, 403, JSON.stringify(headers));
            assert.equal(response.headers.get('access-control-allow-origin'), null);
        }
        assert.equal((await ask(at('/part.step'), { headers: { Referer: `http://127.0.0.1:${port}/` } })).status, 200);
    });
    test('anything but GET', async () => {
        const { ask } = await reachable();
        for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) assert.equal((await ask(at('/part.step'), { method, headers: SAME })).status, 405, method);
    });
    test('a file that says it is too big', async () => {
        const { ask } = await reachable({ maxBytes: 4000 });
        assert.equal((await ask(at('/big'))).status, 413);
    });
    test('a file that turns out too big is cut off', async () => {
        const { ask } = await reachable({ maxBytes: 20_000 });
        await assert.rejects((await ask(at('/endless'))).arrayBuffer());
    });
    test('a site that never answers', async () => {
        const { ask } = await reachable({ idleMs: 80 });
        assert.equal((await ask(at('/silent'))).status, 504);
    });
    test('a download that goes on too long is cut off', async () => {
        const { ask } = await reachable({ totalMs: 200 });
        await assert.rejects((await ask(at('/drip'))).arrayBuffer());
    });
    test('too many in a minute', async () => {
        const { ask } = await reachable({ perMinute: 3 });
        for (let k = 0; k < 3; k++) assert.equal((await ask(at('/part.step'))).status, 200);
        assert.equal((await ask(at('/part.step'))).status, 429);
    });
    test('too many at once, until one ends', async () => {
        const { ask } = await reachable({ perVisitor: 2 });
        const stop = new AbortController();
        const slow = [ask(at('/drip'), { headers: SAME, signal: stop.signal }), ask(at('/drip'), { headers: SAME, signal: stop.signal })];
        await Promise.all(slow);
        assert.equal((await ask(at('/part.step'))).status, 429);
        stop.abort();
        await new Promise((resolve) => { setTimeout(resolve, 100); });
        assert.equal((await ask(at('/part.step'))).status, 200);
    });
});

describe('what comes back', () => {
    test('the file, never able to open as a page here', async () => {
        const { ask } = await reachable();
        for (const path of ['/part.step', '/svg']) {
            const { headers, status } = await ask(at(path));
            assert.equal(status, 200);
            assert.equal(headers.get('content-type'), 'application/octet-stream');
            assert.equal(headers.get('x-content-type-options'), 'nosniff');
            assert.match(headers.get('content-security-policy'), /^sandbox/);
            assert.equal(headers.get('content-disposition'), 'attachment');
            assert.equal(headers.get('cross-origin-resource-policy'), 'same-origin');
            assert.equal(headers.get('set-cookie'), null);
            assert.equal(headers.get('access-control-allow-origin'), null);
        }
    });
    test("the file's name, from its header or its link", async () => {
        const { ask } = await reachable();
        assert.equal(decodeURIComponent((await ask(at('/named'))).headers.get('x-file-name')), 'bräcket.stl');
        assert.equal((await ask(at('/part.step'))).headers.get('x-file-name'), 'part.step');
    });
    test('nothing of the visitor goes to the site', async () => {
        const { ask } = await reachable();
        await ask(at('/part.step'), { headers: { ...SAME, Cookie: 'session=1', Authorization: 'Bearer x', 'X-Forwarded-For': '9.9.9.9', 'Accept-Language': 'cy' } });
        assert.deepEqual(Object.keys(seen.at(-1).headers).sort(), ['accept', 'accept-encoding', 'connection', 'host', 'user-agent']);
    });
    test('a web page, a missing file and a private one say so', async () => {
        const { ask } = await reachable();
        assert.equal((await ask(at('/page'))).status, 415);
        assert.equal((await ask(at('/gone'))).status, 404);
        assert.equal((await ask(at('/secret'))).status, 502);
    });
});
