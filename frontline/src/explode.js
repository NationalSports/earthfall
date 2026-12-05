// Big explosions: a churning fireball that cools from white-hot through orange to rolling soot and climbs as it burns
// out, plus clods of earth and rubble thrown up in a geyser that tumble, bounce and settle. Shapes come from 3D noise
// in the shaders, so no two blasts look alike. (The look draws on ideas in gokayfem/glsl-studies, MIT; the code is new.)
import * as THREE from 'three';

const NOISE = `
float eh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float en(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eh(i), eh(i + vec3(1, 0, 0)), f.x), mix(eh(i + vec3(0, 1, 0)), eh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(eh(i + vec3(0, 0, 1)), eh(i + vec3(1, 0, 1)), f.x), mix(eh(i + vec3(0, 1, 1)), eh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float efbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * en(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }`;

const VERT = NOISE + `
uniform float uAge, uSeed; varying vec3 vObj; varying vec3 vN; varying vec3 vView;
void main() {
  vec3 p = position; float n = efbm(p * 1.8 + uSeed + vec3(0.0, -uAge * 2.2, 0.0));
  p *= 0.62 + 0.9 * n + 0.12 * uAge;                       // lumpy, billowing outline
  vObj = position; vec4 wp = modelMatrix * vec4(p, 1.0); vN = normalize(mat3(modelMatrix) * normal); vView = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = NOISE + `
uniform float uAge, uSeed, uAcid; varying vec3 vObj; varying vec3 vN; varying vec3 vView;
vec3 ramp(float t) {                                         // blackbody-ish: soot, ember red, orange, yellow, white
  vec3 c = mix(vec3(0.05, 0.045, 0.04), vec3(0.75, 0.12, 0.02), smoothstep(0.08, 0.3, t));
  c = mix(c, vec3(1.0, 0.45, 0.07), smoothstep(0.3, 0.55, t)); c = mix(c, vec3(1.0, 0.82, 0.38), smoothstep(0.55, 0.8, t));
  return mix(c, vec3(1.0, 0.97, 0.9), smoothstep(0.8, 1.0, t)); }
void main() {
  float facing = abs(dot(normalize(vN), vView));
  float heat = efbm(vObj * 2.6 + uSeed * 3.1 + vec3(0.0, -uAge * 3.0, 0.0));
  float fine = efbm(vObj * 7.0 - uSeed + vec3(0.0, -uAge * 5.0, 0.0));
  float t = clamp((heat - 0.5) * 2.4 + fine * 0.5 + facing * 0.32 - uAge * 1.6 + 0.2, 0.0, 1.0);
  vec3 col = ramp(t);
  if (uAcid > 0.5) col = mix(col, col.gbr * vec3(0.55, 1.1, 0.6), 0.85);
  float glow = smoothstep(0.25, 0.9, t) * (1.0 - uAge * 0.8);
  col *= 1.0 + glow * 1.4;                                    // hot parts go past white so the bloom catches them
  float erode = efbm(vObj * 3.4 + uSeed + 7.0);
  float a = smoothstep(uAge * 1.05 - 0.05, uAge * 1.05 + 0.18, erode) * smoothstep(0.05, 0.55, facing) * (1.0 - smoothstep(0.82, 1.0, uAge));
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createExplosions(scene, H) {
  const geo = new THREE.IcosahedronGeometry(1, 4), balls = [], live = [];
  const ball = () => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uAge: { value: 0 }, uSeed: { value: 0 }, uAcid: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: true }));
    m.frustumCulled = false; m.renderOrder = 3; scene.add(m); return m; };
  // debris: one instanced mesh of chunky rubble shared by every blast
  const MAX = 420, chunk = new THREE.DodecahedronGeometry(0.16, 0); chunk.scale(1, 0.7, 1.2);
  const rubble = new THREE.InstancedMesh(chunk, new THREE.MeshStandardMaterial({ color: 0x3b3129, roughness: 0.95 }), MAX); rubble.castShadow = true; rubble.frustumCulled = false; scene.add(rubble);
  const bits = Array.from({ length: MAX }, () => ({ t: 1e9, life: 0 })), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX; i++) rubble.setMatrixAt(i, zero); let next = 0;
  return {
    // r: blast radius in metres; acid: the green alien version
    blast(x, y, z, r, acid) {
      if (r < 2.4) return;
      const m = balls.pop() || ball(); m.visible = true; m.material.uniforms.uSeed.value = Math.random() * 50; m.material.uniforms.uAcid.value = acid ? 1 : 0;
      live.push({ m, x, y, z, r, t: 0, d: 1.5 + r * 0.09 });
      // a second, smaller lobe off to one side, so the cloud isn't a perfect ball
      if (r >= 4) { const m2 = balls.pop() || ball(); m2.visible = true; m2.material.uniforms.uSeed.value = Math.random() * 50; m2.material.uniforms.uAcid.value = acid ? 1 : 0; const a = Math.random() * 6.28; live.push({ m: m2, x: x + Math.cos(a) * r * 0.35, y: y + r * 0.1, z: z + Math.sin(a) * r * 0.35, r: r * 0.65, t: -0.06, d: 1.3 + r * 0.08 }); }
      const n = Math.min(70, Math.round(8 + r * 5));
      for (let i = 0; i < n; i++) { const b = bits[next]; next = (next + 1) % MAX; const a = Math.random() * 6.283, up = 0.55 + Math.random() * 0.45, sp = r * (1.6 + Math.random() * 2.6);
        Object.assign(b, { t: 0, life: 2.5 + Math.random() * 2, x: x + Math.cos(a) * 0.4, y: y + 0.3, z: z + Math.sin(a) * 0.4, vx: Math.cos(a) * sp * (1 - up * 0.6), vy: sp * up * 1.3, vz: Math.sin(a) * sp * (1 - up * 0.6), rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 14, wy: (Math.random() - 0.5) * 14, k: 0.5 + Math.random() * 1.6 * Math.min(1.6, r / 5) }); }
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) { const L = live[i]; L.t += dt; const a = Math.max(0, L.t / L.d);
        if (a >= 1) { L.m.visible = false; balls.push(L.m); live.splice(i, 1); continue; }
        const grow = 1 - Math.pow(1 - Math.min(1, a * 2.2), 3); L.m.scale.setScalar(L.r * (0.3 + 0.75 * grow + 0.35 * a)); L.m.position.set(L.x, L.y + L.r * (0.35 + a * a * 1.4), L.z); L.m.material.uniforms.uAge.value = Math.max(0, a); L.m.visible = L.t >= 0; }
      let any = false;
      for (let i = 0; i < MAX; i++) { const b = bits[i]; if (b.t > b.life + 1) continue; any = true; b.t += dt;
        if (b.t > b.life + 1) { rubble.setMatrixAt(i, zero); continue; }
        const g = H(b.x, b.z); b.vy -= 19 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.ry += b.wy * dt;
        if (b.y < g + 0.08) { b.y = g + 0.08; if (b.vy < -2) { b.vy *= -0.28; b.vx *= 0.5; b.vz *= 0.5; b.wx *= 0.5; b.wy *= 0.5; } else { b.vy = 0; b.vx *= 0.8; b.vz *= 0.8; b.wx *= 0.7; b.wy *= 0.7; } }
        const k = b.k * (b.t > b.life ? Math.max(0, 1 - (b.t - b.life)) : 1); m4.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e.set(b.rx, b.ry, 0)), s.setScalar(k)); rubble.setMatrixAt(i, m4); }
      if (any) rubble.instanceMatrix.needsUpdate = true;
    }
  };
}
