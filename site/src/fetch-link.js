import { download } from '@arcaege/unc/kit';
import { kindOf } from '@arcaege/caca';
import { addressName, directLink, dispositionName } from './links.js';

// Downloads the file a link is for. First straight from its site, then, where
// that site keeps other pages out, through this site's own server if it has
// the proxy (docs/proxy.md).

// An error whose message is the whole thing to say. `link` offers the link
// itself as the way on.
export class LinkError extends Error {
    constructor(message, { link = null } = {}) {
        super(message);
        this.link = link;
    }
}

const PAGE = "That link opens a web page, not a file. Paste the file's own download link.";
// A link that names a file and still opens a page is mostly one that only
// works for someone signed in: nothing here can sign in for them.
const SIGN_IN = 'That file probably needs a sign-in. Open the link to download it, then drop it here.';
const isPage = (response) => /^\s*(text\/html|application\/xhtml\+xml)\b/i.test(response.headers.get('Content-Type') || '');
const UNKNOWN_LIMIT = 16 * 1024 * 1024;
const previewable = (name) => Boolean(name) && (Boolean(kindOf(name)) || /\.zip$/i.test(name));

// The proxy marks its answers, so that a host with no proxy (which answers
// with a page or a 404) isn't taken for one.
async function askProxy(url, page, signal) {
    const response = await fetch(`proxy?url=${encodeURIComponent(url)}`, { signal }).catch((error) => { if (signal?.aborted) throw error; return null; });
    if (!response?.headers.has('X-Caca-Proxy')) return null;
    if (response.status === 415) throw page;
    if (!response.ok) throw new LinkError((await response.json().catch(() => ({}))).error || "The server couldn't fetch that link.", { link: url });
    return response;
}

// { name, bytes } for a pasted link.
export async function fetchLink(text, { signal, onProgress } = {}) {
    const direct = directLink(text);
    if (direct.refuse) throw new LinkError(direct.refuse);

    async function get(url) {
        const page = new LinkError(previewable(direct.name) || previewable(addressName(url)) ? SIGN_IN : PAGE, { link: text });
        // A page can't tell why a site kept it out, or whether the site is
        // there at all: every such failure is the same error.
        let response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch((error) => { if (signal?.aborted) throw error; return null; });
        response ??= await askProxy(url, page, signal);
        if (!response) throw new LinkError("This site doesn't let other pages download its files. Download it, then drop it here.", { link: text });
        if (!response.ok) {
            throw new LinkError(response.status === 404 ? "There's no file at that link." : `The site wouldn't give that file (${response.status}).`, { link: text });
        }
        if (isPage(response)) { await response.body?.cancel(); throw page; }
        const sent = response.headers.get('X-File-Name');
        const names = [direct.name, sent && decodeURIComponent(sent), dispositionName(response.headers.get('Content-Disposition')), addressName(response.url.includes('/proxy?') ? url : response.url), addressName(url)].filter(Boolean);
        // One of no known kind may still be text, if it is no bigger than text gets.
        const name = names.find(previewable) || (Number(response.headers.get('Content-Length')) <= UNKNOWN_LIMIT ? names[0] : null);
        if (!name) {
            await response.body?.cancel();
            throw new LinkError("Can't tell what kind of file that is. Download it, then drop it here.", { link: text });
        }
        return { name, buffer: await download(url, onProgress, { signal, fetch: async () => response }) };
    }

    let { name, buffer } = await get(direct.url);
    // A big file on GitHub can be only a note saying where it is kept.
    const raw = new URL(direct.url);
    if (raw.hostname === 'raw.githubusercontent.com' && buffer.byteLength < 1024 && new TextDecoder().decode(buffer).startsWith('version https://git-lfs')) {
        ({ name, buffer } = await get(`https://media.githubusercontent.com/media${raw.pathname}`));
    }
    return { name, bytes: new Uint8Array(buffer) };
}
