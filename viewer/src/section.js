import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

// The face a section leaves: filled in the body's colour, hatched, and
// outlined where it meets the outside.
//
// The fill is not made as a mesh. Through the cut one sees the insides of a
// closed body, so wherever an inside shows, that pixel is painted as the point
// of the cut in front of it, and given that point's depth. It is right at once
// for any body, however it is dragged. Only the outline is worked out.

const DECLARED = /* glsl */`
uniform vec4 uCut;
uniform vec3 uAcross;
uniform vec3 uAlong;
uniform vec3 uHatch;
uniform vec2 uLay;
uniform mat4 uLens;
varying vec3 vCutAt;
// The depth and the place on the cut for the inside this pixel shows.
float onCut(out vec3 place) {
    mat4 toWorld = inverse(viewMatrix);
    vec3 here = (toWorld * vec4(vCutAt, 1.0)).xyz;
    vec3 sight = isOrthographic ? -toWorld[2].xyz : normalize(here - cameraPosition);
    float steep = dot(uCut.xyz, sight);
    place = here - sight * (dot(uCut.xyz, here) + uCut.w) / (abs(steep) < 1e-5 ? 1e-5 : steep);
    // A hair behind the cut, so that its outline shows on it.
    vec4 seen = uLens * viewMatrix * vec4(place + sight * uHatch.x * 0.03, 1.0);
    return clamp(seen.z / seen.w * 0.5 + 0.5, 0.0, 1.0);
}`;
const DEPTH = /* glsl */`
vec3 cutPlace;
float cutDepth = onCut(cutPlace);
gl_FragDepth = gl_FrontFacing ? gl_FragCoord.z : cutDepth;`;
// Lines the same width at any size, dark on a light body and light on a dark.
const FILL = /* glsl */`
float hatchAt = dot(cutPlace, uAcross * cos(uLay.x) + uAlong * sin(uLay.x)) / (uHatch.x * uLay.y);
float hatchPixel = max(length(vec2(dFdx(hatchAt), dFdy(hatchAt))), 1e-6);
if (!gl_FrontFacing) {
    vec3 own = linearToOutputTexel(vec4(diffuseColor.rgb, 1.0)).rgb;
    vec3 fill = own * 0.85 + 0.1;
    vec3 ink = dot(fill, vec3(0.299, 0.587, 0.114)) > 0.33 ? fill * 0.35 : fill + 0.28;
    float away = abs(fract(hatchAt) - 0.5) / hatchPixel;
    gl_FragColor = vec4(mix(ink, fill, clamp(away - uHatch.y * 0.5 + 0.5, 0.0, 1.0)), 1.0);
}`;

// How each body's lines lie, so that two that touch are told apart: their
// angle, and how far apart they are.
const LAYS = [[0.25, 1], [0.75, 1], [0.25, 0.65], [0.75, 0.65], [0.25, 1.5], [0.75, 1.5]].map(([turn, apart]) => new THREE.Vector2(turn * Math.PI, apart));

export function cutFace(three, paint) {
    const uniforms = {
        uCut: { value: new THREE.Vector4() }, uAcross: { value: new THREE.Vector3() }, uAlong: { value: new THREE.Vector3() },
        // How far apart the lines are, and how wide in pixels.
        uHatch: { value: new THREE.Vector3(1, 1, 0) }, uLens: { value: new THREE.Matrix4() },
    };
    const outline = new LineSegments2(new LineSegmentsGeometry(), paint(new LineMaterial({ linewidth: 2 }), 'cut'));
    outline.frustumCulled = false;
    outline.visible = false;
    three.add(outline);
    let drawn = '';

    return {
        // Has `shader`, being compiled for a body or for its depth alone, show
        // the cut while one is `on`. `nth` says which body it is.
        patch(shader, on, nth = null) {
            // (Given either way: three.js keeps one set of these for a
            // material, whichever of its programs is in use.)
            Object.assign(shader.uniforms, uniforms, { uLay: { value: LAYS[(nth || 0) % LAYS.length] } });
            if (!on) return;
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vCutAt;')
                .replace('#include <project_vertex>', '#include <project_vertex>\nvCutAt = mvPosition.xyz;');
            shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', `#include <common>\n${DECLARED}`)
                .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${DEPTH}${nth === null ? '' : FILL}`);
        },
        // For each frame: the cut, in the world's coordinates, the camera, how
        // much of the world the view is high, and the bodies being cut.
        place(plane, camera, height, renderer, meshes) {
            const { normal, constant } = plane;
            uniforms.uCut.value.set(normal.x, normal.y, normal.z, constant);
            const side = Math.abs(normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
            uniforms.uAcross.value.crossVectors(side, normal).normalize();
            uniforms.uAlong.value.crossVectors(normal, uniforms.uAcross.value);
            const ratio = renderer.getPixelRatio();
            uniforms.uHatch.value.set(2 ** Math.round(Math.log2(height / 45)), 1.2 * ratio, 0);
            camera.updateMatrixWorld();
            uniforms.uLens.value.copy(camera.projectionMatrix);
            renderer.getSize(outline.material.resolution);
            // The outline is worked out again only when something has moved.
            const now = [normal.toArray(), constant, ...meshes.map((mesh) => `${mesh.id} ${mesh.matrixWorld.elements}`)].join();
            if (now === drawn) return;
            drawn = now;
            const points = meshes.flatMap((mesh) => crossings(mesh, plane));
            outline.visible = points.length > 0;
            if (!points.length) return;
            outline.geometry.dispose();
            outline.geometry = new LineSegmentsGeometry().setPositions(points);
        },
        clear() { outline.visible = false; drawn = ''; },
        dispose() { outline.geometry.dispose(); outline.material.dispose(); },
    };
}

// Where a body's triangles cross the plane, as line segments in the world.
function crossings(mesh, plane) {
    const own = plane.clone().applyMatrix4(mesh.matrixWorld.clone().invert());
    const { x: nx, y: ny, z: nz } = own.normal;
    const { array } = mesh.geometry.attributes.position;
    const m = mesh.matrixWorld.elements;
    const out = [];
    const cross = (a, b, da, db) => {
        const t = da / (da - db);
        const x = array[a] + (array[b] - array[a]) * t;
        const y = array[a + 1] + (array[b + 1] - array[a + 1]) * t;
        const z = array[a + 2] + (array[b + 2] - array[a + 2]) * t;
        out.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
    };
    for (let k = 0; k < array.length; k += 9) {
        const a = nx * array[k] + ny * array[k + 1] + nz * array[k + 2] + own.constant;
        const b = nx * array[k + 3] + ny * array[k + 4] + nz * array[k + 5] + own.constant;
        const c = nx * array[k + 6] + ny * array[k + 7] + nz * array[k + 8] + own.constant;
        const [ab, bc, ca] = [a > 0 !== b > 0, b > 0 !== c > 0, c > 0 !== a > 0];
        if (!ab && !bc && !ca) continue;
        if (ab) cross(k, k + 3, a, b);
        if (bc) cross(k + 3, k + 6, b, c);
        if (ca) cross(k + 6, k, c, a);
    }
    return out;
}
