// Scanned models (frontline/public/assets/models/*.glb). The soldier is a skinned mesh on a Mixamo-named skeleton:
// its legs play the baked run cycle, its spine and arms are steered in code so it holds whatever the game puts in its hands.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
// The models are meshopt-compressed (see tools/optimize.mjs), so every loader needs the decoder.
const gltf = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { retarget } from './anim.js';
const UAL = { walkU: 'Walk_Loop', jogU: 'Jog_Fwd_Loop', crouch: 'Crouch_Idle_Loop', crouchFwd: 'Crouch_Fwd_Loop', idle: 'Idle_Loop', sprint: 'Sprint_Loop', roll: 'Roll', air: 'Jump_Loop', hit: 'Hit_Chest', hitH: 'Hit_Head', die2: 'Death01', punch: 'Punch_Cross' };

const src = (typeof window !== 'undefined' && window.FRONTLINE_MODELS) || {}, ready = {}, waiting = [];
if (typeof window !== 'undefined') window.__glbReady = () => Object.keys(ready).join(',');
const HEIGHT = 1.9; // game soldier height in metres
function bytes(uri) { const s = atob(uri.slice(uri.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
// Enemy troopers wear the same armour in red: the teal plates are re-tinted once into a second texture.
function redTexture(tex) { const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const r = p[i], gg = p[i + 1], b = p[i + 2]; if (gg > r * 1.12 && b > r * 1.05) { const l = (gg + b) * 0.5; p[i] = Math.min(255, l * 1.25); p[i + 1] = r * 0.55; p[i + 2] = r * 0.5; } }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 4; return t; }
// A faint self-lit copy of the paint keeps the soldier readable at night; the cyan visor and lights glow outright.
function glowTexture(tex, red, alien) { const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const r = p[i], gg = p[i + 1], b = p[i + 2], lit = alien ? (r > 170 && b > 170 && gg < 120) || (gg > 190 && r < 170 && b < 110) : b > 170 && gg > 140 && r < 130; if (lit && alien) { } else if (lit) { p[i] = red ? 255 : r * 0.6; p[i + 1] = red ? 60 : gg; p[i + 2] = red ? 40 : b; } else { p[i] = r * 0.1; p[i + 1] = gg * 0.1; p[i + 2] = b * 0.1; } }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; return t; }
const load = uri => uri.startsWith('data:') ? Promise.resolve(bytes(uri)) : fetch(uri).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
if (src.soldier) load(src.soldier).then(buf => gltf().parse(buf, '', g => {
  const scene = g.scene; let mat = null; scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; mat = o.material; } });
  mat.side = THREE.FrontSide; mat.envMapIntensity = 1.25; if (mat.map) { mat.map.anisotropy = 4; mat.emissiveMap = glowTexture(mat.map); mat.emissive = new THREE.Color(0xffffff); mat.emissiveIntensity = 1; }
  const box = new THREE.Box3().setFromObject(scene), clips = {}; for (const c of g.animations) { if (c.name !== 'Dead') for (const t of c.tracks) if (/Hips\.position/.test(t.name)) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; } clips[c.name] = c; }
  const done = () => { if (src.ual) ready.ual = ready.ual || { name: 'ual' }; ready.soldier = { scene, clips, scale: HEIGHT / (box.max.y - box.min.y), mat, red: null }; for (const w of waiting.splice(0)) w(); };
  // extra moves (idle, sprint, roll, jump, hit, punch, a second death) come from the animation library when it is shipped
  if (!src.ual) return done();
  load(src.ual).then(ub => gltf().parse(ub, '', U => { try { const got = retarget(U.scene, U.animations, cloneSkinned(scene), UAL, 'mixamorig');
      for (const [k, c] of Object.entries(got)) { if (k !== 'die2') for (const t of c.tracks) if (/Hips\.position/.test(t.name)) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; } clips[k] = c; }
      } catch (e) { console.warn('animation library failed', e); } done(); }, e => { console.warn('animation library failed', e); done(); })).catch(e => { console.warn('animation library failed', e); done(); });
}, e => console.warn('soldier model failed to load', e))).catch(e => console.warn('soldier model failed to load', e));

// ---------- The swarm. Each scan carries an automatic skeleton with no animation, so its legs are found by shape
// (bone chains that reach the ground) and walked in code.
const BUGS = { swarm: { file: 'swarmling', h: 1.0 }, leaper: { file: 'leaper', h: 1.25 }, spitter: { file: 'spitter', h: 1.45 }, brute: { file: 'brute', h: 2.3 }, boss: { file: 'boss', h: 2.7 }, dartwing: { file: 'dartwing', h: 1.1, fly: true }, razorwing: { file: 'razorwing', h: 1.9, fly: true } };
const bugWait = {};
for (const f of ['swarmling', 'leaper', 'spitter', 'brute', 'boss', 'dartwing', 'razorwing']) if (src[f]) load(src[f]).then(buf => gltf().parse(buf, '', g => { let mat = null; g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; mat = o.material; } });
  mat.side = THREE.FrontSide; mat.envMapIntensity = 1.2; if (mat.map) { mat.emissiveMap = glowTexture(mat.map, false, true); mat.emissive = new THREE.Color(0xffffff); }
  const box = new THREE.Box3().setFromObject(g.scene); ready[f] = { scene: g.scene, hgt: box.max.y - box.min.y, mat, tints: {} }; for (const w of (bugWait[f] || []).splice(0)) w(); }, e => console.warn(f + ' model failed', e))).catch(e => console.warn(f + ' model failed', e));
