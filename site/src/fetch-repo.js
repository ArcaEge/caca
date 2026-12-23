import { kindOf } from '@arcaege/caca';
import { download, listZip, unzipEntry } from '@arcaege/unc/kit';
import { LinkError, reach } from './reach.js';
import { isPointer } from './repos.js';

// Lists a repo's files by asking the site that has it, without downloading
// them: each is fetched when it is opened. Every site has its own way of
// listing, below. `repo` is what repos.js makes of an address.

// The most files to list from a site that gives them some at a time.
const MOST = 10_000;
// How much of an address to try as the branch's name.
const DEEPEST = 12;

const PRIVATE = "If it's private, download it as a zip, then drop it here.";
const MISSING = `There's no repo there, or not that branch or folder. ${PRIVATE}`;
const UNREADABLE = "Couldn't read that repo. It may be private, or on a kind of site caca doesn't know. Download it as a zip, then drop it here.";

const encoded = (path) => path.split('/').map(encodeURIComponent).join('/');
const pause = (ms, signal) => new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

// Asks a site: straight, or through this site's own server once it turns out
// that pages are kept out. Sites, and that server, only take so many requests
// at a time, so where one has had enough this waits. (GitHub's API can want an
// hour, which is too long.)
function asker(get) {
    const closed = new Set();
    return async (url, signal) => {
        const site = new URL(url).origin;
        for (let wait = 2000; ; wait *= 2) {
            const answer = await get(url, { signal, direct: !closed.has(site) });
            if (!answer) return null;
            if (answer.proxied && answer.response.ok) closed.add(site);
            if (answer.response.status !== 429 || wait > 32_000 || site === 'https://api.github.com') return answer.response;
            await pause(wait, signal);
        }
    };
}

async function json(response) {
    if (!response?.ok) return null;
    return response.json().catch(() => null);
}

