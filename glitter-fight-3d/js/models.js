// Characters and props, all built in code: Smashy, the Cloud Queen and King, rock minions, rocks, tiles.
'use strict';
{
  const GF = window.GF, V = GF.V, { place, merge, tint, TAU } = GF;

  // ---------- rock pieces ----------
  const hash = (x, y, z, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 53.3) * 43758.5453; return n - Math.floor(n); };
  const STONE = [0xb3a588, 0x9c8f75, 0xc4b698, 0x8d826c], MOSS = [0x86b544, 0xa0cc55, 0x6fa03a];
  // Turns any geometry into chipped stone: nudged corners, flat faces, a random shade per face, moss on top.
  function stone(g, seed, jitter, moss = .5) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = [Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)];
      p.setXYZ(i, x + (hash(...k, seed) - .5) * jitter, y + (hash(...k, seed + 1) - .5) * jitter, z + (hash(...k, seed + 2) - .5) * jitter);
    }
    if (g.index) g = g.toNonIndexed();
    g.computeVertexNormals();
    const n = g.attributes.normal, q = g.attributes.position, col = new Float32Array(q.count * 3), c = new THREE.Color();
    for (let f = 0; f < q.count; f += 3) {
      const h = hash(f, seed, 3, 7), up = n.getY(f);
      c.setHex(up > .38 && hash(f, seed, 9, 2) < moss * (up > .7 ? 1.2 : .7) ? MOSS[(h * 3) | 0] : STONE[(h * 4) | 0]);
      c.multiplyScalar(.9 + h * .25);
      for (let k = 0; k < 3; k++) { col[(f + k) * 3] = c.r; col[(f + k) * 3 + 1] = c.g; col[(f + k) * 3 + 2] = c.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }
  const block = (w, h, d, seed, moss) => {
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position, v = V();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const s = v.clone().normalize().multiplyScalar(.68);
      v.lerp(s, .42); p.setXYZ(i, v.x * w, v.y * h, v.z * d);
    }
    return stone(g, seed, Math.min(w, h, d) * .16, moss);
  };
  const boulder = (r, seed, moss) => stone(new THREE.IcosahedronGeometry(r, 1), seed, r * .3, moss);
  const stoneMat = () => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(.13,.12,.17);'); }; m.customProgramCacheKey = () => 'stone'; return m; };
  const shadow = o => { o.traverse(m => { if (m.isMesh && !m.userData.noShadow) { m.castShadow = true; } }); return o; };
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
  const group = (x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); return o; };
  GF.boulder = boulder; GF.stoneMat = stoneMat; GF.shadowed = shadow;

  // ---------- Smashy ----------
  const S2 = [-1, 1];
  // Which Smashy to use: 'meshy' (Jordan's own sculpt, minions too) or 'sculpt' (the ones built in code)
  GF.SMASHY = 'meshy';
  const useRock = () => GF.SMASHY === 'meshy' && window.GF_RIG && GF_RIG.smashy;
  // awake, blink, angry, happy. Red = lava, green = hotter middle, black = charred rim
  let eyeT; const eyeTex = () => eyeT = eyeT || GF.canvasTex(2048, 256, g => {
    for (let k = 0; k < 4; k++) for (const s of S2) {
      g.save(); g.translate(k * 512 + 256 + s * 154, 128); g.beginPath(); g.rect(-100, -128, 200, 256); g.clip(); g.scale(s, 1); g.lineCap = 'round'; g.lineJoin = 'round';
      if (k === 0 || k === 2) {   // slanted and heavy-lidded; angry is narrower
        const shape = () => { g.beginPath(); k ? (g.moveTo(-80, -6), g.quadraticCurveTo(-30, 8, 72, -34), g.quadraticCurveTo(86, 30, 18, 46), g.quadraticCurveTo(-58, 50, -80, -6)) : (g.moveTo(-80, -10), g.quadraticCurveTo(-46, -44, 66, -52), g.quadraticCurveTo(92, 22, 26, 54), g.quadraticCurveTo(-58, 62, -80, -10)); g.closePath(); };
        shape(); g.fillStyle = '#000'; g.fill(); g.lineWidth = 20; g.strokeStyle = '#000'; g.stroke(); shape(); g.fillStyle = '#f00'; g.fill(); g.clip(); const r = g.createRadialGradient(0, 4, 4, 0, 4, 66); r.addColorStop(0, '#ffff00'); r.addColorStop(.45, '#ff7000'); r.addColorStop(1, '#ff0000'); g.fillStyle = r; g.fillRect(-100, -128, 200, 256);
      } else { g.beginPath(); k === 1 ? (g.moveTo(-60, 0), g.quadraticCurveTo(0, 26, 60, 0)) : (g.moveTo(-58, 26), g.quadraticCurveTo(0, -52, 58, 26)); g.lineWidth = 36; g.strokeStyle = '#000'; g.stroke(); g.lineWidth = k === 1 ? 10 : 18; g.strokeStyle = '#ff9000'; g.stroke(); }
      g.restore();
    }
  });
  const rockRig = (name, o) => { const off = { value: new THREE.Vector2(0, .25) }, mat = GF.hero({ grain: .85, gscale: .42, unit: 3, rock: true, rim: .55, lift: .1, side: name === 'smashy' ? THREE.DoubleSide : THREE.FrontSide, decal: { tex: eyeTex(), rect: new THREE.Vector4(-.24, .358, .48, .18), off, glow: .85, lava: true }, ...o }), r = GF.rig(name, mat); r.mesh.castShadow = r.mesh.receiveShadow = true;
    { const mo = mesh(new THREE.SphereGeometry(1, 18, 12), GF.basic(0x2a0a0c), 0, -.125, .27); mo.scale.set(.27, .09, .07); r.bones.head.add(mo); const tg = mesh(new THREE.SphereGeometry(1, 14, 10), GF.lam(0xc2485a), 0, -.05, .13); tg.scale.set(.15, .035, .11); r.bones.jaw.add(tg); }
     r.mesh.onBeforeRender = () => { const u = mat.userData.nm; if (u) { u.value.copy(r.mesh.normalMatrix); mat.uniformsNeedUpdate = true; } }; return { ...r, mat, off }; };
  function makeRockSmashy() {
    const root = group(), body = group(), U = { uG: { value: 0 }, uT: GF.time }, k = 3.05, { mesh: sk, bones, mat, off } = rockRig('smashy', { glitter: U.uG }); root.add(body); body.add(sk); sk.scale.setScalar(k); sk.position.y = .822 * k;
    const sockets = S2.map(s => { const g = GF.glow(0xff5a10, .46, .5); g.position.set(s * .15, .03, .37); bones.head.add(g); return g; });
    const hammer = group(-.6 + .72, -.46 + .17, .1 + .02); bones.handR.add(hammer); hammer.scale.setScalar(.92 / k); hammer.rotation.set(1.25, 0, -.12); const hm = GF.heroMesh(GF.geo('smashy', 'hammer'), GF.hero({ grain: .4, gscale: .7, rim: .5 })); hm.castShadow = true; hammer.add(hm);
    return { root, body, bones, hammer, sockets, off, mat, rock: true, skin: sk, glow: { color: new THREE.Color() }, glitter: U, phase: 0, blink: 2, move: 0, raise: 0, giggle: 0, dance: 0, flash: 0, flail: 0, roar: 0, sit: 0 };
  }
  function poseRockSmashy(m, dt, t) {
    m.phase += dt * (3.2 + m.move * 2.6); const b = m.bones, w = m.move, s = Math.sin(m.phase), c = Math.cos(m.phase), idle = Math.sin(t * 1.8), g = m.giggle * Math.sin(t * 34), d = m.dance, set = (k, x = 0, y = 0, z = 0) => b[k].rotation.set(x, y, z), rest = (k, y = 0) => { b[k].position.copy(b[k].userData.rest); b[k].position.y += y; };
    m.body.position.y = Math.abs(c) * .2 * w + g * .08 + d * Math.abs(Math.sin(t * 7)) * .55 - m.sit * .5; m.body.rotation.z = s * .09 * w + d * Math.sin(t * 7) * .16 + m.giggle * Math.sin(t * 9) * .08; m.body.rotation.x = w * .04 - m.sit * .22;
    set('hips', 0, s * .1 * w, 0); set('chest', idle * .012 + w * .05 - m.raise * .2 - m.roar * .22 - m.flail * .28, -s * .2 * w + d * Math.sin(t * 3.5) * .3, 0); rest('chest', idle * .006 + g * .008);
    const open = Math.max(m.roar, m.giggle * (.55 + .45 * Math.sin(t * 30)), d * (.6 + .3 * Math.sin(t * 14)), m.flail * .7); set('head', -m.roar * .22 - m.giggle * .12 + idle * .02 + m.raise * .12, s * .08 * w, m.giggle * Math.sin(t * 9) * .08 + d * Math.sin(t * 7) * .1); set('jaw', open * .3); rest('jaw', -open * .075);
    for (const a of S2) {
      const R = a < 0, k = R ? 'R' : 'L', h = R ? m.raise : m.raise * .6;
      set('arm' + k, s * a * .5 * w - h * 2.55 + m.giggle * .35 - m.flail * (1.5 + Math.sin(t * 22 + a) * .7) - d * 2.2 - m.roar * .25 - m.sit * .4, 0, a * (.02 + idle * .02 + m.roar * .45 + m.flail * .5 + h * -.12 + d * (.2 + Math.sin(t * 7) * .25)) - a * m.giggle * .3);
      set('fore' + k, -.08 - w * .14 - h * .35 - m.giggle * .9 - m.roar * .3 - d * .25, 0, -a * (m.roar * .25)); set('hand' + k, h * .2 + m.giggle * .3, 0, 0);
      const q = s * a, up = Math.max(0, q); set('leg' + k, -q * .5 * w - m.sit * 1.25 - m.flail * .5 * Math.sin(t * 20 + a) - d * Math.max(0, Math.sin(t * 7) * a) * .5, 0, 0); set('shin' + k, up * .6 * w + m.sit * .25 + d * Math.max(0, Math.sin(t * 7) * a) * .6); set('foot' + k, q * .1 * w + m.sit * .3); rest('leg' + k, up * .06 * w);
    }
    m.blink -= dt; if (m.blink < 0) m.blink = GF.fr(2, 5); m.off.value.x = m.giggle > .4 || d > .4 ? 3 : m.raise > .3 || m.roar > .3 ? 2 : m.blink < .14 ? 1 : 0; const lit = m.off.value.x === 1 || m.off.value.x === 3 ? .1 : .4 + Math.sin(t * 3) * .08 + m.raise * .35; m.sockets.forEach(q => q.material.opacity = lit);
    m.flash = Math.max(0, m.flash - dt * 3.2); m.mat.emissive.setRGB(m.flash * .9, m.flash * .45, m.flash * .8);
    const gl = m.glitter.uG.value, fx = GF.world.fx; if (gl > .03 && fx) for (m.glint = (m.glint || 0) + dt * 70 * gl; m.glint > 1; m.glint--) {   // star glints that pop on his glitter
      const at = m.skin.geometry.attributes.position, i = (Math.random() * at.count) | 0; glv.fromBufferAttribute(at, i); m.skin.applyBoneTransform(i, glv); m.skin.localToWorld(glv); const to = gld.copy(GF.world.camera.position).sub(glv).normalize(); fx.add(glv.x + to.x * .7, glv.y + to.y * .7, glv.z + to.z * .7, 0, .25, 0, GF.fr(.3, .7), GF.fr(.9, 2.3), GF.RAINBOW[(Math.random() * GF.RAINBOW.length) | 0], 0, 0);
    }
  }
  const glv = new THREE.Vector3(), gld = new THREE.Vector3();
  function makeRockMinion() {
    const root = group(), body = group(0, .62, 0), k = .86, { mesh: sk, bones, mat, off } = rockRig('minion', { gscale: .6 }); root.add(body); body.add(sk); sk.scale.setScalar(k); sk.position.y = .822 * k - .62; const gl = S2.map(s => { const g = GF.glow(0xff5a10, .44, .45); g.position.set(s * .15, .03, .37); bones.head.add(g); return g; }), dummy = () => ({ position: V() });
    let kick = 0; const pose = (m, dt, t) => {   // the same body language as big Smashy, only faster and sillier
      const run = m.st === 'chase' ? 1 : 0, wind = GF.damp(pose.w || 0, m.st === 'wind' ? 1 : 0, 14, dt), lun = GF.damp(pose.l || 0, m.st === 'lunge' ? 1 : 0, 18, dt), diz = m.st === 'dizzy' ? 1 : 0, ch = m.st === 'cheer' ? 1 : 0; pose.w = wind; pose.l = lun; const s = Math.sin(m.ph), set = (b, x = 0, y = 0, z = 0) => bones[b].rotation.set(x, y, z);
      set('chest', wind * -.25 + lun * .15, -s * .25 * run, 0); set('head', diz * .15 - wind * .1, 0, diz * Math.sin(t * 12) * .15); set('jaw', wind * .3 + ch * .35 + lun * .25);
      for (const a of S2) { const q = a < 0 ? 'R' : 'L'; set('arm' + q, s * a * .8 * run - wind * 2.3 - lun * 1.7 - ch * 2.6, 0, a * (.05 + ch * Math.sin(m.ph * 2) * .3 + diz * .3)); set('fore' + q, -.3 - run * .5 - wind * .4); set('leg' + q, -s * a * .85 * run + lun * .5 * a); set('shin' + q, Math.max(0, s * a) * .9 * run); set('foot' + q, 0); }
      off.value.x = diz || ch ? 3 : wind > .4 || lun > .4 ? 2 : (t + m.ph0 * 3) % 3.2 < .12 ? 1 : 0; gl.forEach(g => g.material.opacity = off.value.x & 1 ? .08 : .4 + wind * .4);
    };
    return { root, body, feet: S2.map(dummy), arms: S2.map(dummy), mat, bones, pose };
  }
  GF.makeSmashy = () => {
    if (useRock()) return makeRockSmashy();
    const root = group(), U = { uG: { value: 0 }, uT: GF.time }, mat = GF.hero({ grain: .75, gscale: .55, rim: .6, lift: .1, glitter: U.uG }), leaf = GF.hero({ rim: .3, side: THREE.DoubleSide, env: .4 });
    const glow = new THREE.MeshBasicMaterial({ color: 0xff8a1f }), eye = new THREE.MeshBasicMaterial({ color: 0xffc233 });
    const add = (parent, part, flip) => { for (const k of [part, part + '_f']) { const g = GF.geo('smashy', k); if (!g) continue; const m = GF.heroMesh(g, k === part ? mat : leaf); if (flip) m.scale.x = -1; if (k !== part) m.userData.noShadow = true; parent.add(m); } };
    const body = group(0, 2.15, 0); root.add(body); add(body, 'body');
    const torso = group(0, 1.05, 0); body.add(torso); add(torso, 'torso');
    // warm light deep between the rocks
    for (const [p, x, y, z, a, b, c] of [[torso, 0, .5, .3, .62, .5, .45], [body, 0, .5, .1, .72, .5, .45]]) { const o = mesh(new THREE.SphereGeometry(1, 12, 8), glow, x, y, z); o.scale.set(a, b, c); o.userData.noShadow = true; p.add(o); }
    const head = group(0, 1.22, .66); head.scale.setScalar(1.2); torso.add(head); add(head, 'head');
    const jaw = group(0, 0, .1); head.add(jaw); add(jaw, 'jaw');
    const mouth = mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0x2a0f06 }), 0, .0, .34); mouth.scale.set(.32, .14, .2); mouth.userData.noShadow = true; head.add(mouth);
    const eyes = [], sockets = [];
    for (const s of S2) {
      const e = mesh(new THREE.SphereGeometry(.115, 14, 10), eye, s * .265, .345, .455); e.scale.set(1.25, .8, .7); e.rotation.z = s * .14; e.userData.noShadow = true; head.add(e); eyes.push(e);
      const p = mesh(new THREE.SphereGeometry(.042, 10, 8), GF.basic(0x5a1f00), s * .25, .345, .535); p.scale.z = .5; p.userData.noShadow = true; head.add(p); eyes.push(p);
      const g = GF.glow(0xff9a2a, .95, .55); g.position.set(s * .27, .345, .62); head.add(g); sockets.push(g);
    }
    const arms = S2.map(s => { const sh = group(s * 1.72, 1.1, 0); torso.add(sh); add(sh, 'armU', s < 0); const el = group(s * .26, -1.2, 0); sh.add(el); add(el, 'armF', s < 0); return { sh, el, s }; });
    const hammer = group(0, -1.52, .3); arms[0].el.add(hammer); hammer.rotation.x = 1.25; hammer.add(GF.heroMesh(GF.geo('smashy', 'hammer'), GF.hero({ grain: .4, gscale: .7, rim: .5 })));
    const legs = S2.map(s => { const hip = group(s * .72, 2.1, 0); root.add(hip); add(hip, 'legU', s < 0); const kn = group(0, -.95, 0); hip.add(kn); add(kn, 'legL', s < 0); return { hip, kn, s }; });
    shadow(root); root.traverse(o => { if (o.isMesh && !o.userData.noShadow) o.receiveShadow = true; });
    root.scale.setScalar(.92);
    return {
      root, body, torso, head, jaw, mouth, arms, legs, hammer, glow, eye, eyes, sockets, glitter: U,
      mat, phase: 0, move: 0, raise: 0, giggle: 0, dance: 0, flash: 0, flail: 0, roar: 0, sit: 0
    };
  };
  // Pose Smashy each frame from a few 0..1 mood values.
  GF.poseSmashy = (m, dt, t) => {
    if (m.rock) return poseRockSmashy(m, dt, t);
    m.phase += dt * (3.2 + m.move * 2.6);
    const w = m.move, s = Math.sin(m.phase), c = Math.cos(m.phase), idle = Math.sin(t * 1.8);
    const g = m.giggle * Math.sin(t * 34) * .09, d = m.dance;
    m.body.position.y = 2.15 + Math.abs(c) * .22 * w + idle * .04 + g + d * Math.abs(Math.sin(t * 7)) * .45 - m.sit * 1.25;
    m.body.rotation.z = s * .1 * w + d * Math.sin(t * 7) * .22 + m.giggle * Math.sin(t * 9) * .1;
    m.body.rotation.x = .06 + w * .08 - m.raise * .16 - m.roar * .2 - m.flail * .3;
    m.torso.rotation.y = -s * .16 * w + d * Math.sin(t * 3.5) * .4;
    m.head.rotation.x = -m.roar * .35 - m.giggle * .3 + idle * .03; m.head.rotation.z = m.giggle * Math.sin(t * 9) * .18 + d * Math.sin(t * 7) * .2;
    const open = Math.max(m.roar, m.giggle * (.6 + .4 * Math.sin(t * 30)), d * .8);
    m.jaw.position.y = -open * .2; m.jaw.rotation.x = open * .3; m.mouth.scale.y = .14 + open * .12; m.mouth.position.y = -open * .08; m.sockets.forEach(g => g.material.opacity = .45 + Math.sin(t * 3) * .08 + m.raise * .4);
    m.arms.forEach(a => {
      const h = a.s < 0 ? m.raise : m.raise * .55; // hammer arm lifts higher
      a.sh.rotation.x = s * a.s * .55 * w - h * 2.7 + m.giggle * .6 - m.flail * (1.6 + Math.sin(t * 22 + a.s) * .7) - d * 2.4 - m.roar * .2 + m.sit * -.5;
      a.sh.rotation.z = a.s * (.14 + m.roar * .7 + m.flail * .8 + d * .4 + Math.sin(t * 7) * d * .3) - a.s * m.giggle * .45;
      a.el.rotation.x = -.3 - w * .15 - h * .5 - m.giggle * 1.3;
    });
    m.legs.forEach(l => {
      const k = s * l.s;
      l.hip.rotation.x = -k * .6 * w - m.sit * 1.5 - m.flail * .5 * Math.sin(t * 20 + l.s); l.kn.rotation.x = Math.max(0, k) * .7 * w + m.sit * .2 + d * .2;
      l.hip.position.y = 2.1 + Math.max(0, k) * .22 * w + d * Math.max(0, Math.sin(t * 7) * l.s) * .5 - m.sit * 1.25;
    });
    m.flash = Math.max(0, m.flash - dt * 3.2);
    m.mat.emissive.setRGB(m.flash * .9, m.flash * .45, m.flash * .8);
  };

  // ---------- the Queen and the King ----------
  const HAIR_N = 12, LOCKS = [0xe3c9ff, 0xff3f74, 0xff7f22, 0xffd21f, 0x3fd46a, 0x24aaff, 0x4c5cff, 0xa845ff, 0xff9fdf], RSEG = (HAIR_N - 1) * 2 + 1, RSIDE = 6;
  // the face is painted on a canvas and projected onto the sculpted head: open, blink, happy, dizzy
  const FACE = 512, faceTex = {};
  function paintFace(king) {
    if (faceTex[king]) return faceTex[king];
    const t = GF.canvasTex(FACE * 4, FACE, g => {
      for (let k = 0; k < 4; k++) {
        g.save(); g.translate(k * FACE, 0); g.beginPath(); g.rect(0, 0, FACE, FACE); g.clip(); const X = x => (x + .26) / .52 * FACE, Y = y => (1 - (y + .32) / .52) * FACE, U = FACE / .52;
        for (const s of S2) {
          const cx = X(s * .118), cy = Y(.0), bl = g.createRadialGradient(X(s * .165), Y(-.092), 2, X(s * .165), Y(-.092), U * .062); bl.addColorStop(0, king ? 'rgba(255,170,200,.5)' : 'rgba(255,140,190,.72)'); bl.addColorStop(1, 'rgba(255,140,190,0)'); g.fillStyle = bl; g.fillRect(0, 0, FACE, FACE);
          g.save(); g.translate(cx, cy); g.scale(s, 1); g.rotate(-.07); g.scale(U * .00122, U * .00126); // eye space: thousandths of a unit, +x is outward
          g.lineCap = g.lineJoin = 'round';
          if (!king) { const sh = g.createRadialGradient(6, -22, 4, 6, -14, 62); sh.addColorStop(0, 'rgba(190,110,235,.75)'); sh.addColorStop(.6, 'rgba(255,140,215,.38)'); sh.addColorStop(1, 'rgba(255,140,215,0)'); g.fillStyle = sh; g.fillRect(-70, -80, 150, 110); }
          const lid = () => { g.beginPath(); g.moveTo(-50, 10); g.bezierCurveTo(-34, -34, 22, -46, 54, -10); }, eyeShape = () => { lid(); g.bezierCurveTo(40, 26, -22, 34, -50, 10); g.closePath(); };
          if (k === 0 || k === 3) {
            eyeShape(); g.fillStyle = '#fbfdff'; g.fill(); g.save(); g.clip();
            const ig = g.createLinearGradient(0, -36, 0, 34); ig.addColorStop(0, king ? '#16306e' : '#3a1a86'); ig.addColorStop(.5, king ? '#2f7fe0' : '#7d4be6'); ig.addColorStop(1, king ? '#8fe6ff' : '#ff9be8'); g.fillStyle = ig; g.beginPath(); g.ellipse(-1, -5, 28, 32, 0, 0, TAU); g.fill(); g.lineWidth = 4; g.strokeStyle = king ? '#122456' : '#2b1262'; g.stroke();
            g.fillStyle = '#150a38'; g.beginPath(); g.ellipse(-1, -7, 13, 16, 0, 0, TAU); g.fill();
            const sd = g.createLinearGradient(0, -42, 0, -8); sd.addColorStop(0, 'rgba(40,30,110,.55)'); sd.addColorStop(1, 'rgba(40,30,110,0)'); g.fillStyle = sd; g.fillRect(-60, -50, 130, 50);
            g.fillStyle = '#fff'; g.beginPath(); g.arc(-10 * s, -18, 9, 0, TAU); g.arc(10 * s, 7, 4.5, 0, TAU); g.fill(); g.restore();
            g.strokeStyle = '#2a1b5c'; g.lineWidth = king ? 8 : 10; lid(); g.stroke(); if (!king) { g.lineWidth = 6.5; for (const [a, b, c, d] of [[54, -10, 74, -26], [43, -24, 60, -44], [28, -34, 38, -54]]) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2 + 3, b, c, d); g.stroke(); } }
            g.lineWidth = 3; g.strokeStyle = 'rgba(70,50,140,.6)'; g.beginPath(); g.moveTo(-40, 16); g.bezierCurveTo(-18, 32, 34, 25, 50, -4); g.stroke();
          } else {
            g.strokeStyle = '#2a1b5c'; g.lineWidth = 10; g.beginPath(); if (k === 1) { g.moveTo(-48, 2); g.bezierCurveTo(-24, 24, 30, 22, 54, -4); } else { g.moveTo(-46, 12); g.bezierCurveTo(-26, -28, 28, -30, 52, 8); } g.stroke(); if (!king) { g.lineWidth = 6; for (const [a, b, c, d] of [[54, -2, 72, k === 1 ? 6 : -10], [40, 10, 54, k === 1 ? 24 : -26]]) { g.beginPath(); g.moveTo(a, b - (k === 2 ? 14 : 0)); g.lineTo(c, d); g.stroke(); } }
          }
          if (!king) { g.strokeStyle = '#6a63b8'; g.lineWidth = 9; const up = k === 2 ? -10 : k === 3 ? 4 : 0; g.beginPath(); g.moveTo(-44, -58 + up + (k === 3 ? -14 : 0)); g.quadraticCurveTo(8, -92 + up, 62, -58 + up); g.stroke(); }
          g.restore();
        }
        if (!king) {
          const lx = X(0), ly = Y(-.168), w = U * .056, h = U * .001; const lg = g.createLinearGradient(0, ly - 14 * h, 0, ly + 26 * h); lg.addColorStop(0, '#c43f86'); lg.addColorStop(1, '#ff8fc0'); g.fillStyle = lg;
          if (k === 2) { g.fillStyle = '#7a1f52'; g.beginPath(); g.moveTo(lx - w, ly - 6 * h); g.quadraticCurveTo(lx, ly + 2 * h, lx + w, ly - 6 * h); g.quadraticCurveTo(lx, ly + 62 * h, lx - w, ly - 6 * h); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(lx - w * .75, ly - 1 * h); g.quadraticCurveTo(lx, ly + 5 * h, lx + w * .75, ly - 1 * h); g.quadraticCurveTo(lx, ly + 18 * h, lx - w * .75, ly - h); g.fill(); g.strokeStyle = '#d8579a'; g.lineWidth = 6 * h; g.beginPath(); g.moveTo(lx - w, ly - 6 * h); g.quadraticCurveTo(lx, ly + 62 * h, lx + w, ly - 6 * h); g.stroke(); }
          else if (k === 3) { g.fillStyle = '#7a1f52'; g.beginPath(); g.ellipse(lx, ly + 4 * h, 17 * h, 21 * h, 0, 0, TAU); g.fill(); g.lineWidth = 6 * h; g.strokeStyle = '#e06aa8'; g.stroke(); }
          else { g.beginPath(); g.moveTo(lx - w, ly - 4 * h); g.quadraticCurveTo(lx - 24 * h, ly - 17 * h, lx - 10 * h, ly - 14 * h); g.quadraticCurveTo(lx, ly - 8 * h, lx + 10 * h, ly - 14 * h); g.quadraticCurveTo(lx + 24 * h, ly - 17 * h, lx + w, ly - 4 * h); g.quadraticCurveTo(lx, ly + 48 * h, lx - w, ly - 4 * h); g.fill(); g.strokeStyle = '#8c2560'; g.lineWidth = 3.5 * h; g.beginPath(); g.moveTo(lx - w, ly - 4 * h); g.quadraticCurveTo(lx - 20 * h, ly + 7 * h, lx, ly + 1 * h); g.quadraticCurveTo(lx + 20 * h, ly + 7 * h, lx + w, ly - 4 * h); g.stroke(); g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(lx - 8 * h, ly + 13 * h, 13 * h, 3.5 * h, 0, 0, TAU); g.fill(); }
        }
        g.restore();
      }
    });
    t.anisotropy = 4; return faceTex[king] = t;
  }
  // gold scrollwork on night-sky silk
  const scroll = (g, x, y, r, d, a) => { g.beginPath(); for (let i = 0; i <= 30; i++) { const k = i / 30, q = r * (1 - k * .86), b = a + d * k * 8.6; i ? g.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q) : g.moveTo(x + Math.cos(b) * q, y + Math.sin(b) * q); } g.stroke(); };
  const capeTex = king => GF.canvasTex(1024, 1024, (g, w) => {
    const gr = g.createLinearGradient(0, 0, w * .25, w); (king ? ['#eaf4ff', '#aecbff', '#7d9bf0', '#6a72dc'] : ['#ecd9ff', '#b795ff', '#7f74f5', '#b65fe0']).forEach((c, i) => gr.addColorStop(i / 3, c)); g.fillStyle = gr; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 26; i++) { const x = (i + .5) / 26 * w; const f = g.createLinearGradient(x - 22, 0, x + 22, 0), a = .10 + .12 * hash(i, 4, 0, 0); f.addColorStop(0, 'rgba(60,40,140,0)'); f.addColorStop(.5, i % 2 ? `rgba(60,40,140,${a})` : `rgba(255,255,255,${a * 1.3})`); f.addColorStop(1, 'rgba(60,40,140,0)'); g.fillStyle = f; g.fillRect(x - 22, 0, 44, w); }
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${.3 + .6 * hash(i, 5, 0, 0)})`; GF.star(g, hash(i, 1, 0, 0) * w, hash(i, 2, 0, 0) * w, 2 + 9 * Math.pow(hash(i, 3, 0, 0), 4), 4, .28); g.fill(); }
    for (const [c, lw, o] of [['rgba(70,30,60,.45)', 17, 5], ['#c9872c', 15, 0], ['#ffd97a', 9, -1], ['#fff3c4', 3, -3]]) {
      g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; const p = v => v + o;
      g.strokeRect(p(26), p(-60), w - 52, w + 34); g.lineWidth = lw * .55; g.strokeRect(p(58), p(-60), w - 116, w + 2); g.lineWidth = lw * .8;
      for (let i = 0; i < 6; i++) { const x = 145 + i * 147; scroll(g, p(x), p(w - 128), 44, i % 2 ? 1 : -1, Math.PI * .5); scroll(g, p(x + 62), p(w - 172), 27, i % 2 ? -1 : 1, Math.PI * .5); }
      for (const sx of [0, 1]) for (let i = 0; i < 5; i++) { const y = 150 + i * 150, x = sx ? w - 112 : 112; scroll(g, p(x), p(y), 32, sx ? -1 : 1, sx ? 0 : Math.PI); scroll(g, p(sx ? x - 26 : x + 26), p(y + 62), 20, sx ? 1 : -1, sx ? 0 : Math.PI); }
      const c0 = w / 2, y0 = w * .52; for (const s of S2) { scroll(g, p(c0 + s * 78), p(y0), 62, s, s > 0 ? Math.PI : 0); scroll(g, p(c0 + s * 60), p(y0 - 120), 44, -s, s > 0 ? Math.PI : 0); scroll(g, p(c0 + s * 52), p(y0 + 118), 38, s, s > 0 ? Math.PI : 0); }
      GF.star(g, p(c0), p(y0 - 6), 36, 4, .4); g.stroke();
    }
  });
  const CX = 12, CY = 12;
  // Which Queen to use: 'meshy' (Jordan's own sculpt) or 'sculpt' (the one built in code)
  GF.QUEEN = 'meshy';
  const MS = 1.52; let queenMat;
  function makeMeshyQueen() {
    const root = group(), body = group(); root.add(body); queenMat = queenMat || GF.hero({ sheen: .16, rim: .45, lift: .24, env: .8, flow: true, art: GF.imgTex('t_queen'), side: THREE.DoubleSide });
    const { mesh: sk, bones } = GF.rig('queen', queenMat); sk.scale.setScalar(MS); sk.position.set(.13 * MS, .953 * MS, -.14 * MS); sk.castShadow = sk.receiveShadow = true; body.add(sk);
    const gem = GF.glow(0xffc0f0, .8, .45); gem.position.set(-.2, .46, .08); bones.handR.add(gem); gem.scale.setScalar(.5); const cg = GF.glow(0xffc8f4, .55, .28); cg.position.set(0, .37, .12); bones.head.add(cg);
    const at = {}; GF_RIG.queen.bones.forEach(b => at[b[0]] = V(b[2], b[3], b[4])); const ends = { hair7: [.37, .02, -.24], lobe: [.27, .22, -.26], puff: [.13, .93, -.08], wing2: [.8, -.5, .08], tail: [.6, -.82, 0], capeR: [-.6, -.5, -.25], capeB: [-.1, -.74, -.2] };
    const sp = (k, next, ...o) => [bones[k], (next ? at[next].clone() : V(...ends[k])).sub(at[k]), ...o];   // spring, drag, gravity, breeze
    const springs = GF.springs([sp('hair1', 'hair2', 300, 7, .3, 1.2), sp('hair2', 'hair3', 190, 5.5, .6, 1.7), sp('hair3', 'hair4', 140, 4.8, .8, 2), sp('hair4', 'hair5', 110, 4.2, 1, 2.2), sp('hair5', 'hair6', 95, 3.8, .9, 2), sp('hair6', 'hair7', 85, 3.5, .8, 2), sp('hair7', null, 75, 3.2, .6, 2.1), sp('lobe', null, 90, 3.6, .8, 2),
      sp('capeC', 'capeB', 240, 8, 0, .6), sp('capeB', null, 120, 5, .4, 1.6), sp('capeR', null, 120, 5, .4, 1.6), sp('wing1', 'wing2', 160, 5.5, .5, 1.5), sp('wing2', null, 110, 4.4, .7, 2), sp('tail', null, 90, 3.8, .6, 2)]);
    return { root, body, bones, springs, gem, hair: group(), chain: [], king: false, meshy: true, phase: 0, wind: 0, lift: 0, cheer: 0 };
  }
  function poseMeshy(m, dt, t, st) {
    const b = m.bones, D = GF.damp, set = (k, x = 0, y = 0, z = 0) => b[k].rotation.set(x, y, z); m.phase += dt * (5 + st.speed * 10);
    const s = Math.sin(m.phase), c = Math.cos(m.phase), r = st.speed * (st.air ? 0 : 1), sw = m.swing = D(m.swing || 0, Math.min(1, Math.abs(Math.sin(m.root.rotation.y)) * 1.25), 6, dt), w = m.wind = D(m.wind, st.speed + (st.air < 0 ? .3 : 0), 5, dt), up = m.up = D(m.up || 0, st.air > 0 ? 1 : 0, 12, dt), dn = m.lift = D(m.lift, st.air < 0 ? 1 : 0, 12, dt), ch = m.cheer = D(m.cheer, st.cheer ? 1 : 0, 9, dt), idle = Math.sin(t * 2), W = (f, p, a) => Math.sin(t * f - p) * a;
    m.body.position.y = Math.abs(c) * .1 * r + (st.cheer ? Math.abs(Math.sin(t * 6)) * .12 : 0); m.body.rotation.x = r * .2 + dn * .16 - up * .1 + (st.stun ? Math.sin(t * 16) * .12 : 0); m.body.rotation.z = -s * .04 * r + (st.stun ? Math.cos(t * 13) * .16 : 0);
    set('hips', 0, s * .1 * r, idle * .012 * (1 - r)); set('chest', idle * .015, -s * .17 * r, 0); set('head', -r * .12 + idle * .015, s * .06 * r + Math.sin(t * .7) * .1 * (1 - r), st.stun ? Math.sin(t * 9) * .2 : Math.sin(t * .9) * .025);
    set('armR', s * .22 * r - up * .75 - ch * (.8 + W(11, 0, .12)) + dn * -.45, 0, -ch * .15 + idle * .02); set('foreR', -up * .35 - ch * .35 - r * .1); set('handR', up * .35 + ch * .5 + dn * .25 + r * .08);
    set('armL', -s * .42 * r - dn * .3, 0, up * .75 + ch * (1.25 + W(11, 1, .15)) + r * .1 + .02 * idle); set('foreL', -r * .35 - ch * .2, 0, ch * .5 + up * .25); set('handL', 0, 0, ch * .2);
    set('legR', -s * .52 * r - up * .5 - dn * .15); set('legL', s * .52 * r - up * .15 - dn * .3); set('shinR', Math.max(0, -c) * .85 * r + up * .7 + dn * .25); set('shinL', Math.max(0, c) * .85 * r + up * .35 + dn * .45);
    // hair and cape: they stream out to her side when she faces us, like in the card art, and trail behind when she turns
    set('hair1', 0, sw * .5 + w * .06, dn * .2); set('hair2', 0, sw * .5, dn * .24); set('hair3', 0, sw * .36, dn * .16); set('hair4', 0, sw * .16, 0); set('hair5'); set('hair6'); set('hair7'); set('lobe', 0, sw * .2, 0); set('puff');
    set('capeC', w * .2 + dn * .5); set('capeB', w * .2 + dn * .45); set('capeR', w * .12 + dn * .3, -w * .25, -dn * .35); set('wing1', w * .1, sw * .62, dn * .35); set('wing2', 0, sw * .5, dn * .3); set('tail', 0, sw * .3, 0); set('skirtL', s * .12 * r - dn * .1, sw * .2, dn * .2); set('skirtR', -s * .12 * r - dn * .1, -w * .12, -dn * .2);
    m.springs.step(m.root, dt, t, w * .6);
    m.gem.material.opacity = .4 + Math.sin(t * 4) * .12 + (st.air ? .3 : 0);
  }
  // Which King to use: 'meshy' (Jordan's own sculpt) or 'sculpt' (the one built in code)
  GF.KING = 'meshy';
  const KS = 1.6;
  function makeMeshyKing() {
    const root = group(), body = group(); root.add(body); const mat = GF.hero({ sheen: .14, rim: .45, lift: .24, env: .8, art: GF.imgTex('t_king'), side: THREE.DoubleSide });
    const { mesh: sk, bones } = GF.rig('king', mat); sk.scale.setScalar(KS); sk.position.set(-.03 * KS, .893 * KS, -.12 * KS); sk.castShadow = sk.receiveShadow = true; body.add(sk);
    const gem = GF.glow(0xbfe6ff, .9, .4); gem.position.set(.12, -.16, .06); bones.handL.add(gem); gem.scale.setScalar(.42); const cg = GF.glow(0xffe0f4, .55, .28); cg.position.set(0, .33, .1); bones.head.add(cg);
    const at = {}; GF_RIG.king.bones.forEach(b => at[b[0]] = V(b[2], b[3], b[4])); const ends = { capeB: [.03, -.8, -.5], tipR: [-.93, -.5, 0], tipL: [.96, -.5, 0], robeR: [-.26, -.6, .2], robeL: [.33, -.6, .2] };
    const sp = (k, next, ...o) => [bones[k], (next ? at[next].clone() : V(...ends[k])).sub(at[k]), ...o];   // spring, drag, gravity, breeze
    const springs = GF.springs([sp('capeC', 'capeM', 260, 9, 0, .4), sp('capeM', 'capeB', 180, 6.5, .2, 1), sp('capeB', null, 115, 4.8, .5, 1.7), sp('capeR', 'tipR', 150, 5.5, .4, 1.3), sp('tipR', null, 100, 4.2, .6, 2), sp('capeL', 'tipL', 150, 5.5, .4, 1.3), sp('tipL', null, 100, 4.2, .6, 2), sp('robeR', null, 260, 8, 0, .5), sp('robeL', null, 260, 8, 0, .5)]);
    return { root, body, bones, springs, gem, hair: group(), chain: [], king: true, meshy: true, phase: 0, wind: 0, lift: 0, cheer: 0 };
  }
  function poseMeshyKing(m, dt, t, st) {
    const b = m.bones, D = GF.damp, set = (k, x = 0, y = 0, z = 0) => b[k].rotation.set(x, y, z); m.phase += dt * (5 + st.speed * 9.4);
    const s = Math.sin(m.phase), c = Math.cos(m.phase), r = st.speed * (st.air ? 0 : 1), w = m.wind = D(m.wind, st.speed + (st.air < 0 ? .3 : 0), 5, dt), up = m.up = D(m.up || 0, st.air > 0 ? 1 : 0, 11, dt), dn = m.lift = D(m.lift, st.air < 0 ? 1 : 0, 12, dt), ch = m.cheer = D(m.cheer, st.cheer ? 1 : 0, 6, dt), idle = Math.sin(t * 1.8), W = (f, p, a) => Math.sin(t * f - p) * a;
    m.body.position.y = Math.abs(c) * .1 * r + (st.cheer ? Math.abs(Math.sin(t * 6)) * .1 : 0); m.body.rotation.x = r * .17 + dn * .16 - up * .08 + (st.stun ? Math.sin(t * 16) * .12 : 0); m.body.rotation.z = -s * .045 * r + (st.stun ? Math.cos(t * 13) * .16 : 0);
    set('hips', 0, s * .09 * r, idle * .008 * (1 - r)); set('chest', idle * .018, -s * .14 * r, 0); set('head', -r * .1 + idle * .012, s * .05 * r + Math.sin(t * .6) * .12 * (1 - r), st.stun ? Math.sin(t * 9) * .2 : Math.sin(t * .8) * .02);
    // fists on his hips at rest; he throws his arms out in a jump and lifts his sword when they win
    set('armR', s * .16 * r - ch * .12, 0, -up * .22 - ch * .3); set('foreR', -r * .15 - ch * .2, 0, -up * 1.25 + ch * (1.9 + W(11, 0, .15)) + idle * .015); set('handR', 0, 0, ch * .3);
    set('armL', -s * .16 * r - ch * .12, 0, up * .22 + ch * .3); set('foreL', -r * .12 - dn * .25, 0, up * 1.1 - ch * (1.85 + W(11, 1, .12)) + idle * .015); set('handL', s * .07 * r + dn * .2 - ch * .15, 0, -dn * .42 - ch * 1.2 + up * .2);
    set('legR', -s * .55 * r - up * .5 - dn * .15); set('legL', s * .55 * r - up * .15 - dn * .3); set('shinR', Math.max(0, -c) * .85 * r + up * .7 + dn * .25); set('shinL', Math.max(0, c) * .85 * r + up * .35 + dn * .45);
    set('robeR', -s * .2 * r - up * .3 + dn * .1, 0, -dn * .22 - Math.abs(s) * .06 * r); set('robeL', s * .2 * r - up * .2 + dn * .1, 0, dn * .22 + Math.abs(s) * .06 * r);
    set('capeC', w * .05 + dn * .15); set('capeM', w * .2 + dn * .35); set('capeB', w * .24 + dn * .45); set('capeR', w * .12 + dn * .25, 0, -dn * .4 - up * .12); set('capeL', w * .12 + dn * .25, 0, dn * .4 + up * .12); set('tipR', w * .1, 0, -dn * .3); set('tipL', w * .1, 0, dn * .3);
    m.springs.step(m.root, dt, t, w * .6); m.gem.material.opacity = .35 + Math.sin(t * 4) * .1 + ch * .4;
  }
  GF.makeRoyal = king => {
    if (king && GF.KING === 'meshy' && window.GF_RIG && GF_RIG.king) return makeMeshyKing();
    if (!king && GF.QUEEN === 'meshy' && window.GF_RIG && GF_RIG.queen) return makeMeshyQueen();
    const root = group(), body = group(); root.add(body); const off = { value: new THREE.Vector2(0, .25) }, tint = { value: new THREE.Vector4(1, 1, 1, 0) };
    const mat = GF.hero({ sheen: .5, rim: .75, lift: .13, tint }), hmat = GF.hero({ sheen: .14, rim: .7, lift: .2, tint, decal: { tex: paintFace(!!king), rect: new THREE.Vector4(-.26, -.32, .52, .52), off } });
    const add = (parent, part, o = {}) => { const m = GF.heroMesh((king && GF.geo('king', part + '_k')) || GF.geo('queen', part), o.mat || mat); if (o.flip) m.scale.x = -1; m.position.set(o.x || 0, o.y || 0, o.z || 0); parent.add(m); return m; };
    const HIP = 1.08, upper = group(0, HIP, 0); body.add(upper); add(upper, 'torso', { y: -HIP });
    const skirt = group(0, HIP, 0); body.add(skirt); add(skirt, 'skirt', { y: -HIP });
    const head = group(0, 2.06 - HIP, .02); upper.add(head); add(head, 'head', { mat: hmat }); const w = king ? 1.12 : 1;
    const crown = group(0, .335, -.03); crown.rotation.x = -.1; head.add(crown); add(crown, 'crown'); const cg = GF.glow(king ? 0x9fdcff : 0xffc8f4, 1.0, .3); cg.position.y = .25; crown.add(cg);
    const arms = S2.map(s => { const sh = group(s * .33 * w, 1.6 - HIP, 0); upper.add(sh); add(sh, 'armU', { flip: s < 0 }); const el = group(s * .06, -.28, 0); sh.add(el); add(el, s < 0 ? 'armR' : 'armL'); return { sh, el, s }; });
    const staff = group(0, -.285, 0); staff.rotation.x = Math.PI / 2; arms[0].el.add(staff); add(staff, 'staff', { y: .06 });
    const gem = group(0, 1.09, 0); staff.add(gem); gem.add(GF.glow(king ? 0x7fd4ff : 0xff9be6, .85, .6));
    const legs = S2.map(s => { const hip = group(s * .135, 1.0, 0); body.add(hip); add(hip, 'legU', { flip: s < 0 }); const kn = group(0, -.48, 0); hip.add(kn); add(kn, 'legL', { flip: s < 0 }); return { hip, kn, s }; });
    const ct = capeTex(king), cape = mesh(new THREE.PlaneGeometry(1, 1, CX, CY), new THREE.MeshStandardMaterial({ map: ct, emissiveMap: ct, side: THREE.DoubleSide, roughness: .5, metalness: 0, emissive: 0xffffff, emissiveIntensity: .3 }), 0, 1.66 - HIP, 0); upper.add(cape); cape.frustumCulled = false;
    shadow(root); root.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
    // rainbow hair: nine locks that follow a chain in world space, so they trail when she runs
    const L = LOCKS.length, nv = L * RSEG * RSIDE, hg = new THREE.BufferGeometry(), at = (n, a) => hg.setAttribute(n, new THREE.BufferAttribute(a, 3)), hc = new Float32Array(nv * 3), mr = new Float32Array(nv * 3), idx = [], col = new THREE.Color(), wh = new THREE.Color(0xffffff);
    for (let j = 0; j < L; j++) for (let i = 0; i < RSEG; i++) for (let k = 0; k < RSIDE; k++) {
      const q = (j * RSEG + i) * RSIDE + k, f = i / (RSEG - 1); col.setHex(king ? [0xe7f2ff, 0xbfe0ff, 0x9cc8ff, 0xcfe6ff][j % 4] : LOCKS[j]).lerp(wh, .30 * Math.pow(f, 2.5) + .10 * (k % 3 === 1)).multiplyScalar((king ? .9 : .95) * (1 - .3 * (k % 3 === 0))); hc.set([col.r, col.g, col.b], q * 3); mr.set([0, .5, .02], q * 3);
      if (i < RSEG - 1) { const k1 = (k + 1) % RSIDE, a = q, b = (j * RSEG + i) * RSIDE + k1; idx.push(a, a + RSIDE, b, b, a + RSIDE, b + RSIDE); }
    }
    at('position', new Float32Array(nv * 3)); at('normal', new Float32Array(nv * 3)); at('color', hc); at('mr', mr); hg.setIndex(idx);
    const hair = new THREE.Mesh(hg, GF.hero({ rim: .15, env: .3, lift: .22 })); hair.frustumCulled = false; hair.castShadow = true;
    const chain = []; for (let i = 0; i < HAIR_N; i++) chain.push(V(0, 2, -i * .2));
    return { root, body, upper, skirt, head, crown, arms, legs, cape, staff, gem, hair, chain, king, off, tint, phase: 0, blink: 2 };
  };
  const tmp = V(), side = V(), dirv = V(), prev = V(), up = V(), cp = V(), A = V(), B = V();
  // st: {speed 0..1, air: -1 slam .. 1 rise, y, stun, cheer}
  GF.poseRoyal = (m, dt, t, st) => {
    if (m.meshy) return m.king ? poseMeshyKing(m, dt, t, st) : poseMeshy(m, dt, t, st);
    m.phase += dt * (5 + st.speed * 11);
    const s = Math.sin(m.phase), r = st.speed * (st.air ? 0 : 1), D = GF.damp, idle = Math.sin(t * 2.2);
    m.body.position.y = Math.abs(Math.cos(m.phase)) * .11 * r - .03 * r;
    m.body.rotation.x = r * .2 + (st.air < 0 ? .16 : st.air > 0 ? -.12 : 0) + (st.stun ? Math.sin(t * 16) * .12 : 0);
    m.body.rotation.z = -s * .04 * r + (st.stun ? Math.cos(t * 13) * .16 : 0);
    m.upper.rotation.y = s * .2 * r; m.upper.rotation.x = idle * .012; m.upper.rotation.z = (1 - r) * .025; m.upper.position.y = 1.08 + idle * .008 * (1 - r);
    m.skirt.rotation.y = -s * .1 * r; m.skirt.rotation.x = r * .16; const fl = 1 + r * .1 + (st.air < 0 ? .3 : st.air > 0 ? -.05 : 0) + Math.abs(s) * .05 * r; m.skirt.scale.x = m.skirt.scale.z = D(m.skirt.scale.x, fl, 14, dt); m.skirt.scale.y = D(m.skirt.scale.y, st.air < 0 ? .72 : 1, 14, dt);
    m.head.rotation.x = -r * .14 + idle * .02; m.head.rotation.y = -s * .16 * r + Math.sin(t * .7) * .12 * (1 - r); m.head.rotation.z = st.stun ? Math.sin(t * 9) * .3 : Math.sin(t * .9) * .03;
    m.arms.forEach(a => {
      const R = a.s < 0, high = st.air > 0 ? 2.5 : st.air < 0 ? 1.3 : st.cheer ? 2.6 + Math.sin(t * 11 + a.s) * .25 : 0;
      a.sh.rotation.x = D(a.sh.rotation.x, -s * a.s * .8 * r - high - (R ? .2 * (1 - r) : 0), 20, dt); a.sh.rotation.z = D(a.sh.rotation.z, a.s * (R ? .28 : .2 + (high ? .3 : 0) + r * .1), 16, dt);
      a.el.rotation.x = D(a.el.rotation.x, high ? (R ? -.55 : -.35) : (R ? -1.2 : -.35) - r * .75 * (R ? .3 : 1), 16, dt);
    });
    m.legs.forEach(l => { const k = s * l.s; l.hip.rotation.x = D(l.hip.rotation.x, st.air ? (st.air < 0 ? -.35 : -.75 + l.s * .35) : k * .8 * r, 24, dt); l.kn.rotation.x = D(l.kn.rotation.x, st.air ? (st.air < 0 ? .55 : .9) : Math.max(0, Math.cos(m.phase) * l.s) * 1.25 * r + .03, 24, dt); l.hip.rotation.z = l.s * .05 * (1 - r); });
    m.crown.rotation.y = Math.sin(t * 1.3) * .03; m.gem.children[0].material.opacity = .5 + Math.sin(t * 4) * .15 + (st.air ? .3 : 0);
    m.blink -= dt; if (m.blink < 0) m.blink = GF.fr(1.8, 4.5); m.off.value.x = st.stun ? 3 : st.cheer ? 2 : m.blink < .13 ? 1 : 0;
    // cape
    const p = m.cape.geometry.attributes.position, lift = st.air < 0 ? .95 : 0, blow = .12 + st.speed * .8 + (st.air < 0 ? 1 : 0); m.wind = D(m.wind || 0, blow, 6, dt);
    for (let i = 0; i < p.count; i++) {
      const u = (i % (CX + 1)) / CX - .5, v = Math.floor(i / (CX + 1)) / CY, wd = m.king ? 1.14 : 1, a = u * (2.3 - v * .55), rr = (.24 + v * .36 + m.wind * v * .16) * wd, wv = Math.sin(t * 6 - v * 4.5 + u * 5) * .06 * v * (.5 + m.wind * 1.4), fold = Math.cos(u * 26 + v) * .035 * v;
      p.setXYZ(i, Math.sin(a) * (rr + .06 + fold) * (1.12 + v * .15), -v * 1.36 * (1 - m.wind * .2) - Math.abs(u) * .12 * (1 - v) + lift * v * v * 1.3 + Math.cos(u * 6.28) * -.05 * v, -Math.cos(a) * (rr + fold) * .92 - v * m.wind * .8 + wv + .02);
    }
    p.needsUpdate = true; m.cape.geometry.computeVertexNormals();
    // hair chain
    m.root.updateMatrixWorld(true);
    tmp.set(0, .1, -.3); m.head.localToWorld(tmp); const ch = m.chain, sc = m.root.scale.y;
    if (ch[0].distanceToSquared(tmp) > 9) ch.forEach((q, i) => q.set(tmp.x, tmp.y - i * .1, tmp.z - i * .1));
    ch[0].copy(tmp);
    const seg = (m.king ? .085 : .17) * sc; prev.set(0, 0, -1).applyQuaternion(m.root.quaternion);
    for (let i = 1; i < ch.length; i++) {
      const q = ch[i];
      q.x += (prev.x * 1.7 + Math.sin(t * 2.2 + i * .55) * .55) * dt; q.z += (prev.z * 1.7 + Math.cos(t * 1.9 + i * .5) * .3) * dt;
      q.y += (Math.sin(t * 2.6 + i * .75) * .75 - .42 + i * .015) * dt;
      dirv.copy(q).sub(ch[i - 1]); const L = dirv.length() || 1; q.copy(ch[i - 1]).addScaledVector(dirv, seg / L); if (q.y < .3) q.y = .3;
    }
    const hp = m.hair.geometry.attributes.position, hn = m.hair.geometry.attributes.normal, L = LOCKS.length;
    for (let i = 0; i < RSEG; i++) {
      const e = i >> 1, f = i / (RSEG - 1); cp.copy(ch[e]); if (i & 1) { cp.add(ch[e + 1]).multiplyScalar(.5625).addScaledVector(ch[Math.max(0, e - 1)], -.0625).addScaledVector(ch[Math.min(HAIR_N - 1, e + 2)], -.0625); }
      dirv.copy(ch[Math.min(e + 1, HAIR_N - 1)]).sub(ch[Math.max(0, e - (i & 1 ? 0 : 1))]).normalize();
      // the sheet of hair stands on edge and leans toward the camera so every colour shows
      side.set(0, 1, -.75).addScaledVector(dirv, -side.dot(dirv)).normalize(); up.crossVectors(dirv, side);
      const full = (m.king ? .16 : .43) * sc * (.42 + Math.sin(Math.min(1, f * 1.15) * 2.7) * .72), end = Math.min(1, (1 - f) * 5) * .92 + .08;
      for (let j = 0; j < L; j++) {
        const u = .5 - j / (L - 1), ph = t * 3.4 - i * .42 + j * .75, o = u * 2 * full + Math.sin(ph) * .045 * sc * f + (j % 2 ? .02 : -.02) * f * sc, z = Math.cos(ph * .8 + j * 2.1) * .06 * sc * (.3 + f), wd = full * 2 / L * (1.0 + .25 * Math.sin(j * 2.3 + i * .3)) * end, th = wd * .62;
        A.copy(cp).addScaledVector(side, o).addScaledVector(up, z);
        for (let k = 0; k < RSIDE; k++) { const a = k / RSIDE * TAU, ca = Math.cos(a), sa = Math.sin(a), q = (j * RSEG + i) * RSIDE + k; hp.setXYZ(q, A.x + side.x * ca * wd + up.x * sa * th, A.y + side.y * ca * wd + up.y * sa * th, A.z + side.z * ca * wd + up.z * sa * th); B.copy(side).multiplyScalar(ca * .62).addScaledVector(up, sa).normalize(); hn.setXYZ(q, B.x, B.y, B.z); }
      }
    }
    hp.needsUpdate = hn.needsUpdate = true;
  };

  // ---------- rock minion, egg, boulders ----------
  let stoneM, leafM; const stoneHero = () => stoneM = stoneM || GF.hero({ grain: .7, gscale: .9, rim: .6, lift: .1 }), leafHero = () => leafM = leafM || GF.hero({ rim: .3, side: THREE.DoubleSide, env: .4, lift: .1 });
  const prop = (parent, part, mat) => { const m = GF.heroMesh(GF.geo('props', part), mat || stoneHero()), f = GF.geo('props', part + '_f'); parent.add(m); if (f) { const l = GF.heroMesh(f, leafHero()); l.userData.noShadow = true; parent.add(l); } return m; };
  GF.makeMinion = () => {
    if (useRock()) return makeRockMinion();
    const root = group(), body = group(0, .66, 0), eye = GF.basic(0xffd23c), dark = GF.basic(0x3b1600); root.add(body); prop(body, 'mini');
    const eyes = S2.map(s => { const e = mesh(new THREE.SphereGeometry(.135, 14, 10), eye, s * .2, .1, .4); e.scale.z = .6; body.add(e); const p = mesh(new THREE.SphereGeometry(.062, 10, 8), dark, s * .185, .09, .465); body.add(p); const h = mesh(new THREE.SphereGeometry(.022, 6, 5), GF.basic(0xffffff), s * .185 - .025, .125, .515); body.add(h); [e, p, h].forEach(o => o.userData.noShadow = true); return e; });
    const gl = GF.glow(0xffa72a, 1.1, .35); gl.position.set(0, .1, .5); body.add(gl);
    const m2 = mesh(new THREE.SphereGeometry(1, 10, 8), dark, 0, -.2, .43); m2.scale.set(.15, .04, .06); m2.userData.noShadow = true; body.add(m2);
    const feet = S2.map(s => { const f = prop(root, 'mfoot'); f.position.set(s * .25, .14, .05); return f; });
    const arms = S2.map(s => { const f = prop(root, 'mfoot'); f.position.set(s * .68, .55, .08); f.rotation.x = 1.2; f.scale.setScalar(.82); return f; });
    shadow(root); return { root, body, feet, arms, eyes, mat: stoneHero() };
  };
  GF.makeEgg = () => { const g = group(); prop(g, 'egg'); g.add(GF.glow(0xff8a2a, 2.6, .4)); return shadow(g); };
  GF.makeRock = i => { const g = group(); prop(g, 'rock' + i % 3); return shadow(g); };

  // ---------- tiles ----------
  GF.POWERS = {
    arrow: { name: 'Feather Arrow', dmg: 1, push: 0, c: '#ff9ecb', say: '1 hit!' },
    cannon: { name: 'Cumulus Cannon', dmg: 2, push: 0, c: '#ff6b6b', say: '2 hits!' },
    rainbow: { name: 'Rain-Bow', dmg: 3, push: 0, c: '#ffb23e', say: '3 hits!' },
    cloudy: { name: 'Cloudy', dmg: 1, push: 1, c: '#6cc6ff', say: '1 hit and back 1!' },
    unicorn: { name: 'Unicorn Horn', dmg: 2, push: 2, c: '#b06bff', say: '2 hits and back 2!' },
    tornado: { name: 'Rainbow Tornado', dmg: 1, push: 3, c: '#ff7a3d', say: '1 hit and back 3!' },
    royals: { name: 'Rainbow Royals', dmg: 3, push: 3, c: '#ffd84d', say: '3 hits and back 3!' },
    freeze: { name: 'Freeze Wand', dmg: 1, push: 0, c: '#5fe0ff', say: '1 hit! Two tiles stay up' },
    guard: { name: 'Glitter Guard', dmg: 1, push: 0, c: '#8fa3ff', say: '1 hit! The castle has a shield' },
    cube: { name: 'Gelatinous Cube', dmg: 1, push: 0, c: '#ff8ff0', say: '1 hit! Smashy is stuck' },
    sparkler: { name: 'Sparkler', dmg: 1, push: 0, c: '#ffe27a', say: '1 hit! Peek at 4 tiles' },
    hole: { name: 'Glitter Hole', dmg: 1, push: 0, c: '#5b6be0', say: '1 hit! Rocks and minions gone' }
  };
  const SZ = 3.7, FS = SZ - .34;
  const topGeo = new THREE.PlaneGeometry(FS, FS).rotateX(-Math.PI / 2).translate(0, .215, 0);
  const botGeo = new THREE.PlaneGeometry(FS, FS).rotateX(Math.PI / 2).translate(0, -.215, 0);
  const iceGeo = new THREE.BoxGeometry(SZ + .25, .6, SZ + .25), iceMat = new THREE.MeshLambertMaterial({ color: 0x9fe9ff, transparent: true, opacity: .42, emissive: 0x2a88aa });
  let backTex, bodyMat; const faceMats = {};
  const star = (g, x, y, r, n = 5, k = .45) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI - Math.PI / 2, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
  GF.star = star;
  function faceMat(type, art) {
    const k = type + art; if (faceMats[k]) return faceMats[k];
    const c = new THREE.Color(GF.POWERS[type].c), css = (l, a = 1) => { const q = c.clone(); l > 0 ? q.lerp(new THREE.Color(0xffffff), l) : q.multiplyScalar(1 + l); return `rgba(${[q.r, q.g, q.b].map(v => Math.round(Math.pow(Math.min(1, v), 1 / 2.2) * 255)).join()},${a})`; };
    const t = GF.canvasTex(512, 512, (g, w) => {
      const h = w / 2; let gr = g.createRadialGradient(h, h, 20, h, h, w * .7); gr.addColorStop(0, css(.72)); gr.addColorStop(.55, css(.12)); gr.addColorStop(1, css(-.55)); g.fillStyle = gr; g.fillRect(0, 0, w, w);
      g.save(); g.translate(h, h); for (let i = 0; i < 16; i++) { g.rotate(TAU / 16); g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * .8, -w * .075); g.lineTo(w * .8, w * .075); g.fill(); } g.restore();
      for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(255,255,255,${.25 + .6 * hash(i, 8, 1, 0)})`; star(g, hash(i, 6, 1, 0) * w, hash(i, 7, 1, 0) * w, 1.5 + 9 * Math.pow(hash(i, 9, 1, 0), 5), 4, .28); g.fill(); }
      // raised white medallion with a gold ring
      g.save(); g.shadowColor = 'rgba(30,10,80,.6)'; g.shadowBlur = 26; g.shadowOffsetY = 9; gr = g.createRadialGradient(h - 50, h - 80, 20, h, h, 215); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.75, '#f6f1ff'); gr.addColorStop(1, css(.62)); g.fillStyle = gr; g.beginPath(); g.arc(h, h, 206, 0, TAU); g.fill(); g.restore();
      const gd = g.createLinearGradient(0, h - 210, 0, h + 210); gd.addColorStop(0, '#fff0b0'); gd.addColorStop(.45, '#f0ae3a'); gd.addColorStop(.8, '#a85a17'); gd.addColorStop(1, '#ffd470'); g.strokeStyle = 'rgba(80,30,10,.55)'; g.lineWidth = 21; g.beginPath(); g.arc(h, h, 206, 0, TAU); g.stroke(); g.strokeStyle = gd; g.lineWidth = 15; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5; g.beginPath(); g.arc(h, h, 208, -2.6, -.6); g.stroke();
      if (GF.img[art]) { g.shadowColor = 'rgba(50,20,100,.5)'; g.shadowBlur = 16; g.shadowOffsetY = 9; g.drawImage(GF.img[art], 78, 78, w - 156, w - 156); }
    });
    return faceMats[k] = new THREE.MeshStandardMaterial({ map: t, roughness: .45, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .32 });
  }
  let backMat;
  GF.makeTile = (type, art) => {
    if (!backTex) { backTex = GF.imgTex('t_back'); backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: .4, emissive: 0xffffff, emissiveMap: backTex, emissiveIntensity: .22 }); bodyMat = GF.hero({ rim: .4, lift: .08 }); }
    const root = group(), card = group(); root.add(card);
    const b = GF.heroMesh(GF.geo('props', 'tile'), bodyMat); b.castShadow = true; b.receiveShadow = true; card.add(b);
    const top = mesh(topGeo, backMat); top.receiveShadow = true; card.add(top); card.add(mesh(botGeo, faceMat(type, art)));
    // the picture also floats above the tile while it is face up, so it can be read from across the board
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: GF.artTex(art), transparent: true, depthWrite: false })); spr.scale.setScalar(.001); spr.visible = false; spr.renderOrder = 5; root.add(spr);
    const ice = mesh(iceGeo, iceMat); ice.visible = false; root.add(ice);
    return { root, card, spr, ice };
  };
}