const _p = new THREE.Vector3(), _h = new THREE.Vector3(), _Z = new THREE.Vector3(), _hq = new THREE.Quaternion();
export function dressBug(m, kind) { const def = BUGS[kind]; if (!def || !src[def.file]) return;
  const go = () => { const S = ready[def.file]; if (!S || m.userData.body) return; m.traverse(o => { if (o.isMesh) o.visible = false; });
    const body = cloneSkinned(S.scene), holder = new THREE.Group(), sc = def.h / S.hgt; holder.scale.setScalar(sc); holder.add(body); m.add(holder);
    if (def.fly) { const flap = { value: 0 }; m.userData.flap = flap; body.traverse(o => { if (o.isMesh) { const mt = o.material.clone(); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const fw = { value: Math.max(Math.abs(o.geometry.boundingBox.min.x), Math.abs(o.geometry.boundingBox.max.x)) * 0.1 }; mt.onBeforeCompile = sh => { sh.uniforms.uFlap = flap; sh.uniforms.uFlapW = fw; sh.vertexShader = 'uniform float uFlap; uniform float uFlapW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += max(abs(position.x) - uFlapW, 0.0) * uFlap;'); }; mt.customProgramCacheKey = () => 'flap'; o.material = mt; } }); }
    if (def.tint) { const mt = S.tints[kind] || (S.tints[kind] = Object.assign(S.mat.clone(), { color: new THREE.Color(def.tint) })); body.traverse(o => { if (o.isMesh) o.material = mt; }); }
    m.updateWorldMatrix(true, true); const kids = b => b.children.filter(c => c.isBone), limbs = [], floor = holder.getWorldPosition(new THREE.Vector3()).y, top = S.hgt * sc * m.scale.y;
    body.traverse(b => { if (!b.isBone || kids(b).length < 3) return; b.getWorldPosition(_h); for (const c of kids(b)) { let tip = c, n = 1; while (kids(tip).length === 1) { tip = kids(tip)[0]; n++; } if (kids(tip).length || n < 3) continue; tip.getWorldPosition(_p); m.worldToLocal(_p); const hub = m.worldToLocal(_h.clone());
      limbs.push({ root: c, rest: c.quaternion.clone(), leg: _p.y * m.scale.y < top * 0.22, side: _p.x >= hub.x ? 1 : -1, z: _p.z, ph: 0 }); } });
    for (const sd of [-1, 1]) limbs.filter(l => l.leg && l.side === sd).sort((a, b) => a.z - b.z).forEach((l, i) => { l.ph = (i % 2) * Math.PI + (sd > 0 ? Math.PI : 0); });
    limbs.filter(l => !l.leg).forEach((l, i) => { l.ph = i * 1.7; }); m.userData.body = { holder, limbs, y0: 0, fly: !!def.fly }; };
  if (ready[def.file]) go(); else (bugWait[def.file] || (bugWait[def.file] = [])).push(go);
}
// w is the walk-cycle angle the code rig already uses; s: move 0..1, atk 0..1, t seconds.
export function poseBugBody(m, s, w) { const U = m.userData.body; if (!U) return; const mv = s.move === undefined ? 1 : s.move, atk = s.atk || 0, t = s.t || 0;
  if (U.fly) { if (m.userData.flap) { const big = U.holder.scale.x > 1.4; m.userData.flap.value = Math.sin(t * (big ? 9 : 46) + m.id) * (big ? 0.34 : 0.3) + (big ? 0.08 : 0); } U.holder.position.y = Math.sin(t * 5 + m.id) * 0.18; U.holder.rotation.x = 0.12 + atk * 0.5; U.holder.rotation.z = (s.bank || 0); for (const l of U.limbs) l.root.quaternion.copy(l.rest); m.updateWorldMatrix(true, true); U.holder.getWorldQuaternion(_hq); _Z.set(0, 0, 1).applyQuaternion(_hq); for (const l of U.limbs) turn(l.root, _q.setFromAxisAngle(_Z, l.side * Math.sin(t * 22 + l.ph * 0.2) * 0.5)); return; }
  U.holder.position.y = Math.abs(Math.sin(w)) * 0.03 * mv; U.holder.rotation.x = atk * 0.28 + Math.sin(w * 2) * 0.02 * mv; U.holder.rotation.z = Math.sin(w) * 0.035 * mv;
  for (const l of U.limbs) l.root.quaternion.copy(l.rest); m.updateWorldMatrix(true, true); U.holder.getWorldQuaternion(_hq); X.set(1, 0, 0).applyQuaternion(_hq); _Z.set(0, 0, 1).applyQuaternion(_hq);
  for (const l of U.limbs) { if (l.leg) { const a = w + l.ph; turn(l.root, _q.setFromAxisAngle(X, Math.sin(a) * 0.42 * mv)); turn(l.root, _q.setFromAxisAngle(_Z, l.side * Math.max(0, Math.cos(a)) * 0.3 * mv)); }
    else turn(l.root, _q.setFromAxisAngle(X, Math.sin(t * 2.3 + l.ph) * 0.07 + atk * (l.z > 0 ? 0.7 : 0.15))); }
}
const B = n => 'mixamorig' + n, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _e = new THREE.Vector3(), _d = new THREE.Vector3(), _perp = new THREE.Vector3(), _ax = new THREE.Vector3();
// Turn a bone in world space by q, whatever its own axes are.
function turn(bone, q) { bone.parent.getWorldQuaternion(_pq); bone.getWorldQuaternion(_bq); bone.quaternion.copy(_pq.invert()).multiply(q).multiply(_bq); bone.updateWorldMatrix(false, true); }
// Swing a bone so its child lies along dir (world).
function aim(bone, child, dir) { bone.getWorldPosition(_a); child.getWorldPosition(_b); _b.sub(_a).normalize(); turn(bone, _q.setFromUnitVectors(_b, dir)); }
function reach(arm, fore, hand, T, pole, l1, l2) { arm.getWorldPosition(_c); _d.subVectors(T, _c); const len = Math.min(Math.max(_d.length(), 0.05), l1 + l2 - 0.004); _d.normalize();
  const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len)))); _perp.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  _e.copy(_d).multiplyScalar(Math.cos(a) * l1).addScaledVector(_perp, Math.sin(a) * l1); aim(arm, fore, _ax.copy(_e).normalize()); _ax.copy(_d).multiplyScalar(len).sub(_e).normalize(); aim(fore, hand, _ax); }

