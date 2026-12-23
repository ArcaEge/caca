import { emptyBounds, shapeBounds } from './model.js';
import { inkOf } from './colours.js';

// From FART (see boards/NOTICES.md). Shapes batched into a few Path2D objects per chunk of consecutive items, so a
// frame is a handful of fill and stroke calls per layer rather than one per pad or track. Chunks carry their bounds so
// off-screen ones are skipped.

const CHUNK = 384;

function signedArea(ring) {
    let a = 0;
    const n = ring.length;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    return a / 2;
}

// Outlines wind one way and holes the other, so one nonzero fill draws a whole layer's polygons, holes included,
// even where shapes overlap.
function addRing(path, ring, positive) {
    const n = ring.length;
    if (n < 6) return;
    if (signedArea(ring) >= 0 === positive) {
        path.moveTo(ring[0], ring[1]);
        for (let i = 2; i < n; i += 2) path.lineTo(ring[i], ring[i + 1]);
    } else {
        path.moveTo(ring[n - 2], ring[n - 1]);
        for (let i = n - 4; i >= 0; i -= 2) path.lineTo(ring[i], ring[i + 1]);
    }
    path.closePath();
}

function addPolyline(path, pts) {
    if (pts.length === 2) {
        path.moveTo(pts[0], pts[1]);
        path.lineTo(pts[0], pts[1]);
        return;
    }
    path.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) path.lineTo(pts[i], pts[i + 1]);
}

export class ShapeBatch {
    fill = null;
    strokes = new Map();
    hairlines = null;

    add(shape) {
        if (shape.t === 'poly') {
            const fill = (this.fill ??= new Path2D());
            shape.rings.forEach((ring, i) => addRing(fill, ring, i === 0));
        } else if (shape.t === 'circle') {
            if (shape.w > 0) {
                const path = this.#stroke(shape.w);
                path.moveTo(shape.x + shape.r, shape.y);
                path.arc(shape.x, shape.y, shape.r, 0, Math.PI * 2);
            } else {
                const fill = (this.fill ??= new Path2D());
                fill.moveTo(shape.x + shape.r, shape.y);
                fill.arc(shape.x, shape.y, shape.r, 0, Math.PI * 2);
            }
        } else if (shape.w > 0) addPolyline(this.#stroke(shape.w), shape.pts);
        else addPolyline((this.hairlines ??= new Path2D()), shape.pts);
    }

    #stroke(w) {
        const key = Math.round(w * 1e4) / 1e4;
        let path = this.strokes.get(key);
        if (!path) this.strokes.set(key, (path = new Path2D()));
        return path;
    }

    strokeList() {
        return [...this.strokes].map(([w, path]) => ({ w, path }));
    }
}

export function compileItems(items, indices) {
    const chunks = [];
    let batch = new ShapeBatch();
    let bounds = emptyBounds();
    let count = 0;
    let clear = false;
    let hasClear = false;
    const flush = () => {
        if (count === 0) return;
        chunks.push({ bounds, fill: batch.fill, strokes: batch.strokeList(), hairlines: batch.hairlines, clear });
        batch = new ShapeBatch();
        bounds = emptyBounds();
        count = 0;
    };
    for (const i of indices) {
        const item = items[i];
        const itemClear = Boolean(item.clear);
        if (itemClear !== clear || count >= CHUNK) {
            flush();
            clear = itemClear;
        }
        if (itemClear) hasClear = true;
        batch.add(item.shape);
        shapeBounds(item.shape, bounds);
        count++;
    }
    flush();
    return { chunks, hasClear, count: indices.length };
}

export function compileHoles(holes) {
    const round = new Path2D();
    const slots = new ShapeBatch();
    for (const h of holes) {
        if (h.x2 !== undefined && h.y2 !== undefined) slots.add({ t: 'line', pts: new Float64Array([h.x, h.y, h.x2, h.y2]), w: h.r * 2 });
        else {
            round.moveTo(h.x + h.r, h.y);
            round.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        }
    }
    return { holes: round, slots: slots.strokeList(), count: holes.length };
}

export function compileBoard(board) {
    const perLayer = board.layers.map(() => []);
    board.items.forEach((item, i) => perLayer[item.layer]?.push(i));
    return {
        layers: perLayer.map((indices) => compileItems(board.items, indices)),
        holes: compileHoles(board.holes),
    };
}

// Shapes of a sheet are gathered by the names of their colours (colours.js), so a new theme needs only a new drawing.
const ink = (s) => (s.role === 'frame' ? 'frame' : inkOf(s.color));

export function compileSheet(sheet, only) {
    const chunks = [];
    let fills = new Map();
    let strokes = new Map();
    let hairlines = new Map();
    let bounds = emptyBounds();
    let count = 0;
    const flush = () => {
        if (count === 0) return;
        chunks.push({
            bounds,
            fills: [...fills].map(([color, path]) => ({ color, path })),
            strokes: [...strokes.values()],
            hairlines: [...hairlines].map(([color, path]) => ({ color, path })),
        });
        fills = new Map();
        strokes = new Map();
        hairlines = new Map();
        bounds = emptyBounds();
        count = 0;
    };
    sheet.shapes.forEach((s, index) => {
        if (only && !only.has(index)) return;
        if (count >= CHUNK) flush();
        const shape = s.shape;
        shapeBounds(shape, bounds);
        count++;
        const fill = s.fill && inkOf(s.fill);
        const color = ink(s);
        if (fill && shape.t !== 'line') {
            let path = fills.get(fill);
            if (!path) fills.set(fill, (path = new Path2D()));
            if (shape.t === 'poly') shape.rings.forEach((ring, i) => addRing(path, ring, i === 0));
            else {
                path.moveTo(shape.x + shape.r, shape.y);
                path.arc(shape.x, shape.y, shape.r, 0, Math.PI * 2);
            }
            return;
        }
        const w = shape.t === 'poly' ? 0 : shape.w;
        let path;
        if (w > 0) {
            const key = `${color}|${Math.round(w * 1e4)}`;
            let entry = strokes.get(key);
            if (!entry) strokes.set(key, (entry = { color, w, path: new Path2D() }));
            path = entry.path;
        } else {
            let entry = hairlines.get(color);
            if (!entry) hairlines.set(color, (entry = new Path2D()));
            path = entry;
        }
        if (shape.t === 'line') addPolyline(path, shape.pts);
        else if (shape.t === 'circle') {
            path.moveTo(shape.x + shape.r, shape.y);
            path.arc(shape.x, shape.y, shape.r, 0, Math.PI * 2);
        } else for (const ring of shape.rings) addRing(path, ring, true);
    });
    flush();
    return chunks;
}
