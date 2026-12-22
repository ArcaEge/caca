// A pasted link as the address its file downloads from. Sites show a file on a
// page of theirs, and often keep the file itself at another address.
//
// Gives { url, name, lfs } (name only where the link says it better than its
// address does, and lfs, where the file is if Git LFS keeps it), or { refuse }
// with what to say. A repo's address is for repos.js.

const last = (path) => decodeURIComponent(path.split('/').filter(Boolean).pop() || '');

export function directLink(text) {
    let link;
    try {
        link = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`);
    } catch {
        return { refuse: "That isn't a link." };
    }
    if (!/^https?:$/.test(link.protocol) || !link.hostname.includes('.')) return { refuse: "That isn't a link to a file on the web." };
    const host = link.hostname.replace(/^www\./, '');
    const parts = link.pathname.split('/').filter(Boolean);

    if (host === 'onshape.com' || host.endsWith('.onshape.com')) {
        return { refuse: "Onshape documents can't be opened here. Export it as STEP and drop that in." };
    }
    // github.com/owner/repo/blob/branch/path
    if (host === 'github.com' && ['blob', 'raw'].includes(parts[2])) {
        const file = [...parts.slice(0, 2), ...parts.slice(3)].join('/');
        return { url: `https://raw.githubusercontent.com/${file}`, lfs: `https://media.githubusercontent.com/media/${file}` };
    }
    // gitlab.com/group/project/-/blob/branch/path, on any site that runs
    // GitLab. Its raw page can't be read by another site's page; its API can.
    const dash = parts.indexOf('-');
    if (dash > 1 && ['blob', 'raw'].includes(parts[dash + 1])) {
        const project = encodeURIComponent(parts.slice(0, dash).map(decodeURIComponent).join('/'));
        const file = parts.slice(dash + 3).map(decodeURIComponent).join('/');
        const url = `${link.origin.replace('://www.', '://')}/api/v4/projects/${project}/repository/files/${encodeURIComponent(file)}/raw?ref=${parts[dash + 2]}`;
        return {
            url,
            lfs: `${url}&lfs=true`,
            name: last(file.split('/').map(encodeURIComponent).join('/')),
        };
    }
    if (host === 'dropbox.com') {
        const name = last(link.pathname);
        link.hostname = 'dl.dropboxusercontent.com';
        link.searchParams.delete('dl');
        return { url: link.href, name };
    }
    // drive.google.com/file/d/id/view
    if (host === 'drive.google.com') {
        const id = parts[0] === 'file' && parts[1] === 'd' ? parts[2] : link.searchParams.get('id');
        if (id) return { url: `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t` };
    }
    // codeberg.org/owner/repo/src/branch/name/path, on any site that runs
    // Forgejo or Gitea.
    if (parts[2] === 'src' && ['branch', 'tag', 'commit'].includes(parts[3]) && parts.length > 5) {
        const at = (what) => `${link.origin}/${[...parts.slice(0, 2), what, ...parts.slice(3)].join('/')}`;
        return { url: at('raw'), lfs: at('media') };
    }
    // bitbucket.org/workspace/repo/src/branch/path
    if (host === 'bitbucket.org' && parts[2] === 'src' && parts.length > 4) {
        return { url: `https://bitbucket.org/${[...parts.slice(0, 2), 'raw', ...parts.slice(3)].join('/')}` };
    }
    return { url: link.href };
}

// The name in a Content-Disposition header, or ''.
export function dispositionName(header = '') {
    const encoded = header?.match(/filename\*\s*=\s*utf-8''([^;]+)/i)?.[1];
    if (encoded) try { return decodeURIComponent(encoded.trim()); } catch { /* the plain one, then */ }
    return header?.match(/filename\s*=\s*"([^"]*)"/i)?.[1] || header?.match(/filename\s*=\s*([^;\s]+)/i)?.[1] || '';
}
export const addressName = (url) => { try { return last(new URL(url).pathname); } catch { return ''; } };