// Dress a code-built soldier rig in the scanned body. The rig stays underneath (hidden) and still carries the weapon.
export function dress(m, variant) {
  const go = () => { const S = ready.soldier, J = m.userData.J; if (!S || m.userData.body) return;
    m.traverse(o => { if (o.isMesh) { let p = o, gun = false; while (p) { if (p === J.gun) gun = true; p = p.parent; } if (!gun) o.visible = false; } });
    const body = cloneSkinned(S.scene), holder = new THREE.Group(); holder.rotation.y = Math.PI; holder.scale.setScalar(S.scale); holder.add(body); m.add(holder);
    if (variant === 'civ') { if (!S.civ) { S.civ = S.mat.clone(); S.civ.color = new THREE.Color(1.9, 0.82, 0.24); S.civ.emissive = new THREE.Color(0.22, 0.09, 0.02); } body.traverse(o => { if (o.isMesh) o.material = S.civ; }); }
    if (variant === 'red') { if (!S.red) { S.red = S.mat.clone(); S.red.emissiveMap = glowTexture(S.mat.map, true); S.red.map = redTexture(S.mat.map); } body.traverse(o => { if (o.isMesh) o.material = S.red; }); }
    const bone = {}; body.traverse(o => { if (o.isBone) bone[o.name] = o; }); const U = { holder, body, bone, mixer: new THREE.AnimationMixer(body), act: {}, w: {}, rest: {}, last: null, lt: null, vx: 0, vz: 0, deadT: 0, chest: new THREE.Vector3(), ax: 0, az: 0, yawRate: 0, ts: 0, phase: 0, stride: 1, airT: 0, dip: 0, pelv: 0, sw: new THREE.Vector3() };
    for (const k in bone) U.rest[k] = bone[k].quaternion.clone();
    for (const [k, n] of Object.entries(CLIPS)) if (S.clips[n]) { const a = U.mixer.clipAction(S.clips[n]); a.setEffectiveWeight(0); a.play(); U.act[k] = a; U.w[k] = 0; }
    for (const k of ['dead', 'die2', 'roll', 'hit', 'hitH', 'punch']) if (U.act[k]) { U.act[k].setLoop(THREE.LoopOnce, 1); U.act[k].clampWhenFinished = true; }
    U.die = U.act.die2 && Math.random() < 0.5 ? 'die2' : 'dead'; U.hitWas = 0; U.oneT = {};
    m.updateWorldMatrix(true, true); const len = (a, b) => bone[B(a)].getWorldPosition(_a).distanceTo(bone[B(b)].getWorldPosition(_b)); U.l1 = len('RightArm', 'RightForeArm'); U.l2 = len('RightForeArm', 'RightHand'); U.t1 = len('LeftUpLeg', 'LeftLeg'); U.t2 = len('LeftLeg', 'LeftFoot'); U.loco = S.loco || (S.loco = calibrate(m, U)); U.mixer.update(0); pickChest(m, U, U.chest); m.userData.body = U; };
  if (ready.soldier) go(); else if (src.soldier) waiting.push(go);
}
const CLIPS = { walk: 'Walk_Forward_While_Shooting', run: 'Run_and_Shoot', back: 'Walk_Backward_with_Gun', left: 'Walk_Left_with_Gun', right: 'Walk_Left_with_Gun', dead: 'Dead', idle: 'idle', sprint: 'sprint', roll: 'roll', air: 'air', hit: 'hit', hitH: 'hitH', die2: 'die2', punch: 'punch', crouch: 'crouch', crouchFwd: 'crouchFwd', walkU: 'walkU', jogU: 'jogU' };
const X = new THREE.Vector3(), _T = new THREE.Vector3(), _pole = new THREE.Vector3(), _mq = new THREE.Quaternion(), _ch = new THREE.Vector3(), _want = {};
function pickChest(m, U, out) { m.updateWorldMatrix(true, true); return m.worldToLocal(U.bone[B('Spine2')].getWorldPosition(out)); }
// The walk cycles the soldier can blend, and which way each one travels in the body's own frame (forward is -z, left is -x).
const LOCO = { walk: [0, 0, -1], run: [0, 0, -1], sprint: [0, 0, -1], back: [0, 0, 1], left: [-1, 0, 0], crouchFwd: [0, 0, -1], walkU: [0, 0, -1], jogU: [0, 0, -1] };
// Measured once from the feet themselves: how fast each cycle carries the body over the ground (the planted foot slides
// back under the hips at exactly that speed) and where in it the left foot reaches furthest ahead, so every cycle can be
// played in step with the others and at the pace the body is really moving. That is what stops the feet skating.
function calibrate(m, U) { const out = {}, A = U.act, fl = U.bone[B('LeftFoot')], fr = U.bone[B('RightFoot')], d = new THREE.Vector3(), mp = new THREE.Vector3(), iq = new THREE.Quaternion();
  const local = (b) => { m.getWorldPosition(mp); m.getWorldQuaternion(iq).invert(); return b.getWorldPosition(new THREE.Vector3()).sub(mp).applyQuaternion(iq); };
  for (const k in A) A[k].setEffectiveWeight(0);
  for (const [k, dir] of Object.entries(LOCO)) { const a = A[k]; if (!a || !fl || !fr) continue; d.fromArray(dir); const dur = a.getClip().duration, N = 48, L = [], R = [];
    a.setEffectiveWeight(1);
    for (let i = 0; i <= N; i++) { for (const b in U.rest) U.bone[b].quaternion.copy(U.rest[b]); a.time = dur * i / N; U.mixer.update(0); m.updateWorldMatrix(true, true); L.push(local(fl)); R.push(local(fr)); }
    a.setEffectiveWeight(0);
    // A foot counts as planted while it is within a few centimetres of its lowest point; its slide under the hips then is
    // the ground speed. Light-footed cycles touch down too briefly to read that way, so they fall back on the stride
    // length (how far the foot travels front to back) over the cycle. A clip can also travel the other way from its name.
    const v = []; for (const P of [L, R]) { let lo = 1e9; for (const p of P) lo = Math.min(lo, p.y); for (let i = 0; i < N; i++) if (P[i].y < lo + 0.035 && P[i + 1].y < lo + 0.035) v.push(-(P[i + 1].dot(d) - P[i].dot(d)) / (dur / N)); }
    v.sort((x, y) => x - y); const med = v.length ? v[Math.floor(v.length / 2)] : 0, sign = med < 0 ? -1 : 1, range = Math.max(...L.map(p => p.dot(d))) - Math.min(...L.map(p => p.dot(d)));
    const speed = Math.max(0.4, v.length >= 12 ? Math.abs(med) : 1.8 * range / dur);
    let best = -1e9, off = 0; for (let i = 0; i < N; i++) { const p = L[i].dot(d) * sign; if (p > best) { best = p; off = i / N; } }
    out[k] = { speed, off, dur, sign }; }
  for (const b in U.rest) U.bone[b].quaternion.copy(U.rest[b]); return out; }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), fract = x => x - Math.floor(x), UP = new THREE.Vector3(0, 1, 0), FLIP = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
