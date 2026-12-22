import * as THREE from 'three';
import { measure } from '@arcaege/unc';

// Numbers as text, and picks in the plain numbers unc measures.


// Thousands with commas, as the Properties panel shows them.
export function grouped(value, digits) {
    return value.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// ---- measuring: geometry helpers, all in the design's own coordinates ----

export const vector = (values) => new THREE.Vector3(...values);

// What one picked curve is: a line, a circle, an arc or a free curve, with
// its sizes.
export function describeCurve(segments) {
    const curve = measure.describeCurve(segments.map(([a, b]) => [a.toArray(), b.toArray()]));
    for (const key of ['direction', 'center']) if (curve[key]) curve[key] = vector(curve[key]);
    return curve;
}

// A pick in plain numbers, as unc measures them.
export function plain(pick) {
    const list = (v) => (v?.isVector3 ? v.toArray() : v);
    const out = { type: pick.type, segments: pick.segments.map((segment) => segment.map(list)) };
    for (const key of ['point', 'center', 'direction', 'normal', 'centre']) if (pick[key]) out[key] = list(pick[key]);
    if (pick.triangles) out.triangles = pick.triangles.map((t) => [t.a, t.b, t.c].map(list));
    if (pick.surface) {
        out.surface = { ...pick.surface };
        for (const key of ['point', 'axis', 'normal']) if (out.surface[key]) out.surface[key] = list(out.surface[key]);
    }
    return out;
}

// Measurements are always shown in millimetres, whatever the design's unit.
// unc gives centimetres, so an inch design converts as well.
export function lengthText(centimetres) {
    return `${(centimetres * 10).toFixed(2)} mm`;
}

export function byNumber(a, b) {
    return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
}

