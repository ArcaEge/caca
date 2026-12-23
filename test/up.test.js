import assert from 'node:assert/strict';
import { it } from 'node:test';
import * as THREE from 'three';
import { standing, upLabel, waysUp } from '../viewer/src/up.js';

it('turns each axis to point up, with its ground lying flat', () => {
    const axis = (name) => new THREE.Vector3().setComponent('xyz'.indexOf(name.at(-1)), name[0] === '-' ? -1 : 1);
    for (const up of ['x', '-x', 'y', '-y', 'z', '-z']) {
        const { turn, ground } = standing(up);
        const turned = (name) => axis(name).applyEuler(new THREE.Euler(turn[0], 0, turn[1]));
        assert.ok(turned(up).distanceTo(new THREE.Vector3(0, 1, 0)) < 1e-9, up);
        assert.ok(Math.abs(turned(ground[0]).x) > 0.999, `${up}: left to right`);
        assert.ok(Math.abs(turned(ground[1]).z) > 0.999, `${up}: front to back`);
    }
});

it('starts with the way the design says, and Z when it does not', () => {
    assert.deepEqual(waysUp('z'), ['z', 'y']);
    assert.deepEqual(waysUp('y'), ['y', 'z']);
    assert.deepEqual(waysUp('-z'), ['-z', 'z', 'y']);
    assert.deepEqual(waysUp(null), ['z', 'y']);
    assert.equal(upLabel('-z'), '-Z up');
});
