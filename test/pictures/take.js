import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from '../../server/server.js';
import { gerbers, ibomPage, kicadProject } from '../boards.js';
import { objBox, stepBox, stlBox, zipOf } from '../files.js';
import { gears } from './gears.js';

// Takes the README's pictures of the built site, into docs/images/. The design
// in them is bracket.FCStd, made up by bracket.py, but for the gears, which
// gears.js makes up.

const OUT = 'docs/images';
await mkdir(OUT, { recursive: true });
const server = await createServer({});
await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
const home = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const bracket = { name: 'bracket.FCStd', mimeType: 'application/octet-stream', buffer: await readFile(new URL('./bracket.FCStd', import.meta.url)) };

const SKETCH = '// Turns the motor back and forth.\n#include <Servo.h>\n\nServo motor;\n\nvoid setup() {\n  motor.attach(9);\n}\n\nvoid loop() {\n  motor.write(180);\n  delay(1000);\n  motor.write(0);\n  delay(1000);\n}\n';
const PARTS = [
    'Part,Count,Material,Weight (g),Price,Where from',
    ...[
        ['Base plate', 1, 'PETG', 18.4, 0.46], ['Spacer', 4, 'PLA', 1.2, 0.03], ['Long spacer', 2, 'PLA', 2.4, 0.06], ['Cover', 1, 'PETG', 9.7, 0.24], ['"Motor, 5 V"', 1, '', 34, 3.2],
        ['Screw M3 x 10', 8, 'Steel', 0.6, 0.04], ['Screw M3 x 25', 2, 'Steel', 1.1, 0.06], ['Nut M3', 10, 'Steel', 0.4, 0.02], ['Washer M3', 10, 'Steel', 0.1, 0.01], ['Cable', 1, 'Copper', 6.3, 1.15],
    ].map((cells, k) => [...cells.slice(0, 4), `$${cells[4].toFixed(2)}`, k < 4 ? 'Printed' : `https://example.com/parts/${1040 + k * 7}`].join(',')),
].join('\n');
const README = `# Motor mount

Holds a small motor over a **60 mm** base plate. Print the plate flat, with no supports.

| Part | Count | Material |
| --- | ---: | --- |
| Base plate | 1 | PETG |
| Spacer | 4 | PLA |

> [!WARNING]
> The motor gets hot. Print the plate in **PETG**, not PLA.

## Try it

- [x] Print the parts
- [ ] Screw the motor on

\`\`\`cpp
void loop() {
  motor.write(180);  // half a turn
  delay(1000);
}
\`\`\`
`;