const _lq = new THREE.Quaternion(), _lx = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fp = [new THREE.Vector3(), new THREE.Vector3()], _ft = new THREE.Vector3(), _kp = new THREE.Vector3(), _lean = new THREE.Quaternion();
// Called after the code rig has been posed: s is the same state, grips are the two hand targets in the gun's own space.
// Which clip plays is worked out from how the soldier is actually moving across the ground relative to where it faces.
// s.ground(x, z), when given, is the walkable height there: feet plant on it and the hips drop to the lower foot.
export function poseBody(m, s, gripL, gripR) { const U = m.userData.body; if (!U) return; const J = m.userData.J, bn = U.bone, A = U.act, hang = s.air || s.dive;
  const t = s.t === undefined ? null : s.t, dt = t === null || U.lt === null ? 0 : Math.min(0.1, Math.max(0, t - U.lt)); U.lt = t;
  if (dt > 0 && U.last) { const k = Math.min(1, dt * 12), vx = U.vx + ((m.position.x - U.last.x) / dt - U.vx) * k, vz = U.vz + ((m.position.z - U.last.z) / dt - U.vz) * k, ka = Math.min(1, dt * 6);
    U.ax += ((vx - U.vx) / dt - U.ax) * ka; U.az += ((vz - U.vz) / dt - U.az) * ka; U.vx = vx; U.vz = vz; } (U.last || (U.last = new THREE.Vector3())).copy(m.position);
  const yaw = m.rotation.y, fwd = -(U.vx * Math.sin(yaw) + U.vz * Math.cos(yaw)), side = U.vx * Math.cos(yaw) - U.vz * Math.sin(yaw), sp = Math.hypot(fwd, side), mv = Math.min(1, sp / 2.2);
  if (dt > 0) { const yr = wrap(yaw - (U.yaw0 === undefined ? yaw : U.yaw0)) / dt; U.yawRate += (yr - U.yawRate) * Math.min(1, dt * 10); } U.yaw0 = yaw;
  const lo = U.loco || {};
  // Legs and chest turn apart. Moving, the legs swing up to ~35 degrees toward where he is going while the chest stays on
  // the aim, and whatever is left over is made up by blending in a side-step. Standing, the feet stay planted while he
  // turns until the twist gets too much, then he steps round to catch up.
  const armed = !s.unarmed && !s.dead && !hang; let hipT = 0, rho = Math.atan2(-side, fwd), backBase = false;
  if (U.legYaw === undefined) U.legYaw = yaw;
  if (armed && sp > 0.5) { backBase = Math.abs(rho) > 1.95; const th = backBase ? wrap(rho + Math.PI) : rho; hipT = Math.max(-0.6, Math.min(0.6, th)); rho = th - hipT;
    U.legYaw += wrap(yaw + hipT - U.legYaw) * Math.min(1, dt * 10); U.turning = false; }
  else if (armed) { const off = wrap(U.legYaw - yaw); if (Math.abs(off) > 0.8) U.turning = true;
    if (U.turning) { const st = Math.min(Math.abs(off), dt * 6); U.legYaw -= Math.sign(off) * st; if (Math.abs(off) < 0.05) U.turning = false; } }
  else { U.legYaw = yaw; U.turning = false; }
  { const off = wrap(U.legYaw - yaw); if (Math.abs(off) > 1) U.legYaw = yaw + Math.sign(off); }
  const hip = armed ? wrap(U.legYaw - yaw) : 0; U.ts += ((U.turning ? 1 : 0) - U.ts) * Math.min(1, dt * 10);
  for (const k in A) _want[k] = 0;
  U.holder.quaternion.copy(FLIP);
  if (s.dead) { _want[A[U.die] ? U.die : 'dead'] = 1; m.rotation.x = 0; U.holder.position.y = U.die === 'die2' ? 0 : -0.3; }
  else { U.holder.position.y = 0;
    let f, b, l, r; if (backBase) { b = Math.max(0, Math.cos(rho)); r = Math.max(0, Math.sin(rho)); l = Math.max(0, -Math.sin(rho)); f = 0; } else { f = Math.max(0, Math.cos(rho)); l = Math.max(0, Math.sin(rho)); r = Math.max(0, -Math.sin(rho)); b = 0; }
    const n = f + b + l + r || 1, fast = lo.walk && lo.run ? Math.min(1, Math.max(0, (sp - lo.walk.speed) / (lo.run.speed - lo.walk.speed))) : Math.min(1, Math.max(0, (sp - 7) / 2));
    _want.idle = 1 - mv; _want.run = mv * f / n * fast; _want.walk = mv * f / n * (1 - fast); _want.back = mv * b / n; _want.left = mv * l / n; _want.right = mv * r / n;
    if (U.ts > 0.01 && mv < 0.5) { const k = U.ts * 0.7 * (1 - mv); _want.walk += k; _want.idle *= 1 - k; }
    if (s.run && A.sprint) { _want.sprint = _want.run; _want.run = 0; }
    // crouched: the crouch walk takes over the legs, the crouch idle when still
    const ck = s.crouch || 0; if (ck > 0 && A.crouch) { for (const k in _want) _want[k] *= 1 - ck; _want.crouch = ck * (1 - mv); _want.crouchFwd = ck * mv; }
    // survivors carry no rifle: plain walk and jog, and they cower (crouch) while waiting
    if (s.unarmed && A.walkU) { const cw = s.crouch || 0; for (const k in _want) _want[k] = 0; _want.crouch = cw * (1 - mv); _want.crouchFwd = cw * mv; _want.idle = (1 - cw) * (1 - mv); _want[s.run ? 'jogU' : 'walkU'] = (1 - cw) * mv; }
    if (hang) { for (const k in _want) _want[k] = 0; if (s.dive && A.roll) _want.roll = 1; else if (A.air) _want.air = 1; else _want.idle = 1; }
    if (s.bash > 0 && A.punch) _want.punch = Math.min(1, s.bash * 2);
    // Weight: the whole body tips into a change of speed or direction, pivoting at the feet, the way a runner leans into a bend.
    if (!hang) { const ka = 0.011, aF = -(U.ax * Math.sin(yaw) + U.az * Math.cos(yaw)), aS = U.ax * Math.cos(yaw) - U.az * Math.sin(yaw), cl = v => Math.max(-0.2, Math.min(0.2, v));
      _lean.setFromEuler(_le.set(cl(-aF * ka), 0, cl(-aS * ka))); U.holder.quaternion.premultiply(_lean); } }
  const kk = t === null ? 1 : Math.min(1, dt * 9);
  for (const k in A) { U.w[k] += (_want[k] - U.w[k]) * kk; }
  // Every walk cycle runs off one shared stride clock, each at the pace that matches the real ground speed.
  // The gap between the clip's own speed and the real one is shared out: quicker steps (cadence) and longer ones (the feet
  // are reached further ahead and behind, below), the way a person really speeds up.
  { let ws = 0, vc = 0, inv = 0; const spE = Math.max(sp, 1.3 * U.ts);
    for (const k in LOCO) { const a = A[k], c = lo[k]; if (!a || !c) continue; const w = k === 'left' ? U.w.left + U.w.right : U.w[k]; ws += w; vc += w * c.speed; inv += w / c.dur; }
    let cad = 1; U.stride = 1; if (ws > 1e-3) { const R = spE / (vc / ws); cad = Math.min(1.5, Math.max(0.6, Math.pow(R, 0.4))); U.stride = Math.min(1.6, Math.max(0.7, R / cad)); if (dt > 0) U.phase = fract(U.phase + dt * cad * inv / ws); }
    for (const k in LOCO) { const a = A[k], c = lo[k]; if (!a) continue; const w = k === 'left' ? U.w.left + U.w.right : U.w[k]; a.setEffectiveWeight(w);
      if (c) { a.timeScale = 0; const rev = k === 'left' && (U.w.right > U.w.left) !== (c.sign < 0); a.time = fract(rev ? c.off - U.phase : c.off + U.phase) * c.dur; } } }
  for (const k of ['idle', 'air', 'crouch']) if (A[k]) A[k].setEffectiveWeight(U.w[k]); if (A.roll) A.roll.timeScale = 2.4;
  // one-shot moves restart when they come back on: a dive rolls, a shove swings, a fresh hit flinches
  for (const k of ['roll', 'punch']) if (A[k]) { if (_want[k] > 0 && !U.oneT[k]) A[k].reset().play(); U.oneT[k] = _want[k] > 0; A[k].setEffectiveWeight(U.w[k]); }
  const hit = s.hit || 0; if (A.hit && hit > U.hitWas + 0.3 && !s.dead) { U.flinch = Math.random() < 0.3 && A.hitH ? 'hitH' : 'hit'; A[U.flinch].reset().play(); U.flinchT = 0; } U.hitWas = hit;
  if (U.flinch) { U.flinchT += dt; const fw = Math.max(0, 0.8 - U.flinchT * 1.6); A[U.flinch].setEffectiveWeight(fw); if (fw <= 0) U.flinch = null; }
  for (const k of ['dead', 'die2']) if (A[k]) { A[k].setEffectiveWeight(U.w[k]); if (s.dead && k === U.die) { if (!U.deadT) A[k].reset().play(); U.deadT += dt; if (t === null) A[k].time = A[k].getClip().duration; } }
  if (!s.dead) U.deadT = 0;
  for (const k in U.rest) bn[k].quaternion.copy(U.rest[k]); U.mixer.update(dt);
  if (s.dead || s.unarmed) { m.updateWorldMatrix(true, true); return; }
  // legs one way, chest the other
  if (Math.abs(hip) > 1e-3) { turn(bn[B('Hips')], _q.setFromAxisAngle(UP, hip)); turn(bn[B('Spine')], _q.setFromAxisAngle(UP, -hip * 0.45)); turn(bn[B('Spine1')], _q.setFromAxisAngle(UP, -hip * 0.3)); turn(bn[B('Spine2')], _q.setFromAxisAngle(UP, -hip * 0.25)); }
  // Landing: the knees soak it up, more the longer the fall.
  if (hang) U.airT += dt; else { if (U.airT > 0.15) U.dip = Math.min(0.2, 0.05 + U.airT * 0.12); U.airT = 0; } U.dip *= Math.exp(-dt * 6);
  // Feet on the ground: each foot keeps its stride height above the ground under it, the hips drop to whichever foot is
  // lower, and the legs bend to reach.
  const warp = !hang && sp > 0.5 && Math.abs(U.stride - 1) > 0.03 ? U.stride - 1 : 0;
  if (!hang && (s.ground || U.dip > 0.005 || warp)) { m.updateWorldMatrix(true, true); const g0 = s.ground ? s.ground(m.position.x, m.position.z) : 0, feet = [bn[B('LeftFoot')], bn[B('RightFoot')]], dd = [0, 0];
    bn[B('Hips')].getWorldPosition(_lx); const tx = U.vx / (sp || 1), tz = U.vz / (sp || 1);
    for (let i = 0; i < 2; i++) { feet[i].getWorldPosition(_fp[i]); if (warp) { const o = ((_fp[i].x - _lx.x) * tx + (_fp[i].z - _lx.z) * tz) * warp; _fp[i].x += tx * o; _fp[i].z += tz * o; } dd[i] = s.ground ? Math.max(-0.45, Math.min(0.45, s.ground(_fp[i].x, _fp[i].z) - g0)) : 0; }
    // longer strides ride lower, so the legs can reach them
    const pel = Math.min(dd[0], dd[1], 0) - U.dip - Math.max(0, warp) * 0.09; U.pelv += (pel - U.pelv) * Math.min(1, dt * 14 || 1); U.holder.position.y = U.pelv; m.updateWorldMatrix(true, true);
    _kp.set(-Math.sin(U.legYaw), 0.15, -Math.cos(U.legYaw));
    for (let i = 0; i < 2; i++) { const sd = i ? 'Right' : 'Left', ft = feet[i]; _ft.copy(_fp[i]); _ft.y += dd[i]; ft.getWorldPosition(_lx); if (_lx.distanceToSquared(_ft) < 0.00004) continue;
      ft.getWorldQuaternion(_fq); reach(bn[B(sd + 'UpLeg')], bn[B(sd + 'Leg')], ft, _ft, _kp, U.t1, U.t2); ft.parent.getWorldQuaternion(_lq); ft.quaternion.copy(_lq.invert().multiply(_fq)); ft.updateWorldMatrix(false, true); } }
  else { U.pelv = 0; }
  // The weapon rides the chest, so it bobs and sways with the body instead of floating in front of it, and it trails a
  // little behind quick turns and changes of pace.
  pickChest(m, U, _ch).sub(U.chest); J.gun.position.x += _ch.x * 0.8; J.gun.position.y += _ch.y; J.gun.position.z += _ch.z * 0.8;
  { const aF = -(U.ax * Math.sin(yaw) + U.az * Math.cos(yaw)), aS = U.ax * Math.cos(yaw) - U.az * Math.sin(yaw), k = Math.min(1, dt * 8);
    U.sw.x += (Math.max(-0.035, Math.min(0.035, -aS * 0.0016 - U.yawRate * 0.006)) - U.sw.x) * k; U.sw.z += (Math.max(-0.035, Math.min(0.035, aF * 0.0016)) - U.sw.z) * k; U.sw.y += (Math.max(-0.05, Math.min(0.05, -U.yawRate * 0.012)) - U.sw.y) * k;
    J.gun.position.x += U.sw.x; J.gun.position.z += U.sw.z; J.gun.rotateY(U.sw.y); }
  m.updateWorldMatrix(true, true);
  m.getWorldQuaternion(_mq); X.set(1, 0, 0).applyQuaternion(_mq);
  const lean = (s.pitch || 0) * 0.45 - (s.kick || 0) * 0.03 + 0.06 + Math.sin((t || 0) * 1.9) * 0.012; turn(bn[B('Spine1')], _q.setFromAxisAngle(X, lean)); turn(bn[B('Head')], _q.setFromAxisAngle(X, (s.pitch || 0) * 0.3));
  if (hang && !A.roll && !A.air) { for (const sd of ['Left', 'Right']) { turn(bn[B(sd + 'UpLeg')], _q.setFromAxisAngle(X, sd === 'Left' ? -0.5 : -0.15)); turn(bn[B(sd + 'Leg')], _q.setFromAxisAngle(X, sd === 'Left' ? 0.9 : 0.5)); } }
  for (const sd of ['Left', 'Right']) { const R = sd === 'Right'; J.gun.localToWorld(_T.copy(R ? gripR : gripL)); _pole.set(R ? 0.6 : -0.6, -1, 0.35).applyQuaternion(_mq); reach(bn[B(sd + 'Arm')], bn[B(sd + 'ForeArm')], bn[B(sd + 'Hand')], _T, _pole, U.l1, U.l2); }
}
const _le = new THREE.Euler(0, 0, 0, 'XYZ');

