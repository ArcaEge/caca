import * as THREE from 'three';

// The light on the model: a dim studio with three lamps in it, which the
// bodies reflect, and a lamp near it that stays over the viewer's left
// shoulder. Tops come out brightest, one side bright and the other dark, so
// faces that meet never look alike; the near lamp's light fades across a face,
// so big flat ones don't look like paper; and dark parts and rounded edges get
// a sheen.

// Light from below, from the sides and from above.
const ROOM = [0.08, 0.15, 0.3];
// Which way each lamp is, how wide (its radius over its distance) and how bright.
const LAMPS = [
    [[0.1, 1, 0.1], 0.59, 1.2],
    [[-0.6, 0.45, 0.75], 0.31, 2.6],
    [[0.95, 0.3, -0.1], 0.33, 1.6],
];
// The near lamp: right, up and towards the viewer from the design's middle, in
// design sizes, and how bright it is there.
const NEAR = new THREE.Vector3(-0.9, 1, 1.1);
const BRIGHT = 1.7;
// How bodies take it: like a smooth plastic, whatever their colour.
export const FINISH = { metalness: 0, roughness: 0.34 };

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

// Lights `three`. `aim(camera, middle, size)` puts the near lamp in its place
// for a view of the design, a sphere of that size.
export function light(three, renderer) {
    const maker = new THREE.PMREMGenerator(renderer);
    const scene = studio();
    const reflected = maker.fromScene(scene, 0.02);
    maker.dispose();
    scene.traverse(({ geometry, material }) => { geometry?.dispose(); material?.dispose(); });
    three.environment = reflected.texture;
    const lamp = new THREE.PointLight(0xffffff, BRIGHT, 0, 1);
    three.add(lamp);
    return {
        aim(camera, middle, size) {
            camera.updateMatrixWorld();
            lamp.position.copy(NEAR).multiplyScalar(size).applyQuaternion(camera.quaternion).add(middle);
            // It fades with distance, so a bigger design needs a brighter one.
            lamp.intensity = BRIGHT * NEAR.length() * size;
        },
        dispose() { three.environment = null; reflected.dispose(); lamp.dispose(); },
    };
}
