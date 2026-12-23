// From FART (see boards/NOTICES.md).

const JOIN = 0.02;

function area(ring) {
    let a = 0;
    const n = ring.length;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    return a / 2;
}

function inside(ring, x, y) {
    let hit = false;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const yi = ring[i + 1];
        const yj = ring[j + 1];
        if (yi > y !== yj > y && x < ((ring[j] - ring[i]) * (y - yi)) / (yj - yi) + ring[i]) hit = !hit;
    }
    return hit;
}

function circle(x, y, r) {
    const steps = Math.max(24, Math.min(128, Math.ceil(r * 8)));
    const out = new Float64Array(steps * 2);
    for (let i = 0; i < steps; i++) {
        out[i * 2] = x + Math.cos((i / steps) * Math.PI * 2) * r;
        out[i * 2 + 1] = y + Math.sin((i / steps) * Math.PI * 2) * r;
    }
    return out;
}

function rectangle(b) {
    return new Float64Array([b.minX, b.minY, b.maxX, b.minY, b.maxX, b.maxY, b.minX, b.maxY]);
}

// The closed loops an outline makes, the biggest first.
export function closedLoops(board) {
    const edge = board.layers.findIndex((l) => l.kind === 'edge');
    const closed = [];
    const open = [];
    if (edge >= 0)
        for (const item of board.items) {
            if (item.layer !== edge) continue;
            const s = item.shape;
            if (s.t === 'circle') closed.push(circle(s.x, s.y, s.r));
            else if (s.t === 'poly') closed.push(...s.rings.filter((r) => r.length >= 6));
            else if (s.pts.length >= 4) open.push(Array.from(s.pts));
        }

    // Join open pieces whose ends meet, in either direction, until each loop closes or nothing more joins.
    const near = (ax, ay, bx, by) => Math.abs(ax - bx) < JOIN && Math.abs(ay - by) < JOIN;
    while (open.length) {
        const chain = open.pop();
        let grew = true;
        while (grew) {
            grew = false;
            const sx = chain[0];
            const sy = chain[1];
            const ex = chain[chain.length - 2];
            const ey = chain[chain.length - 1];
            if (chain.length >= 6 && near(sx, sy, ex, ey)) break;
            for (let i = 0; i < open.length; i++) {
                const p = open[i];
                const px = p[0];
                const py = p[1];
                const qx = p[p.length - 2];
                const qy = p[p.length - 1];
                let add = null;
                let front = false;
                if (near(ex, ey, px, py)) add = p.slice(2);
                else if (near(ex, ey, qx, qy)) add = reverse(p).slice(2);
                else if (near(sx, sy, qx, qy)) ((add = p.slice(0, -2)), (front = true));
                else if (near(sx, sy, px, py)) ((add = reverse(p).slice(0, -2)), (front = true));
                if (!add) continue;
                if (front) chain.unshift(...add);
                else chain.push(...add);
                open.splice(i, 1);
                grew = true;
                break;
            }
        }
        const n = chain.length;
        if (n >= 8 && near(chain[0], chain[1], chain[n - 2], chain[n - 1])) closed.push(new Float64Array(chain.slice(0, -2)));
    }

    return closed.filter((r) => Math.abs(area(r)) > 1e-3).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
}

// The board's shape from its Edge.Cuts drawing: segments joined end to end into closed loops, each outer loop with
// the loops inside it as cutouts. Falls back to the board's bounds when the edge doesn't close.
export function boardOutline(board) {
    const loops = closedLoops(board);
    if (loops.length === 0) return [{ outer: rectangle(board.bounds), holes: [] }];

    // Even nesting depth is board, odd is a cutout.
    const depth = loops.map((loop, i) => loops.slice(0, i).filter((o) => inside(o, loop[0], loop[1])).length);
    const outlines = [];
    loops.forEach((loop, i) => {
        if (depth[i] % 2 === 0) outlines.push({ outer: loop, holes: [] });
    });
    loops.forEach((loop, i) => {
        if (depth[i] % 2 === 0) return;
        const parent = outlines.filter((o) => inside(o.outer, loop[0], loop[1])).sort((a, b) => Math.abs(area(a.outer)) - Math.abs(area(b.outer)))[0];
        parent?.holes.push(loop);
    });
    return outlines;
}

function reverse(p) {
    const out = [];
    for (let i = p.length - 2; i >= 0; i -= 2) out.push(p[i], p[i + 1]);
    return out;
}

export function outlinePath(outlines) {
    const path = new Path2D();
    const ring = (r) => {
        path.moveTo(r[0], r[1]);
        for (let i = 2; i < r.length; i += 2) path.lineTo(r[i], r[i + 1]);
        path.closePath();
    };
    for (const o of outlines) {
        ring(o.outer);
        o.holes.forEach(ring);
    }
    return path;
}