// ---------- Scanned set pieces with no skeleton: buildings, hive, turret, drop pod, shuttle, generator.
const STATIC = ['goshawk', 'kestrel', 'prop-sedan', 'prop-sedan-burned', 'prop-van', 'prop-bus', 'prop-barrier', 'prop-dumpster', 'prop-rubble', 'prop-streetlight', 'prop-signal', 'prop-shelter', 'prop-wall', 'prop-palm', 'hive', 'turret', 'pod', 'shuttle', 'generator', 'bld-artdeco', 'bld-brick', 'bld-diner', 'bld-garage', 'bld-glass', 'bld-stucco'], statWait = {};
for (const f of STATIC) if (src[f]) load(src[f]).then(buf => gltf().parse(buf, '', g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; const mt = o.material; mt.side = THREE.FrontSide; mt.envMapIntensity = 1.1; if (mt.map) { mt.map.anisotropy = 8; mt.emissiveMap = mt.map; mt.emissive = new THREE.Color(0xffffff); mt.emissiveIntensity = f === 'hive' ? 0.3 : 0.14; } } });
  const box = new THREE.Box3().setFromObject(g.scene); ready[f] = { name: f, scene: g.scene, box, size: box.getSize(new THREE.Vector3()) }; for (const w of (statWait[f] || []).splice(0)) w(); }, e => console.warn(f + ' model failed', e))).catch(e => console.warn(f + ' model failed', e));
