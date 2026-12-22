import { kindOf } from '@arcaege/caca';

// A pasted address as the git repo it is for, however it is written: a page of
// the repo's, with or without .git, or the way git itself is given one.
//
// Gives null for anything else, a file's own page included (links.js has
// those), or:
//
//   kind     what runs the site: 'github', 'gitlab', 'gitea' (Forgejo and
//            Codeberg too), 'bitbucket', or null where only asking can tell
//   site     https://gitlab.com
//   project  group/project
//   at       what follows in the address: [], or a branch, tag or commit and
//            maybe a folder, as one list, since both can hold a /
//   sure     false for an address that only might be a repo's

const SITES = { 'github.com': 'github', 'gitlab.com': 'gitlab', 'bitbucket.org': 'bitbucket', 'codeberg.org': 'gitea', 'gitea.com': 'gitea' };

const isFile = (name = '') => Boolean(kindOf(name)) || /\.zip$/i.test(name);
const plain = (part) => { try { return decodeURIComponent(part); } catch { return part; } };

// git@github.com:owner/repo.git and ssh://git@github.com/owner/repo.git, as the
// address a browser would use. Their port is ssh's, so it goes.
function asWeb(text) {
    const address = text.trim().replace(/^git\+/i, '');
    const short = address.match(/^(?:[\w.-]+@)?([\w-]+(?:\.[\w-]+)+):(?!\d*\/)(\S+)$/);
    if (short) return { address: `https://${short[1]}/${short[2]}`, git: true };
    const long = address.match(/^(?:ssh|git):\/\/(?:[^@/]*@)?([^:/]+)(?::\d*)?\/(\S+)$/i);
    if (long) return { address: `https://${long[1]}/${long[2]}`, git: true };
    return { address: /^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`, git: false };
}

// What follows owner/repo in each site's addresses, as `at`, or null for a page
// that isn't of the repo's files.
const AFTER = {
    github([what, ...rest]) {
        if (!what) return [];
        if (what === 'tree' || what === 'commits') return rest;
        if (what === 'commit') return rest.slice(0, 1);
        return what === 'releases' && rest[0] === 'tag' ? rest.slice(1) : null;
    },
    gitlab([dash, what, ...rest]) {
        if (!dash) return [];
        if (what === 'tree' || what === 'commits' || what === 'tags') return rest;
        return what === 'commit' ? rest.slice(0, 1) : null;
    },
    // These two have one address for files and folders.
    gitea([what, ...rest]) {
        if (!what) return [];
        if (what === 'src' && /^(branch|tag|commit)$/.test(rest[0])) return isFile(rest.at(-1)) ? null : rest.slice(1);
        if (what === 'commit') return rest.slice(0, 1);
        return what === 'releases' && rest[0] === 'tag' ? rest.slice(1) : null;
    },
    bitbucket([what, ...rest]) {
        if (!what) return [];
        if (what === 'src') return isFile(rest.at(-1)) ? null : rest;
        if (what === 'branch') return rest;
        return what === 'commits' ? rest.slice(0, 1) : null;
    },
};

export function repoLink(text) {
    const { address, git } = asWeb(text);
    let link;
    try { link = new URL(address); } catch { return null; }
    if (!/^https?:$/.test(link.protocol) || !link.hostname.includes('.')) return null;
    const host = link.hostname.replace(/^www\./, '');
    const parts = link.pathname.split('/').filter(Boolean).map(plain);
    let kind = SITES[host] || null;

    // Where the repo's own address ends: at .git, or at GitLab's /-/, or after
    // two parts. (GitLab has groups within groups.)
    const dotGit = parts.findIndex((part) => /.\.git$/i.test(part));
    const dash = parts.indexOf('-');
    if (!kind && dash > 1) kind = 'gitlab';
    if (!kind && parts[2] === 'src' && /^(branch|tag|commit)$/.test(parts[3])) kind = 'gitea';
    const ends = dotGit >= 0 ? dotGit + 1 : dash > 1 && kind === 'gitlab' ? dash : kind === 'gitlab' || !kind ? parts.length : 2;
    const project = parts.slice(0, ends);
    if (project.length < 2) return null;
    if (dotGit >= 0) project[dotGit] = project[dotGit].slice(0, -4);
    const rest = parts.slice(ends);
    const at = kind ? AFTER[kind](rest) : [];
    if (!at) return null;
    const sure = Boolean(kind) || git || dotGit >= 0;
    // Any site has addresses of two parts, and most aren't repos.
    if (!sure && (link.search || isFile(project.at(-1)))) return null;
    return { kind, site: SITES[host] ? `https://${host}` : link.origin, project: project.join('/'), at, sure };
}

// What Git LFS leaves in a repo in place of a big file.
export const isPointer = (bytes) => bytes.length < 1024 && new TextDecoder().decode(bytes.subarray(0, 23)) === 'version https://git-lfs';
