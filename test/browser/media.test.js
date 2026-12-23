import assert from 'node:assert/strict';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { chromium, firefox } from 'playwright';
import { createServer } from '../../server/server.js';
import { zipOf } from '../files.js';

// Sound, video, SVG and Krita files, in more than one browser: which kinds play
// is up to the browser. Chrome and Firefox are tried where they are installed.

const PICTURES = 'test-results';
const MEDIA = new URL('../media/', import.meta.url);
const bytes = (text) => new TextEncoder().encode(text);
const file = (name, content) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) });

// A PNG of one see-through colour.
function png(wide, high, colour) {
    const table = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = (data) => { let c = 0xffffffff; for (const byte of data) c = table[(c ^ byte) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const number = (n) => { const out = Buffer.alloc(4); out.writeUInt32BE(n >>> 0); return out; };
    const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); return Buffer.concat([number(data.length), body, number(crc(body))]); };
    const row = Buffer.from([0, ...Array.from({ length: wide }, () => colour).flat()]);
    return Uint8Array.from(Buffer.concat([
        Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.concat([number(wide), number(high), Buffer.from([8, 6, 0, 0, 0])])),
        chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: high }, () => row)))), chunk('IEND', Buffer.alloc(0)),
    ]));
}

let server;
let home;
const samples = new Map();
before(async () => {
    await mkdir(PICTURES, { recursive: true });
    for (const name of await readdir(MEDIA)) if (!name.endsWith('.sh')) samples.set(name, await readFile(new URL(name, MEDIA)));
    server = await createServer({ proxy: null });
    await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    home = `http://127.0.0.1:${server.address().port}/`;
});
after(() => { server?.closeAllConnections(); server?.close(); });

