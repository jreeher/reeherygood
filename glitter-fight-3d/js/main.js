// Input (keyboard, mouse, touch, gamepad), menus and the frame loop.
'use strict';
{
  const GF = window.GF, G = GF.G, W = GF.world, $ = id => document.getElementById(id), ui = GF.ui; let paused = false, last = 0, mode = 'medium', two = false; const keys = {};
  const touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch); GF.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { mode = localStorage.getItem('gf3d-mode') || 'medium'; } catch (e) { } if (!GF.MODES[mode]) mode = 'medium'; try { if (localStorage.getItem('gf3d-tiles') === '24') GF.mediumTiles = 24; } catch (e) { }

  // ---------- keyboard ----------
  const POUND1 = ['Space'], POUND2 = ['Enter', 'NumpadEnter', 'ShiftRight', 'Slash', 'Numpad0'];
  const press = i => { const p = G.players[i]; if (p) p.in.press = .16; };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code; const playing = document.body.dataset.screen === 'play';
    if (playing && (c.startsWith('Arrow') || c === 'Space' || c === 'Enter' || c === 'Slash')) e.preventDefault(); if (e.repeat) return; keys[c] = true;
    if (c === 'Escape' || c === 'KeyP') { if (playing) pause(true); else if (document.body.dataset.screen === 'pause') pause(false); return; }
    if (c === 'KeyM') return mute(); if (!playing) return; if (G.phase === 'intro') return G.skipIntro();
    if (POUND1.includes(c)) press(0); if (POUND2.includes(c)) press(G.two ? 1 : 0);
  });
  addEventListener('keyup', e => { keys[e.code] = false; }); const clear = () => { for (const k in keys) keys[k] = false; stick.id = null; stick.x = stick.z = 0; btn = false; mouse = false; $('stick').classList.remove('on'); $('pound').classList.remove('down'); };
  addEventListener('blur', () => { clear(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { clear(); if (document.body.dataset.screen === 'play') pause(true); } });

  // ---------- touch and mouse ----------
  const stick = { id: null, x: 0, z: 0, ox: 0, oy: 0 }; let btn = false, mouse = false; const cv = $('c'), pb = $('pound');
  cv.addEventListener('pointerdown', e => { if (document.body.dataset.screen !== 'play') return; e.preventDefault(); if (G.phase === 'intro') return G.skipIntro(); if (e.pointerType === 'mouse') { if (e.button === 0) { mouse = true; press(0); } return; } if (stick.id !== null) return; stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (_) { } const s = $('stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); knob(0, 0); });
  const knob = (x, y) => { $('knob').style.transform = `translate(${x}px,${y}px)`; };
  cv.addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; let x = e.clientX - stick.ox, y = e.clientY - stick.oy; const d = Math.hypot(x, y), m = 52; if (d > m) { const k = m / d; stick.ox += x * (1 - k); stick.oy += y * (1 - k); x *= k; y *= k; $('stick').style.left = stick.ox + 'px'; $('stick').style.top = stick.oy + 'px'; } knob(x, y); const q = Math.hypot(x, y) / m; if (q < .16) { stick.x = stick.z = 0; } else { stick.x = x / m; stick.z = y / m; const L = Math.hypot(stick.x, stick.z), g = Math.min(1, L * 1.25) / L; stick.x *= g; stick.z *= g; } });
  const up = e => { if (e.pointerType === 'mouse') mouse = false; if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.z = 0; $('stick').classList.remove('on'); } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  pb.addEventListener('pointerdown', e => { e.preventDefault(); btn = true; pb.classList.add('down'); if (G.phase === 'intro') G.skipIntro(); else press(0); try { pb.setPointerCapture(e.pointerId); } catch (_) { } }); const bu = () => { btn = false; pb.classList.remove('down'); }; pb.addEventListener('pointerup', bu); pb.addEventListener('pointercancel', bu);
  // iPhones zoom in on quick double taps; stop that on the game surface only, so a pinch still works elsewhere
  for (const el of [cv, pb]) { el.addEventListener('touchstart', e => { if (document.body.dataset.screen === 'play') e.preventDefault(); }, { passive: false }); el.addEventListener('touchend', e => { if (document.body.dataset.screen === 'play') e.preventDefault(); }, { passive: false }); } addEventListener('contextmenu', e => { if (e.target === cv || e.target === pb) e.preventDefault(); });

  // ---------- gamepads ----------
  const padWas = [{}, {}];
  function pads() { let L = []; try { L = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; } catch (e) { } return L.slice(0, 2).map((g, i) => { const d = n => g.buttons[n] && g.buttons[n].pressed, a = d(0) || d(1) || d(2), w = padWas[i]; const o = { x: (Math.abs(g.axes[0]) > .2 ? g.axes[0] : 0) + (d(15) ? 1 : 0) - (d(14) ? 1 : 0), z: (Math.abs(g.axes[1]) > .2 ? g.axes[1] : 0) + (d(13) ? 1 : 0) - (d(12) ? 1 : 0), hold: a, hit: a && !w.a, start: d(9) && !w.s }; w.a = a; w.s = d(9); return o; }); }
  function readInput() {
    const k = c => keys[c] ? 1 : 0, P = pads(), A = G.players[0].in, B = G.players[1].in; if (P.some(p => p.start) && document.body.dataset.screen === 'play') return pause(true);
    let ax = k('KeyD') - k('KeyA'), az = k('KeyS') - k('KeyW'), bx = k('ArrowRight') - k('ArrowLeft'), bz = k('ArrowDown') - k('ArrowUp'); const h1 = k('Space'), h2 = POUND2.some(c => keys[c]);
    if (!G.two) { ax += bx + stick.x; az += bz + stick.z; A.hold = h1 || h2 || btn || mouse; } else { ax += stick.x; az += stick.z; A.hold = h1 || btn || mouse; B.hold = h2; }
    P.forEach((p, i) => { const q = G.two && i === 1 ? B : A; if (q === B) { bx += p.x; bz += p.z; } else { ax += p.x; az += p.z; } if (p.hold) q.hold = true; if (p.hit) { if (G.phase === 'intro') G.skipIntro(); else q.press = .16; } });
    A.x = ax; A.z = az; B.x = bx; B.z = bz;
  }

  // ---------- menus ----------
  const pickMode = m => { mode = m; try { localStorage.setItem('gf3d-mode', m); } catch (e) { } document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('tilesn').hidden = m !== 'medium'; $('t12').setAttribute('aria-pressed', GF.mediumTiles === 12); $('t24').setAttribute('aria-pressed', GF.mediumTiles === 24); const b = ui.best(m + (GF.small(m) ? '-12' : '')); $('minfo').textContent = GF.INFO[m] + (b ? ' Best time ' + ui.mmss(b) + '.' : ''); };
  GF.INFO = { easy: '16 tiles, a peek at the start and one castle shield. Smashy is slow and silly.', medium: 'Smashy has 18 health.', hard: '24 tiles. Smashy has 22 health, marches faster and sends more rocks and minions.', ultra: '26 health and hardly a moment to breathe.' };
  function play() { GF.audio.unlock(); GF.snd('click'); paused = false; clear(); ui.screen('play'); G.start(mode, two); ui.buildPath(); ui.cards(); ui.hud(); $('trick').classList.remove('soon'); $('say').classList.remove('on'); $('hint').classList.toggle('on', true); hintT = 14; GF.audio.music(true); if (document.activeElement) document.activeElement.blur(); try { focus(); } catch (e) { } }
  let hintT = 0;
  function pause(on) { paused = on; clear(); ui.screen(on ? 'pause' : 'play'); GF.audio.suspend(on); if (document.activeElement) document.activeElement.blur(); }
  function menu() { paused = false; GF.audio.suspend(false); G.title(); ui.toast('', 0); $('say').classList.remove('on'); ui.screen('menu'); pickMode(mode); }
  function mute() { const m = GF.audio.toggle(); document.querySelectorAll('.mute').forEach(b => { b.setAttribute('aria-pressed', m); b.querySelector('span').textContent = m ? 'Sound off' : 'Sound on'; }); }
  const on = (id, f) => $(id).addEventListener('click', f); document.querySelectorAll('#modes button').forEach(b => b.addEventListener('click', () => { GF.audio.unlock(); GF.snd('click'); pickMode(b.dataset.m); }));
  const setTiles = n => { GF.mediumTiles = n; try { localStorage.setItem('gf3d-tiles', n); } catch (e) { } GF.audio.unlock(); GF.snd('click'); pickMode('medium'); }; on('t12', () => setTiles(12)); on('t24', () => setTiles(24));
  const setTwo = t => { two = t; $('one').setAttribute('aria-pressed', !t); $('two').setAttribute('aria-pressed', t); $('keys2').hidden = !t; $('keys1').hidden = t; $('hint').innerHTML = touch ? 'Drag anywhere to run. Tap Pound on a tile.' : $(t ? 'keys2' : 'keys1').innerHTML; }; on('one', () => setTwo(false)); on('two', () => setTwo(true)); setTwo(false);
  on('start', play); on('again', play); on('home', menu); on('home2', menu); on('resume', () => pause(false)); on('restart', play); on('bpause', () => pause(true)); on('how', () => ui.screen('help')); on('back', () => ui.screen('menu')); document.querySelectorAll('.mute').forEach(b => b.addEventListener('click', () => { GF.audio.unlock(); mute(); b.blur(); }));

  // ---------- loop ----------
  let slowN = 0, acc = 0;
  GF.frame = dt => { if (!paused) { readInput(); if (paused) return; if (hintT > 0 && G.phase === 'play' && (hintT -= dt) <= 0) $('hint').classList.remove('on'); G.step(dt); W.update(dt, G.phase === 'play' ? GF.clamp(G.S.slot / G.N, 0, 1) * .8 : G.phase === 'win' ? 0 : G.phase === 'lose' ? 1 : .12); ui.frame(dt); } W.render(); };
  function loop(t) {
    requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; if (raw <= 0) return; const dt = Math.min(raw, .05); GF.frame(dt);
    // if the device can't keep up, draw fewer pixels rather than drop frames
    if (raw < .2 && !paused) { acc = acc * .95 + raw * .05; if (acc > 1 / 42 && ++slowN > 80 && W.ratio > .8) { W.ratio = Math.max(.75, W.ratio * .82); W.renderer.setPixelRatio(W.ratio); size(); slowN = 0; acc = 1 / 60; } else if (acc < 1 / 50) slowN = 0; }
  }
  const size = () => W.resize(Math.max(1, innerWidth), Math.max(1, innerHeight)); cv.addEventListener('webglcontextlost', e => e.preventDefault()); addEventListener('resize', () => { if (!W.renderer || !G.S) return; size(); if (G.phase === 'title') G.title(); });
  GF.boot = async () => {
    await GF.loadArt();
    try { W.init(cv); } catch (e) { $('load').textContent = 'This browser could not start 3D graphics. Try Chrome, Edge, Firefox or Safari with hardware acceleration on.'; console.error(e); return; }
    G.init(); size(); $('load').remove(); menu(); if (GF.audio.muted) document.querySelectorAll('.mute').forEach(b => { b.setAttribute('aria-pressed', true); b.querySelector('span').textContent = 'Sound off'; }); last = performance.now(); if (!GF.manual) requestAnimationFrame(loop);
  };
  GF.boot();
}
