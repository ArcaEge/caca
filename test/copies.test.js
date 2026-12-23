// Bodies that unc says are copies of another share its corners.

import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyObject, letGo } from '../viewer/src/objects.js';

test('a copy of a body is drawn from its corners, where the copy is', () => {
    const of = { triangles: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: null, edges: Float32Array.from([0, 0, 0, 1, 0, 0]), faceStarts: [0] };
    const copy = (x) => ({ name: 'Screw', faceStarts: [0], color: [1, 0, 0], copy: { of, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1] } });
    const [one, two] = [bodyObject(copy(5), 'Screw', (material) => material), bodyObject(copy(9), 'Screw', (material) => material)];
    assert.equal(one.children[0].geometry.attributes.position, two.children[0].geometry.attributes.position);
    assert.equal(one.children[1].geometry.attributes.position, two.children[1].geometry.attributes.position);
    assert.deepEqual([one, two].map((object) => object.children.map((part) => part.position.x)), [[5, 5], [9, 9]]);
    // One let go of leaves the other its corners.
    letGo(one);
    assert.equal(two.children[0].geometry.attributes.position.count, 3);
});