// ---------- Trees generated with EZ-Tree (tools/treegen): flattened to plain float geometry one unit tall with the base
// at the origin, so they can be drawn as instances. Leaves sway with a shared wind clock.
export const WIND = { value: 0 };
// alien leaves: the leaf texture is greyed and recoloured
const TREE_TINT = { 'tree-alien': [1.0, 0.5, 1.5], 'tree-alien2': [0.35, 1.35, 1.25] };
// nat-*: photo-scanned rocks and plants from Poly Haven (CC0), built by tools/buildnature.mjs; drawn the same way as trees.
const TREES = ['tree-oak', 'tree-ash', 'tree-aspen', 'tree-pine', 'tree-bush', 'tree-alien', 'tree-alien2', 'nat-rock-a', 'nat-rock-b', 'nat-rock-c', 'nat-cliff', 'nat-moon-a', 'nat-moon-b', 'nat-shrub-a', 'nat-shrub-b', 'nat-scrub-a', 'nat-scrub-b', 'nat-weed'], treeWait = {};
export const hasNature = () => !!src['nat-rock-a'];
const toFloat = g => { const out = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) { const a = g.attributes[k]; if (!a) continue; const n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j); out.setAttribute(k, new THREE.BufferAttribute(f, n)); } if (g.index) out.setIndex(Array.from(g.index.array)); return out; };
for (const f of TREES) if (src[f]) load(src[f]).then(buf => gltf().parse(buf, '', g => { g.scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g.scene), h = box.max.y - box.min.y, cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, parts = [];
  g.scene.traverse(o => { if (!o.isMesh) return; const geo = toFloat(o.geometry); geo.applyMatrix4(o.matrixWorld); geo.translate(-cx, -box.min.y, -cz); geo.scale(1 / h, 1 / h, 1 / h); geo.computeBoundingSphere(); const mt = o.material, leaf = mt.alphaTest > 0 || mt.transparent;
    mt.envMapIntensity = 0.8; if (mt.map) mt.map.anisotropy = 4; const still = /^nat-(rock|cliff|moon)/.test(f); /* rocks don't sway in the wind */ if (/^nat-/.test(f)) { mt.metalness = 0; mt.metalnessMap = null; mt.roughness = 1; mt.envMapIntensity = 0.5; if (still) mt.color.multiplyScalar(1.15); if (/^nat-scrub/.test(f)) mt.color.multiplyScalar(2.2); /* rooibos leaves scan very dark */ } if (leaf) { mt.side = THREE.DoubleSide; mt.transparent = false; mt.alphaTest = 0.5; mt.alphaToCoverage = false; }
    // wind: leaves flutter and the whole crown leans a little, more the higher up the tree
    const tint = leaf && TREE_TINT[f]; if (tint) { mt.color.setRGB(1, 1, 1); mt.emissive = new THREE.Color(tint[0] * 0.12, tint[1] * 0.12, tint[2] * 0.12); }
    if (!still) mt.onBeforeCompile = sh => { if (tint) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.45, 0.45, 0.25))) * vec3(' + tint.map(v => v.toFixed(3)).join(',') + ');'); sh.uniforms.uWind = WIND; sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n #ifdef USE_INSTANCING\n float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;\n #else\n float ph = 0.0;\n #endif\n float hh = max(position.y - 0.25, 0.0); transformed.x += sin(uWind * 1.3 + ph) * 0.018 * hh * hh' + (leaf ? ' + sin(uWind * 7.0 + ph + position.x * 40.0 + position.z * 31.0) * 0.004' : '') + '; transformed.z += cos(uWind * 1.1 + ph * 1.7) * 0.012 * hh * hh;'); }; if (!still) mt.customProgramCacheKey = () => 'tree' + (leaf ? 'L' : 'B') + (tint ? f : '');
    parts.push({ geometry: geo, material: mt, leaf }); });
  ready[f] = { name: f, parts, h }; for (const w of (treeWait[f] || []).splice(0)) w(); }, e => console.warn(f + ' model failed', e))).catch(e => console.warn(f + ' model failed', e));
