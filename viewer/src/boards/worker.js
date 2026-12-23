import { connect } from './connect.js';
import { readGerber, readIbom, readKiCad } from './reader.js';

// Reads boards off the page, so that a big one doesn't hold it up. It keeps the
// board it read, for working out what is joined to what on it.

const READ = { kicad: readKiCad, gerber: readGerber, ibom: readIbom };
let board = null;

// The number arrays in an answer, which are handed over instead of copied.
function buffersIn(value, found = new Set()) {
    if (ArrayBuffer.isView(value)) found.add(value.buffer);
    else if (value && typeof value === 'object') for (const one of Object.values(value)) buffersIn(one, found);
    return found;
}

addEventListener('message', async ({ data: { id, what, files } }) => {
    try {
        if (what === 'connect') {
            const joined = connect(board);
            postMessage({ id, answer: joined }, [...buffersIn(joined)]);
            return;
        }
        const design = await READ[what](files);
        ({ board } = design);
        postMessage({ id, answer: design });
    } catch (error) {
        // (One that isn't about the file is this reader's own mistake.)
        const known = error?.constructor === Error;
        postMessage({ id, error: known ? error.message.replace(/\.$/, '') : "something in it isn't as this preview expects", cause: known ? null : String(error?.stack ?? error) });
    }
});
