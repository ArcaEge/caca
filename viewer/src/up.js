// Which way up a design is drawn. The page's own up is Y, so the design is
// turned until its up axis points there.

const QUARTER = Math.PI / 2;

// For each up axis: the turn about X and Z that stands it up, and the two axes
// its ground then shows, the one from left to right first.
const STANDING = {
    'z': { turn: [-QUARTER, 0], ground: ['x', 'y'] },
    '-z': { turn: [QUARTER, 0], ground: ['x', 'y'] },
    'y': { turn: [0, 0], ground: ['x', 'z'] },
    '-y': { turn: [Math.PI, 0], ground: ['x', 'z'] },
    'x': { turn: [0, QUARTER], ground: ['y', 'z'] },
    '-x': { turn: [0, -QUARTER], ground: ['y', 'z'] },
};

export const standing = (up) => STANDING[up];
export const upLabel = (up) => `${up.toUpperCase()} up`;

// The directions the up button goes through: the design's own (Z when it
// doesn't say), then Z and Y.
export function waysUp(up) {
    return [...new Set([STANDING[up] ? up : 'z', 'z', 'y'])];
}
