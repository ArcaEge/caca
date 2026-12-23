import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { onshapeLinks } from '../viewer/src/onshape.js';

const D = 'https://cad.onshape.com/documents/0123456789abcdef01234567';
const W = `${D}/w/aaaaaaaaaaaaaaaaaaaaaaaa/e/bbbbbbbbbbbbbbbbbbbbbbbb`;
const found = (text) => onshapeLinks(text).map(({ url, label }) => [url, label]);

describe('Onshape links in Markdown', () => {
    it('finds them however they are written, with their words', () => {
        assert.deepEqual(found(`The CAD is [here](${W}).`), [[W, 'here']]);
        assert.deepEqual(found(`[**The** \`lamp\`](<${W}>)`), [[W, 'The lamp']]);
        assert.deepEqual(found(`See ${W}.`), [[W, '']]);
        assert.deepEqual(found(`<${W}>`), [[W, '']]);
        assert.deepEqual(found(`**${W}**`), [[W, '']]);
        assert.deepEqual(found(`| Lamp |${W}|`), [[W, '']]);
        assert.deepEqual(found(`[${W}](${W})`), [[W, '']]);
        assert.deepEqual(found(`[![Open in Onshape](https://img.example/b.svg)](${W})`), [[W, 'Open in Onshape']]);
        assert.deepEqual(found(`<a class="x" href="${W}" target="_blank"><b>Lamp</b></a>`), [[W, 'Lamp']]);
        assert.deepEqual(found(`[the CAD][cad]\n\n[lamp design]: ${W}\n`), [[W, 'lamp design']]);
        assert.deepEqual(found(`[1]: ${W}`), [[W, '']]);
        assert.deepEqual(found(`${W}?renderMode=0&amp;uiState=1`), [[`${W}?renderMode=0&uiState=1`, '']]);
    });

    it('lists a design once, by the words it has anywhere', () => {
        assert.deepEqual(found(`${W}\n[lamp](${W}?x=1)\n[other](${W})`), [[`${W}?x=1`, 'lamp']]);
        assert.equal(found(`${W}\n${D}/w/aaaaaaaaaaaaaaaaaaaaaaaa/e/cccccccccccccccccccccccc`).length, 2);
    });

    it('takes a company\'s own Onshape, and makes the address https', () => {
        assert.deepEqual(found(W.replace('https://cad', 'http://acme')), [[W.replace('cad', 'acme'), '']]);
    });

    it('takes nothing that only looks like Onshape', () => {
        for (const text of [
            W.replace('onshape.com', 'onshape.com.evil.example'), W.replace('cad.onshape.com', 'evilonshape.com'), W.replace('cad.onshape.com', 'cad.onshape.com@evil.example'),
            W.replace('cad.', 'user:pass@cad.'), W.replace('onshape.com', 'onshape.com:8443'), W.replace('https:', 'javascript:'), W.replace('onshape', 'onshаpe'),
            `https://evil.example/?to=${encodeURIComponent(W)}`, 'https://www.onshape.com/en/pricing', 'https://cad.onshape.com/documents/abc',
            'https://cad.onshape.com/signin?redirect=documents', `https://evil.example/documents/0123456789abcdef01234567`,
        ]) assert.deepEqual(found(`[x](${text})`), [], text);
    });

    it('is quick with a file made to be slow', () => {
        const start = performance.now();
        onshapeLinks('['.repeat(500_000) + `](${W})`);
        onshapeLinks('https://'.repeat(100_000));
        onshapeLinks(`<a ${'href="'.repeat(1000)}`.repeat(50) + W);
        onshapeLinks(`](${D}`.repeat(10_000));
        assert.ok(performance.now() - start < 2000);
    });
});
