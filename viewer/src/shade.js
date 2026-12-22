import * as THREE from 'three';

// Darkens where surfaces meet or stand close together, as light has a harder
// time getting there: without it, teeth, pockets and stacked parts run into
// each other. It is drawn over the finished frame, from how deep the bodies
// are, so it costs the same however big the design is.

// The solid bodies are on this layer as well as the usual one.
export const SOLID = 1;

const corner = /* glsl */`
varying vec2 at;
void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const shared = /* glsl */`
uniform sampler2D depth;
uniform mat4 unproject;
varying vec2 at;
vec3 place(vec2 uv, float d) {
    vec4 p = unproject * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
}`;

// How shut in each point is: bodies near it that rise above its surface.
const shutIn = /* glsl */`
${shared}
uniform vec2 texel;
uniform vec2 scale;
uniform float reach;
uniform bool flatView;
// The middle of the depth's own pixel. This is drawn at half its size, where a
// point falls between two of them, and a depth paired with the wrong place
// leaves streaks.
vec2 middle(vec2 uv) { return (floor(uv / texel - 0.25) + 0.5) * texel; }
vec3 near(vec2 uv) { return place(uv, texture2D(depth, uv).r); }
vec3 slope(vec2 from, vec3 here, vec2 by) {
    vec3 a = near(from + by) - here;
    vec3 b = here - near(from - by);
    return abs(a.z) < abs(b.z) ? a : b;
}
void main() {
    vec2 from = middle(at);
    float d = texture2D(depth, from).r;
    if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
    vec3 here = place(from, d);
    vec3 normal = normalize(cross(slope(from, here, vec2(texel.x, 0.0)), slope(from, here, vec2(0.0, texel.y))));
    vec2 around = scale * reach / (flatView ? 1.0 : -here.z);
    float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float sum = 0.0;
    for (int k = 0; k < 20; k++) {
        float angle = turn + float(k) * 2.39996;
        vec2 uv = middle(from + vec2(cos(angle), sin(angle)) * sqrt((float(k) + 0.5) / 20.0) * around);
        if (uv != clamp(uv, 0.0, 1.0)) continue;
        float other = texture2D(depth, uv).r;
        if (other >= 1.0) continue;
        vec3 v = (place(uv, other) - here) / reach;
        float far = dot(v, v);
        sum += max(0.0, dot(v, normal) - 0.02) / (far + 0.02) * max(0.0, 1.0 - far / 2.2);
    }
    gl_FragColor = vec4(vec3(max(0.25, 1.0 - 1.1 * sum / 20.0)), 1.0);
}`;

// Smooths that, but never across the edge of a nearer body.
const smoothed = /* glsl */`
${shared}
uniform sampler2D shade;
uniform vec2 texel;
uniform float reach;
void main() {
    float d = texture2D(depth, at).r;
    if (d >= 1.0) discard;
    float here = place(at, d).z;
    float sum = 0.0;
    float weight = 0.0;
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
        vec2 uv = at + vec2(float(i), float(j)) * texel;
        float other = texture2D(depth, uv).r;
        if (other >= 1.0 || abs(place(uv, other).z - here) > reach * 0.25) continue;
        sum += texture2D(shade, uv).r;
        weight += 1.0;
    }
    gl_FragColor = vec4(vec3(weight > 0.0 ? sum / weight : 1.0), 1.0);
}`;

// `patch(shader, on)` has the depths of a section's cut be those of its face.
export function shading(renderer, patch) {
    const deep = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    const half = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    let cut = null;
    plain.onBeforeCompile = (shader) => patch(shader, Boolean(cut));
    plain.customProgramCacheKey = () => (cut ? 'cad-depth-cut' : 'cad-depth');
    const uniforms = {
        depth: { value: deep.depthTexture }, shade: { value: half.texture }, unproject: { value: new THREE.Matrix4() },
        texel: { value: new THREE.Vector2() }, scale: { value: new THREE.Vector2() }, reach: { value: 1 }, flatView: { value: true },
    };
    const over = { uniforms, vertexShader: corner, depthTest: false, depthWrite: false, toneMapped: false };
    const measure = new THREE.ShaderMaterial({ ...over, fragmentShader: shutIn });
    // Multiplies the colour that is there, and leaves how see-through it is.
    const darken = new THREE.ShaderMaterial({
        ...over, fragmentShader: smoothed, transparent: true, blending: THREE.CustomBlending,
        blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), measure);
    sheet.frustumCulled = false;
    const flat = new THREE.Scene().add(sheet);
    const still = new THREE.Camera();
    const size = new THREE.Vector2();

    return {
        // Over the frame just drawn of `scene`. `reach` is how near counts as
        // close, in the scene's own units, and `plane` what a section cuts along.
        draw(scene, camera, reach, plane = null) {
            if (plane !== cut) {
                cut = plane;
                plain.clippingPlanes = cut ? [cut] : [];
                plain.needsUpdate = true;
            }
            renderer.getDrawingBufferSize(size);
            const [width, height] = [Math.max(1, size.x), Math.max(1, size.y)];
            if (deep.width !== width || deep.height !== height) {
                deep.setSize(width, height);
                half.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
            }
            const { mask } = camera.layers;
            camera.layers.set(SOLID);
            scene.overrideMaterial = plain;
            renderer.setRenderTarget(deep);
            renderer.render(scene, camera);
            scene.overrideMaterial = null;
            camera.layers.mask = mask;

            uniforms.unproject.value.copy(camera.projectionMatrixInverse);
            uniforms.scale.value.set(camera.projectionMatrix.elements[0] / 2, camera.projectionMatrix.elements[5] / 2);
            uniforms.reach.value = reach;
            uniforms.flatView.value = Boolean(camera.isOrthographicCamera);
            uniforms.texel.value.set(1 / width, 1 / height);
            sheet.material = measure;
            renderer.setRenderTarget(half);
            renderer.render(flat, still);

            uniforms.texel.value.set(1 / half.width, 1 / half.height);
            sheet.material = darken;
            renderer.setRenderTarget(null);
            renderer.autoClear = false;
            renderer.render(flat, still);
            renderer.autoClear = true;
        },
        dispose() {
            deep.depthTexture.dispose();
            for (const one of [deep, half, plain, measure, darken, sheet.geometry]) one.dispose();
        },
    };
}
