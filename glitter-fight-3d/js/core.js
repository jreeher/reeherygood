// Shared helpers: random numbers, easing, a game-time scheduler, textures and materials.
'use strict';
window.GF = {};
{
  const GF = window.GF;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  GF.V = V;
  GF.TAU = Math.PI * 2;
  GF.RAINBOW = [0xff5d6c, 0xff9a4a, 0xffd84d, 0x66d977, 0x4fb8ff, 0x7d7bff, 0xc77dff];

  // --- random (seedable so test games can be replayed) ---
  let seed = (Math.random() * 1e9) | 0;
  GF.seed = s => { seed = s | 0; };
  GF.rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  GF.rr = (a, b) => a + GF.rnd() * (b - a);
  GF.pick = a => a[(GF.rnd() * a.length) | 0];
  GF.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = (GF.rnd() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // cosmetic randomness never touches the game's own sequence
  GF.fr = (a, b) => a + Math.random() * (b - a);

  GF.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  GF.lerp = (a, b, t) => a + (b - a) * t;
  GF.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  GF.angDamp = (a, b, k, dt) => { let d = (b - a) % GF.TAU; if (d > Math.PI) d -= GF.TAU; if (d < -Math.PI) d += GF.TAU; return a + d * (1 - Math.exp(-k * dt)); };
  GF.smooth = t => t * t * (3 - 2 * t);
  GF.ease = {
    out: t => 1 - (1 - t) * (1 - t) * (1 - t),
    in: t => t * t * t,
    io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    back: t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2),
    lin: t => t,
    bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; }
  };

  // --- scheduler that runs on game time, so pausing stops it ---
  let jobs = [];
  GF.after = (t, fn) => { const j = { t, fn }; jobs.push(j); return j; };
  GF.tween = (dur, fn, ease, done) => { const j = { t: 0, dur, tw: fn, ease: ease || GF.ease.lin, done }; jobs.push(j); fn(j.ease(0), 0); return j; };
  GF.cancel = j => { if (j) j.dead = true; };
  GF.clearJobs = () => { for (const j of jobs) j.dead = true; jobs = []; };
  GF.runJobs = dt => {
    const list = jobs; jobs = [];
    const keep = [];
    for (const j of list) {
      if (j.dead) continue;
      if (j.tw) {
        j.t += dt; const k = Math.min(1, j.t / j.dur); j.tw(j.ease(k), k);
        if (k >= 1) { j.dead = true; if (j.done) j.done(); }
      } else { j.t -= dt; if (j.t <= 0) { j.dead = true; j.fn(); } }
      if (!j.dead) keep.push(j);
    }
    jobs = keep.concat(jobs);
  };

  // --- textures ---
  GF.img = {};
  GF.loadArt = () => Promise.all(Object.keys(GF_ART).map(k => new Promise(res => {
    const im = new Image(); im.onload = () => { GF.img[k] = im; res(); }; im.onerror = () => res(); im.src = GF_ART[k];
  })));
  GF.canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  const artCache = {};
  GF.artTex = k => artCache[k] || (artCache[k] = GF.canvasTex(256, 256, (g, w, h) => { if (GF.img[k]) g.drawImage(GF.img[k], 0, 0, w, h); }));
  GF.roundRect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  // --- materials ---
  // Pearl: a soft rainbow sheen that shifts with the viewing angle, like the pearly clouds in the box art.
  GF.pearl = (color, opt = {}) => {
    const { sheen = .22, ...o } = opt;
    const m = new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .05, ...o });
    m.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
        `{ float fz = 1.0 - abs(dot(normalize(vViewPosition), normal));
           vec3 ir = 0.5 + 0.5 * cos(6.2831 * (fz * 1.1 + normal.y * 0.35 + normal.x * 0.2 + vec3(0.0, 0.33, 0.67)));
           outgoingLight = mix(outgoingLight, outgoingLight * 0.55 + ir * 0.6, ${sheen.toFixed(3)} * (0.35 + 0.65 * fz)); }
         #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'pearl' + sheen;
    return m;
  };
  GF.lam = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
  GF.basic = (color, o) => new THREE.MeshBasicMaterial({ color, ...o });

  // Merge geometries that have position + normal (+ optional color) into one non-indexed geometry.
  GF.merge = list => {
    const pos = [], nor = [], col = [];
    for (let g of list) {
      if (g.index) g = g.toNonIndexed();
      const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i));
        if (c) col.push(c.getX(i), c.getY(i), c.getZ(i)); else col.push(1, 1, 1);
      }
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return o;
  };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  // place(geometry, x,y,z, rx,ry,rz, scale|[sx,sy,sz], color)
  GF.place = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, color) => {
    g = g.clone(); const S = Array.isArray(s) ? V(...s) : V(s, s, s);
    M4.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S); g.applyMatrix4(M4);
    if (color !== undefined) GF.tint(g, color);
    return g;
  };
  GF.tint = (g, color) => {
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  };
}