// Each lists a repo at `ref`, as { files: [{ path, size }], left (how many
// submodules there are), cut (whether there are more files), address(path),
// lfs(path) }, where a size can be null for not known. `null` is for nothing
// there. A `folder` is only a hint: what is outside it goes later.
const LISTERS = {
    async github({ project, ref, folder, ask }) {
        const response = await ask(`https://api.github.com/repos/${encoded(project)}/git/trees/${encodeURIComponent(folder ? `${ref}:${folder}` : ref)}?recursive=1`);
        if (response?.status === 409) throw new LinkError('That repo is empty.');
        if (response?.status === 429 || (response?.status === 403 && response.headers.get('X-RateLimit-Remaining') === '0')) throw new RateLimit(response);
        const found = await json(response);
        if (!Array.isArray(found?.tree)) return null;
        // A repo that has moved is answered for under its new name.
        const now = found.url?.match(/\/repos\/([^/]+\/[^/]+)\/git\//)?.[1] || encoded(project);
        const base = folder ? `${folder}/` : '';
        return {
            files: found.tree.filter((one) => one.type === 'blob' && one.mode !== '120000').map((one) => ({ path: base + one.path, size: one.size })),
            left: found.tree.filter((one) => one.type === 'commit').length,
            cut: Boolean(found.truncated),
            address: (path) => `https://raw.githubusercontent.com/${now}/${encoded(ref)}/${encoded(path)}`,
            lfs: (path) => `https://media.githubusercontent.com/media/${now}/${encoded(ref)}/${encoded(path)}`,
        };
    },

    // GitLab gives a hundred names at a time, and no sizes.
    async gitlab({ site, project, ref, folder, ask, say }) {
        const api = `${site}/api/v4/projects/${encodeURIComponent(project)}/repository`;
        const page = async (number) => {
            const response = await ask(`${api}/tree?recursive=true&per_page=100&ref=${encodeURIComponent(ref)}${folder ? `&path=${encodeURIComponent(folder)}` : ''}&page=${number}`);
            const found = await json(response);
            return Array.isArray(found) ? { found, pages: Number(response.headers.get('X-Total-Pages')) || 0 } : null;
        };
        const first = await page(1);
        if (!first) return null;
        const all = [first.found];
        const most = MOST / 100;
        // (It doesn't say how many pages there are in a very big repo, nor does
        // the proxy pass that on. The last is the first that isn't full.)
        let last = first.found.length < 100 ? 1 : first.pages || Infinity;
        let next = 2;
        // (Four at once is what the proxy allows.)
        await Promise.all(Array.from({ length: 4 }, async () => {
            while (next <= Math.min(last, most)) {
                const number = next++;
                const { found } = await page(number) || {};
                if (!found) throw new LinkError('The list of files broke off. Try again.');
                if (found.length < 100) last = Math.min(last, number);
                all[number - 1] = found;
                say(all.length * 100);
            }
        }));
        const entries = all.flat();
        return {
            files: entries.filter((one) => one.type === 'blob' && one.mode !== '120000').map((one) => ({ path: one.path, size: null })),
            left: entries.filter((one) => one.type === 'commit').length,
            cut: last > most,
            address: (path) => `${api}/files/${encodeURIComponent(path)}/raw?ref=${encodeURIComponent(ref)}`,
            lfs: (path) => `${api}/files/${encodeURIComponent(path)}/raw?ref=${encodeURIComponent(ref)}&lfs=true`,
        };
    },

    async gitea({ site, project, ref, ask, say }) {
        const api = `${site}/api/v1/repos/${encoded(project)}`;
        // The branch it shows by default, which isn't always the repo's own HEAD.
        let branch = ref;
        if (ref === 'HEAD') {
            const about = await json(await ask(api));
            if (about?.empty) throw new LinkError('That repo is empty.');
            if (!about?.default_branch) return null;
            branch = about.default_branch;
        }
        const at = (what) => (path) => `${api}/${what}/${encoded(path)}?ref=${encodeURIComponent(branch)}`;
        const entries = [];
        let more = true;
        for (let number = 1; more && entries.length < MOST; number++) {
            const found = await json(await ask(`${api}/git/trees/${encodeURIComponent(branch)}?recursive=true&per_page=1000&page=${number}`));
            if (number === 1 && !Array.isArray(found?.tree)) return null;
            if (!found) throw new LinkError('The list of files broke off. Try again.');
            // (It says "truncated" on the last page too, and gives null for the
            // tree on the page after.)
            const some = found.tree || [];
            entries.push(...some);
            more = some.length > 0 && (found.total_count ? entries.length < found.total_count : Boolean(found.truncated));
            say(entries.length);
        }
        return {
            files: entries.filter((one) => one.type === 'blob' && one.mode !== '120000').map((one) => ({ path: one.path, size: one.size })),
            left: entries.filter((one) => one.type === 'commit').length,
            cut: more,
            address: at('raw'),
            lfs: at('media'),
        };
    },

    async bitbucket({ project, ref, ask, say }) {
        const api = `https://api.bitbucket.org/2.0/repositories/${encoded(project)}/src`;
        // It takes a branch with a / in its name only as the commit it is at.
        const at = ref.includes('/') ? (await json(await ask(`${api.slice(0, -4)}/refs/branches/${encoded(ref)}?fields=target.hash`)))?.target?.hash : ref;
        if (!at) return null;
        const entries = [];
        let next = `${api}/${encodeURIComponent(at)}/?pagelen=100&max_depth=50&fields=next,values.path,values.size,values.type,values.attributes,values.commit.hash`;
        while (next && entries.length < MOST) {
            const found = await json(await ask(next));
            if (!Array.isArray(found?.values)) {
                if (!entries.length) return null;
                throw new LinkError('The list of files broke off. Try again.');
            }
            entries.push(...found.values);
            next = found.next;
            say(entries.length);
        }
        const is = (one, what) => one.attributes?.includes(what);
        const commit = entries[0]?.commit?.hash || encodeURIComponent(at);
        return {
            files: entries.filter((one) => one.type === 'commit_file' && !is(one, 'link') && !is(one, 'subrepository')).map((one) => ({ path: one.path, size: one.size })),
            left: entries.filter((one) => is(one, 'subrepository')).length,
            cut: Boolean(next),
            address: (path) => `${api}/${commit}/${encoded(path)}`,
        };
    },
};

// GitHub answers sixty questions an hour from one network, one for each repo
// opened. Its zips have no such limit, but only a server can fetch them.
class RateLimit extends Error {
    constructor({ headers }) {
        super();
        const until = Number(headers.get('X-RateLimit-Reset')) * 1000 - Date.now();
        this.minutes = until > 0 ? Math.ceil(until / 60_000) : 0;
    }
}
async function fromZip({ project, ref, folder, ask, onProgress, signal }) {
    const url = `https://codeload.github.com/${encoded(project)}/zip/${encoded(ref)}`;
    const response = await ask(url);
    if (!response?.ok) return null;
    const zip = new Uint8Array(await download(url, onProgress, { signal, fetch: async () => response }));
    const files = [];
    // Everything in it is in one folder, named after the repo.
    for (const [path, entry] of listZip(zip)) files.push({ path: path.slice(path.indexOf('/') + 1), size: entry.size, bytes: () => unzipEntry(entry) });
    return {
        files: files.filter(({ path }) => path && (!folder || path.startsWith(`${folder}/`))),
        left: 0,
        cut: false,
        lfs: (path) => `https://media.githubusercontent.com/media/${encoded(project)}/${encoded(ref)}/${encoded(path)}`,
    };
}

// A file kept in LFS is listed at the size of the note left in its place, and
// no design is that small.
const sizeOf = ({ path, size }) => (size > 100 && size < 200 && kindOf(path)?.app ? null : size ?? null);

function readerOf({ address, lfs }, { path, bytes }, ask) {
    const fetched = async (url, { onProgress, signal } = {}) => {
        const response = await ask(url, signal);
        if (!response) throw new Error("it couldn't be downloaded");
        if (response.status === 429) throw new Error('the site has had too many downloads from here. Try again in a few minutes');
        if (!response.ok) throw new Error(`the site wouldn't give it (${response.status})`);
        return new Uint8Array(await download(url, onProgress, { signal, fetch: async () => response }));
    };
    return async (options) => {
        const found = await (bytes ? bytes() : fetched(address(path), options));
        if (!lfs || !isPointer(found)) return found;
        return fetched(lfs(path), options).catch((error) => {
            if (options?.signal?.aborted) throw error;
            throw new Error("it's kept in Git LFS, and the site wouldn't give it");
        });
    };
}

// Notes are read for their links and then shown, which is one download.
function kept(read) {
    let bytes = null;
    return (options) => {
        bytes ??= read(options).catch((error) => { bytes = null; throw error; });
        return bytes;
    };
}

// { title, files, note }: the files as filesPlugin takes them, and what to add
// to the line about them.
export async function fetchRepo(repo, options) {
    try {
        return await list(repo, options);
    } catch (error) {
        if (error instanceof LinkError) error.link = `${repo.site}/${repo.project}`;
        throw error;
    }
}
async function list(repo, { signal, onProgress = () => {}, onCount = () => {}, get = reach } = {}) {
    const asked = asker(get);
    const ask = (url, own = signal) => asked(url, own);
    // Where the branch ends and the folder starts, only the site can say. A
    // branch with a / in its name is the rarer.
    const splits = repo.at.length ? repo.at.slice(0, DEEPEST).map((part, k) => [repo.at.slice(0, k + 1).join('/'), repo.at.slice(k + 1).join('/')]) : [['HEAD', '']];
    // A site of an unknown kind is asked as each kind that people host themselves.
    const kinds = repo.kind ? [repo.kind] : repo.project.split('/').length === 2 ? ['gitea', 'gitlab'] : ['gitlab'];

    let found = null;
    let folder = '';
    for (const [ref, rest] of splits) {
        folder = rest;
        const about = { ...repo, ref, folder, ask, say: onCount, onProgress, signal };
        try {
            const answers = await Promise.all(kinds.map((kind) => LISTERS[kind](about)));
            found = answers.find(Boolean);
        } catch (error) {
            if (!(error instanceof RateLimit)) throw error;
            const zip = await fromZip(about).catch((reason) => { if (signal?.aborted) throw reason; return null; });
            if (!zip) throw new LinkError(`GitHub only lists so many repos an hour for one network, and that's used up. Try again ${error.minutes ? `in ${error.minutes} minute${error.minutes === 1 ? '' : 's'}` : 'later'}, or download it as a zip and drop it here.`);
            found = zip;
        }
        if (found) break;
    }
    if (!found) throw new LinkError(repo.kind ? MISSING : UNREADABLE);

    let files = found.files;
    let base = '';
    if (folder) {
        const one = files.find(({ path }) => path === folder);
        base = one ? folder.slice(0, folder.lastIndexOf('/') + 1) : `${folder}/`;
        files = one ? [one] : files.filter(({ path }) => path.startsWith(base));
    }
    if (!files.length) throw new LinkError(folder ? MISSING : 'That repo has no files.');
    return {
        title: [repo.project, folder].filter(Boolean).join('/'),
        files: files.map((file) => {
            const read = readerOf(found, file, ask);
            return { path: file.path.slice(base.length), size: sizeOf(file), remote: true, bytes: /\.(md|markdown|mdx)$/i.test(file.path) ? kept(read) : read };
        }),
        note: [
            found.cut && "too many files to list them all, so paste a folder's address",
            found.left && `${found.left} submodule${found.left === 1 ? '' : 's'} left out`,
        ].filter(Boolean).join(' · '),
    };
}