async function visit(colorScheme) {
    const context = await browser.newContext({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 1.5, colorScheme });
    const page = await context.newPage();
    page.on('pageerror', (error) => { console.error(error); process.exitCode = 1; });
    await page.goto(home);
    await page.evaluate(() => document.fonts.ready);
    return page;
}
async function open(page, file = bracket) {
    await page.setInputFiles('#files', file);
    await page.locator('.cad-stage > canvas').waitFor({ timeout: 90_000 });
    await page.waitForTimeout(2000);
}
async function picture(page, name) {
    await page.mouse.move(2, 745);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${name}.png` });
}
// The viewer's keys work while the pointer is over it.
async function press(page, key) {
    await page.mouse.move(600, 300);
    await page.keyboard.press(key);
    await page.waitForTimeout(500);
}

for (const theme of ['light', 'dark']) {
    const page = await visit(theme);
    await picture(page, theme === 'light' ? 'start' : 'start-dark');
    await page.context().close();
}
for (const theme of ['light', 'dark']) {
    const page = await visit(theme);
    await open(page);
    await picture(page, `viewer-${theme}`);
    await page.context().close();
}
{
    const page = await visit('dark');
    await open(page, { name: 'gears.glb', mimeType: 'application/octet-stream', buffer: gears() });
    await picture(page, 'gears');
    await page.context().close();
}

{
    const page = await visit('light');
    await open(page);
    await press(page, 's');
    await page.locator('[data-cad-section-panel] button', { hasText: /^X$/ }).click();
    await picture(page, 'section');
    await page.context().close();
}
{
    const page = await visit('light');
    await open(page);
    await press(page, 'e');
    await picture(page, 'exploded');
    await page.context().close();
}
{
    // Back to before the motor and the fillets, with a step's panel open.
    const page = await visit('light');
    await open(page);
    for (let k = 0; k < 15; k++) await page.locator('.cad-play-button').nth(1).click();
    await page.waitForTimeout(4000);
    await page.locator('.cad-step').nth(5).click();
    await picture(page, 'timeline');
    await page.context().close();
}
for (const theme of ['light', 'dark']) {
    // How fast the history plays, and several bodies selected.
    const page = await visit(theme);
    await open(page);
    await page.locator('.cad-play').click({ button: 'right' });
    await picture(page, theme === 'light' ? 'play-speed' : 'play-speed-dark');
    await page.keyboard.press('Escape');
    const names = page.locator('.cad-tree .cad-row:has(.cad-bulb) > .cad-name.is-selectable:visible');
    await names.first().click();
    await names.nth(await names.count() - 1).click({ modifiers: ['Shift'] });
    await picture(page, theme === 'light' ? 'select' : 'select-dark');
    await page.context().close();
}
{
    const page = await visit('light');
    await open(page);
    await page.mouse.click(640, 420);
    await picture(page, 'measure');
    await page.context().close();
}
{
    const page = await visit('dark');
    await open(page, { name: 'motor-mount.zip', mimeType: 'application/zip', buffer: Buffer.from(zipOf({
        'motor mount/bracket.FCStd': new Uint8Array(bracket.buffer), 'motor mount/drive gears.glb': gears(), 'motor mount/base plate.step': stepBox([60, 40, 6]),
        'print/base plate, printed flat.stl': stlBox([60, 40, 6]), 'print/spacer.stl': stlBox([8, 8, 12]), 'print/spacer for long screws.stl': stlBox([8, 8, 24]),
        'print/cover.obj': objBox([60, 40, 2]), 'readme.md': new TextEncoder().encode(README), 'firmware/spin.ino': new TextEncoder().encode(SKETCH),
    })) });
    await picture(page, 'zip');
    await page.locator('.cad-files').getByText('readme.md').click();
    await page.locator('.markdown').waitFor();
    await picture(page, 'markdown');
    await page.context().close();
}
for (const theme of ['light', 'dark']) {
    const page = await visit(theme);
    await page.setInputFiles('#files', { name: 'motor-mount.zip', mimeType: 'application/zip', buffer: Buffer.from(zipOf({
        'motor mount/base plate.step': stepBox([60, 40, 6]), 'firmware/spin.ino': new TextEncoder().encode(SKETCH), 'LICENSE': new TextEncoder().encode('Do what you like with it.\n'),
        'readme.md': new TextEncoder().encode(README),
    })) });
    await page.locator('.cad-files').getByText('spin.ino').click();
    await page.locator('.code .hljs-keyword').first().waitFor();
    await picture(page, theme === 'light' ? 'code' : 'code-dark');
    await page.context().close();
}
for (const theme of ['light', 'dark']) {
    const page = await visit(theme);
    await page.setInputFiles('#files', { name: 'motor-mount.zip', mimeType: 'application/zip', buffer: Buffer.from(zipOf({
        'motor mount/base plate.step': stepBox([60, 40, 6]), 'parts list.csv': new TextEncoder().encode(PARTS), 'readme.md': new TextEncoder().encode(README),
    })) });
    await page.locator('.cad-files').getByText('parts list.csv').click();
    await page.locator('.csv td a').first().waitFor();
    await picture(page, theme === 'light' ? 'csv' : 'csv-dark');
    await page.context().close();
}
// The key files of a bigger project, whose boards and code are only names.
for (const theme of ['light', 'dark']) {
    const page = await visit(theme);
    const text = (words) => new TextEncoder().encode(words);
    const layers = ['F_Cu.gtl', 'B_Cu.gbl', 'F_Mask.gts', 'B_Mask.gbs', 'F_Silkscreen.gto', 'Edge_Cuts.gm1', 'PTH.drl'];
    await open(page, { name: 'motor-mount.zip', mimeType: 'application/zip', buffer: Buffer.from(zipOf({
        'README.md': text(`${README}\n[Motor mount in Onshape](https://cad.onshape.com/documents/000000000000000000000000)\n`), 'docs/README.md': text('# Notes\n'), 'LICENSE': text('Do what you like with it.\n'),
        'cad/bracket.FCStd': new Uint8Array(bracket.buffer), 'cad/print/base plate.stl': stlBox([60, 40, 6]), 'cad/print/spacer.stl': stlBox([8, 8, 12]),
        ...Object.fromEntries(['kicad_pro', 'kicad_sch', 'kicad_pcb'].map((ending) => [`pcb/motor-driver-with-current-sensing.${ending}`, text('(made up)')])),
        ...Object.fromEntries(layers.map((name) => [`production/gerbers/motor-driver-${name}`, text('G04 made up*\nM02*\n')])),
        'production/bom.csv': text('Part,Count\nMotor,1\nServo horn,1\n'), 'docs/front plate.dxf': text('0\nEOF\n'),
        'firmware/platformio.ini': text('[env:motor]\n'), 'firmware/src/main.cpp': text(SKETCH), 'firmware/src/current.cpp': text('// made up\n'), 'firmware/src/current.h': text('// made up\n'),
    })) });
    await page.locator('.cad-files-link').waitFor();
    await picture(page, theme === 'light' ? 'key-files' : 'key-files-dark');
    await page.context().close();
}
// A circuit board made up by boards.js: a net lit up on it, its schematic, in 3D,
// and as an interactive BOM.
const zipped = (name, files) => ({ name, mimeType: 'application/zip', buffer: Buffer.from(zipOf(Object.fromEntries(Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)])))) });
const shown = async (page) => {
    await page.locator('.cad-board-pane:not([hidden]) canvas').waitFor({ timeout: 90_000 });
    await page.locator('.cad-board .cad-status').waitFor({ state: 'hidden' });
};
for (const theme of ['light', 'dark']) {
    const page = await visit(theme);
    const after = theme === 'light' ? '' : '-dark';
    await page.setInputFiles('#files', zipped('blinky.zip', { ...kicadProject(), ...Object.fromEntries(Object.entries(gerbers()).map(([path, text]) => [`gerbers/${path}`, text])) }));
    await shown(page);
    await page.getByRole('tab', { name: 'Nets' }).click();
    await page.locator('.cad-board-row', { hasText: 'BTN' }).click();
    await picture(page, `board${after}`);
    await page.getByRole('button', { name: 'Schematic', exact: true }).click();
    await shown(page);
    await picture(page, `schematic${after}`);
    if (theme === 'light') {
        await page.getByRole('button', { name: '3D', exact: true }).click();
        await shown(page);
        await picture(page, 'board-3d');
    }
    await page.context().close();
}
{
    // The Gerbers alone.
    const page = await visit('light');
    await page.setInputFiles('#files', zipped('gerbers.zip', gerbers()));
    await shown(page);
    await picture(page, 'gerbers');
    await page.context().close();
}
{
    const page = await visit('dark');
    await page.setInputFiles('#files', { name: 'ibom.html', mimeType: 'text/html', buffer: Buffer.from(ibomPage()) });
    await shown(page);
    await page.locator('.cad-bom-table tbody tr', { hasText: 'D1' }).click();
    await picture(page, 'ibom');
    await page.context().close();
}
// This repo, from GitHub itself.
for (const theme of ['light', 'dark']) {
    const page = await visit(theme);
    await page.fill('#link', 'https://github.com/ArcaEge/caca.git');
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    await page.locator('.cad-stage > canvas').waitFor({ timeout: 90_000 });
    await page.waitForTimeout(2000);
    await picture(page, theme === 'light' ? 'repo' : 'repo-dark');
    await page.context().close();
}
{
    const page = await visit('dark');
    await open(page);
    await page.locator('[data-cad-menu-button]').first().click();
    await page.locator('[data-cad-display-menu] button', { hasText: 'X-ray' }).click();
    await page.locator('[data-cad-menu-button]').first().click();
    await picture(page, 'display');
    await page.context().close();
}
await browser.close();
server.closeAllConnections();
server.close();
