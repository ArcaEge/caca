// From FART (see boards/NOTICES.md): the order a board's layers are drawn and listed
// in, and their names.

const FRONT_ORDER = ['F.Fab', 'F.CrtYd', 'F.Paste', 'F.Adhes', 'F.SilkS', 'F.Mask', 'F.Cu'];
const BACK_ORDER = FRONT_ORDER.map((name) => name.replace(/^F\./, 'B.'));
const BOTTOM_LAST = ['Dwgs.User', 'Cmts.User', 'Eco1.User', 'Eco2.User', 'Margin', 'Edge.Cuts'];

function innerNumber(name) {
    return Number(/^In(\d+)\.Cu$/.exec(name)?.[1] ?? 0);
}

// Back-to-front drawing order for the side being looked at, like KiCanvas: the far side first, then inner copper, the
// near side's fab, silkscreen and mask with its copper on top, and the board edge over everything.
export function drawOrder(layers, fromBelow) {
    const near = fromBelow ? BACK_ORDER : FRONT_ORDER;
    const far = fromBelow ? FRONT_ORDER : BACK_ORDER;
    const rank = (layer) => {
        const name = layer.name;
        const f = far.indexOf(name);
        if (f >= 0) return 100 + f;
        if (layer.kind === 'copper' && layer.side === 'inner') {
            const n = innerNumber(name);
            return 200 + (fromBelow ? n : 100 - n);
        }
        const i = near.indexOf(name);
        if (i >= 0) return 400 + i;
        const last = BOTTOM_LAST.indexOf(name);
        if (last >= 0) return 600 + last;
        return 500;
    };
    return layers
        .map((layer, index) => ({ index, rank: rank(layer) }))
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map(({ index }) => index);
}

const UI_KIND_ORDER = ['copper', 'mask', 'paste', 'silk', 'adhesive', 'fab', 'courtyard', 'edge', 'margin', 'user'];

const STACK = [
    'F.SilkS',
    'F.Paste',
    'F.Mask',
    'F.Cu',
    'B.Cu',
    'B.Mask',
    'B.Paste',
    'B.SilkS',
    'Edge.Cuts',
    'F.Fab',
    'B.Fab',
    'F.CrtYd',
    'B.CrtYd',
    'F.Adhes',
    'B.Adhes',
    'Margin',
    'Dwgs.User',
    'Cmts.User',
    'Eco1.User',
    'Eco2.User',
];

// The layer list's order: the board's stack from the top silkscreen down to the bottom one, then the outline and the
// drawing-only layers.
export function listOrder(layers) {
    const sideRank = { top: 0, inner: 1, bottom: 2, none: 3 };
    const rank = (layer) => {
        if (layer.kind === 'copper' && layer.side === 'inner') return STACK.indexOf('F.Cu') + innerNumber(layer.name) / 1000;
        const i = STACK.indexOf(layer.name);
        if (i >= 0) return i;
        const user = /^User\.(\d+)$/.exec(layer.name);
        if (user) return 100 + Number(user[1]);
        return 1000 + UI_KIND_ORDER.indexOf(layer.kind) * 10 + sideRank[layer.side];
    };
    return layers
        .map((layer, index) => ({ index, rank: rank(layer) }))
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map(({ index }) => index);
}

const TITLES = {
    'F.Cu': 'Top copper',
    'B.Cu': 'Bottom copper',
    'F.Mask': 'Top solder mask',
    'B.Mask': 'Bottom solder mask',
    'F.Paste': 'Top paste',
    'B.Paste': 'Bottom paste',
    'F.SilkS': 'Top silkscreen',
    'B.SilkS': 'Bottom silkscreen',
    'F.Adhes': 'Top adhesive',
    'B.Adhes': 'Bottom adhesive',
    'F.Fab': 'Top fabrication',
    'B.Fab': 'Bottom fabrication',
    'F.CrtYd': 'Top courtyard',
    'B.CrtYd': 'Bottom courtyard',
    'Edge.Cuts': 'Board outline',
    'Dwgs.User': 'Drawings',
    'Cmts.User': 'Comments',
    'Eco1.User': 'Eco 1',
    'Eco2.User': 'Eco 2',
};

// A layer's name in plain words, such as Top copper for F.Cu or Inner 2 for In2.Cu.
export function layerTitle(layer) {
    const inner = /^In(\d+)\.Cu$/.exec(layer.name);
    if (inner) return `Inner ${inner[1]}`;
    return TITLES[layer.name] ?? layer.name;
}
