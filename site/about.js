import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

// Puts caca's version and the people who made it into the page as it is built,
// in place of <!-- version --> and <!-- people --> in index.html.

const REPO = 'ArcaEge/caca';
// Accounts that GitHub counts as people but that are programs.
const PROGRAMS = new Set(['ampagent', 'claude', 'copilot', 'codex', 'cursoragent', 'devin-ai-integration', 'google-labs-jules', 'web-flow']);

// The people among GitHub's contributors, the one with the most commits first.
export function people(contributors) {
    return contributors
        .filter(({ type, login }) => type === 'User' && /^[a-z\d-]+$/i.test(login) && !PROGRAMS.has(login.toLowerCase()) && !/-bot$/i.test(login))
        .sort((a, b) => b.contributions - a.contributions)
        .map(({ login }) => login);
}

export function peopleRow(logins) {
    if (!logins.length) return '';
    const links = logins.map((login) => `<li><a href="https://github.com/${login}" target="_blank" rel="noopener noreferrer">${login}</a></li>`);
    return `<div class="block-row block-people"><span id="people">Made with <span class="block-emoji">🚀✨</span> by</span><ul aria-labelledby="people">${links.join('')}</ul></div>`;
}

// Asks GitHub, with GITHUB_TOKEN if there is one: without it, a machine gets 60
// answers an hour. With no answer the page is built without the names.
async function contributors() {
    const ask = (token) => fetch(`https://api.github.com/repos/${REPO}/contributors?per_page=100`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'caca-build', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: AbortSignal.timeout(10_000),
    });
    const token = process.env.GITHUB_TOKEN;
    try {
        let response = await ask(token);
        // The token may be for something else.
        if (token && response.status === 401) response = await ask();
        if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
        return await response.json();
    } catch (error) {
        console.warn(`Couldn't get caca's contributors, so the start page won't name them: ${error.message}`);
        return [];
    }
}

export function about() {
    let row;
    return {
        name: 'about-caca',
        async transformIndexHtml(html) {
            row ??= contributors().then((all) => peopleRow(people(all)));
            const { version } = JSON.parse(await readFile(new URL('../viewer/package.json', import.meta.url), 'utf8'));
            const names = await row;
            // Chat apps keep a link's picture by its address, for days, so the
            // address changes when the picture does.
            const picture = createHash('sha256').update(await readFile(new URL('./public/link-preview.png', import.meta.url))).digest('hex').slice(0, 8);
            return html.replace('/link-preview.png"', () => `/link-preview.png?v=${picture}"`).replace('<!-- version -->', () => `v${version}`).replace('<!-- people -->', () => names);
        },
    };
}
