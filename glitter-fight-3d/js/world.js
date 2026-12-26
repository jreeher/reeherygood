// The cloud island, castle, Smashy's Mountain, sky, glitter particles and camera.
'use strict';
{
  const GF = window.GF, V = GF.V, { place, merge, TAU } = GF;
  const W = GF.world = { shake: 0, storm: 0 };
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

  GF.HALF_X = 29.5; GF.HALF_Z = 11.2; GF.CASTLE = { x: 27.5, z: 0 }; GF.HOME = { x: 24.6, z: 1.6 }; GF.GATE = { x: 23.4, z: 0 }; GF.PEAK = { x: -24.2, z: 1.2 };
  // Rolling cloud hills. Everything that stands on the island asks this for its height.
  GF.groundY = (x, z) => .55 * Math.sin(x * .19 + 1.2) + .4 * Math.sin(z * .33 + x * .07) + .25 * Math.sin(x * .41 - z * .21);
  // <1 inside the island
  GF.edge = (x, z) => { const a = Math.abs(x) / GF.HALF_X, b = Math.abs(z) / GF.HALF_Z; return Math.pow(a * a * a * a + b * b * b * b, .25); };

  W.init = canvas => {
    const small = W.small = Math.min(innerWidth, innerHeight) < 560;
    const r = W.renderer = GF.testRenderer ? GF.testRenderer(canvas) : new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
    W.ratio = Math.min(devicePixelRatio || 1, small ? 1.75 : 2); r.setPixelRatio(W.ratio);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping;
    const s = W.scene = new THREE.Scene(); s.fog = new THREE.Fog(0xcfd8ff, 48, 130);
    W.camera = new THREE.PerspectiveCamera(42, 1, .5, 260); W.camPos = V(0, 24, 26); W.camLook = V(0, 0, 0);
    W.hemi = new THREE.HemisphereLight(0xe6eeff, 0xe9b4e4, 1.55); s.add(W.hemi);
    const sun = W.sun = new THREE.DirectionalLight(0xffedd0, 2.15); sun.position.set(-9, 26, 15); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(small ? 1024 : 2048); const c = sun.shadow.camera; c.left = -27; c.right = 27; c.top = 20; c.bottom = -20; c.near = 1; c.far = 70; sun.shadow.bias = -.0006; sun.shadow.normalBias = .05;
    s.add(sun, sun.target);
    sky(s); island(s); castle(s); mountain(s); farClouds(s); W.fx = particles(s);
  };

  function sky(s) {
    const m = W.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { storm: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 d; uniform float storm; uniform float t;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
        float fb(vec2 p){ return vn(p) * .5 + vn(p * 2.1 + 3.0) * .27 + vn(p * 4.3 + 7.0) * .15 + vn(p * 8.7) * .08; }
        void main(){
          vec3 n = normalize(d); float h = clamp(n.y * 1.3 + .45, 0.0, 1.0);
          vec3 day = mix(vec3(1.0,.80,.90), vec3(.66,.78,1.0), smoothstep(.25,.62,h)); day = mix(day, vec3(.36,.56,.98), smoothstep(.55,1.0,h));
          vec3 dark = mix(vec3(.98,.60,.46), vec3(.50,.34,.56), smoothstep(.26,.50,h)); dark = mix(dark, vec3(.20,.17,.36), smoothstep(.5,.95,h));
          float side = 1.0 - smoothstep(-.80 + storm * 1.2, -.12 + storm * 1.5, n.x + n.z * .12);
          vec3 c = mix(day, dark, side * .92);
          vec3 sun = normalize(vec3(-.12,.30,-1.0)); float sd = max(dot(n, sun), 0.0); c += (vec3(1.0,.86,.72) * pow(sd, 6.0) * .22 + vec3(1.0,.95,.85) * pow(sd, 60.0) * .35) * (1.0 - side * .8);
          vec2 q = vec2(n.x / (abs(n.z) + .45) * 2.2 + t * .006, n.y * 7.0); float w1 = fb(q * vec2(1.0,1.7)), w2 = fb(q * vec2(1.6,2.6) + w1 * 1.8 + 4.0); float cl = smoothstep(.46, .82, w2) * smoothstep(-.35, .05, n.y) * (1.0 - smoothstep(.45, .8, n.y)); c = mix(c, mix(vec3(1.0,.95,.99), vec3(.78,.52,.60), side), cl * .62); c = mix(c, mix(vec3(.72,.70,1.0), vec3(.30,.20,.38), side), smoothstep(.62,.95,w1) * .22);
          float r = sin(n.x * 7.0 + n.y * 9.0 + t * .05) * sin(n.x * 3.0 - n.y * 15.0); c += r * .018;
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    W.sky = mesh(new THREE.SphereGeometry(200, 32, 20), m); W.sky.frustumCulled = false; s.add(W.sky);
  }

  // instanced fluffy balls. list: [x,y,z,scale,color,squash]
  function puffs(s, list, mat) {
    const g = new THREE.IcosahedronGeometry(1, 2), m = new THREE.InstancedMesh(g, mat || new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a3558 }), list.length);
    const n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < p.count; i++) n.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i));
    const d = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((q, i) => { d.position.set(q[0], q[1], q[2]); d.scale.set(q[3], q[3] * (q[5] || .85), q[3]); d.rotation.y = i; d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.setHex(q[4])); });
    m.receiveShadow = true; m.frustumCulled = false; s.add(m); return m;
  }
  // sculpted clouds, many copies of three shapes. list: [x, y, z, scale, colour, squash, yaw]
  let cloudM; const cloudMat = () => cloudM = cloudM || GF.hero({ sheen: .14, rim: .4, lift: .02, env: .3 });
  function clouds(s, list, lite) {
    const g = new THREE.Group(), d = new THREE.Object3D(), c = new THREE.Color();
    for (let k = 0; k < 3; k++) {
      const L = list.filter((q, i) => i % 3 === k); if (!L.length) continue; const m = new THREE.InstancedMesh(GF.geo('props', 'cloud' + k + (lite || W.small ? 'lo' : '')), cloudMat(), L.length);
      L.forEach((q, i) => { d.position.set(q[0], q[1], q[2]); d.scale.set(q[3], q[3] * (q[5] || 1), q[3]); d.rotation.set(0, q[6] || 0, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.setHex(q[4])); });
      m.receiveShadow = true; m.frustumCulled = false; g.add(m);
    }
    s.add(g); return g;
  }
  const PASTEL = [0xffffff, 0xfdf3ff, 0xf1f4ff, 0xffeef6, 0xe9f3ff, 0xf6ecff];

  function island(s) {
    const nx = 120, nz = 56, g = new THREE.PlaneGeometry(66, 28, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), d = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), e = GF.edge(x, z); let y = GF.groundY(x, z);
      if (e > .98) y -= Math.pow((e - .98) * 9, 2); p.setY(i, Math.max(y, -7));
      const n = .5 + .5 * Math.sin(x * .32 + Math.sin(z * .5) * 1.6), q = .5 + .5 * Math.sin(z * .45 - x * .17);
      c.setHex(0xf7f3ff).lerp(d.setHex(0xc9c4ff), n * .6).lerp(d.setHex(0xffc4de), q * .5);
      const near = GF.smooth(GF.clamp((-x - 15) / 11, 0, 1)); c.lerp(d.setHex(0x8f7c93), near * .85); // sooty near the mountain
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const tex = GF.imgTex('t_ground'); tex.repeat.set(4.2, 1.8); tex.anisotropy = 8; GF.withMr(g, 0, .8, 0);
    const m = mesh(g, GF.hero({ map: tex, rim: .1, env: .35, lift: .05 })); m.receiveShadow = true; s.add(m);
    const L = []; let k = 0; const SOOT = [0x9a87a6, 0x857598, 0xb09db4], yaw = a => Math.PI / 2 - a;
    for (let a = 0; a < TAU; a += .118) { // billowing rim: big clouds outside, small ones tucked in front
      const ca = Math.cos(a), sa = Math.sin(a), f = Math.pow(ca ** 4 / GF.HALF_X ** 4 + sa ** 4 / GF.HALF_Z ** 4, -.25), front = sa > .3;
      for (let j = 0; j < 3; j++) {
        const r = f * (1.035 + j * .05) + GF.fr(-.3, .4), x = ca * r, z = sa * r;
        L.push([x, GF.groundY(x * .95, z * .95) - .2 - j * 1.6 - (front ? .55 : 0), z, GF.fr(1.7, 2.2) + j * .7 - (front && !j ? .45 : 0), x < -19 ? SOOT[k++ % 3] : PASTEL[k++ % 6], GF.fr(.85, 1.1), yaw(a) + GF.fr(-.35, .35)]);
      }
    }
    for (let i = 0; i < 40; i++) { const a = GF.fr(0, TAU), q = Math.sqrt(GF.fr(0, 1)), x = Math.cos(a) * q * 27, z = Math.sin(a) * q * 9; L.push([x, -4.8 - (1 - q) * 5 + GF.fr(-1, 1), z, GF.fr(3.2, 5), GF.pick([0xd9d2ff, 0xe8d6f7, 0xcfdcff]), .9, yaw(a)]); }
    clouds(s, L);
    // crystals growing at the edge of the island
    const cm = GF.hero({ env: 1.2, rim: .8 }), n = 22, cr = new THREE.InstancedMesh(GF.geo('props', 'crystals'), cm, n), dd = new THREE.Object3D();
    for (let i = 0; i < n; i++) { let a = i / n * TAU + GF.fr(-.1, .1); const ca = Math.cos(a), sa = Math.sin(a), f = Math.pow(ca ** 4 / GF.HALF_X ** 4 + sa ** 4 / GF.HALF_Z ** 4, -.25) * (sa > .3 ? 1.03 : 1.0), x = ca * f, z = sa * f; dd.position.set(x, GF.groundY(x, z) - .1, z); dd.scale.setScalar(x < -18 || x > 20 ? .001 : GF.fr(.55, 1.05)); dd.rotation.set(GF.fr(-.15, .15), GF.fr(0, 6), GF.fr(-.15, .15)); dd.updateMatrix(); cr.setMatrixAt(i, dd.matrix); }
    cr.castShadow = true; cr.frustumCulled = false; s.add(cr);
    // golden stepping dots that mark Smashy's route, filled in per game
    W.dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(.2, .24, .1, 10), new THREE.MeshLambertMaterial({ color: 0xffd47a, emissive: 0x6b4a10 }), 260); W.dots.frustumCulled = false; W.dots.receiveShadow = true; s.add(W.dots);
  }
  W.setRoute = pts => {
    const d = new THREE.Object3D(); let n = 0;
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z); for (let q = 0; q < L && n < 260; q += .8) { const x = GF.lerp(a.x, b.x, q / L), z = GF.lerp(a.z, b.z, q / L); d.position.set(x, GF.groundY(x, z) + .03, z); d.updateMatrix(); W.dots.setMatrixAt(n++, d.matrix); } }
    W.dots.count = n; W.dots.instanceMatrix.needsUpdate = true;
  };

  function castle(s) {
    const g = W.castle = new THREE.Group(); g.position.set(GF.CASTLE.x + 3.4, GF.groundY(27, 0) - .3, GF.CASTLE.z - 1.5); g.rotation.y = -.42; s.add(g);
    const mat = GF.hero({ sheen: .45, rim: .5, lift: .12, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), piece = (to, n, x = 0, y = 0, z = 0, sc = 1, sy = sc, ry = 0) => { const o = GF.heroMesh(GF.geo('castle', n), mat); o.position.set(x, y, z); o.scale.set(sc, sy, sc); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    piece(g, 'towerA', 0, 0, -1.7, 1.5, 1.42); piece(g, 'towerA', -3.4, 0, -.9, 1.02, 1.0, .5); piece(g, 'towerB', 3.4, 0, -.9, 1.02, 1.04, 1.2); piece(g, 'towerB', -5.4, 0, .3, .82, .74, .3); piece(g, 'towerA', 5.4, 0, .3, .76, .7, -.6); piece(g, 'towerB', -1.95, 0, -2.6, .62, 1.22); piece(g, 'towerB', 2.0, 0, -2.6, .62, 1.3, 1);
    piece(g, 'gatehouse', 0, .05, .9, 1);
    const parts = g.children.slice(), high = clouds(g, [[-4.6, 2.7, .0, .95, 0xffffff, .9, 0], [4.4, 2.8, .1, .9, 0xffeef8, .9, .1], [-1.9, 3.6, -.5, .85, 0xeef4ff, .9, 0], [2.0, 3.7, -.5, .8, 0xffffff, .9, 0], [0, 5.9, -2.4, .7, 0xffffff, .8, 0]]);
    clouds(g, [[-6.4, .1, 1.2, 1.5, 0xffffff, 1, -.4], [6.2, .1, 1.2, 1.5, 0xfff0fa, 1, .4], [-3.7, -.1, 2.3, 1.15, 0xf0f4ff, .8, -.1], [3.7, -.1, 2.3, 1.15, 0xffffff, .8, .1], [-7.0, .6, -1.4, 1.9, 0xf4eeff, 1, 0], [7.0, .7, -1.4, 1.9, 0xffffff, 1, 0]]);
    const dg = GF.glow(0xffc6f2, 4.2, .35); dg.position.set(0, 1.4, 2.6); g.add(dg); smashable(g, parts, [high, dg], piece);
    // big rainbow behind
    const rb = W.rainbow = new THREE.Group(); rb.position.set(GF.CASTLE.x + 1, -2.5, -10); rb.rotation.y = -.25; s.add(rb);
    { const rt = GF.imgTex('t_rainbow'); rt.repeat.set(5, 1); const bow = new THREE.TorusGeometry(14.6, 2.7, 10, 90, Math.PI), u = bow.attributes.uv, bp = bow.attributes.position; for (let i = 0; i < u.count; i++) { const x = bp.getX(i), y = bp.getY(i); u.setXY(i, u.getX(i), GF.clamp((Math.hypot(x, y) - 11.9) / 5.4, .01, .99)); } bow.scale(1, 1, .16);
      const bm = new THREE.MeshBasicMaterial({ map: rt, transparent: true, opacity: .95, fog: false }); bm.onBeforeCompile = q => { q.vertexShader = 'varying float vY;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vY = position.y;'); q.fragmentShader = 'varying float vY;\n' + q.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(0.0, 6.0, vY);\n#include <opaque_fragment>'); }; rb.add(mesh(bow, bm)); }
    // Rainbow Gate: the last step of the path
    const gt = W.gate = new THREE.Group(); gt.position.set(GF.GATE.x + .4, GF.groundY(GF.GATE.x, GF.GATE.z), GF.GATE.z); gt.rotation.y = -Math.PI / 2 + .25; s.add(gt);
    for (let i = 0; i < 6; i++) gt.add(mesh(new THREE.TorusGeometry(2.95 - i * .135, .1, 10, 36, Math.PI), new THREE.MeshStandardMaterial({ color: GF.RAINBOW[i], emissive: GF.RAINBOW[i], emissiveIntensity: .45, roughness: .25 }), 0, 2.7, 0));
    for (const x of [-2.6, 2.6]) piece(gt, 'pillar', x, 0, 0, 1);
    clouds(gt, [[-2.7, .1, .35, .62, 0xffffff, .9, 0], [2.7, .1, .35, .62, 0xffffff, .9, 0], [-3.4, .1, -.4, .7, 0xffeef6, 1, .4], [3.4, .1, -.4, .7, 0xe9f3ff, 1, -.4]]); gt.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // shields that stand in front of the gate
    W.shields = [0, 1, 2].map(i => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GF.canvasTex(128, 128, (c, w) => GF.img.i_shield && c.drawImage(GF.img.i_shield, 0, 0, w, w)), transparent: true })); sp.scale.setScalar(2.6); sp.position.set(GF.GATE.x + .2, GF.groundY(GF.GATE.x, 0) + 6.6 , (i - 1) * 2.1); sp.visible = false; s.add(sp); return sp; });
  }

  // When Smashy wins, the castle breaks into its own pieces and those pieces turn into a giant pile of glitter.
  const R = 7, bump = (x, z, cx, cz, h, r) => { const f = Math.max(0, 1 - Math.hypot(x - cx, z - cz) / r); return h * (f * .55 + .45 * GF.smooth(f)); };
  const heap = (x, z) => Math.max(bump(x, z, -.4, -.4, 6.6, 6.4), bump(x, z, 3.2, 1.2, 3.7, 3.8), bump(x, z, -3.5, 1.5, 3.2, 3.6), bump(x, z, .6, 3.4, 2.6, 3.4)) + .16 * Math.sin(x * 2.3) * Math.sin(z * 2.1 + 1);
  function smashable(g, parts, extra, piece) {
    // the pile
    const pile = new THREE.Group(); pile.visible = false; pile.position.set(0, .2, .6); g.add(pile);
    const hg = new THREE.RingGeometry(.02, R, 84, 34).rotateX(-Math.PI / 2), hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), z = hp.getZ(i); hp.setY(i, heap(x, z) - .1 - Math.max(0, Math.hypot(x, z) / R - .8) * 9); } hg.computeVertexNormals(); GF.withMr(hg, .2, .4, 0); for (let i = 0; i < hp.count; i++) hg.attributes.mr.setZ(i, Math.pow(GF.clamp(hp.getY(i) / 6.4, 0, 1), 1.4) * .6);
    const heapM = mesh(hg, GF.hero({ glitter: { value: 1.2 }, unit: .5, rim: .5 })); heapM.receiveShadow = true; pile.add(heapM);
    const n = W.small ? 420 : 800, fl = new THREE.InstancedMesh(GF.withMr(new THREE.CircleGeometry(.17, 6), .75, .16, .12), GF.hero({ side: THREE.DoubleSide, env: 1.5, rim: .4, lift: .1 }), n), d = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const a = GF.fr(0, TAU), r = Math.sqrt(GF.fr(0, 1)) * R * .95, x = Math.cos(a) * r, z = Math.sin(a) * r; d.position.set(x, Math.max(0, heap(x, z)) + GF.fr(-.02, .12), z); d.rotation.set(GF.fr(-2.4, -.7), GF.fr(-.8, .8), GF.fr(0, 6)); d.scale.setScalar(GF.fr(.6, 1.5)); d.updateMatrix(); fl.setMatrixAt(i, d.matrix); fl.setColorAt(i, c.setHex(GF.RAINBOW[i % 7])); }
    fl.frustumCulled = false; pile.add(fl);
    const tip = piece(pile, 'towerB', -3.7, .3, .6, .62, .62, .4); tip.rotation.z = .5; const tip2 = piece(pile, 'towerA', 3.9, -.4, .4, .6, .6, 1); tip2.rotation.z = -.62;
    // the pieces: every part of the castle is cut into chunks that share its vertices
    const cut = {}, chunks = geo => cut[geo.uuid] || (cut[geo.uuid] = (() => {
      const I = geo.index.array, P = geo.attributes.position, box = new THREE.Box3().setFromBufferAttribute(P), sz = box.getSize(V()), k = 8, seeds = Array.from({ length: k }, (_, i) => V(box.min.x + sz.x * GF.fr(.1, .9), box.min.y + sz.y * (i + .5) / k, box.min.z + sz.z * GF.fr(.1, .9))), L = seeds.map(() => []), S = seeds.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < I.length; i += 3) { const x = P.getX(I[i]), y = P.getY(I[i]), z = P.getZ(I[i]); let b = 0, bd = 1e9; seeds.forEach((q, j) => { const e = (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2; if (e < bd) { bd = e; b = j; } }); L[b].push(I[i], I[i + 1], I[i + 2]); const s = S[b]; s[0] += x; s[1] += y; s[2] += z; s[3]++; }
      return L.map((ix, j) => { if (!ix.length) return null; const q = new THREE.BufferGeometry(); for (const a in geo.attributes) q.setAttribute(a, geo.attributes[a]); q.setIndex(ix); const s = S[j]; return { q, c: V(s[0] / s[3], s[1] / s[3], s[2] / s[3]) }; }).filter(Boolean);
    })());
    let bits = [], wp = V(); const at = (x, y, z) => g.localToWorld(wp.set(x, y, z));
    W.castleReset = () => { bits.forEach(b => g.remove(b.o)); bits = []; pile.visible = false; parts.forEach(p => p.visible = true); extra.forEach(p => p.visible = true); };
    W.pileTop = () => { const x = -.4, z = .3, w = at(x, .2 + heap(x, z - .6), z); return { x: w.x, y: w.y - .5, z: w.z }; };
    W.castleSmash = () => {
      W.castleReset(); parts.forEach(p => p.visible = false); extra.forEach(p => p.visible = false);
      for (const p of parts) for (const { q, c: m } of chunks(p.geometry)) {
        const o = new THREE.Group(), k = GF.heroMesh(q, p.material); k.position.copy(m).negate(); k.frustumCulled = false; o.add(k); p.updateMatrix(); o.position.copy(m).applyMatrix4(p.matrix); o.quaternion.copy(p.quaternion); o.scale.copy(p.scale); g.add(o);
        const dx = o.position.x, dz = o.position.z - 2.2, h = Math.hypot(dx, dz) || 1, s = GF.fr(2.5, 7); bits.push({ o, s0: o.scale.clone(), vx: dx / h * s + GF.fr(-2, 2), vz: Math.abs(dz) / h * -s * .35 + GF.fr(-1, 4.5), vy: GF.fr(5, 11) + o.position.y * .35, ax: V(GF.fr(-1, 1), GF.fr(-1, 1), GF.fr(-1, 1)).normalize(), w: GF.fr(2, 7), end: GF.fr(.9, 2.3) });
      }
      for (let i = 0; i < 5; i++) { const w = at(GF.fr(-4, 4), 1.5 + i * 1.3, 1); W.fx.burst(w.x, w.y, w.z, 70, { sp: 11, up: 10, size: .95, life: 1.7 }); }
      const w0 = at(0, 0, 2); W.ring(w0.x, w0.y + .4, w0.z, 13, .8, 0xffe27a, .2); pile.visible = true; pile.scale.setScalar(.001); let was = 0; const T = 3.4;
      GF.tween(T, (e, k) => {
        const t = k * T, dt = t - was; was = t; const u = GF.ease.out(GF.clamp((t - .35) / 2.1, 0, 1)); pile.scale.set(.25 + .75 * u, Math.max(.001, u), .25 + .75 * u);
        for (const b of bits) { if (b.gone) continue; b.vy -= 17 * dt; const p = b.o.position; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt; const f = .5 + heap(p.x, p.z - .6) * u; if (p.y < f) { p.y = f; b.vy = Math.abs(b.vy) * .3; b.vx *= .6; b.vz *= .6; b.w *= .5; } b.o.rotateOnAxis(b.ax, b.w * dt); const q = GF.clamp((b.end - t) / .4 + 1, 0, 1); b.o.scale.copy(b.s0).multiplyScalar(Math.max(.001, q)); if (t > b.end && !b.pop) { b.pop = true; const w = at(p.x, p.y, p.z); W.fx.burst(w.x, w.y, w.z, 11, { sp: 4, up: 5, size: .8, life: 1.2 }); } if (q <= 0) { b.gone = true; b.o.visible = false; } }
        for (let i = Math.random() < dt * 90 ? 2 : 0; i > 0; i--) { const w = at(GF.fr(-6, 6), GF.fr(7, 12), GF.fr(-3, 5)); W.fx.add(w.x, w.y, w.z, 0, -2, 0, 1.6, .7, GF.RAINBOW[(Math.random() * 7) | 0], 6, .4); }
      });
    };
    // the finished pile keeps twinkling
    W.twinkle = dt => { if (pile.visible && pile.scale.x > .6 && Math.random() < dt * 40) { const a = GF.fr(0, TAU), r = Math.sqrt(Math.random()) * R * .92, x = Math.cos(a) * r, z = Math.sin(a) * r, w = at(x, .35 + heap(x, z), z + .6); W.fx.add(w.x, w.y, w.z, 0, .2, 0, .5, 1.1, GF.pick([0xffffff, 0xffe9a8, 0xffc7ee, 0xbfe6ff]), 0); } };
  }

  function mountain(s) {
    const g = W.mount = new THREE.Group(); g.position.set(-38, -3, -9); g.scale.setScalar(.92); s.add(g);
    const mm = GF.heroMesh(GF.geo('props', 'mountain'), GF.hero({ grain: .8, gscale: .12, rim: .35 })); mm.scale.set(.92, 1.05, .92); g.add(mm); const lg = GF.glow(0xff7a2a, 17, .55); lg.position.set(0, 13, 1); g.add(lg);
    const L = []; for (let i = 0; i < 12; i++) { const a = i * 2.4, r = GF.fr(0, 2 + i * .32); L.push([Math.cos(a) * r, 14.2 + i * .62, Math.sin(a) * r, GF.fr(1.7, 2.7) + i * .07, GF.pick([0x75607c, 0x8a6a80, 0x5f4d6a, 0xd98a62]), 1, GF.fr(-.5, .5)]); }
    W.smoke = clouds(g, L);
    // Smashy's start ledge
    for (let i = 0; i < 9; i++) { const a = i / 9 * 3.6 + 1.2, r = GF.makeRock(i); r.position.set(GF.PEAK.x - 1.4 + Math.cos(a) * 3.9, .1, GF.PEAK.z + Math.sin(a) * 4.2); r.rotation.y = i * 1.7; r.scale.setScalar(GF.fr(.7, 1.25)); r.traverse(o => o.receiveShadow = true); s.add(r); }
  }

  function farClouds(s) {
    const L = []; for (let i = 0; i < 46; i++) { const x = GF.fr(-80, 80), z = GF.fr(-85, -30), y = GF.fr(-16, 5) - (z + 85) * .12; L.push([x, y, z, GF.fr(3.4, 7), x < -25 ? GF.pick([0xa88cae, 0xc09aa8]) : PASTEL[i % 6], .8, GF.fr(-.3, .3)]); }
    for (let i = 0; i < 20; i++) L.push([GF.fr(-52, 52), -15 + GF.fr(-1, 1), GF.fr(16, 34), GF.fr(3.4, 5.5), PASTEL[i % 6], .8, GF.fr(-.3, .3)]);
    W.far = clouds(s, L, true);
  }

  // ---------- glitter ----------
  function particles(s) {
    const N = 1400, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), siz = new Float32Array(N), alp = new Float32Array(N), P = []; for (let i = 0; i < N; i++) P.push({ life: 0 });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('siz', new THREE.BufferAttribute(siz, 1)); g.setAttribute('alp', new THREE.BufferAttribute(alp, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { px: { value: 600 } },
      vertexShader: 'attribute float siz; attribute float alp; attribute vec3 color; varying vec3 c; varying float a; uniform float px; void main(){ c = color; a = alp; vec4 p = modelViewMatrix * vec4(position,1.0); gl_PointSize = siz * px / -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 c; varying float a; void main(){ vec2 q = abs(gl_PointCoord - .5) * 2.0; float ray = pow(1.0 - q.x, 2.0) * exp(-q.y * 13.0) + pow(1.0 - q.y, 2.0) * exp(-q.x * 13.0); float core = 1.0 - smoothstep(.06, .42, length(q)); float v = min(1.0, ray * 1.25 + core); if (v * a < .03) discard; gl_FragColor = vec4(mix(c, vec3(1.0), min(1.0, core * .55 + ray * ray * .8)), v * a); }'
    });
    const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; s.add(o); let head = 0; const c = new THREE.Color();
    const fx = { mat: m, P,
      add(x, y, z, vx, vy, vz, life, size, color, grav = 9, drag = 1.2) { const p = P[head]; const i = head; head = (head + 1) % N; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = life; p.size = size; p.g = grav; p.d = drag; p.tw = Math.random() * 9; c.set(color); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; },
      burst(x, y, z, n, o2 = {}) { const { sp = 7, up = 5, size = .5, life = 1, colors = GF.RAINBOW, grav = 9 } = o2; for (let i = 0; i < n; i++) { const a = GF.fr(0, TAU), r = GF.fr(.2, 1) * sp; fx.add(x, y, z, Math.cos(a) * r, GF.fr(.3, 1) * up, Math.sin(a) * r, life * GF.fr(.6, 1.2), size * GF.fr(.6, 1.3), colors[(Math.random() * colors.length) | 0], grav); } },
      ring(x, y, z, n, sp, colors = [0xffffff, 0xffe9a8, 0xffc7ee]) { for (let i = 0; i < n; i++) { const a = i / n * TAU; fx.add(x + Math.cos(a) * .6, y, z + Math.sin(a) * .6, Math.cos(a) * sp, GF.fr(.6, 2), Math.sin(a) * sp, GF.fr(.35, .6), .55, colors[i % colors.length], 3, 3); } },
      update(dt) {
        for (let i = 0; i < N; i++) { const p = P[i]; if (p.life <= 0) { if (alp[i]) { alp[i] = 0; siz[i] = 0; } continue; } p.life -= dt; const k = 1 - Math.min(1, p.d * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; const f = Math.max(0, p.life / p.max); alp[i] = Math.min(1, f * 2.2); siz[i] = p.size * (.65 + .35 * Math.sin(p.tw += dt * 22)) * (.4 + f * .6); }
        g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.siz.needsUpdate = g.attributes.alp.needsUpdate = true;
      } };
    return fx;
  }

  // expanding shock rings, reused
  const rings = [];
  W.ring = (x, y, z, r, dur, color, thick = .16) => {
    let o = rings.find(q => !q.visible);
    if (!o) { o = mesh(new THREE.RingGeometry(1 - thick, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })); rings.push(o); W.scene.add(o); }
    o.visible = true; o.position.set(x, y + .12, z); o.material.color.set(color);
    GF.tween(dur, (e, k) => { o.scale.setScalar(.01 + r * e); o.material.opacity = (1 - k) * .9; }, GF.ease.out, () => { o.visible = false; });
  };
  W.clearRings = () => rings.forEach(r => r.visible = false);

  W.resize = (w, h) => { W.w = w; W.h = h; W.renderer.setSize(w, h, false); W.camera.aspect = w / h; W.camera.updateProjectionMatrix(); W.fx.mat.uniforms.px.value = h * W.renderer.getPixelRatio() * .5; };

  // half the width of ground in the picture, dz in front of the point the camera looks at, from dist away
  W.halfWidth = (dist, dz) => { const d = dist * .74; return (d * (d - .4) + (d - dz) * d) / Math.hypot(d - .4, d) * Math.tan(W.camera.fov * Math.PI / 360) * W.w / W.h; };

  // focus: where to look; dist: how far back. The camera keeps one heading, so left is always left.
  W.updateCamera = (dt, focus, dist, snap) => {
    const k = snap ? 1 : 1 - Math.exp(-5.5 * dt), c = W.camera;
    W.camLook.lerp(focus, k); W.dist = snap || !W.dist ? dist : GF.lerp(W.dist, dist, k * .6);
    c.position.set(W.camLook.x + W.camLook.x * -.06, W.camLook.y + W.dist * .74, W.camLook.z + W.dist * .74);
    if (W.shake > .001) { const s = W.shake * W.shake * (GF.calm ? .15 : .55); c.position.x += Math.sin(W.time * 71) * s; c.position.y += Math.sin(W.time * 93 + 1) * s; W.shake = Math.max(0, W.shake - dt * 2.4); }
    c.lookAt(W.camLook.x, W.camLook.y + .4, W.camLook.z);
    follow();
  };
  function follow() { W.sun.target.position.set(GF.clamp(W.camLook.x, -10, 12), 0, 0); W.sun.position.set(W.sun.target.position.x - 9, 26, 15); W.sky.position.copy(W.camera.position); }
  W.lookFrom = (px, py, pz, x, y, z) => { W.camera.position.set(px, py, pz); W.camLook.set(x, y, z); W.camera.lookAt(x, y, z); W.dist = 0; follow(); };
  W.time = 0;
  const day = new THREE.Color(0xd5dcff), dusk = new THREE.Color(0x9c7f9f);
  W.update = (dt, storm) => {
    W.time += dt; GF.time.value = W.time; W.storm = GF.damp(W.storm, storm, .8, dt); W.skyMat.uniforms.storm.value = W.storm; W.skyMat.uniforms.t.value = W.time;
    W.scene.fog.color.copy(day).lerp(dusk, W.storm * .75); W.sun.intensity = 2.15 - W.storm * .7; W.hemi.intensity = 1.55 - W.storm * .4;
    W.far.position.x = Math.sin(W.time * .03) * 4; W.smoke.rotation.y = W.time * .08; W.smoke.position.y = Math.sin(W.time * .7) * .3;
    if (Math.random() < dt * 5) W.fx.add(-38 + GF.fr(-3, 3), 8, -9 + GF.fr(-3, 3), GF.fr(-1, 2), GF.fr(3, 7), GF.fr(-1, 2), 2, .7, 0xffa040, 1, .3);
    if (Math.random() < dt * 6) W.fx.add(GF.fr(-14, 26), GF.fr(2, 7), GF.fr(-9, 9), GF.fr(-.4, .4), -.4, 0, 2.6, .3, GF.RAINBOW[(Math.random() * 7) | 0], .1, 0);
    W.twinkle(dt); W.fx.update(dt);
  };
  W.render = () => W.renderer.render(W.scene, W.camera);
}
