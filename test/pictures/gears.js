// A made-up gearbox as a GLB: gears on pins over a black plate. Nothing shows
// the lighting better, with its rows of small faces and its dark, flat ones.

const TAU = 2 * Math.PI;
const circle = (r, n = 64) => Array.from({ length: n }, (_, k) => [r * Math.cos((k / n) * TAU), r * Math.sin((k / n) * TAU)]);

// A gear's outline: each tooth's sides curve in towards its tip.
function gear(teeth, module, turned = 0) {
    const pitch = (teeth * module) / 2;
    const out = [];
    for (let k = 0; k < teeth; k++) {
        const middle = ((k + turned) / teeth) * TAU;
        const side = [[-1.25, 0.31], [-0.7, 0.29], [-0.2, 0.262], [0.3, 0.225], [0.7, 0.175], [1, 0.12]].map(([up, half]) => [pitch + up * module, (half / teeth) * TAU]);
        for (const [r, half] of side) out.push([r * Math.cos(middle - half), r * Math.sin(middle - half)]);
        for (const [r, half] of side.reverse()) out.push([r * Math.cos(middle + half), r * Math.sin(middle + half)]);
    }
    return out;
}

// An outline that every point of can be seen from its middle, stood up from
// z0 to z1.
function upright(outline, [x, y], z0, z1) {
    const at = ([a, b], z) => [a + x, b + y, z];
    return outline.flatMap((p, k) => {
        const q = outline[(k + 1) % outline.length];
        return [at([0, 0], z1), at(p, z1), at(q, z1), at([0, 0], z0), at(q, z0), at(p, z0), at(p, z0), at(q, z0), at(q, z1), at(p, z0), at(q, z1), at(p, z1)];
    });
}
const slab = (w, h) => [[w, h], [-w, h], [-w, -h], [w, -h]].map(([a, b]) => [a / 2, b / 2]);

const BLACK = [0.1, 0.1, 0.1];
const RED = [0.77, 0.21, 0.15];
const GREY = [0.63, 0.63, 0.63];
const YELLOW = [0.91, 0.68, 0.14];
const PARTS = [
    ['Plate', BLACK, upright(slab(94, 42), [18, 0], -8, 0)],
    ['Pin 1', BLACK, upright(circle(2), [-18, 0], 0, 16)],
    ['Pin 2', BLACK, upright(circle(2), [9, 0], 0, 18)],
    ['Pin 3', BLACK, upright(circle(2), [36, 0], 0, 22)],
    ['Small gear', GREY, upright(gear(12, 1.5), [-18, 0], 1, 8)],
    ['Big gear', RED, upright(gear(24, 1.5, 0.5), [9, 0], 1, 8)],
    ['Pinion', RED, upright(gear(12, 1.5), [9, 0], 8, 15)],
    ['Last gear', YELLOW, upright(gear(24, 1.5, 0.5), [36, 0], 8.5, 14.5)],
];

export function gears() {
    const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: PARTS.map((_, k) => k) }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
    const chunks = [];
    let bytes = 0;
    PARTS.forEach(([name, colour, points], k) => {
        // GLB is in metres with Y up. The plate lies on the ground.
        const data = Float32Array.from(points.flatMap(([x, y, z]) => [x / 1000, (z + 8) / 1000, -y / 1000]));
        const ends = (pick) => [0, 1, 2].map((axis) => data.filter((_, i) => i % 3 === axis).reduce((a, b) => pick(a, b)));
        json.nodes.push({ mesh: k, name });
        json.meshes.push({ name, primitives: [{ attributes: { POSITION: k }, material: k }] });
        json.materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [...colour.map(linear), 1] } });
        json.accessors.push({ bufferView: k, componentType: 5126, count: points.length, type: 'VEC3', min: ends(Math.min), max: ends(Math.max) });
        json.bufferViews.push({ buffer: 0, byteOffset: bytes, byteLength: data.byteLength });
        chunks.push(Buffer.from(data.buffer));
        bytes += data.byteLength;
    });
    json.buffers.push({ byteLength: bytes });
    const text = Buffer.from(JSON.stringify(json));
    const head = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
    const words = (...n) => Buffer.from(Uint32Array.from(n).buffer);
    return Buffer.concat([words(0x46546c67, 2, 28 + head.length + bytes), words(head.length, 0x4e4f534a), head, words(bytes, 0x004e4942), ...chunks]);
}
