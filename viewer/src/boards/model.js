// From FART (see boards/NOTICES.md).

export function emptyBounds() {
    return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

export function grow(b, x, y, pad = 0) {
    if (x - pad < b.minX) b.minX = x - pad;
    if (y - pad < b.minY) b.minY = y - pad;
    if (x + pad > b.maxX) b.maxX = x + pad;
    if (y + pad > b.maxY) b.maxY = y + pad;
}

export function shapeBounds(shape, into = emptyBounds()) {
    if (shape.t === 'circle') {
        grow(into, shape.x, shape.y, shape.r + shape.w / 2);
    } else if (shape.t === 'line') {
        const pad = shape.w / 2;
        for (let i = 0; i < shape.pts.length; i += 2) grow(into, shape.pts[i], shape.pts[i + 1], pad);
    } else {
        const ring = shape.rings[0];
        if (ring) for (let i = 0; i < ring.length; i += 2) grow(into, ring[i], ring[i + 1]);
    }
    return into;
}

export function hasArea(b) {
    return Number.isFinite(b.minX) && Number.isFinite(b.maxX) && b.maxX >= b.minX && b.maxY >= b.minY;
}
