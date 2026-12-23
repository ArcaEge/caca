// Links to Onshape designs in Markdown. The files can be anyone's, so only a
// document's own https address on onshape.com counts, put together again here
// from what the browser makes of it.

const ADDRESS = /https?:\/\/[^\s)\]>"'<`|\\]+/gi;
const DOCUMENT = /^\/(documents|publications)\/([0-9a-f]{24})(?=\/|$)/i;
const ELEMENT = /\/e\/([0-9a-f]{24})(?=\/|$)/i;
// The words of a link are looked for this far from its address.
const NEAR = 300;

function onOnshape(text) {
    let url;
    try { url = new URL(text.replace(/&amp;/g, '&').replace(/[.,;:!?*_~]+$/, '')); } catch { return null; }
    const { hostname } = url;
    if (hostname !== 'onshape.com' && !hostname.endsWith('.onshape.com')) return null;
    if (url.username || url.password || url.port) return null;
    const document = url.pathname.match(DOCUMENT);
    if (!document) return null;
    url.protocol = 'https:';
    return { url: url.href, key: `${document[2]}/${url.pathname.match(ELEMENT)?.[1] ?? ''}`.toLowerCase() };
}

// What a link says, without the marks around it; a picture's description where
// it is one. Nothing if that is only an address again.
function plain(words) {
    const text = words.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]*>/g, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
    return /^(https?:|www\.)/i.test(text) ? '' : text;
}

// The words of the link whose address is from `start` to `end`: [words](address),
// [words]: address, or <a href="address">words</a>.
function wordsOf(text, start, end) {
    const before = text.slice(Math.max(0, start - NEAR), start);
    const opening = before.match(/\]\(\s*<?$/);
    if (opening) {
        let depth = 0;
        for (let k = opening.index; k >= 0; k--) {
            if (before[k] === ']') depth++;
            else if (before[k] === '[' && --depth === 0) return plain(before.slice(k + 1, opening.index));
        }
        return '';
    }
    const named = before.match(/(?:^|\n) {0,3}\[([^\]\n]+)\]:\s*<?$/);
    if (named) return /^\W*\d+$/.test(named[1]) ? '' : plain(named[1]);
    if (/<a\s[^>]*href\s*=\s*["']?$/i.test(before)) return plain(text.slice(end, end + NEAR).match(/^[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? '');
    return '';
}

/**
 * The Onshape designs some Markdown links to, each once, as { url, key, label }.
 * The label is '' for an address with no words of its own.
 */
export function onshapeLinks(text) {
    const links = new Map();
    for (const found of text.matchAll(ADDRESS)) {
        const link = onOnshape(found[0]);
        if (!link || links.get(link.key)?.label) continue;
        const label = wordsOf(text, found.index, found.index + found[0].length);
        if (label || !links.has(link.key)) links.set(link.key, { ...link, label });
    }
    return [...links.values()];
}
