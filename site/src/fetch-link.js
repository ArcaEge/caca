import { download } from '@arcaege/unc/kit';
import { kindOf } from '@arcaege/caca';
import { addressName, directLink, dispositionName } from './links.js';
import { LinkError, reach } from './reach.js';
import { isPointer } from './repos.js';

// Downloads the file a link is for.

const PAGE = "That link opens a web page, not a file. Paste the file's own download link.";
// A link that names a file and still opens a page is mostly one that only
// works for someone signed in: nothing here can sign in for them.
const SIGN_IN = 'That file probably needs a sign-in. Open the link to download it, then drop it here.';
const isPage = (response) => /^\s*(text\/html|application\/xhtml\+xml)\b/i.test(response.headers.get('Content-Type') || '');
const UNKNOWN_LIMIT = 16 * 1024 * 1024;
const previewable = (name) => Boolean(name) && (Boolean(kindOf(name)) || /\.zip$/i.test(name));

// { name, bytes } for a pasted link.
export async function fetchLink(text, { signal, onProgress } = {}) {
    const direct = directLink(text);
    if (direct.refuse) throw new LinkError(direct.refuse);

    async function get(url) {
        const page = new LinkError(previewable(direct.name) || previewable(addressName(url)) ? SIGN_IN : PAGE, { link: text });
        const answer = await reach(url, { signal });
        if (!answer) throw new LinkError("This site doesn't let other pages download its files. Download it, then drop it here.", { link: text });
        const { response, proxied } = answer;
        if (proxied && !response.ok) {
            if (response.status === 415) throw page;
            throw new LinkError((await response.json().catch(() => ({}))).error || "The server couldn't fetch that link.", { link: url });
        }
        if (!response.ok) {
            throw new LinkError(response.status === 404 ? "There's no file at that link." : `The site wouldn't give that file (${response.status}).`, { link: text });
        }
        if (isPage(response)) { await response.body?.cancel(); throw page; }
        const sent = response.headers.get('X-File-Name');
        const names = [direct.name, sent && decodeURIComponent(sent), dispositionName(response.headers.get('Content-Disposition')), addressName(proxied ? url : response.url), addressName(url)].filter(Boolean);
        // One of no known kind may still be text, if it is no bigger than text gets.
        const name = names.find(previewable) || (Number(response.headers.get('Content-Length')) <= UNKNOWN_LIMIT ? names[0] : null);
        if (!name) {
            await response.body?.cancel();
            throw new LinkError("Can't tell what kind of file that is. Download it, then drop it here.", { link: text });
        }
        return { name, buffer: await download(url, onProgress, { signal, fetch: async () => response }) };
    }

    let { name, buffer } = await get(direct.url);
    // A big file in a repo can be only a note saying where it is kept.
    if (direct.lfs && isPointer(new Uint8Array(buffer))) ({ name, buffer } = await get(direct.lfs));
    return { name, bytes: new Uint8Array(buffer) };
}