// share of the scanned models that have finished decoding (the mission waits for them so nothing shows a stand-in)
export function modelsReady() { const want = Object.keys(src); if (!want.length) return 1; return want.filter(k => ready[k]).length / want.length; }
// ---------- The Downtown City MegaKit (Quaternius, CC0): one GLB holding every wall, window, column, cornice and roof
// module; each becomes plain float geometry so the city can draw thousands of them as instances.
const kitWait = [];
// Weathering on the kit's walls: soot and rain streaks running down from ledges and window sills, and grime near the pavement.
// Worked out from world position, so no two walls carry the same pattern and nothing extra is downloaded.
function weather(mt) { const prev = mt.onBeforeCompile; mt.onBeforeCompile = (sh, r) => { if (prev) prev.call(mt, sh, r);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 gw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ngw = instanceMatrix * gw;\n#endif\nvGW = (modelMatrix * gw).xyz; }');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;\nfloat gH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\nfloat gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + 1.0), f.x), f.y); }')
    .replace('#include <color_fragment>', `#include <color_fragment>
      { float u = vGW.x + vGW.z; float streak = gN(vec2(u * 2.3, vGW.y * 0.12)) * gN(vec2(u * 7.1, vGW.y * 0.35 + 3.0));
        float under = 1.0 - smoothstep(0.0, 0.9, fract(vGW.y / 3.0));          // just below each floor line (sills, ledges)
        float grime = 0.32 * smoothstep(0.35, 0.85, streak) + 0.18 * under * gN(vec2(u * 3.0, floor(vGW.y / 3.0))) + 0.12 * gN(vec2(u * 0.4, vGW.y * 0.4));
        diffuseColor.rgb *= 1.0 - grime * 0.55; }`); };
  mt.customProgramCacheKey = () => 'kit-weathered-' + mt.name; }
if (src['kit-city']) load(src['kit-city']).then(buf => gltf().parse(buf, '', g => { const mods = {}, inv = new THREE.Matrix4(); g.scene.updateMatrixWorld(true);
  for (const node of g.scene.children) { inv.copy(node.matrixWorld).invert(); const parts = []; node.traverse(o => { if (!o.isMesh) return; const geo = toFloat(o.geometry); geo.applyMatrix4(o.matrixWorld); geo.computeBoundingSphere(); const mt = o.material; if (mt.map) mt.map.anisotropy = 4; if (!geo.attributes.color) mt.vertexColors = false;
      if (/FakeInterior/.test(mt.name)) return; /* the kit's flat window backdrops: the interior-mapped rooms on the building core (kitcity.js) show through instead */
      if (/Glass/.test(mt.name)) { mt.transparent = true; mt.depthWrite = false; mt.metalness = 0.6; mt.roughness = 0.08; mt.envMapIntensity = 1.4; }
      else if (/Brick|Concrete|Trim|Ornament/.test(mt.name) && !mt.userData.grime) { mt.userData.grime = true; weather(mt); }
      parts.push({ geometry: geo, material: mt }); });
    mods[node.name] = parts; }
  ready['kit-city'] = { name: 'kit-city', mods }; for (const w of kitWait.splice(0)) w(ready['kit-city']); }, e => console.warn('city kit failed', e))).catch(e => console.warn('city kit failed', e));
