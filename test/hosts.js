import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from '../server/server.js';

// Opens real repos on real sites in the built site, and says how each went.
// Sites change and have bad days, so this isn't one of the tests: run it from
// the Actions tab (Hosts), with addresses of your own if you like, or with
// `node test/hosts.js [address...]`. Pictures go in test-results/hosts/.

const REPOS = [
    'https://github.com/ArcaEge/caca',
    'https://github.com/ArcaEge/caca.git',
    'https://github.com/ArcaEge/caca/tree/main/test/pictures',
    'https://github.com/FreeCAD/FreeCAD-library',
    // Its designs are in Git LFS.
    'https://github.com/system76/virgo',
    'https://gitlab.com/M4x__/rainbow-butterfly-snap-fit-case.git',
    'https://gitlab.com/open-la-deps/forks/equipment/PocketPCR',
    'https://bitbucket.org/terawattindustries/mendelmax-15-lm8uu/src/master/',
    'https://codeberg.org/buildacubesat-project/bac-structure.git',
    'https://codeberg.org/LibrEars/modular-linear-experiment-stage',
    // Sites that people run themselves: Gitea, Forgejo and GitLab.
    'https://gitea.com/gitea/tea',
    'https://code.forgejo.org/forgejo/runner.git',
    'https://code.forgejo.org/forgejo/runner/src/branch/main/internal',
    'https://gitlab.gnome.org/GNOME/gnome-calculator',
    'https://framagit.org/framasoft/framadate/framadate',
];

const OUT = 'test-results/hosts';
await mkdir(OUT, { recursive: true });
const server = await createServer({});
await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
const home = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open(address, colorScheme, name) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme });
    const page = await context.newPage();
    const asked = [];
    page.on('request', (request) => asked.push(request.url()));
    const refused = [];
    page.on('response', (response) => { if (response.status() >= 400) refused.push(`${response.status()} ${decodeURIComponent(response.url())}`); });
    const started = Date.now();
    await page.goto(`${home}#url=${encodeURIComponent(address)}`);
    await page.locator('.cad-files, .cad-file, .is-error').first().waitFor({ timeout: 90_000 });
    const listed = ((Date.now() - started) / 1000).toFixed(1);
    const failed = await page.locator('.is-error #status-text').textContent({ timeout: 100 }).catch(() => null);
    let says = failed;
    if (!failed) {
        says = await page.locator('#summary').textContent();
        // Something to look at, if nothing has opened by itself: the first
        // design in the list, or else the first file there is.
        if (!await page.locator('.cad-files-row.is-selected').count()) {
            await page.getByRole('tab', { name: 'All files' }).click({ timeout: 5000 }).catch(() => {});
            for (const kind of [/\.(fcstd|step|stl|3mf|f3d)$/i, /\.md$/i]) {
                const row = page.locator('button.cad-files-file').filter({ has: page.locator('.cad-files-name', { hasText: kind }) }).first();
                if (!await row.count()) continue;
                await row.evaluate((element) => { for (let at = element; at; at = at.parentElement) if (at.localName === 'details') at.open = true; });
                await row.click();
                break;
            }
        }
        const picked = await page.locator('.cad-files-row.is-selected .cad-files-name').textContent({ timeout: 100 }).catch(() => null);
        const shows = await page.locator('.cad-stage > canvas, .cad-file-text, .cad-file-image img').first().waitFor({ timeout: 60_000 }).then(() => 'shows', async () => `doesn't show: ${await page.locator('.cad-status').first().textContent({ timeout: 100 }).catch(() => 'nothing said')}`);
        says += ` | ${picked} ${shows}`;
        await page.waitForTimeout(1500);
    }
    await page.screenshot({ path: `${OUT}/${name}.png` });
    const through = asked.filter((url) => url.startsWith(`${home}proxy`)).length;
    console.log(`${failed ? 'NO ' : 'yes'} ${address}\n    ${says}\n    listed in ${listed} s, ${asked.filter((url) => /^https:/.test(url)).length} requests, ${through ? `${through} more through the proxy` : 'none through the proxy'}${refused.map((one) => `\n    ${one}`).join('')}`);
    await context.close();
}

const given = process.argv.slice(2);
const jobs = (given.length ? given : REPOS).flatMap((address, k) => {
    const name = `${String(k + 1).padStart(2, '0')}-${address.replace(/^https?:\/\//, '').replace(/[^\w.-]+/g, '-')}`.slice(0, 80);
    // In both themes for the first, and for any asked for.
    return (given.length || !k ? ['light', 'dark'] : ['light']).map((theme) => [address, theme, `${name}-${theme}`]);
});
await Promise.all(Array.from({ length: 3 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
        const [address] = job;
        await open(...job).catch((error) => { console.log(`NO  ${address}\n    ${error.message.split('\n')[0]}`); });
    }
}));
await browser.close();
server.closeAllConnections();
server.close();
