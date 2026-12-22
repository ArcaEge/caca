import * as THREE from 'three';

// The light on the model: a dim studio with three lamps in it, which the
// bodies reflect, and a lamp that stays over the viewer's left shoulder. Tops
// come out brightest, one side bright and the other dark, so faces that meet
// never look alike, and the lamps give dark parts and rounded edges a sheen.

// Light from below, from the sides and from above.
const ROOM = [0.08, 0.16, 0.34];
// Which way each lamp is, how wide (its radius over its distance) and how bright.
const LAMPS = [
    [[0.1, 1, 0.1], 0.59, 1.7],
    [[-0.6, 0.45, 0.75], 0.31, 3.2],
    [[0.95, 0.3, -0.1], 0.33, 1.5],
];
// How bodies take it: like a smooth plastic, whatever their colour.
export const FINISH = { metalness: 0, roughness: 0.38 };

function studio() {
    const scene = new THREE.Scene();
    const dome = new THREE.SphereGeometry(20, 32, 32);
    const { position } = dome.attributes;
    const shades = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
        const up = position.getY(i) / 20;
        const [from, to, t] = up > 0 ? [ROOM[1], ROOM[2], up] : [ROOM[1], ROOM[0], Math.min(1, -up * 1.6)];
        shades.fill(from + (to - from) * t, i * 3, i * 3 + 3);
    }
    dome.setAttribute('color', new THREE.BufferAttribute(shades, 3));
    scene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const [way, width, bright] of LAMPS) {
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(10 * width, 32), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        lamp.material.color.setRGB(bright, bright, bright);
        lamp.position.set(...way).setLength(10);
        lamp.lookAt(0, 0, 0);
        scene.add(lamp);
    }
    return scene;
}

// Lights `three`. Gives the lamp that goes with the camera, to be added to
// whichever camera is in use, and what lets go of it all.
export function light(three, renderer) {
    const maker = new THREE.PMREMGenerator(renderer);
    const scene = studio();
    const reflected = maker.fromScene(scene, 0.02);
    maker.dispose();
    scene.traverse(({ geometry, material }) => { geometry?.dispose(); material?.dispose(); });
    three.environment = reflected.texture;
    const lamp = new THREE.Group();
    const key = new THREE.DirectionalLight(0xffffff, 1);
    key.position.set(-1.4, 1.5, 1.8);
    // Aimed from the camera too, or it would swing round on a big model.
    lamp.add(key, key.target);
    return { lamp, dispose: () => { three.environment = null; reflected.dispose(); } };
}