export function onKit(cb) { if (ready['kit-city'] && ready['kit-city'].mods) cb(ready['kit-city']); else if (src['kit-city']) kitWait.push(cb); }
export const hasKit = () => !!src['kit-city'];
// The Strider (AnyMachine's Stilt walker, MIT): a rigid-part rig animated by its nodes, so it is cloned plainly per use.
const striderWait = [];
if (src.strider) load(src.strider).then(buf => gltf().parse(buf, '', g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = 4; } });
  const box = new THREE.Box3().setFromObject(g.scene); ready.strider = { name: 'strider', scene: g.scene, make: () => cloneSkinned(g.scene), clips: g.animations, h: box.max.y - box.min.y, y0: box.min.y }; for (const w of striderWait.splice(0)) w(ready.strider); }, e => { console.warn('strider failed', e); ready.strider = { name: 'strider' }; }));
export function onStrider(cb) { if (ready.strider && ready.strider.scene) cb(ready.strider); else if (src.strider) striderWait.push(cb); }
export const hasStrider = () => !!src.strider;
export function onTree(name, cb) { if (ready[name] && ready[name].parts) cb(ready[name]); else if (src[name]) (treeWait[name] = treeWait[name] || []).push(() => cb(ready[name])); }
// A copy standing on its base at the origin, scaled per axis.
function standing(S, sx, sy, sz) { const inner = S.scene.clone(), holder = new THREE.Group(); inner.position.set(-(S.box.min.x + S.box.max.x) / 2, -S.box.min.y, -(S.box.min.z + S.box.max.z) / 2); holder.add(inner); holder.scale.set(sx, sy, sz); return holder; }
// Swap a code-built set piece for its scan. parent lets the scan ride a moving joint (the turret's head).
export const ROTOR = { value: 0 }; // main rotor angle of the Goshawk
export function dressStatic(m, name, height, yaw, parent) { if (!src[name]) return; const go = () => { const S = ready[name]; if (!S || m.userData.scan) return; m.traverse(o => { if (o.isMesh) o.visible = false; });
    const k = height / S.size.y, h = standing(S, k, k, k); h.rotation.y = yaw || 0; if (name === 'goshawk') h.traverse(o => { if (o.isMesh) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox, cut = bb.min.y + (bb.max.y - bb.min.y) * 0.84, p = g.attributes.position; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.count; i++) if (p.getY(i) > bb.min.y + (bb.max.y - bb.min.y) * 0.955) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); }
      const mt = o.material.clone(), C = new THREE.Vector2((x0 + x1) / 2, (z0 + z1) / 2); mt.onBeforeCompile = sh => { sh.uniforms.uSpin = ROTOR; sh.uniforms.uCut = { value: cut }; sh.uniforms.uC = { value: C }; sh.vertexShader = 'uniform float uSpin; uniform float uCut; uniform vec2 uC;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n if (position.y > uCut) { vec2 dd = transformed.xz - uC; float cs = cos(uSpin), sn = sin(uSpin); transformed.xz = uC + vec2(cs * dd.x - sn * dd.y, sn * dd.x + cs * dd.y); }'); }; mt.customProgramCacheKey = () => 'rotor'; o.material = mt; } }); const host = parent || m; m.updateWorldMatrix(true, true); if (host !== m) { host.getWorldPosition(_p); m.worldToLocal(_p); h.position.set(-_p.x, -_p.y, -_p.z); } host.add(h); m.userData.scan = h; };
  if (ready[name]) go(); else (statWait[name] || (statWait[name] = [])).push(go); }
// A scanned building sized for a lot: along the street and back from it. Returns null until the scans are loaded.
export function scanBuilding(along, deep, r, pick, tall) { const all = STATIC.filter(n => n.startsWith('bld-') && ready[n]); if (all.length < 3) return null; const sub = pick ? all.filter(n => pick.indexOf(n) >= 0) : all, have = sub.length ? sub : all; tall = tall || 1; const S = ready[have[Math.floor(r() * have.length)]], k = Math.min(along / S.size.x, deep / S.size.z), kx = Math.min(along / S.size.x, k * 1.25), kz = Math.min(deep / S.size.z, k * 1.25);
  return { obj: standing(S, kx, k * 1.1 * tall, kz), w: S.size.x * kx, d: S.size.z * kz, h: S.size.y * k * 1.1 * tall, name: S.name }; }

// Street props: a scan standing in for a code-built prop of the same kind, matched to its length (or height) and long axis.
const PROP = { car: ['prop-sedan', 'len', 4.7, 'z', [0xffffff, 0xd9c2ae, 0xa9b6c8, 0x8e8e8e, 0xc9a09a]], carWreck: ['prop-sedan-burned', 'len', 4.7, 'z'], truck: ['prop-van', 'len', 5.7, 'z', [0xffffff, 0xcfd6c4, 0xb8b8b8]], bus: ['prop-bus', 'len', 10.6, 'z'], barrier: ['prop-barrier', 'len', 2.7, 'z'], dumpster: ['prop-dumpster', 'len', 2.1, 'x'], rubble: ['prop-rubble', 'len', 2.8, 'x'], streetLight: ['prop-streetlight', 'h', 7.2], trafficLight: ['prop-signal', 'h', 6.6], shelter: ['prop-shelter', 'len', 4.2, 'x'], brokenWall: ['prop-wall', 'len', 5, 'x'] }, tints = {};
export function scanProp(name, r) { const P = PROP[name], S = P && ready[P[0]]; if (!S) return null; const longX = S.size.x >= S.size.z, k = P[1] === 'h' ? P[2] / S.size.y : P[2] / Math.max(S.size.x, S.size.z), h = standing(S, k, k, k), out = new THREE.Group();
  if (P[1] === 'len' && longX !== (P[3] === 'x')) h.rotation.y = Math.PI / 2; if (P[4]) { const c = P[4][Math.floor((r ? r() : Math.random()) * P[4].length)]; if (c !== 0xffffff) { const key = P[0] + c; h.traverse(o => { if (o.isMesh) o.material = tints[key] || (tints[key] = Object.assign(o.material.clone(), { color: new THREE.Color(c) })); }); } }
  out.add(h); return out; }
