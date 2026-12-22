import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { fetchRepo } from '../site/src/fetch-repo.js';
import { isPointer, repoLink } from '../site/src/repos.js';
import { zipOf } from './files.js';

const text = (words) => new TextEncoder().encode(words);

describe('addresses of repos', () => {
    const is = (link, kind, site, project, at = []) => test(link, () => assert.deepEqual(repoLink(link), { kind, site, project, at, sure: true }));
    const github = (link, ...at) => is(link, 'github', 'https://github.com', 'o/r', at);
    for (const link of [
        'https://github.com/o/r', 'https://github.com/o/r/', 'https://github.com/o/r.git', 'https://github.com/o/r.git/', 'github.com/o/r', ' github.com/o/r.git ',
        'http://www.github.com/o/r', 'https://github.com/o/r?tab=readme-ov-file#parts', 'https://someone:secret@github.com/o/r.git',
        'git@github.com:o/r.git', 'git@github.com:o/r', 'github.com:o/r.git', 'ssh://git@github.com/o/r.git', 'ssh://git@github.com:22/o/r.git', 'git://github.com/o/r.git',
        'git+https://github.com/o/r.git', 'git+ssh://git@github.com/o/r.git',
    ]) github(link);
    github('https://github.com/o/r/tree/main', 'main');
    github('https://github.com/o/r/tree/new/arm/printed%20parts', 'new', 'arm', 'printed parts');
    github('https://github.com/o/r/commit/0123abc', '0123abc');
    github('https://github.com/o/r/releases/tag/v1.0', 'v1.0');
    is('https://github.com/o/r.js', 'github', 'https://github.com', 'o/r.js');
    is('https://github.com/o/.github', 'github', 'https://github.com', 'o/.github');
    // GitLab has groups within groups, and only /-/ ends them.
    is('https://gitlab.com/g/s/t/p', 'gitlab', 'https://gitlab.com', 'g/s/t/p');
    is('https://gitlab.com/g/s/p.git', 'gitlab', 'https://gitlab.com', 'g/s/p');
    is('git@gitlab.com:g/s/p.git', 'gitlab', 'https://gitlab.com', 'g/s/p');
    is('https://gitlab.com/g/p/-/tree/main/parts?ref_type=heads', 'gitlab', 'https://gitlab.com', 'g/p', ['main', 'parts']);
    is('https://git.example.org/g/s/p/-/tree/main', 'gitlab', 'https://git.example.org', 'g/s/p', ['main']);
    is('https://codeberg.org/o/r.git', 'gitea', 'https://codeberg.org', 'o/r');
    is('https://codeberg.org/o/r/src/branch/main/parts', 'gitea', 'https://codeberg.org', 'o/r', ['main', 'parts']);
    is('http://git.example.org:3000/o/r/src/tag/v1', 'gitea', 'http://git.example.org:3000', 'o/r', ['v1']);
    is('https://bitbucket.org/o/r/src/master/', 'bitbucket', 'https://bitbucket.org', 'o/r', ['master']);
    // What runs these, only asking can tell.
    is('https://git.example.org/o/r.git', null, 'https://git.example.org', 'o/r');
    is('git@git.example.org:o/r.git', null, 'https://git.example.org', 'o/r');
    is('ssh://git@git.example.org:2222/o/r.git', null, 'https://git.example.org', 'o/r');

    test('what only might be one', () => {
        assert.equal(repoLink('https://git.example.org/o/r').sure, false);
        assert.equal(repoLink('https://git.example.org/g/s/p').project, 'g/s/p');
    });
    for (const link of [
        // These are files, or pages of something else.
        'https://github.com/o/r/blob/main/a.stl', 'https://github.com/o/r/raw/main/a.stl', 'https://github.com/o/r/releases/download/v1/a.zip', 'https://github.com/o/r/archive/refs/heads/main.zip',
        'https://github.com/o/r/issues/3', 'https://github.com/o', 'https://gitlab.com/g/p/-/blob/main/a.stl', 'https://gitlab.com/g/p/-/issues',
        'https://codeberg.org/o/r/src/branch/main/a.stl', 'https://bitbucket.org/o/r/src/master/a.step', 'https://raw.githubusercontent.com/o/r/main/a.stl',
        'https://example.com/files/a.stl', 'https://example.com/a.zip', 'https://example.com/get/file?id=3', 'https://example.com/', 'C:\\parts\\a.stl', 'nonsense', '', 'javascript:alert(1)//a/b',
        'http://localhost/o/r.git', 'file:///home/o/r.git',
    ]) test(`not a repo: ${link}`, () => assert.equal(repoLink(link), null));
});