const FREE = ['tone.mp3', 'tone.wav', 'tone.flac', 'tone.ogg', 'tone.opus', 'film.webm'];
const LICENSED = ['tone.m4a', 'tone.aac', 'film.mp4', 'film.mov'];
for (const [title, kind, options, plays] of [
    ['Chromium', chromium, {}, FREE],
    ['Chrome', chromium, { channel: 'chrome' }, [...FREE, ...LICENSED]],
    ['Firefox', firefox, {}, [...FREE, ...LICENSED]],
]) {
    describe(`in ${title}`, () => {
        let browser;
        before(async () => {
            try {
                browser = await kind.launch(options);
            } catch (error) {
                if (process.env.CI || title === 'Chromium') throw error;
            }
        });
        after(() => browser?.close());
        const visit = async (how = {}) => {
            const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...how });
            const page = await context.newPage();
            page.asked = [];
            page.on('request', (request) => { if (/^https?:/.test(request.url()) && !request.url().startsWith(home)) page.asked.push(request.url()); });
            await page.goto(home);
            return page;
        };
        const summary = (page) => page.locator('#summary').textContent();

        test('sound and video play, or say why not', async (t) => {
            if (!browser) return t.skip('not installed');
            const page = await visit();
            for (const [name, content] of samples) {
                await page.setInputFiles('#files', file(name, content));
                await page.waitForFunction((title) => document.querySelector('#file').textContent === title && (/\d:\d\d/.test(document.querySelector('#summary').textContent) || Boolean(document.querySelector('.cad-file-media p'))), name);
                // Only the sound of a video that isn't known plays, and that is
                // said a moment later.
                await page.waitForTimeout(200);
                const refused = await page.locator('.cad-file-media p').textContent({ timeout: 100 }).catch(() => null);
                const at = refused ? 0 : await page.evaluate(async () => {
                    const media = document.querySelector('.cad-file-media :is(audio, video)');
                    media.muted = true;
                    await media.play();
                    const until = Date.now() + 3000;
                    while (media.currentTime < 0.05 && Date.now() < until) await new Promise((resolve) => { setTimeout(resolve, 50); });
                    return media.currentTime;
                });
                const said = refused ?? await summary(page);
                t.diagnostic(`${title}: ${name}: ${said}`);
                if (refused) assert.match(refused, /^This browser can't play .+ or convert it to MP[34]/);
                else assert.ok(at > 0, `${name} doesn't move`);
                if (plays.includes(name)) {
                    assert.equal(refused, null, `${name} is refused`);
                    if (name.startsWith('film')) assert.match(said, /^96 × 64 · 0:01$/);
                }
            }
            await page.context().close();
        });

        test('a kind no browser plays says what to do', async (t) => {
            if (!browser) return t.skip('not installed');
            const page = await visit();
            await page.setInputFiles('#files', file('trip.avi', [1, 2, 3]));
            await page.getByText("Browsers can't play AVI. Convert it to MP4 to play it here.").waitFor();
            await page.setInputFiles('#files', file('trip.zip', zipOf({ 'trip/trip.avi': Uint8Array.of(1, 2, 3), 'trip/tone.mp3': Uint8Array.from(samples.get('tone.mp3')) })));
            await page.locator('.cad-files').getByText('trip.avi').click();
            await page.locator('.cad-files-preview').getByText("Browsers can't play AVI.").waitFor();
            assert.match(await summary(page), /1 to preview/);
            await page.context().close();
        });

        test('an SVG fills the page, and nothing in it runs or calls out', async (t) => {
            if (!browser) return t.skip('not installed');
            const page = await visit();
            const away = 'http://127.0.0.1:9/seen';
            await page.setInputFiles('#files', file('icon.svg', bytes(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 48 24" onload="top.ran = 1"><style>@import url(${away}.css);</style><script>top.ran = 1</script><script href="${away}.js"/><image href="${away}.png" width="4" height="4"/><foreignObject width="9" height="9"><iframe xmlns="http://www.w3.org/1999/xhtml" src="${away}.html"/></foreignObject><circle cx="12" cy="12" r="9" fill="#fff"/></svg>`)));
            const image = page.locator('.cad-file-image img');
            await image.waitFor();
            await page.waitForFunction(() => document.querySelector('.cad-file-image img').style.getPropertyValue('--ratio') === '2');
            await page.waitForTimeout(500);
            const { width, height } = await image.boundingBox();
            assert.ok(width > 1200 && Math.abs(width / height - 2) < 0.02, `it is ${width} by ${height}`);
            assert.match(await image.getAttribute('src'), /^data:image\/svg/);
            assert.equal(await page.evaluate(() => window.ran), undefined);
            assert.deepEqual(page.asked, []);
            assert.equal(await summary(page), '');
            await page.screenshot({ path: `${PICTURES}/svg-${title}.png` });
            await page.context().close();
        });

        test("a Krita file shows its picture, or says it's only a small one", async (t) => {
            if (!browser) return t.skip('not installed');
            const page = await visit();
            const layers = { mimetype: bytes('application/x-krita'), 'maindoc.xml': bytes('<DOC/>'), 'art/layers/layer2': Uint8Array.of(1, 2, 3) };
            const small = png(64, 32, [200, 50, 31, 120]);
            await page.setInputFiles('#files', file('art.kra', zipOf({ ...layers, 'preview.png': small, 'mergedimage.png': png(400, 200, [31, 92, 138, 160]) })));
            await page.waitForFunction(() => document.querySelector('#summary').textContent === '400 × 200');
            assert.equal(await page.locator('.cad-file-image img').evaluate((image) => image.naturalWidth), 400);
            await page.setInputFiles('#files', file('kept.krz', zipOf({ ...layers, 'preview.png': small })));
            await page.waitForFunction(() => document.querySelector('#summary').textContent === '64 × 32 · only a small preview was saved in this file');
            await page.setInputFiles('#files', file('empty.kra', zipOf(layers)));
            await page.waitForFunction(() => document.querySelector('#summary').textContent === "Couldn't read this file: Krita saved no picture in it.");
            await page.context().close();
        });

        test('they follow the theme', async (t) => {
            if (!browser) return t.skip('not installed');
            const letters = title.toLowerCase();
            for (const colorScheme of ['light', 'dark']) {
                const page = await visit({ colorScheme });
                await page.setInputFiles('#files', file('project.zip', zipOf({
                    'project/song.mp3': Uint8Array.from(samples.get('tone.mp3')), 'project/film.webm': Uint8Array.from(samples.get('film.webm')),
                    'project/art.kra': zipOf({ 'mergedimage.png': png(400, 200, [31, 92, 138, 160]) }),
                    'project/logo.svg': bytes('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24"><circle cx="24" cy="12" r="9" fill="#c8321f"/></svg>'),
                })));
                for (const name of ['song.mp3', 'film.webm', 'art.kra', 'logo.svg']) {
                    await page.locator('.cad-files').getByText(name).click();
                    await page.locator('.cad-files-preview :is(audio, video, img)').waitFor();
                    await page.waitForTimeout(300);
                    await page.screenshot({ path: `${PICTURES}/media-${letters}-${colorScheme}-${name.replace('.', '-')}.png` });
                }
                await page.context().close();
            }
        });
    });
}
