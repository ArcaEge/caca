// Gets an address on another site: from the site itself first, then, where that
// site keeps other pages out, through this site's own server if it has the
// proxy (docs/proxy.md).

// An error whose message is the whole thing to say. `link` offers the link
// itself as the way on.
export class LinkError extends Error {
    constructor(message, { link = null } = {}) {
        super(message);
        this.link = link;
    }
}

const orNull = (signal) => (error) => { if (signal?.aborted) throw error; return null; };

// { response, proxied }, whatever the site answered, or null when neither way
// got an answer. A page can't tell why a site kept it out, or whether the site
// is there at all: every such failure is the same error. The proxy marks its
// answers, so that a host with no proxy (which answers with a page or a 404)
// isn't taken for one.
export async function reach(url, { signal, direct = true } = {}) {
    if (direct) {
        const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(orNull(signal));
        if (response) return { response, proxied: false };
    }
    const response = await fetch(`proxy?url=${encodeURIComponent(url)}`, { signal }).catch(orNull(signal));
    return response?.headers.has('X-Caca-Proxy') ? { response, proxied: true } : null;
}