// Sites that answer with what they are given: a body for each address, as bytes
// or something to say as JSON, or [status, body, headers].
function sites(answers, { closed = [] } = {}) {
    const asked = [];
    const get = async (url, { direct }) => {
        const shut = closed.some((site) => url.startsWith(site));
        asked.push(`${shut && !direct ? 'proxy ' : ''}${url}`);
        const [status, body = {}, headers = {}] = typeof answers[url]?.[0] === 'number' && !(answers[url] instanceof Uint8Array) ? answers[url] : url in answers ? [200, answers[url]] : [404];
        return { response: new Response(body instanceof Uint8Array ? body : JSON.stringify(body), { status, headers }), proxied: shut };
    };
    return { asked, get };
}
const blob = (path, size) => ({ path, type: 'blob', mode: '100644', size });
const read = async (file, options) => new TextDecoder().decode(await file.bytes(options));
const note = (oid) => text(`version https://git-lfs.github.com/spec/v1\noid sha256:${oid.padEnd(64, '0')}\nsize 12345\n`);

describe('listing repos', () => {
    const TREE = 'https://api.github.com/repos/o/r/git/trees';
    const RAW = 'https://raw.githubusercontent.com/o/r';

    test('GitHub: every file in one answer, each fetched when it is opened', async () => {
        const { asked, get } = sites({
            [`${TREE}/HEAD?recursive=1`]: { url: `${TREE}/abc`, truncated: false, tree: [
                { path: 'cad', type: 'tree', mode: '040000' }, blob('cad/a #1.step', 5000), blob('big.stl', 131), blob('note.txt', 131),
                { path: 'other', type: 'commit', mode: '160000' }, { path: 'latest.step', type: 'blob', mode: '120000', size: 10 },
            ] },
            [`${RAW}/HEAD/cad/a%20%231.step`]: text('ISO'),
            [`${RAW}/HEAD/big.stl`]: note('b'),
            'https://media.githubusercontent.com/media/o/r/HEAD/big.stl': text('solid'),
        });
        const repo = await fetchRepo(repoLink('https://github.com/o/r.git'), { get });
        assert.equal(repo.title, 'o/r');
        assert.equal(repo.note, '1 submodule left out');
        // A design as small as an LFS note is one, so its size isn't known.
        assert.deepEqual(repo.files.map(({ path, size }) => [path, size]), [['cad/a #1.step', 5000], ['big.stl', null], ['note.txt', 131]]);
        assert.equal(asked.length, 1);
        const seen = [];
        assert.equal(await read(repo.files[0], { onProgress: (event) => seen.push(event.stage) }), 'ISO');
        assert.ok(seen.includes('downloading'));
        assert.equal(await read(repo.files[1]), 'solid');
        await assert.rejects(repo.files[2].bytes(), /wouldn't give it \(404\)/);
    });

    test('a branch with a / in it, and a folder', async () => {
        const { get } = sites({
            [`${TREE}/new%2Farm%3Aprinted%20parts?recursive=1`]: { tree: [blob('a.stl', 5000)] },
            [`${RAW}/new/arm/printed%20parts/a.stl`]: text('solid'),
        });
        const repo = await fetchRepo(repoLink('https://github.com/o/r/tree/new/arm/printed%20parts'), { get });
        assert.equal(repo.title, 'o/r/printed parts');
        assert.deepEqual(repo.files.map(({ path }) => path), ['a.stl']);
        assert.equal(await read(repo.files[0]), 'solid');
    });

    test('a repo that has moved, and one too big to list', async () => {
        const { get } = sites({
            [`${TREE}/HEAD?recursive=1`]: { url: 'https://api.github.com/repos/new/name/git/trees/abc', truncated: true, tree: [blob('a.stl', 5000)] },
            'https://raw.githubusercontent.com/new/name/HEAD/a.stl': text('solid'),
        });
        const repo = await fetchRepo(repoLink('github.com/o/r'), { get });
        assert.match(repo.note, /^too many files to list them all/);
        assert.equal(await read(repo.files[0]), 'solid');
    });

    test("GitHub's limit is reached: its zip instead, and if not that, when to come back", async () => {
        const limited = [403, {}, { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(Date.now() / 1000 + 25 * 60 - 5) }];
        const zip = zipOf({ 'r-HEAD/': new Uint8Array(), 'r-HEAD/cad/a.stl': text('solid'), 'r-HEAD/big.stl': note('b') });
        const { get } = sites({
            [`${TREE}/HEAD?recursive=1`]: limited,
            'https://codeload.github.com/o/r/zip/HEAD': zip,
            'https://media.githubusercontent.com/media/o/r/HEAD/big.stl': text('big solid'),
        }, { closed: ['https://codeload.github.com'] });
        const repo = await fetchRepo(repoLink('github.com/o/r'), { get });
        assert.deepEqual(repo.files.map(({ path }) => path), ['cad/a.stl', 'big.stl']);
        assert.equal(await read(repo.files[0]), 'solid');
        assert.equal(await read(repo.files[1]), 'big solid');
        await assert.rejects(fetchRepo(repoLink('github.com/o/r'), { get: async (url, options) => (url.includes('codeload') ? null : sites({ [`${TREE}/HEAD?recursive=1`]: limited }).get(url, options)) }), (error) => {
            assert.match(error.message, /Try again in 25 minutes, or download it as a zip/);
            assert.equal(error.link, 'https://github.com/o/r');
            return true;
        });
    });

    test('a repo that is missing, private or empty', async () => {
        await assert.rejects(fetchRepo(repoLink('github.com/o/r'), sites({})), /There's no repo there.*If it's private, download it as a zip/);
        await assert.rejects(fetchRepo(repoLink('github.com/o/r'), sites({ [`${TREE}/HEAD?recursive=1`]: [409] })), /That repo is empty/);
        await assert.rejects(fetchRepo(repoLink('https://codeberg.org/o/r'), sites({ 'https://codeberg.org/api/v1/repos/o/r': { empty: true } })), /That repo is empty/);
        await assert.rejects(fetchRepo(repoLink('https://git.example.org/o/r.git'), { get: async () => null }), /Couldn't read that repo/);
    });

    test('GitLab: groups in groups, a hundred files at a time, with no sizes', async () => {
        const api = 'https://gitlab.com/api/v4/projects/g%2Fs%2Fp/repository';
        const page = (from, count) => Array.from({ length: count }, (_, k) => ({ path: `parts/${from + k}.stl`, type: 'blob', mode: '100644' }));
        const list = (number) => `${api}/tree?recursive=true&per_page=100&ref=HEAD&page=${number}`;
        const pages = { [list(2)]: page(100, 100), [list(3)]: [...page(200, 50), { path: 'other', type: 'commit', mode: '160000' }] };
        for (const headers of [{ 'X-Total-Pages': '3' }, {}]) {
            const { get } = sites({
                ...pages, [list(1)]: [200, page(0, 100), headers], ...(headers['X-Total-Pages'] ? {} : Object.fromEntries([4, 5, 6, 7, 8].map((number) => [list(number), []]))),
                [`${api}/files/parts%2F120.stl/raw?ref=HEAD`]: note('a'),
                [`${api}/files/parts%2F120.stl/raw?ref=HEAD&lfs=true`]: text('solid'),
                [`${api}/files/parts%2F121.stl/raw?ref=HEAD`]: note('b'),
            });
            const repo = await fetchRepo(repoLink('https://gitlab.com/g/s/p'), { get });
            assert.deepEqual(repo.files.map(({ path }) => path), Array.from({ length: 250 }, (_, k) => `parts/${k}.stl`));
            assert.equal(repo.files[0].size, null);
            assert.equal(repo.note, '1 submodule left out');
            assert.equal(await read(repo.files[120]), 'solid');
            await assert.rejects(repo.files[121].bytes(), /kept in Git LFS/);
        }
    });

    test('Gitea and Forgejo: found out by asking, through the proxy, which can want a wait', async () => {
        const api = 'https://git.example.org/api/v1/repos/o/r';
        const list = (number) => `${api}/git/trees/trunk?recursive=true&per_page=1000&page=${number}`;
        const { asked, get } = sites({
            [api]: { default_branch: 'trunk', empty: false }, [list(1)]: { truncated: true, tree: [blob('a.stl', 5000)] }, [list(2)]: { truncated: true, tree: [blob('b.stl', 6000)] }, [list(3)]: { truncated: false, tree: null },
            [`${api}/raw/a.stl?ref=trunk`]: note('a'), [`${api}/media/a.stl?ref=trunk`]: text('solid'),
        }, { closed: ['https://git.example.org'] });
        let busy = true;
        const repo = await fetchRepo(repoLink('git@git.example.org:o/r.git'), { get: async (url, options) => {
            if (url.includes('/raw/') && busy) { busy = false; return { response: new Response('{}', { status: 429 }), proxied: true }; }
            return get(url, options);
        } });
        assert.deepEqual(repo.files.map(({ path, size }) => [path, size]), [['a.stl', 5000], ['b.stl', 6000]]);
        assert.equal(await read(repo.files[0]), 'solid');
        // Once it is known to keep pages out, it isn't asked directly again.
        assert.equal(asked.at(-1), `proxy ${api}/media/a.stl?ref=trunk`);
    });

    test("one address for files and folders, as Gitea's and Bitbucket's are", async () => {
        const tree = { tree: [blob('parts/LICENSE', 20), blob('parts/a.stl', 5000), blob('readme.md', 9)] };
        const { get } = sites({ 'https://codeberg.org/api/v1/repos/o/r/git/trees/main?recursive=true&per_page=1000&page=1': tree, 'https://codeberg.org/api/v1/repos/o/r/raw/parts/LICENSE?ref=main': text('Yes.') });
        const folder = await fetchRepo(repoLink('https://codeberg.org/o/r/src/branch/main/parts'), { get });
        assert.deepEqual(folder.files.map(({ path }) => path), ['LICENSE', 'a.stl']);
        assert.equal(await read(folder.files[0]), 'Yes.');
        const file = await fetchRepo(repoLink('https://codeberg.org/o/r/src/branch/main/parts/LICENSE'), { get });
        assert.deepEqual(file.files.map(({ path }) => path), ['LICENSE']);
        await assert.rejects(fetchRepo(repoLink('https://codeberg.org/o/r/src/branch/main/none'), { get }), /not that branch or folder/);
    });

    test('Bitbucket: page after page, and a branch with a / as its commit', async () => {
        const api = 'https://api.bitbucket.org/2.0/repositories/o/r';
        const fields = '?pagelen=100&max_depth=50&fields=next,values.path,values.size,values.type,values.attributes,values.commit.hash';
        const file = (path, attributes = []) => ({ path, size: 5000, type: 'commit_file', attributes, commit: { hash: 'abc' } });
        const { get } = sites({
            [`${api}/refs/branches/new/arm?fields=target.hash`]: { target: { hash: 'abc' } },
            [`${api}/src/abc/${fields}`]: { next: `${api}/src/abc/?page=xyz`, values: [{ path: 'cad', type: 'commit_directory', attributes: [] }, file('cad/a.stl'), file('sub', ['subrepository'])] },
            [`${api}/src/abc/?page=xyz`]: { values: [file('cad/b.stl'), file('last', ['link'])] },
            [`${api}/src/abc/cad/b.stl`]: text('solid'),
        });
        const repo = await fetchRepo(repoLink('https://bitbucket.org/o/r/src/new/arm'), { get });
        assert.deepEqual(repo.files.map(({ path }) => path), ['cad/a.stl', 'cad/b.stl']);
        assert.equal(repo.note, '1 submodule left out');
        assert.equal(await read(repo.files[1]), 'solid');
    });

    test('calling it off', async () => {
        const stop = new AbortController();
        const get = async () => ({ response: new Response('{}', { status: 429 }), proxied: true });
        const opening = fetchRepo(repoLink('https://codeberg.org/o/r'), { get, signal: stop.signal });
        stop.abort();
        await assert.rejects(opening, { name: 'AbortError' });
    });
});

test("Git LFS's notes", () => {
    assert.equal(isPointer(note('a')), true);
    assert.equal(isPointer(text('version 1')), false);
    assert.equal(isPointer(new Uint8Array(5000)), false);
});
