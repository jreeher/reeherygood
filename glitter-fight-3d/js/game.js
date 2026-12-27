// Game rules and everything that moves. All tuning numbers live in MODES and RULES.
'use strict';
{
  const GF = window.GF, W = GF.world, V = GF.V, { rnd, rr, pick, clamp, lerp, after, tween, ease, TAU } = GF;

  // To win, clear the board: Smashy's health is exactly what the dealt pairs hit for (see deal). Easy has 12 tiles, the others 24.
  // march sets how hard Medium, Hard and Ultra are: seconds between Smashy's jumps (he strolls faster too).
  const BASE = { minSpeed: 4.6, minions: [1, 2, 2], rocks: [1, 2, 3], shields: 0, charge: 2, peek: 0, acts: { minion: 4, rocks: 3, shorten: 2, charge: 2, quake: 2 } };
  GF.MODES = {
    easy: { ...BASE, name: 'Easy', tiles: ['arrow', 'cannon', 'rainbow', 'unicorn', 'cloudy', 'tornado'], march: 9.5, shields: 1, peek: 4.4, minSpeed: 3.5, minions: [1, 1, 2], rocks: [1, 2, 2], charge: 1, acts: { minion: 4, rocks: 3, shorten: 1, taunt: 2, charge: 1 } },   // gentler, for the youngest
    medium: { ...BASE, name: 'Medium', march: 6.5 },
    hard: { ...BASE, name: 'Hard', march: 4 },
    ultra: { ...BASE, name: 'Ultra Smash', march: 2.6 }
  };
  GF.RULES = { actionEvery: 30, firstAction: 14, run: 9.2, super: 8, mismatch: 1.15, cubeTime: 12, tickleRest: 14, tickleTime: 2.4 };
  const R = GF.RULES, ALL = Object.keys(GF.POWERS);
  GF.ACTS = {
    minion: { icon: 'i_egg', name: 'Rock minion', say: ['Go get her, tiny rock!', 'Hatch, my pebbles!'] },
    rocks: { icon: 'i_rock', name: 'Rock toss', say: ['Rocks for your tiles!', 'No flipping that one!'] },
    shorten: { icon: 'i_thunder', name: 'Thunder', say: ['Thunder! Shorter path!', 'Squish the path!'] },
    charge: { icon: 'i_fist', name: 'Charge', say: ['Smashy CHARGE!', 'Coming through!'] },
    quake: { icon: 'i_smashy', name: 'Big stomp', say: ['BIG STOMP! Better jump!', 'Boing time!'] },
    taunt: { icon: 'i_smashy', name: 'Taunt', say: ['Nyah nyah nyah!', 'Smashy has the best moss!'] }
  };

  const G = GF.G = { phase: 'title', tiles: [], slots: [], players: [], minions: [], gems: [], flips: [], stats: {} };
  const snd = (n, a) => GF.snd && GF.snd(n, a), ui = () => GF.ui;
  let S; // Smashy

  // ---------- set up ----------
  G.init = () => {
    S = G.S = Object.assign(GF.makeSmashy(), { slot: -1, x: 0, z: 0, y: 0, yaw: 0, busy: false });
    W.scene.add(S.root);
    G.players = [makePlayer(false), makePlayer(true)];
    G.cube = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(5.4, 6.4, 5), new THREE.MeshStandardMaterial({ color: 0xffb6f2, transparent: true, opacity: .34, roughness: .15, emissive: 0x9a3f90, emissiveIntensity: .35, depthWrite: false })); box.position.y = 3.2; G.cube.add(box);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8 })); e.position.y = 3.2; G.cube.add(e); G.cube.visible = false; W.scene.add(G.cube);
    G.bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffe08a, side: THREE.DoubleSide })); G.bolt.visible = false; W.scene.add(G.bolt);
    // quake wave
    G.wave = new THREE.Mesh(new THREE.TorusGeometry(1, .035, 8, 70).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: .9 })); G.wave.visible = false; W.scene.add(G.wave);
    G.mark = new THREE.Mesh(new THREE.PlaneGeometry(4.75, 4.75).rotateX(-Math.PI / 2), GF.basic(0xffffff, { transparent: true, opacity: .95, depthWrite: false, map: GF.canvasTex(256, 256, (g, w) => { for (const [lw, a] of [[34, .10], [24, .16], [15, .3], [7, 1]]) { g.strokeStyle = `rgba(255,248,205,${a})`; g.lineWidth = lw; GF.roundRect(g, 24, 24, w - 48, w - 48, 34); g.stroke(); } }) })); G.mark.visible = false; W.scene.add(G.mark);
    G.title();
  };
  function makePlayer(king) {
    const m = GF.makeRoyal(king); W.scene.add(m.root, m.hair); m.root.scale.setScalar(1.3);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.74, .92, 28).rotateX(-Math.PI / 2), GF.basic(king ? 0x4d8dff : 0xff5fb8, { transparent: true, opacity: .75, depthWrite: false })); W.scene.add(ring);
    const pin = new THREE.Mesh(new THREE.ConeGeometry(.34, .6, 4).rotateX(Math.PI), GF.basic(king ? 0x4d8dff : 0xff5fb8, { depthTest: false, transparent: true })); pin.renderOrder = 20; pin.visible = false; W.scene.add(pin);
    const p = { m, ring, pin, king, name: king ? 'King' : 'Queen', x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, state: 'run', t: 0, inv: 0, active: !king, in: { x: 0, z: 0, hold: false, press: 0 }, sq: 0, trail: 0 };
    return p;
  }
  function resetPlayer(p, i) { Object.assign(p, { x: GF.HOME.x - 2.5, z: 1.5 + i * 3, y: 0, vx: 0, vz: 0, vy: 0, yaw: -Math.PI / 2, state: 'run', t: 0, inv: 0, sq: 0 }); p.in.press = 0; p.m.chain.forEach((c, k) => c.set(p.x + k * .1, 3, p.z)); }

  function clearBoard() {
    GF.clearJobs(); W.clearRings();
    G.tiles.forEach(t => { W.scene.remove(t.v.root); if (t.rock) W.scene.remove(t.rock.m); }); G.tiles = [];
    G.minions.forEach(m => W.scene.remove(m.v.root)); G.minions = [];
    G.gems.forEach(g => g.m.visible = false); G.gems = []; G.flips = [];
    (G.loose || []).forEach(o => W.scene.remove(o)); G.loose = [];
    G.cube.visible = G.bolt.visible = G.wave.visible = G.mark.visible = false; G.waveR = 0; W.castleReset();
    W.shake = 0;
  }
  const tmpObj = o => { G.loose.push(o); W.scene.add(o); return o; };
  const drop = o => { W.scene.remove(o); const i = G.loose.indexOf(o); if (i >= 0) G.loose.splice(i, 1); };

  G.title = () => {
    clearBoard(); G.phase = 'title'; G.smashed = false; G.t = 0;
    layout(); W.dots.count = 0;
    G.players.forEach((p, i) => { p.active = i === 0; resetPlayer(p, i); });
    const q = G.players[0]; q.x = 18.7; q.z = 4.6; q.yaw = -.35;
    q.m.chain.forEach((c, k) => c.set(q.x + k * .1, 3, q.z));
    Object.assign(S, { slot: -1, x: 6.0, z: 5.0, y: 0, yaw: .5, hp: 1, busy: false, stuck: 0, hopping: false, target: undefined, spinY: 0 }); S.glitter.uG.value = 0; moods({});
    const tall = W.w / W.h < .95; if (tall) { S.x = 9.7; S.z = .5; q.x = 15.4; q.z = 6; }
    (tall ? [] : ['arrow', 'unicorn', 'tornado']).forEach((k, i) => { const v = GF.makeTile(k, k), x = 9.2 + i * 3.1, z = [1.4, .2, 1.4][i]; v.root.scale.setScalar(.62); v.root.position.set(x, GF.groundY(x, z) + 1.1, z); v.root.rotation.set(.8, [.25, 0, -.25][i], 0); v.card.rotation.x = Math.PI; tmpObj(v.root); v.root.userData.bob = i; });
  };
  const moods = o => { G.mood = Object.assign({ move: 0, raise: 0, giggle: 0, dance: 0, flail: 0, roar: 0, sit: 0 }, o); };
  const mood = (k, v) => { G.mood[k] = v; };

  function layout(small) {   // three rows of 8, or two rows of 6 on Easy
    const cols = small ? 6 : 8, rows = small ? [2.9, -2.9] : [5.35, 0, -5.35], n = rows.length, gap = 35.7 / (cols - 1);
    G.slots = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < n; r++) {
      const k = c % 2 ? n - 1 - r : r, x = -17.6 + c * gap + Math.sin(k * 2.1 + c) * .18, z = rows[k] + Math.sin(c * 1.7) * .4;
      G.slots.push({ x, z, y: GF.groundY(x, z) + .34 });
    }
    G.N = G.slots.length; G.slots.push({ x: GF.GATE.x, z: GF.GATE.z, y: GF.groundY(GF.GATE.x, GF.GATE.z) + .05 });
  }
  const slotPos = i => i < 0 ? { x: GF.PEAK.x, z: GF.PEAK.z, y: GF.groundY(GF.PEAK.x, GF.PEAK.z) } : i > G.N ? { x: GF.CASTLE.x + .4, z: GF.CASTLE.z, y: GF.groundY(27.5, 0) } : G.slots[i];

  G.start = (mode, two) => {
    clearBoard(); const M = G.M = GF.MODES[mode]; layout(!!M.tiles); G.mode = mode; G.bestKey = mode; G.two = !!two;
    W.setRoute([slotPos(-1), ...G.slots]);
    deal();
    Object.assign(G, { phase: 'intro', smashed: false, t: 0, time: 0, shields: M.shields, meter: 0, gemT: 2, nextAct: 'minion', lastAct: '', acts: 0, actionT: R.firstAction, tele: false, slow: 1, slowT: 0, lookS: 0, lockT: 0, stats: { flips: 0, matches: 0, squash: 0, home: 0, gate: false, rocks: 0, tickles: 0 }});
    G.players.forEach((p, i) => { p.active = i === 0 || G.two; resetPlayer(p, i); });
    const s = slotPos(-1); Object.assign(S, { slot: -1, x: s.x, z: s.z, y: s.y, yaw: Math.PI / 2, marchT: M.march * .8, busy: false, stuck: 0, tickle: 0, tickleCd: 0, hopping: false, target: undefined, want: undefined, spinY: 0, mv: null }); S.glitter.uG.value = 0; moods({});
    shieldsUi(); ui().hud(); snd('start');
    after(1.0, () => { mood('roar', 1); mood('raise', 1); snd('roar'); W.shake = .6; ui().say('Smashy smash castle!', 1.9); });
    after(2.3, () => { mood('roar', 0); mood('raise', 0); });
    const dur = M.peek ? 4.3 + M.peek : 3.9;
    if (M.peek) { after(4.1, () => { ui().toast('Peek! Remember where things are', 3); G.tiles.forEach((t, i) => after(i * .03, () => peek(t, M.peek))); }); }
    after(dur, () => { G.phase = 'play'; ui().toast('Go!', 1); snd('go'); });
  };
  // One shuffled deck, dealt once. His health is the sum of what its pairs hit for, so clearing every tile is what beats him.
  function deal() {
    const deck = [], kinds = G.M.tiles || ALL; G.hp = G.maxHp = kinds.reduce((n, t) => n + GF.POWERS[t].dmg, 0); kinds.forEach(t => { if (t === 'royals') deck.push(['royals', 'queen'], ['royals', 'king']); else deck.push([t, t], [t, t]); });
    const cards = GF.shuffle(deck);
    cards.forEach(([type, art], i) => {
      const v = GF.makeTile(type, art), n = i, s = G.slots[n], t = { type, art, slot: n, v, x: s.x, z: s.z, y: s.y, up: false, a: 0, matched: false, rock: null, peek: 0, frozen: false, lift: 30, seen: 0 };
      v.root.position.set(t.x, t.y + 30, t.z); W.scene.add(v.root); G.tiles.push(t);
      after(.25 + i * .055, () => tween(.55, e => t.lift = (1 - e) * 14, ease.bounce, () => snd('tap', i)));
    });
  }
  G.skipIntro = () => { if (G.phase === 'intro' && G.t > .6 && !G.M.peek) { G.tiles.forEach(t => t.lift = 0); GF.clearJobs(); moods({}); G.phase = 'play'; snd('go'); } };

  // ---------- tiles ----------
  const alive = i => G.tiles.find(t => t.slot === i && !t.matched);
  const nextSlot = s => { for (let i = s + 1; i < G.N; i++) if (alive(i)) return i; return s < G.N ? G.N : G.N + 1; };
  const prevSlot = s => { for (let i = Math.min(s, G.N) - 1; i >= 0; i--) if (alive(i)) return i; return -1; };
  G.nextSlot = nextSlot; G.alive = alive;
  const gaps = () => { const L = G.tiles.filter(t => !t.matched); return L.length ? G.N - Math.min(...L.map(t => t.slot)) - L.length : 0; };
  G.onTile = t => !t.matched && S.slot === t.slot && !S.hopping && Math.hypot(t.x - S.x, t.z - S.z) < 2.1;   // once he has strolled off, the tile is free again
  const partner = (a, b) => a !== b && a.type === b.type;
  function setUp(t, up) { if (t.up === up) return; t.up = up; t.from = t.a; t.k = 0; t.flipping = true; }
  function peek(t, dur) { if (t.matched || t.up) return; t.peek = Math.max(t.peek, dur); t.seen++; }
  G.peek = peek;
  G.tileAt = (x, z, r = 2.45) => { let b = null, d = r; for (const t of G.tiles) { if (t.matched || t.lift > 2) continue; const q = Math.max(Math.abs(t.x - x), Math.abs(t.z - z)); if (q < d) { d = q; b = t; } } return b; };

  function returnFlips() { const f = G.flips; G.flips = []; G.lockT = 0; f.forEach(t => { if (!t.frozen && !t.matched) setUp(t, false); }); ui().cards(); }
  function flip(t, p) {
    if (t.matched || (t.up && !t.frozen)) { snd('dud'); return; }
    if (G.onTile(t)) { snd('dud'); ui().pop(t.x, t.y + 5.5, t.z, 'Smashy is on it!', 'warn'); return; }
    if (t.frozen) {
      const o = G.tiles.find(q => q !== t && q.frozen && !q.matched && partner(q, t)); if (o) return match(t, o);
      snd('dud'); ui().pop(t.x, t.y + 1.6, t.z, 'Frozen. Find its twin!', 'info'); return;
    }
    if (G.flips.length >= 2) returnFlips();
    t.peek = 0; setUp(t, true); t.seen++; G.stats.flips++; snd('flip', G.flips.length);
    const fz = G.tiles.find(q => q.frozen && !q.matched && partner(q, t)); if (fz) { ui().cards(); return after(.42, () => match(t, fz)); }
    G.flips.push(t); ui().cards();
    if (G.flips.length === 2) {
      const [a, b] = G.flips;
      if (partner(a, b)) { G.flips = []; after(.42, () => match(a, b)); }
      else { G.lockT = R.mismatch; after(.45, () => { snd('nope'); ui().cards('no'); }); }
    }
  }
  G.flip = flip;

  function match(a, b) {
    if (a.matched || b.matched || G.phase !== 'play') return;
    G.flips = G.flips.filter(t => t !== a && t !== b);
    G.stats.matches++; const P = GF.POWERS[a.type]; ui().cards('yes', a, b); snd('match'); ui().power(a, b, P);
    [a, b].forEach(t => {
      t.matched = true; t.frozen = false; t.peek = 0; if (t.rock) breakRock(t, true);
      W.fx.burst(t.x, t.y + 1, t.z, 34, { sp: 6, up: 8, size: .6 }); W.ring(t.x, t.y, t.z, 4.5, .5, P.c);
      tween(.75, (e, k) => { t.lift = Math.sin(Math.min(1, k * 1.3) * Math.PI / 2) * 2.6; t.spin = e * TAU; t.shrink = k > .62 ? 1 - (k - .62) / .38 : 1; }, ease.io, () => { t.v.root.visible = false; W.fx.burst(t.x, t.y + 2.6, t.z, 26, { sp: 5, up: 4, size: .55 }); });
    });
    for (let i = 0; i < 2; i++) addGem([a, b][i].x + rr(-1, 1), [a, b][i].z + rr(-1, 1), true);
    slowmo(.45, .5); G.lookS = 1.5;
    after(.55, () => power(a, b));
  }
  const slowmo = (s, t) => { if (GF.calm) return; G.slow = s; G.slowT = t; };

  // ---------- powers ----------
  function shoot(from, art, n, gap, size, cb, o = {}) {
    for (let i = 0; i < n; i++) after(i * gap, () => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GF.artTex(art), transparent: true, depthWrite: false })); sp.scale.setScalar(size); sp.renderOrder = 7; tmpObj(sp);
      const x0 = from.x, y0 = from.y + 2.4, z0 = from.z, dur = o.dur || .62; snd('whoosh', i);
      tween(dur, (e, k) => {
        const tx = S.x, ty = S.y + 3.2, tz = S.z; sp.position.set(lerp(x0, tx, e), lerp(y0, ty, e) + Math.sin(k * Math.PI) * (o.arc ?? 3.2), lerp(z0, tz, e));
        if (o.spin) sp.material.rotation = k * o.spin; if (Math.random() < .9) W.fx.add(sp.position.x, sp.position.y, sp.position.z, GF.fr(-1, 1), GF.fr(-1, 1), GF.fr(-1, 1), .7, .6, pick2(GF.RAINBOW), 2);
      }, o.ease || ease.in, () => { drop(sp); cb(i); });
    });
  }
  const pick2 = a => a[(Math.random() * a.length) | 0];
  function power(a, b) {
    if (G.phase !== 'play') return;
    const k = a.type, P = GF.POWERS[k], mid = { x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 }, src = Math.hypot(a.x - S.x, a.z - S.z) < Math.hypot(b.x - S.x, b.z - S.z) ? a : b;
    const back = n => { if (G.phase === 'play') pushBack(n); };
    if (k === 'arrow') shoot(src, 'arrow', 1, 0, 3, () => hit(1));
    else if (k === 'cannon') { G.tileFx(src, 'cannon'); [a, b].forEach((t, i) => after(.25 + i * .28, () => ball(src, () => hit(1), i))); }
    else if (k === 'rainbow') { G.tileFx(src, 'rainbow'); for (let i = 0; i < 3; i++) after(.2 + i * .24, () => ball(src, () => hit(1), i, true)); }
    else if (k === 'cloudy') { G.tileFx(src, 'cloudy'); after(.3, () => { snd('wind'); for (let i = 0; i < 30; i++) after(i * .018, () => { const d = Math.hypot(S.x - src.x, S.z - src.z) || 1; W.fx.add(src.x, src.y + 3, src.z, (S.x - src.x) / d * 26, GF.fr(-1, 1), (S.z - src.z) / d * 26, .9, 1, 0xffffff, 0, .3); }); hit(1); back(1); }); }
    else if (k === 'unicorn') shoot(src, 'unicorn', 1, 0, 3.6, () => { hit(2); back(2); }, { arc: 1.4, dur: .7 });
    else if (k === 'tornado') shoot(src, 'tornado', 1, 0, 5, () => { snd('wind'); hit(1); back(3); W.fx.burst(S.x, S.y + 3, S.z, 60, { sp: 8, up: 8, size: .7 }); }, { arc: 0, dur: 1, ease: ease.io });
    else if (k === 'royals') { [a, b].forEach((t, i) => after(i * .3, () => shoot(t, t.art, 1, 0, 4, () => { if (i) { hit(1); back(3); } else hit(2); }, { dur: .7 }))); }
    else if (k === 'freeze') { shoot(src, 'freeze', 1, 0, 3, () => hit(1), { spin: 9 }); const L = GF.shuffle(G.tiles.filter(t => !t.matched && !t.up && !t.rock && !t.frozen && !G.flips.some(f => partner(f, t)))), pickd = []; for (const t of L) if (pickd.length < 2 && !pickd.some(q => partner(q, t))) pickd.push(t); pickd.forEach((t, i) => after(.35 + i * .3, () => { if (t.matched || t.up) return; t.frozen = true; t.peek = 0; setUp(t, true); t.seen++; snd('freeze'); W.fx.burst(t.x, t.y + 1, t.z, 24, { colors: [0xbff4ff, 0xffffff, 0x7fdcff], sp: 4 }); })); }
    else if (k === 'guard') { shoot(src, 'guard', 1, 0, 3.4, () => hit(1)); after(.5, () => { G.shields++; shieldsUi(); snd('shield'); W.fx.burst(GF.GATE.x, 5, 0, 40, { sp: 6 }); ui().hud(); }); }
    else if (k === 'cube') shoot(src, 'cube', 1, 0, 3.4, () => { hit(1); if (G.phase === 'play') cube(); }, { spin: 5, dur: .75 });
    else if (k === 'sparkler') { shoot(src, 'sparkler', 1, 0, 3, () => hit(1), { spin: 6 }); G.tileFx(src, 'sparkler'); const L = GF.shuffle(G.tiles.filter(t => !t.matched && !t.up)).sort((p, q) => p.seen - q.seen).slice(0, 4); L.forEach((t, i) => after(.3 + i * .18, () => { peek(t, 4); snd('peek', i); W.fx.burst(t.x, t.y + 1, t.z, 18, { colors: [0xffe27a, 0xffffff] }); })); }
    else if (k === 'hole') hole(mid);
  }
  G.power = power;
  G.tileFx = (t, art) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GF.artTex(art), transparent: true, depthWrite: false })); sp.renderOrder = 7; tmpObj(sp); tween(1.3, (e, k) => { const s = k < .15 ? ease.back(k / .15) : k > .85 ? (1 - k) / .15 : 1; sp.scale.setScalar(Math.max(.01, 4.4 * s)); sp.position.set(t.x, t.y + 3.4 + Math.sin(k * 9) * .15, t.z); }, null, () => drop(sp)); };
  const ballG = new THREE.IcosahedronGeometry(.42, 1);
  function ball(from, cb, i, bow) {
    const m = tmpObj(new THREE.Mesh(ballG, GF.basic(GF.RAINBOW[(i * 2) % 7]))); const x0 = from.x, y0 = from.y + 3.4, z0 = from.z, side = (i - 1) * 2.6; snd(bow ? 'whoosh' : 'cannon', i);
    if (bow) m.scale.set(.7, .7, 2.4);
    tween(.55, (e, k) => { const o = V(m.position.x, m.position.y, m.position.z); m.position.set(lerp(x0, S.x, k), lerp(y0, S.y + 3.2, k) + Math.sin(k * Math.PI) * 3, lerp(z0, S.z, k) + Math.sin(k * Math.PI) * side); if (bow) m.lookAt(m.position.clone().multiplyScalar(2).sub(o)); for (let q = 0; q < 2; q++) W.fx.add(m.position.x, m.position.y, m.position.z, GF.fr(-.6, .6), GF.fr(-.6, .6), GF.fr(-.6, .6), .6, .7, bow ? pick2(GF.RAINBOW) : m.material.color.getHex(), 1); }, null, () => { drop(m); cb(); });
  }
  function hole(p) {
    const m = tmpObj(new THREE.Mesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: GF.artTex('hole'), transparent: true, depthWrite: false }))); m.position.set(p.x, GF.groundY(p.x, p.z) + .7, p.z); snd('hole');
    tween(2.1, (e, k) => { m.rotation.y = -k * 14; m.scale.setScalar(Math.max(.01, k < .2 ? ease.back(k / .2) : k > .8 ? (1 - k) / .2 : 1)); }, null, () => drop(m));
    const suck = (o, free) => { const x = o.position.x, y = o.position.y, z = o.position.z; tween(.9, (e, k) => { const a = k * 7, r = (1 - e); o.position.set(p.x + (x - p.x) * r * Math.cos(a) - (z - p.z) * r * Math.sin(a), lerp(y + 2.4 * Math.sin(k * Math.PI), p.y, e), p.z + (z - p.z) * r * Math.cos(a) + (x - p.x) * r * Math.sin(a)); o.scale.setScalar(Math.max(.01, 1 - e * .9)); }, ease.io, free); };
    after(.3, () => { G.tiles.forEach(t => { if (t.rock) { const r = t.rock; t.rock = null; G.loose.push(r.m); suck(r.m, () => drop(r.m)); } }); G.minions.slice().forEach(n => { G.minions.splice(G.minions.indexOf(n), 1); G.loose.push(n.v.root); suck(n.v.root, () => drop(n.v.root)); }); });
    after(1.0, () => hit(1));
  }
  function cube() { S.stuck = R.cubeTime; G.cube.visible = true; snd('jelly'); ui().say('Mmmf! Sticky!', 2.2); tween(.6, e => G.cube.scale.setScalar(Math.max(.01, e)), ease.back); }

  function hit(n) {
    if (G.phase !== 'play') return;
    G.hp = Math.max(0, G.hp - n); S.flash = 1; W.shake = Math.min(1, W.shake + .35 + n * .12); snd('hit', n);
    W.fx.burst(S.x, S.y + 3.4, S.z, 40 + n * 20, { sp: 8, up: 7, size: .7 }); ui().pop(S.x, S.y + 6.2, S.z, '-' + n, 'dmg');
    { const g0 = S.glitter.uG.value, g1 = (1 - G.hp / G.maxHp) * .85; tween(.5, e => S.glitter.uG.value = lerp(g0, g1, e)); } mood('flail', .5); after(.35, () => mood('flail', 0)); ui().hud(true);
    if (G.hp <= 0) win('Smashy is covered in glitter!');
    else if (rnd() < .5) ui().say(pick(['Ow! Sparkly!', 'Hey! Glitter gets everywhere!', 'Smashy not shiny!', 'Pfft! Glitter in mouth!', 'It tickles!']), 1.6);
  }
  G.hit = hit;

  // ---------- Smashy moves ----------
  function moveTo(slot, style, done) {
    GF.cancel(S.mv); const a = { x: S.x, z: S.z, y: S.y }, b = slotPos(slot), d = Math.hypot(b.x - a.x, b.z - a.z), leap = style === 'leap' || (style !== 'push' && d > 7.2);
    const dur = style === 'push' ? .55 + d * .035 : leap ? .55 + d * .035 : d / (style === 'charge' ? 7.5 : 4.4);
    S.hopping = true; S.target = slot; if (style !== 'push') S.want = Math.atan2(b.x - a.x, b.z - a.z);
    mood('move', style === 'push' || leap ? 0 : style === 'charge' ? 1.6 : 1); mood('flail', style === 'push' ? 1 : 0); if (leap) { mood('raise', .7); snd('leap'); if (G.phase === 'play') W.ring(b.x, b.y, b.z, 3, dur, 0xff5a3d, .3); }
    let st = 0;
    S.mv = tween(dur, (e, k) => {
      S.x = lerp(a.x, b.x, e); S.z = lerp(a.z, b.z, e); S.y = lerp(a.y, b.y, e) + (leap ? Math.sin(k * Math.PI) * (2.4 + d * .16) : style === 'push' ? Math.sin(k * Math.PI) * 1.6 : 0);
      if (!leap && style !== 'push') { S.y = Math.max(S.y, GF.groundY(S.x, S.z) + .05); const q = Math.floor(k * dur / .36); if (q > st) { st = q; stomp(.16); } } else if (style === 'push') S.spinY = e * TAU * (d > 9 ? 2 : 1);
    }, leap || style === 'push' ? null : ease.lin, () => { S.slot = slot; S.hopping = false; S.spinY = 0; S.mv = null; mood('move', 0); mood('flail', 0); mood('raise', 0); stomp(leap ? .5 : .28, leap || style === 'push'); if (done) done(); });
  }
  // Between jumps he never stands still: he strolls toward the next step and has used up a bit under half of the gap when the jump is due
  function stroll(dt) {
    const go = !S.busy && !S.hopping; if (!go) { if (S.strolling) { S.strolling = false; if (!S.hopping) mood('move', 0); } return; }
    const a = slotPos(S.slot), b = slotPos(nextSlot(S.slot)), full = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = b.x - S.x, dz = b.z - S.z, rem = Math.hypot(dx, dz) || 1, end = Math.max(full * .55, 2.4);
    const v = clamp(full * .5 / G.M.march, .3, 1.1) * clamp((rem - end) / .9, 0, 1), k = Math.min(1, v * dt / rem); S.x += dx * k; S.z += dz * k; S.strolling = true; mood('move', v > .02 ? .5 : .25);
    const T = G.tiles.find(t => !t.matched && Math.abs(t.x - S.x) < 2 && Math.abs(t.z - S.z) < 2), h = T ? T.y : GF.groundY(S.x, S.z) + .05; S.y = GF.damp(S.y, h, 9, dt);
  }
  function stomp(p, dust) {
    W.shake = Math.min(1, Math.max(W.shake, p)); snd('stomp', p);
    if (dust) { W.ring(S.x, S.y, S.z, 5, .45, 0xffffff); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; W.fx.add(S.x + Math.cos(a) * 2, S.y + .3, S.z + Math.sin(a) * 2, Math.cos(a) * 5, 1.5, Math.sin(a) * 5, .5, .9, 0xfff4e0, 2, 3); } }
    for (const pl of G.players) if (pl.active && pl.state === 'run' && Math.hypot(pl.x - S.x, pl.z - S.z) < 2.3) bump(pl, S.x, S.z, 9);
  }
  function march(style, n = 1, done) {
    if (G.phase !== 'play') return;
    const s = nextSlot(S.slot);
    if (s === G.N + 1) return enterCastle();
    if (s === G.N && !G.stats.gate) { G.stats.gate = true; }
    if (s === G.N) { ui().toast('He is at the Rainbow Gate! Hurry!', 2.4, 'bad'); snd('alarm'); }
    moveTo(s, style, () => { if (n > 1 && G.phase === 'play' && S.slot < G.N) march(style, n - 1, done); else if (done) done(); });
  }
  function pushBack(n) {
    if (S.stuck > 0) { S.stuck = 0; G.cube.visible = false; W.fx.burst(S.x, S.y + 3, S.z, 40, { colors: [0xffb6f2, 0xffffff] }); }
    let s = S.hopping && S.target <= G.N ? Math.max(S.slot, S.target) : S.slot; for (let i = 0; i < n; i++) s = prevSlot(s);
    S.busy = true; snd('push'); ui().say(pick(['Whoa whoa whoa!', 'Aaaaah!', 'Not backwards!']), 1.3);
    moveTo(s, 'push', () => { S.busy = false; S.marchT = Math.max(S.marchT, G.M.march * .75); });
  }
  function enterCastle() {
    S.busy = true;
    if (G.shields > 0) {
      const b = slotPos(G.N), x0 = S.x; S.want = Math.PI / 2; mood('move', 1.2);
      tween(.5, e => { S.x = lerp(x0, Math.max(x0, b.x) + .8, e); }, null, () => {
        if (G.phase !== 'play') return; G.shields--; shieldsUi(); ui().hud(); snd('shield'); snd('hit', 2); W.fx.burst(S.x + 1.5, S.y + 3, S.z, 80, { sp: 10, up: 8, size: .8 }); W.ring(S.x, S.y, S.z, 9, .6, 0xbfd0ff); W.shake = .8; ui().toast('The shield saved the castle!', 2.2, 'good'); pushBack(4);
      }); return;
    }
    G.phase = 'lose'; G.t = 0; ui().toast('', 0); const c = slotPos(G.N + 1); S.want = Math.PI / 2;
    moveTo(G.N + 1, 'walk', () => { mood('raise', 1); mood('roar', 1); after(.7, () => {
        mood('raise', 0); W.shake = 1; snd('bigstomp'); snd('shatter'); ui().flash(); W.castleSmash(); G.smashed = true; ui().say('SMASHY SMASH!', 1.5);
        const g0 = S.glitter.uG.value, a = { x: S.x, y: S.y, z: S.z }, t = W.pileTop(); after(1.1, () => { S.want = 0; tween(1.5, e => { S.x = lerp(a.x, t.x, e); S.z = lerp(a.z, t.z, e); S.y = lerp(a.y, t.y, e); S.glitter.uG.value = lerp(g0, Math.max(g0, .5), e); }, ease.io); });   // the pile lifts him up
      }); after(2.6, () => { mood('roar', 0); mood('dance', .7); ui().say(pick(['Ooh... so much GLITTER!', 'Oops. Castle is all sparkles now!']), 2.2); }); after(4.7, () => { ui().end(false); snd('lose'); }); });
  }
  function shieldsUi() { W.shields.forEach((s, i) => s.visible = i < G.shields); }

  // ---------- Smashy's 30 second actions ----------
  const tier = () => { const f = G.hp / G.maxHp; return f > .67 ? 0 : f > .34 ? 1 : 2; };
  function chooseAct() {
    if (G.acts === 1) return 'rocks';
    const A = { ...G.M.acts }; delete A[G.lastAct]; if (gaps() < 2) delete A.shorten; else A.shorten = (A.shorten || 0) + Math.min(3, gaps() * .5); if (G.minions.length >= 4) delete A.minion;
    if (S.slot >= G.N - 2) delete A.charge; if (!G.tiles.some(t => !t.matched && !t.up && !t.rock && !G.onTile(t))) delete A.rocks;
    let n = Object.values(A).reduce((a, b) => a + b, 0) * rnd(); for (const k in A) { n -= A[k]; if (n <= 0) return k; } return Object.keys(A)[0] || 'taunt';
  }
  // the first time each trick shows up, say what to do about it
  const TIPS = { minion: 'A rock minion! Pound it before it tags you', rocks: 'Rocks on your tiles! Pound a rock 3 times to break it', quake: 'Jump over the ring! Press pound to hop', charge: 'He is charging ahead!' }, told = {};
  function act(k) {
    if (TIPS[k] && !told[k]) { told[k] = 1; ui().toast(TIPS[k], 3.2); }
    G.lastAct = k; G.acts++; S.busy = true; const A = GF.ACTS[k], T = tier(); ui().say(pick(A.say), 2); ui().act(k); snd('roar'); mood('roar', 1);
    const end = t => after(t, () => { S.busy = false; mood('roar', 0); mood('raise', 0); mood('dance', 0); mood('giggle', 0); });
    if (k === 'minion') { const n = Math.min(G.M.minions[T], 5 - G.minions.length); for (let i = 0; i < n; i++) after(.35 + i * .4, () => throwEgg(i)); end(1.2 + n * .4); }
    else if (k === 'rocks') { const n = G.M.rocks[T]; for (let i = 0; i < n; i++) after(.35 + i * .45, () => throwRock()); end(1.0 + n * .45); }
    else if (k === 'shorten') { after(.5, thunder); end(2.0); }
    else if (k === 'charge') { mood('roar', .6); after(.55, () => march('charge', G.M.charge, () => { S.marchT = Math.max(S.marchT, 3); end(.2); })); }
    else if (k === 'quake') { after(.55, () => { mood('raise', 0); W.shake = 1; snd('bigstomp'); G.waveR = .1; G.waveHit = new Set(); G.waveX = S.x; G.waveZ = S.z; W.ring(S.x, S.y, S.z, 7, .5, 0xffc27a); }); end(1.3); }
    else { mood('dance', 1); snd('giggle'); end(2.4); }
  }
  G.act = act;
  const throwFrom = () => ({ x: S.x + Math.sin(S.yaw) * 1.5, y: S.y + 6, z: S.z + Math.cos(S.yaw) * 1.5 });
  function lob(m, to, h, dur, done) { const a = throwFrom(); snd('throw'); mood('raise', 1); after(.12, () => mood('raise', .25)); tween(dur, (e, k) => { m.position.set(lerp(a.x, to.x, k), lerp(a.y, to.y, k) + Math.sin(k * Math.PI) * h, lerp(a.z, to.z, k)); m.rotation.x = k * 7; m.rotation.z = k * 4; }, null, done); }
  function throwEgg(i) {
    if (G.phase !== 'play') return; const L = G.players.filter(p => p.active), p = L[i % L.length]; let x, z, n = 0;
    do { const a = rr(0, TAU), d = rr(7.5, 11); x = clamp(p.x + Math.cos(a) * d, -21, 21); z = clamp(p.z + Math.sin(a) * d, -8, 8); } while (++n < 20 && (Math.hypot(x - p.x, z - p.z) < 6.5 || GF.edge(x, z) > .85));
    const m = tmpObj(GF.makeEgg()), y = GF.groundY(x, z); W.ring(x, y, z, 1.6, 1.1, 0xff7a3d);
    lob(m, { x, y: y + .6, z }, 6, 1.0, () => { m.rotation.set(0, 0, 0); snd('stomp', .15); tween(1.0, (e, k) => { m.rotation.z = Math.sin(k * 40) * .25 * k; }, null, () => { drop(m); W.fx.burst(x, y + .8, z, 26, { colors: [0xff9a3a, 0x9a8f76, 0x7f9a45], sp: 4 }); snd('hatch'); spawnMinion(x, z); }); });
  }
  function spawnMinion(x, z) { const v = GF.makeMinion(); v.root.scale.setScalar(1.3); W.scene.add(v.root); v.root.position.set(x, GF.groundY(x, z), z); G.minions.push({ v, x, z, y: 0, yaw: 0, st: 'chase', t: rr(1.2, 2.2), ph: rr(0, 6), age: 0, vx: 0, vz: 0 }); }
  G.spawnMinion = spawnMinion;
  function throwRock() {
    if (G.phase !== 'play') return; const on = G.tiles.filter(t => t.rock && !t.matched); let r;
    const L = G.tiles.filter(t => !t.matched && !t.up && !t.frozen && !t.rock && !t.incoming && !G.onTile(t) && t.slot !== S.target); if (!L.length) return;
    if (on.length >= 3) { const o = on.sort((a, b) => a.rock.id - b.rock.id)[0]; r = o.rock; o.rock = null; W.fx.burst(o.x, o.y + 1, o.z, 14, { colors: [0x9a8f76] }); }
    else { r = { m: GF.makeRock((rnd() * 3) | 0) }; W.scene.add(r.m); }
    r.id = G.rockId = (G.rockId || 0) + 1; r.hp = 3; r.m.scale.setScalar(1);
    const seen = L.filter(t => t.seen), t = (G.mode === 'easy' || !seen.length || rnd() < .45) ? pick(L) : pick(seen); t.incoming = true; W.ring(t.x, t.y + .3, t.z, 2.6, .95, 0xff5a3d, .3); G.loose.push(r.m);
    lob(r.m, { x: t.x, y: t.y + 1.25, z: t.z }, 7, .95, () => { G.loose.splice(G.loose.indexOf(r.m), 1); t.incoming = false; if (t.matched) { W.scene.remove(r.m); return; } t.rock = r; W.shake = Math.max(W.shake, .4); snd('stomp', .4); W.fx.burst(t.x, t.y + 1, t.z, 20, { colors: [0x9a8f76, 0xffffff], sp: 5 }); for (const p of G.players) if (p.active && p.y < 1.5 && Math.hypot(p.x - t.x, p.z - t.z) < 2) bump(p, t.x, t.z, 10); });
  }
  function breakRock(t, now) {
    const r = t.rock; if (!r) return; r.hp -= now ? 9 : 1; snd('crack'); W.fx.burst(t.x, t.y + 1.4, t.z, 16, { colors: [0x9a8f76, 0x6b6352, 0x7f9a45], sp: 5 });
    if (r.hp <= 0) { W.scene.remove(r.m); t.rock = null; G.stats.rocks++; snd('crumble'); W.fx.burst(t.x, t.y + 1.2, t.z, 34, { colors: [0x9a8f76, 0x6b6352, 0xffe9a8], sp: 7 }); if (!now) for (let i = 0; i < 2; i++) addGem(t.x + rr(-1.5, 1.5), t.z + rr(-1.5, 1.5), true); }
    else { r.m.scale.setScalar(1 - (3 - r.hp) * .17); r.wob = 1; ui().pop(t.x, t.y + 3, t.z, r.hp === 1 ? 'Once more!' : 'Crack!', 'info'); }
  }
  function thunder() {
    if (G.phase !== 'play') return; snd('thunder'); W.shake = .9; ui().flash(); ui().toast('Smashy shortened the path! The tiles moved', 2.6, 'bad');
    const L = G.tiles.filter(t => !t.matched).sort((a, b) => b.slot - a.slot); let s = G.N - 1; const mine = L.find(t => t.slot === S.slot), ahead = L.filter(t => t.slot > S.slot).length;
    bolt(S.x + 5, S.z); L.forEach((t, i) => { const to = s--; if (to === t.slot) return; const a = { x: t.x, z: t.z, y: t.y }, b = G.slots[to]; t.slot = to; after(.25 + i * .035, () => { snd('slide', i); const ox = S.x - t.x, oz = S.z - t.z; tween(.7, (e, k) => { t.x = lerp(a.x, b.x, e); t.z = lerp(a.z, b.z, e); t.y = lerp(a.y, b.y, e); t.lift = Math.sin(k * Math.PI) * 1.5; if (t === mine) { S.x = t.x + ox * (1 - e); S.z = t.z + oz * (1 - e); S.y = t.y + t.lift; } }, ease.io); }); });
    if (mine) S.slot = mine.slot;
    else if (S.slot >= 0 && S.slot < G.N) { // he was standing on a gap: slide him along so the same tiles stay ahead of him
      const to = G.N - 1 - ahead; after(.3, () => { if (G.phase === 'play' && !S.hopping) moveTo(Math.max(S.slot, to), 'leap'); });
    }
  }
  function bolt(x, z) {
    const p = []; let a = V(x + 3, 26, z - 3), n = 9; for (let i = 0; i < n; i++) { const b = V(lerp(x + 3, x, (i + 1) / n) + (i < n - 1 ? GF.fr(-1.6, 1.6) : 0), lerp(26, .5, (i + 1) / n), z - 3 + 3 * (i + 1) / n); const w = .45 * (1 - i / n * .5); p.push(a.x - w, a.y, a.z, a.x + w, a.y, a.z, b.x - w * .8, b.y, b.z, a.x + w, a.y, a.z, b.x + w * .8, b.y, b.z, b.x - w * .8, b.y, b.z); a = b; }
    G.bolt.geometry.dispose(); G.bolt.geometry = new THREE.BufferGeometry(); G.bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.bolt.visible = true; let c = 0; tween(.45, (e, k) => { G.bolt.visible = (++c % 4) < 3 && k < 1; }, null, () => G.bolt.visible = false);
  }

  // ---------- gems ----------
  const gemG = GF.withMr(new THREE.OctahedronGeometry(.36).scale(1, 1.35, 1), .35, .1, .28), gemPool = [];
  function addGem(x, z, pop) {
    if (G.gems.length > 12 || GF.edge(x, z) > .88) return; let m = gemPool.find(q => !q.visible); if (!m) { m = new THREE.Mesh(gemG, GF.hero({ emissiveIntensity: .25, env: 1.3, flatShading: true })); m.glow = GF.glow(0xffffff, 1.9, .45); m.add(m.glow); m.castShadow = true; gemPool.push(m); W.scene.add(m); }
    const c = pick2(GF.RAINBOW); m.material.color.set(c); m.material.emissive.set(c); m.glow.material.color.set(c); m.visible = true; G.gems.push({ m, x, z, t: 0, h: pop ? 2.4 : 6 });
  }

  // ---------- players ----------
  function bump(p, x, z, pow) {
    if (p.inv > 0 || p.state === 'home' || p.state === 'stun') return; const d = Math.hypot(p.x - x, p.z - z) || 1; p.vx = (p.x - x) / d * pow; p.vz = (p.z - z) / d * pow; p.vy = 7; p.y = Math.max(p.y, .1); p.state = 'stun'; p.t = .85; snd('bump'); W.fx.burst(p.x, p.y + 2, p.z, 10, { colors: [0xffe27a, 0xffffff], sp: 3 });
  }
  // where a tagged player lands: by the gate, or off to the side when Smashy is too close to it
  function homeSpot(p) {
    const near = c => Math.min(Math.hypot(S.x - c[0], S.z - c[1]), S.hopping ? Math.hypot(slotPos(S.target).x - c[0], slotPos(S.target).z - c[1]) : 99), L = [[GF.HOME.x - 1.5, GF.HOME.z + (p.king ? 2.5 : 0)], [24, 6.5], [20, 8], [15, 8]].filter(c => !G.players.some(o => o !== p && o.active && Math.hypot(o.x - c[0], o.z - c[1]) < 2));
    return near(L[0]) > 5.5 ? L[0] : L.reduce((a, b) => near(b) > near(a) ? b : a);
  }
  // Smashy himself: any touch, from any side, sends a player back
  function touchSmashy(p) {
    if (p.inv > 0 || p.state === 'home' || Math.hypot(p.x - S.x, p.z - S.z) > 2.1) return; const y = GF.groundY(p.x, p.z) + p.y; if (y + 2.8 < S.y || y > S.y + 5) return;
    if (p.state === 'slam') giggle(); else ui().say(pick(['Tag! Smashy got you!', 'Shoo! Back to your castle!', 'Boop!']), 1.6);
    sendHome(p, null, 'Smashy got ' + (p.king ? 'the King' : 'the Queen') + '! Back to the castle');
  }
  function sendHome(p, m, why) {
    if (p.inv > 0 || p.state === 'home') return; G.stats.home++; p.state = 'home'; p.t = 0; snd('home'); W.shake = .5; ui().toast(why || (p.king ? 'The King' : 'The Queen') + ' was tagged! Back to the castle', 2, 'bad');
    for (let i = 0; i < 40; i++) W.fx.add(p.x + GF.fr(-.7, .7), GF.groundY(p.x, p.z) + GF.fr(.2, 2.6), p.z + GF.fr(-.7, .7), GF.fr(-3, 3), GF.fr(0, 4), GF.fr(-3, 3), .9, 1.1, pick2([0xffffff, 0xffd9f0, 0xd9e6ff]), 1, 2);
    if (m) { m.st = 'cheer'; m.t = 2.2; } const x = p.x, z = p.z, [hx, hz] = homeSpot(p);
    tween(.95, (e, k) => { p.x = lerp(x, hx, e); p.z = lerp(z, hz, e); const y = GF.groundY(p.x, p.z) + 1 + Math.sin(k * Math.PI) * 7; for (let i = 0; i < 4; i++) W.fx.add(p.x + GF.fr(-.3, .3), y + GF.fr(-.3, .3), p.z, GF.fr(-1, 1), GF.fr(-1, 1), GF.fr(-1, 1), .7, .9, pick2(GF.RAINBOW), 1); }, ease.io, () => { p.state = 'run'; p.y = 0; p.vx = p.vz = 0; p.inv = 2.2; p.yaw = -Math.PI / 2; p.m.chain.forEach((c, k) => c.set(p.x + k * .1, 3, p.z)); W.fx.burst(p.x, 2, p.z, 30); snd('peek', 2); });
  }
  G.sendHome = sendHome;

  function land(p) {
    const sup = G.meter >= R.super, gy = GF.groundY(p.x, p.z); p.state = 'land'; p.t = .13; p.sq = 1; p.y = 0; p.vx *= .2; p.vz *= .2;
    snd(sup ? 'super' : 'pound'); W.shake = Math.max(W.shake, sup ? .75 : .3); const rad = sup ? 8.5 : 2.9;
    W.ring(p.x, gy, p.z, sup ? 9.5 : 3.6, sup ? .6 : .35, sup ? 0xffe27a : 0xffffff); W.fx.ring(p.x, gy + .4, p.z, sup ? 60 : 18, sup ? 20 : 9, sup ? GF.RAINBOW : undefined);
    let did = false;
    for (const m of G.minions.slice()) if (Math.hypot(m.x - p.x, m.z - p.z) < rad) { squash(m); did = true; }
    const t = G.tileAt(p.x, p.z);
    if (sup) { G.meter = 0; ui().hud(); ui().pop(p.x, gy + 4, p.z, 'Glitter Pound!', 'big'); G.tiles.forEach(q => { if (q !== t && !q.matched && Math.hypot(q.x - p.x, q.z - p.z) < 9.2) { if (q.rock) breakRock(q, true); peek(q, 2.4); } }); }
    if (Math.hypot(S.x - p.x, S.z - p.z) < 3.1 && !S.hopping) { tickle(p); did = true; return; }
    if (t) { if (t.rock) { breakRock(t, sup); if (t.rock) { const d = Math.hypot(p.x - t.x, p.z - t.z) || 1; p.vx = (p.x - t.x) / d * 5; p.vz = (p.z - t.z || .3) / d * 5; } else if (sup) flip(t, p); } else { t.bounce = 1; flip(t, p); } }
    return did;
  }
  function tickle(p) {
    const d = Math.hypot(p.x - S.x, p.z - S.z) || 1; p.state = 'stun'; p.t = .45; p.vx = (p.x - S.x) / d * 9 || 6; p.vz = (p.z - S.z) / d * 9; p.vy = 8; p.y = .1; p.inv = Math.max(p.inv, .5);
    giggle();
  }
  function giggle() {
    if (S.tickleCd > 0 || S.busy || S.stuck > 0) { snd('bump'); ui().say(pick(['Hmph! No more tickles yet.', 'Smashy is not laughing.']), 1.2); return; }
    G.stats.tickles++; S.tickle = R.tickleTime; S.tickleCd = R.tickleRest; mood('giggle', 1); snd('giggle'); ui().say(pick(['Hee hee hee! Stop!', 'Hoo hoo! Tickles!', 'Haha! Not the belly!']), 2); W.fx.burst(S.x, S.y + 5, S.z, 30, { colors: [0xffd84d, 0xff9ecb, 0xffffff] });
  }
  function squash(m) {
    const i = G.minions.indexOf(m); if (i < 0) return; G.minions.splice(i, 1); W.scene.remove(m.v.root); G.stats.squash++; snd('squash'); const y = GF.groundY(m.x, m.z);
    W.fx.burst(m.x, y + .5, m.z, 34, { sp: 6, up: 6 }); W.fx.burst(m.x, y + .5, m.z, 12, { colors: [0x9a8f76, 0x6b6352] }); ui().pop(m.x, y + 2, m.z, 'Poof!', 'good'); addGem(m.x, m.z, true); addGem(m.x + rr(-1, 1), m.z + rr(-1, 1), true);
  }

  function stepPlayer(p, dt) {
    const i = p.in; p.inv = Math.max(0, p.inv - dt); p.sq = Math.max(0, p.sq - dt * 5);
    let mx = i.x, mz = i.z; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    if (i.press > 0) i.press -= dt;
    const air = p.state === 'rise' || p.state === 'hang';
    if (p.state === 'run' || air) {
      const sp = R.run * (p.state === 'hang' ? .8 : 1), k = 1 - Math.exp(-(l > .05 ? 13 : 16) * dt * (air ? .6 : 1)); p.vx += (mx * sp - p.vx) * k; p.vz += (mz * sp - p.vz) * k;
      if (l > .1) p.yaw = GF.angDamp(p.yaw, Math.atan2(mx, mz), 15, dt);
    }
    if (p.state === 'run') {
      if (i.press > 0) { i.press = 0; p.state = 'rise'; p.t = .24; p.vy = 15.5; snd('jump'); W.fx.ring(p.x, GF.groundY(p.x, p.z) + .2, p.z, 8, 4, [0xffffff]); }
      else if (l > .3 && (p.trail -= dt) < 0) { p.trail = .09; W.fx.add(p.x - p.vx * .03, GF.groundY(p.x, p.z) + .25, p.z - p.vz * .03, GF.fr(-.6, .6), GF.fr(.6, 1.6), GF.fr(-.6, .6), .55, .55, G.meter >= R.super ? pick2(GF.RAINBOW) : 0xffffff, 1); if ((p.step = !p.step)) snd('step'); }
    } else if (p.state === 'rise') { p.t -= dt; p.y += p.vy * dt; p.vy -= 30 * dt; if (p.t <= 0) { p.state = 'hang'; p.t = i.hold ? .85 : .05; p.free = i.hold; } }
    else if (p.state === 'hang') { p.t -= dt; p.y += Math.sin(p.t * 20) * dt * .3; if (p.free && Math.random() < .5) W.fx.add(p.x, GF.groundY(p.x, p.z) + p.y, p.z, GF.fr(-1, 1), -3, GF.fr(-1, 1), .5, .6, pick2(GF.RAINBOW), 0); if (p.t <= 0 || (p.free && !i.hold)) { p.state = 'slam'; p.vy = -34; snd('swoosh'); const t = G.tileAt(p.x, p.z, 3.0); p.ax = 0; p.az = 0; if (t) { const d = Math.max(Math.abs(t.x - p.x), Math.abs(t.z - p.z)); if (d > 1.2) { p.ax = (t.x - p.x) * .45; p.az = (t.z - p.z) * .45; } } } }
    else if (p.state === 'slam') { const y0 = p.y; p.y += p.vy * dt; p.vy -= 60 * dt; const f = clamp((y0 - Math.max(0, p.y)) / Math.max(.4, y0), 0, 1); p.x += p.ax * f; p.z += p.az * f; p.ax *= 1 - f; p.az *= 1 - f; p.vx *= .8; p.vz *= .8; if (p.y <= 0) land(p); }
    else if (p.state === 'land') { p.t -= dt; p.vx *= .8; p.vz *= .8; if (p.t <= 0) p.state = 'run'; }
    else if (p.state === 'stun') { p.t -= dt; p.y = Math.max(0, p.y + p.vy * dt); p.vy -= 26 * dt; p.vx *= 1 - 2.5 * dt; p.vz *= 1 - 2.5 * dt; if (p.t <= 0) { p.state = 'run'; p.y = 0; } }
    if (p.state !== 'home') {
      p.x += p.vx * dt; p.z += p.vz * dt;
      const e = GF.edge(p.x, p.z); if (e > .9) { p.x *= .9 / e; p.z *= .9 / e; }
      if (p.x < -21.5) p.x = -21.5; if (p.x > 25) p.x = 25;
      if (p.state === 'run' || p.state === 'land') {
        push(p, S.x, S.z, 1.95); for (const t of G.tiles) if (t.rock) push(p, t.x, t.z, 1.55);
        const o = G.players[p.king ? 0 : 1]; if (o.active && o.state !== 'home') push(p, o.x, o.z, .95);
      }
    }
  }
  const push = (p, x, z, r) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r && d > .001) { p.x = x + dx / d * r; p.z = z + dz / d * r; } };

  function stepMinion(m, dt) {
    m.age += dt; m.t -= dt; const v = m.v, L = G.players.filter(p => p.active && p.state !== 'home'); let q = null, bd = 1e9; for (const p of L) { const d = Math.hypot(p.x - m.x, p.z - m.z) + (p.inv > 0 ? 6 : 0); if (d < bd) { bd = d; q = p; } }
    let sp = 0; const top = G.M.minSpeed * (1 + Math.min(.25, m.age * .008));
    if (m.st === 'chase') { sp = top; if (q) m.want = Math.atan2(q.x - m.x, q.z - m.z); if (q && bd < 4.6 && m.t <= 0 && q.inv <= 0) { m.st = 'wind'; m.t = .55; snd('squeak'); } }
    else if (m.st === 'wind') { if (q) m.want = Math.atan2(q.x - m.x, q.z - m.z); if (m.t <= 0) { m.st = 'lunge'; m.t = .42; m.yaw = m.want ?? m.yaw; snd('jump'); } }
    else if (m.st === 'lunge') { sp = top * 2.5; if (m.t <= 0) { m.st = 'dizzy'; m.t = G.mode === 'easy' ? 1.5 : 1.0; } }
    else if (m.t <= 0) { m.st = 'chase'; m.t = rr(.8, 1.6); }
    if (m.st !== 'lunge') m.yaw = GF.angDamp(m.yaw, m.want || 0, 7, dt);
    m.x += Math.sin(m.yaw) * sp * dt; m.z += Math.cos(m.yaw) * sp * dt;
    for (const o of G.minions) if (o !== m) push(m, o.x, o.z, 1.5); for (const t of G.tiles) if (t.rock) push(m, t.x, t.z, 1.8);
    const e = GF.edge(m.x, m.z); if (e > .88) { m.x *= .88 / e; m.z *= .88 / e; }
    m.ph += dt * (m.st === 'chase' ? 13 : 5); const hop = m.st === 'lunge' ? Math.sin((1 - m.t / .42) * Math.PI) * 1.1 : m.st === 'chase' ? Math.abs(Math.sin(m.ph)) * .22 : m.st === 'cheer' ? Math.abs(Math.sin(m.ph * 2)) * .8 : 0;
    v.root.position.set(m.x, GF.groundY(m.x, m.z) + hop, m.z); v.root.rotation.y = m.yaw; const c = m.st === 'wind' ? .72 : m.st === 'lunge' ? 1.15 : 1; v.body.scale.set(2 - c, c, 2 - c); v.body.position.y = .62 * c; v.body.rotation.z = m.st === 'dizzy' ? Math.sin(G.t * 12) * .35 : Math.sin(m.ph) * .12; v.body.rotation.x = m.st === 'lunge' ? .5 : 0;
    v.feet.forEach((f, i) => { f.position.z = .05 + Math.sin(m.ph + i * Math.PI) * .22; f.position.y = .14 + Math.max(0, Math.cos(m.ph + i * Math.PI)) * .14; }); v.arms.forEach((f, i) => f.position.y = .55 + (m.st === 'lunge' || m.st === 'cheer' ? .5 : Math.sin(m.ph + i * 3) * .1)); v.mat.emissive.setHex(m.st === 'wind' ? 0x6a2400 : 0); if (v.pose) { m.ph0 = m.ph0 ?? m.ph; v.pose(m, dt, G.t); }
    if (m.st !== 'dizzy' && m.st !== 'cheer') for (const p of L) if (p.inv <= 0 && p.y < .95 && p.state !== 'slam' && Math.hypot(p.x - m.x, p.z - m.z) < 1.2) { sendHome(p, m); break; }
  }

  // ---------- endings ----------
  function win(why) {
    if (G.phase !== 'play') return; G.phase = 'win'; G.why = why; G.t = 0; G.hp = Math.min(G.hp, G.hp); GF.cancel(S.mv); S.hopping = false; S.stuck = 0; G.cube.visible = false; S.busy = true; snd('win'); ui().hud(); ui().say(pick(['So... SHINY! Smashy LOVES it!', 'Smashy is... fabulous?']), 3.5); tween(.8, e => S.glitter.uG.value = lerp(.85, 1.01, e)); S.y = Math.max(GF.groundY(S.x, S.z) + .1, S.slot >= 0 && S.slot < G.N && alive(S.slot) ? G.slots[S.slot].y : 0);
    G.minions.slice().forEach((m, i) => after(.3 + i * .2, () => squash(m))); moods({ dance: 1 }); W.shake = .8;
    for (let i = 0; i < 14; i++) after(i * .28, () => W.fx.burst(S.x + GF.fr(-6, 6), GF.fr(5, 9), S.z + GF.fr(-4, 4), 60, { sp: 7, up: 5, size: .8, life: 1.6, grav: 5 }));
    after(3.6, () => ui().end(true));
  }
  G.win = win;

  // ---------- one step ----------
  const foc = V(0, 0, 0);
  G.step = raw => {
    let dt = raw; if (G.slowT > 0) { G.slowT -= raw; dt *= G.slow; }
    G.t += dt; GF.runJobs(dt); const play = G.phase === 'play', M = G.M;
    if (play) {
      G.time += dt;
      // Smashy's clock
      S.tickleCd = Math.max(0, S.tickleCd - dt);
      if (S.tickle > 0) { S.tickle -= dt; if (S.tickle <= 0) mood('giggle', 0); }
      else if (S.stuck > 0) { S.stuck -= dt; G.cube.position.set(S.x, S.y - .1, S.z); const w = Math.sin(G.t * 9) * .035; G.cube.scale.set(1 + w, 1 - w, 1 + w); mood('flail', .22); if (S.stuck <= 0) { G.cube.visible = false; mood('flail', 0); snd('jelly'); W.fx.burst(S.x, S.y + 3, S.z, 60, { colors: [0xffb6f2, 0xffffff, 0xff8ff0], sp: 8 }); ui().say('Smashy FREE!', 1.4); } }
      else {
        G.actionT -= dt;
        if (G.actionT < 3 && !G.tele) { G.tele = true; ui().tele(G.nextAct); snd('warn'); }
        if (G.tele && !S.busy && !S.hopping) mood('raise', .5 + Math.sin(G.t * 20) * .06);
        if (G.actionT <= 0 && !S.busy && !S.hopping) { const k = G.nextAct; G.tele = false; G.actionT = R.actionEvery; act(k); if (tier() === 2 && G.mode !== 'easy' && k !== 'minion') after(2.6, () => { if (G.phase === 'play' && G.minions.length < 4) { throwEgg(0); ui().say('And one more thing!', 1.4); } }); G.nextAct = chooseAct(); ui().hud(); }
        else if (!S.busy && !S.hopping) { S.marchT -= dt; if (S.marchT <= 0) { S.marchT = M.march; march('leap'); } }
        stroll(dt);
      }
      if (G.lockT > 0 && (G.lockT -= dt) <= 0) returnFlips();
      if ((G.gemT -= dt) < 0) { G.gemT = 2.6; if (G.gems.length < 7) { const x = rr(-18, 22), z = rr(-8.5, 8.5); if (Math.hypot(x - S.x, z - S.z) > 4) addGem(x, z); } }
      for (const m of G.minions.slice()) stepMinion(m, dt);
      if (G.waveR > 0) {
        G.waveR += 13 * dt; const s = G.waveR; G.wave.visible = true; G.wave.position.set(G.waveX, .75, G.waveZ); G.wave.scale.set(s, 9, s); G.wave.material.opacity = clamp(1.3 - s / 34, 0, .9);
        for (const p of G.players) if (p.active && !G.waveHit.has(p)) { const d = Math.hypot(p.x - G.waveX, p.z - G.waveZ); if (d < s && d > s - 1.2) { G.waveHit.add(p); if (p.y < .5 && p.state !== 'home') { bump(p, G.waveX, G.waveZ, 9); if (G.flips.length === 1) returnFlips(); } else if (p.state !== 'home') { ui().pop(p.x, 4, p.z, 'Nice jump!', 'good'); addGem(p.x + 1, p.z, true); } } }
        if (s > 34) { G.waveR = 0; G.wave.visible = false; }
      }
    }
    if (play || G.phase === 'intro' || G.phase === 'win') for (const p of G.players) if (p.active) { if (G.phase !== 'play') { p.in.press = 0; if (G.phase === 'intro') { p.in.x = p.in.z = 0; } } stepPlayer(p, dt); if (G.phase === 'play') touchSmashy(p); }
    for (let i = G.gems.length - 1; i >= 0; i--) {
      const g = G.gems[i]; g.t += dt; let got = false;
      if (play && g.t > .3) for (const p of G.players) if (p.active && p.state !== 'home') { const d = Math.hypot(p.x - g.x, p.z - g.z); if (d < 2.6) { g.x += (p.x - g.x) * dt * 7; g.z += (p.z - g.z) * dt * 7; } if (d < .95) got = true; }
      if (got) { g.m.visible = false; G.gems.splice(i, 1); const f = G.meter >= R.super; G.meter = Math.min(R.super, G.meter + 1); snd('gem', G.meter); W.fx.burst(g.x, 1.6, g.z, 8, { sp: 3, up: 4 }); ui().hud(); if (G.meter >= R.super && !f) { snd('full'); ui().toast('Glitter Pound is ready!', 1.8, 'good'); } continue; }
      const e = Math.min(1, g.t / .5); g.m.position.set(g.x, GF.groundY(g.x, g.z) + 1.05 + g.h * (1 - ease.bounce(e)) + Math.sin(g.t * 3) * .14, g.z); g.m.rotation.y = g.t * 2.4; g.m.scale.set(1, 1.35, 1);
    }
    G.pose(dt); camera(raw);
  };

  G.pose = dt => {
    const t = G.t;
    for (const T of G.tiles) {
      if (T.matched && !T.v.root.visible) continue; const v = T.v;
      if (T.peek > 0) T.peek -= dt; const want = T.up || T.peek > 0 || T.matched ? 1 : 0;
      if (T.a !== want) { T.a = want > T.a ? Math.min(1, T.a + dt * 3.4) : Math.max(0, T.a - dt * 3.4); }
      const hop = Math.sin(T.a * Math.PI) * 2.3; T.bounce = Math.max(0, (T.bounce || 0) - dt * 5); const s = Math.max(.001, T.shrink ?? 1);
      v.root.position.set(T.x, T.y + (T.lift || 0) + hop - T.bounce * .28 + (G.onTile(T) ? -.12 : 0), T.z); v.card.rotation.x = GF.smooth(T.a) * Math.PI; v.root.rotation.y = T.spin || 0; v.root.scale.setScalar(s);
      const sh = T.a > .75 && !T.matched ? 1 : 0; T.sp = GF.damp(T.sp || 0, sh, 14, dt); v.spr.visible = T.sp > .02; if (v.spr.visible) { v.spr.scale.setScalar(2.9 * T.sp); v.spr.position.set(0, 2.5 + Math.sin(t * 2.6 + T.slot) * .12, -.4); v.spr.material.opacity = G.onTile(T) ? .35 : 1; }
      v.ice.visible = T.frozen && !T.matched;
      if (T.rock) { const r = T.rock; r.wob = Math.max(0, (r.wob || 0) - dt * 3); r.m.position.set(T.x + Math.sin(t * 50) * .12 * r.wob, T.y + 1.05 * r.m.scale.y + .15, T.z); }
    }
    // Smashy
    const o = G.mood; for (const k in o) S[k] = GF.damp(S[k], o[k], k === 'raise' ? 12 : 9, dt);
    if (S.want === undefined) S.want = S.yaw; if (G.phase === 'play' && !S.hopping && G.players[0]) { const q = slotPos(nextSlot(S.slot)); S.want = blendAng(Math.atan2(q.x - S.x, q.z - S.z), .45, .28); }
    if (G.phase === 'win') S.want = 0; if (G.phase !== 'title') S.yaw = GF.angDamp(S.yaw, S.want, 5, dt);
    S.root.position.set(S.x, G.phase === 'title' ? GF.groundY(S.x, S.z) : S.y, S.z); S.root.rotation.y = S.yaw + (S.spinY || 0); GF.poseSmashy(S, dt, t);
    const rage = 1 - (G.phase === 'title' ? 1 : G.hp / G.maxHp); S.glow.color.setHSL(.075 - rage * .05, 1, .5 + Math.sin(t * (2 + rage * 6)) * .08 + (G.tele ? .15 : 0)); if (Math.random() < S.glitter.uG.value * .5) W.fx.add(S.x + GF.fr(-2, 2), S.y + GF.fr(2, 6), S.z + GF.fr(0, 2), 0, .5, 0, .6, .5, pick2(GF.RAINBOW), 0);
    // royals
    for (const p of G.players) {
      const m = p.m, vis = p.active && p.state !== 'home'; m.root.visible = m.hair.visible = p.ring.visible = vis; p.pin.visible = vis && G.phase === 'play' && Math.abs(p.x - S.x) < 3.2 && S.z > p.z + .5 && S.z - p.z < 8.5; if (!vis) continue;
      const gy = GF.groundY(p.x, p.z), sp = Math.hypot(p.vx, p.vz) / R.run; let onT = 0; const T = G.tileAt(p.x, p.z, 1.95); if (T && !T.lift) onT = T.y + .24 - gy;
      p.gy = GF.damp(p.gy || 0, onT, 18, dt); const y = gy + p.y + p.gy; const st = { speed: p.state === 'run' ? Math.min(1, sp) : 0, air: p.state === 'rise' || p.state === 'hang' ? 1 : p.state === 'slam' ? -1 : 0, stun: p.state === 'stun', cheer: G.phase === 'win' };
      m.root.position.set(p.x, y, p.z); if (G.phase === 'win') p.yaw = GF.angDamp(p.yaw, 0, 5, dt); m.root.rotation.y = p.yaw; const q = p.sq * .3, b = 1.3, sl = p.state === 'slam' ? .14 : 0; m.root.scale.set(b * (1 + q - sl), b * (1 - q + sl), b * (1 + q - sl));
      m.root.visible = !(p.inv > 0 && p.inv < 2.2 && Math.floor(t * 14) % 3 === 0); GF.poseRoyal(m, dt, t, st);
      p.pin.position.set(p.x, y + 4 + Math.sin(t * 6) * .15, p.z); p.pin.rotation.y = t * 3;
      p.ring.position.set(p.x, gy + p.gy + .1, p.z); const rs = 1 + p.y * .12; p.ring.scale.setScalar(rs); if (G.meter >= R.super && G.phase === 'play') { p.ring.material.color.setHSL(t % 1, 1, .6); if (Math.random() < .5) W.fx.add(p.x + GF.fr(-.8, .8), y + GF.fr(0, 2.5), p.z + GF.fr(-.8, .8), 0, 1.5, 0, .5, .5, pick2(GF.RAINBOW), 0); } else p.ring.material.color.setHex(p.king ? 0x4d8dff : 0xff5fb8);
    }
    // outline of the tile that a pound would flip
    const p = G.players[0], T = G.phase === 'play' && p.state !== 'home' ? G.tileAt(p.x, p.z) : null; G.mark.visible = !!T; if (T) { G.mark.position.set(T.x, T.y + .3 + (T.lift || 0), T.z); G.mark.material.color.setHex(T.rock ? 0xffa04a : 0xffffff); G.mark.scale.setScalar(1.09 + Math.sin(t * 6) * .025); }
    G.loose.forEach(l => { if (l.userData.bob !== undefined) l.position.y += Math.sin(t * 2 + l.userData.bob * 2) * dt * .25; });
  };
  const blendAng = (a, to, k) => { let d = (to - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };

  function camera(dt) {
    const a = W.w / W.h, wide = a > 1.15; let dist = wide ? 23.6 : clamp(25 * Math.pow(1.25 / a, .62), 27, 44);
    if (G.phase === 'title') { const t = G.t, tall = a < .95; const k = Math.sin(t * .25) * 1.2; W.lookFrom((tall ? 13 : 14.4) + k * (tall ? .5 : 1), tall ? 7 : 6.4, tall ? 31 : 19.5, 12.6, tall ? .6 : 4.6, 0); return; }
    if (G.phase === 'intro') { // fly from the mountain, along the path, to the castle
      const k = clamp((G.t - .9) / 2.6, 0, 1), e = ease.io(k); if (G.t < .9 || k < 1) { const x = lerp(-18, 21, e), h = lerp(6.2, 15, e), z = lerp(14, 19, e); W.lookFrom(x + lerp(7, 1, e), h, z, lerp(-22.5, 19, e), lerp(3.6, 1, e), 0); return; }
      foc.set(G.M.peek ? .5 : 19, 0, 0); W.updateCamera(dt, foc, G.M.peek ? (wide ? 31 : clamp(52 / a, 44, 90)) : dist); return;
    }
    const L = G.players.filter(p => p.active); let x = 0, z = 0; L.forEach(p => { x += p.x; z += p.z; }); x /= L.length; z /= L.length;
    if (L.length > 1) { const dx = Math.abs(L[0].x - L[1].x), dz = Math.abs(L[0].z - L[1].z); dist = Math.max(dist, (dx + 9) / (.8 * Math.min(1.9, a)), dz * 1.2 + 16); }
    if (G.lookS > 0) G.lookS -= dt; const pull = G.phase === 'win' || G.phase === 'lose' ? .85 : G.lookS > 0 ? .42 : .12; x = lerp(x, S.x, pull); z = lerp(z, S.z, pull * .7);
    // How far the camera may slide sideways: on a narrow (phone) screen, far enough to show both ends of the island. Then it never lets a player leave the picture.
    const lim = clamp(17.5 - (dist - 23.6) * .5, 3, 20), fz = clamp(z * .75, -3.5, 4), half = W.halfWidth(Math.min(dist, W.dist || dist), 0); let fx = clamp(x, -Math.max(lim, 26.5 - half), Math.max(lim + 2.5, 28 - half));
    for (const p of L) { const h = W.halfWidth(Math.min(dist, W.dist || dist), p.z - fz), room = Math.max(h * .3, h - 4.6); fx = clamp(fx, p.x - room, p.x + room); }
    foc.set(fx, 0, fz); if (G.phase === 'win' || G.phase === 'lose') { foc.set(S.x, 1.6, S.z); dist = G.phase === 'win' ? (wide ? 15 : 24) : dist * .8; if (G.smashed || (G.phase === 'lose' && S.x > GF.GATE.x + 1)) { foc.set(GF.CASTLE.x + 1.5, 3, -.8); dist = wide ? 25 : clamp(22 / a, 25, 48); } } W.updateCamera(dt, foc, dist);
  }
}
