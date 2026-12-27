// Effects are made in code with Web Audio. The music is a real orchestra: Rimsky-Korsakov's "Russian Easter Festival Overture",
// recorded by the Musopen Symphony (Czech National Symphony Orchestra) and released into the public domain (no license or credit needed).
// It streams from Wikimedia Commons. If it can't be reached, the tune written in code further down plays instead.
'use strict';
{
  const GF = window.GF; let ac = null, master, music, fxBus, noiseBuf, muted = false, timer = null, beat = 0, nextT = 0;
  const FILE = 'Rimsky_Korsakov_-_Russian_Easter_Festival_Overture%2C_Op._36_%28Musopen_Symphony%29.flac', TRACK = { url: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/2/21/' + FILE + '/' + FILE, from: 562.6, to: 700.4, fade: .3 };   // a chase for the whole orchestra, from one silence to the next
  // The first few seconds are quiet, so they are lifted to stay audible under the effects: [second, volume]
  const LIFT = [[562, 1.7], [567, 1.5], [570, .7], [701, .7]];
  let song = null, songBus = null, songBad = typeof Audio === 'undefined', wait = 0;
  try { muted = localStorage.getItem('gf3d-mute') === '1'; } catch (e) { }
  const A = GF.audio = {
    get muted() { return muted; },
    toggle() { muted = !muted; try { localStorage.setItem('gf3d-mute', muted ? '1' : '0'); } catch (e) { } if (master) master.gain.setTargetAtTime(muted ? 0 : .8, ac.currentTime, .03); return muted; },
    unlock() {
      if (ac) { if (ac.state !== 'running') ac.resume().catch(() => { }); return; }
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      try { ac = new C(); } catch (e) { return; }
      master = ac.createGain(); master.gain.value = muted ? 0 : .8; const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; master.connect(cp); cp.connect(ac.destination);
      fxBus = ac.createGain(); fxBus.gain.value = .9; fxBus.connect(master); music = ac.createGain(); music.gain.value = .3; music.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (ac.resume) ac.resume().catch(() => { });
    },
    music(on) {
      clearInterval(timer); timer = null; if (song) song.pause(); if (!on || !ac) return; beat = 0; nextT = ac.currentTime + .1; wait = 0;
      if (!songBad) startSong(); timer = setInterval(() => songBad ? tick() : songTick(), 90);
    },
    suspend(p) { if (!ac) return; (p ? ac.suspend() : ac.resume()).catch(() => { }); if (song && !songBad && timer) p ? song.pause() : playSong(); }
  };
  const giveUp = () => { if (songBad) return; songBad = true; if (song) song.pause(); if (ac) nextT = ac.currentTime + .1; };
  const playSong = () => { const p = song.play(); if (p && p.catch) p.catch(e => { if (e && e.name !== 'AbortError') giveUp(); }); };
  function startSong() {
    try {
      if (!song) {
        song = new Audio(); song.crossOrigin = 'anonymous'; song.preload = 'auto'; song.addEventListener('error', giveUp); 
        if (song.canPlayType('audio/ogg; codecs="vorbis"')) song.src = TRACK.url + '.ogg'; else { song.src = TRACK.url + '.mp3'; TRACK.fade = 1.5; }   // jumps in the MP3 land a few seconds off, so its loop needs a longer fade
        songBus = ac.createGain(); songBus.gain.value = 0; ac.createMediaElementSource(song).connect(songBus); songBus.connect(master);
      }
      songBus.gain.cancelScheduledValues(ac.currentTime); songBus.gain.setValueAtTime(0, ac.currentTime); song.currentTime = TRACK.from; playSong();
    } catch (e) { giveUp(); }
  }
  const lift = s => { for (let i = 1; i < LIFT.length; i++) if (s < LIFT[i][0]) { const [a, u] = LIFT[i - 1], [b, v] = LIFT[i]; return u + (v - u) * Math.max(0, (s - a) / (b - a)); } return LIFT[LIFT.length - 1][1]; };
  function songTick() {
    if (!ac || ac.state !== 'running') return; const s = song.currentTime;
    if (song.readyState < 3) { if ((wait += .09) > 8) giveUp(); return; } wait = 0;   // still loading
    if (s >= TRACK.to || song.ended) { songBus.gain.setValueAtTime(0, ac.currentTime); song.currentTime = TRACK.from; if (song.paused) playSong(); return; }
    songBus.gain.setTargetAtTime(s < TRACK.from - 1 || s > TRACK.to - TRACK.fade ? 0 : lift(s) * (GF.G.phase === 'title' ? .6 : 1), ac.currentTime, .12);
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!song || songBad || !timer) return; if (document.hidden) song.pause(); else if (ac.state === 'running') playSong(); });   // no music from a tab nobody is looking at
  A.song = () => ({ on: !!song && !song.paused && !songBad, at: song && song.currentTime, bad: songBad, vol: songBus && songBus.gain.value });
  const env = (t, v, a, d, out) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(out || fxBus); return g; };
  function tone(f, d, o = {}) { const { type = 'sine', v = .25, to, at = 0, a = .006, out } = o, t = ac.currentTime + at, s = ac.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, t); if (to) s.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d); s.connect(env(t, v, a, d, out)); s.start(t); s.stop(t + d + a + .05); }
  function noise(d, o = {}) { const { f = 1200, to, q = .8, v = .25, at = 0, type = 'lowpass', a = .004, out } = o, t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); s.connect(b); b.connect(env(t, v, a, d, out)); s.start(t, Math.random() * .5); s.stop(t + d + .1); }
  const N = n => 440 * Math.pow(2, (n - 69) / 12), arp = (L, gap, o) => L.forEach((n, i) => tone(N(n), o.d || .28, { type: 'triangle', v: .2, ...o, at: (o.at || 0) + i * gap }));
  const FX = {
    step: () => noise(.05, { f: 900, v: .035 }), jump: () => tone(300, .18, { to: 720, v: .13, type: 'triangle' }), swoosh: () => noise(.16, { f: 2600, to: 500, v: .12, type: 'bandpass' }),
    pound: () => { tone(150, .22, { to: 46, v: .5 }); noise(.12, { f: 1500, to: 200, v: .22 }); }, super: () => { tone(130, .5, { to: 36, v: .7 }); noise(.4, { f: 3000, to: 200, v: .3 }); arp([72, 76, 79, 84, 88, 91], .045, { v: .16, d: .5 }); },
    flip: n => arp(n ? [74, 79] : [67, 72], .06, { v: .17, d: .22 }), nope: () => { tone(330, .16, { to: 280, type: 'triangle', v: .16 }); tone(262, .26, { to: 208, type: 'triangle', v: .16, at: .15 }); }, dud: () => tone(170, .1, { to: 120, type: 'triangle', v: .16 }),
    match: () => arp([72, 76, 79, 84, 88], .07, { v: .2, d: .42 }), peek: n => tone(N(84 + (n || 0) * 2), .3, { type: 'triangle', v: .12 }), gem: n => tone(N(76 + n * 2), .16, { type: 'triangle', v: .13 }), full: () => arp([79, 83, 86, 91], .06, { v: .16, d: .4 }),
    whoosh: () => noise(.5, { f: 500, to: 3200, v: .15, type: 'bandpass' }), cannon: () => { tone(210, .26, { to: 60, v: .4 }); noise(.2, { f: 2200, to: 300, v: .24 }); }, wind: () => noise(1.1, { f: 400, to: 1800, v: .26, type: 'bandpass', a: .2, q: 1.4 }), freeze: () => arp([96, 91, 98, 103], .05, { v: .1, d: .5, type: 'sine' }),
    shield: () => { tone(880, .7, { v: .15 }); tone(1320, .7, { v: .1 }); tone(1760, .5, { v: .07 }); }, jelly: () => { tone(180, .16, { to: 330, v: .3 }); tone(330, .22, { to: 150, v: .3, at: .15 }); }, hole: () => { tone(900, 1.4, { to: 70, v: .2 }); noise(1.4, { f: 3000, to: 200, v: .2, type: 'bandpass' }); },
    hit: n => { noise(.2, { f: 2600, to: 300, v: .36 }); tone(190, .28, { to: 55, v: .45, type: 'square' }); arp([88, 93, 96], .04, { v: .1, d: .3, at: .05 }); }, push: () => tone(520, .7, { to: 130, v: .2, type: 'triangle' }), stomp: p => { tone(86, .24, { to: 34, v: .28 + (p || 0) * .5 }); noise(.13, { f: 420, v: .12 + (p || 0) * .24 }); }, leap: () => tone(120, .3, { to: 260, v: .2, type: 'triangle' }), shatter: () => { noise(1.1, { f: 6000, to: 500, v: .4 }); tone(95, .9, { to: 27, v: .7 }); arp([103, 98, 107, 95, 100, 91, 96, 88, 93, 84], .07, { v: .1, d: .5, type: 'sine', at: .06 }); }, bigstomp: () => { tone(80, .7, { to: 26, v: .9 }); noise(.5, { f: 800, to: 100, v: .5 }); },
    roar: () => { for (const f of [92, 97, 139]) tone(f, .75, { to: f * .62, v: .16, type: 'sawtooth', a: .06 }); noise(.7, { f: 700, to: 250, v: .2, a: .06 }); }, giggle: () => { for (let i = 0; i < 7; i++) tone(210 - i * 7 + (i % 2) * 40, .1, { to: 300 - i * 8, v: .24, type: 'triangle', at: i * .13 }); }, throw: () => noise(.3, { f: 700, to: 2000, v: .16, type: 'bandpass' }), hatch: () => { noise(.12, { f: 3000, v: .24 }); tone(500, .18, { to: 1100, v: .18, type: 'triangle', at: .1 }); }, squeak: () => tone(900, .15, { to: 1500, v: .13, type: 'triangle' }), squash: () => { tone(700, .16, { to: 160, v: .28, type: 'triangle' }); noise(.12, { f: 1800, v: .22 }); }, crack: () => noise(.13, { f: 1600, to: 500, v: .34 }), crumble: () => { for (let i = 0; i < 5; i++) noise(.1, { f: 1500 - i * 200, v: .26, at: i * .055 }); }, thunder: () => { noise(.12, { f: 6000, v: .5 }); noise(1.5, { f: 900, to: 90, v: .5, at: .06 }); }, slide: () => noise(.2, { f: 900, to: 1500, v: .05, type: 'bandpass' }),
    bump: () => tone(260, .22, { to: 520, v: .26, type: 'triangle' }), home: () => { arp([79, 74, 70, 65], .1, { v: .2, d: .24 }); tone(300, .9, { to: 900, v: .1, at: .4 }); }, warn: () => { tone(196, .15, { type: 'square', v: .08 }); tone(196, .15, { type: 'square', v: .08, at: .24 }); }, alarm: () => { for (let i = 0; i < 3; i++) { tone(660, .15, { type: 'square', v: .09, at: i * .32 }); tone(520, .15, { type: 'square', v: .09, at: i * .32 + .16 }); } }, tap: n => tone(N(60 + (n % 12)), .1, { type: 'triangle', v: .08 }), start: () => arp([60, 64, 67, 72], .09, { v: .16 }), go: () => arp([79, 84], .08, { v: .2, d: .35 }), click: () => tone(720, .07, { v: .14, type: 'triangle' }),
    win: () => { arp([72, 76, 79, 84, 79, 84, 88, 91, 96], .12, { v: .24, d: .6 }); arp([48, 55, 60, 64], .24, { v: .2, d: .8 }); }, lose: () => arp([67, 65, 63, 58, 55], .2, { v: .2, d: .5 })
  };
  const last = {};
  GF.snd = (n, a) => { if (!ac || muted || ac.state !== 'running' || !FX[n]) return; const t = ac.currentTime; if (t - (last[n] || 0) < .03) return; last[n] = t; try { FX[n](a); } catch (e) { } };
  // ---------- the tune: an original adventure theme in D minor, 24 bars that build from horns and marching strings to the full orchestra ----------
  const CH = { Dm: [38, 62, 65, 69], Bb: [34, 58, 62, 65], C: [36, 60, 64, 67], Gm: [31, 58, 62, 67], F: [41, 60, 65, 69], A: [33, 61, 64, 69], Eb: [39, 58, 63, 67], D: [38, 62, 66, 69] };   // bass, then the chord
  const BARS = 'Dm Bb C Dm Gm Bb C A F C Gm Bb F C Eb A Dm Bb F C Gm Bb C D'.split(' ');
  // the melody, one bar to a string: note:length, in sixteenths
  const MEL = ['62:4 69:6 67:2 65:4', '70:6 69:2 65:4 62:4', '64:4 67:4 72:6 70:2', '69:12 0:4', '70:4 74:6 72:2 70:4', '69:4 70:2 72:2 74:4 77:4', '76:6 72:2 67:4 72:4', '73:12 69:2 71:2',
    '72:6 77:6 76:2 74:2', '76:4 72:4 67:8', '70:6 74:6 72:2 70:2', '74:4 77:4 74:4 70:4', '69:4 72:4 77:8', '79:6 77:2 76:4 72:4', '75:6 79:6 77:2 75:2', '76:8 73:4 69:4',
    '74:4 81:6 79:2 77:4', '82:6 81:2 77:4 74:4', '77:4 81:4 84:6 82:2', '79:12 76:4', '82:4 79:4 74:4 79:4', '77:4 82:6 81:2 79:4', '76:4 79:4 84:8', '78:4 81:4 86:8'].map(b => { const o = {}; let q = 0; b.split(' ').forEach(x => { const [n, l] = x.split(':').map(Number); if (n) o[q] = [n, l]; q += l; }); return o; });
  let hall = null;
  function room() {   // a big hall for the orchestra to ring in
    if (hall) return;
    if (matchMedia('(pointer: coarse)').matches) {   // phones and tablets get two soft echoes instead, which cost almost nothing
      if (!ac.createDelay) return; hall = ac.createDelay(1); hall.delayTime.value = .23; const h2 = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(), lp = ac.createBiquadFilter(); h2.delayTime.value = .31; fb.gain.value = .42; wet.gain.value = .3; lp.type = 'lowpass'; lp.frequency.value = 2200;
      music.connect(hall); hall.connect(lp); lp.connect(h2); h2.connect(fb); fb.connect(hall); lp.connect(wet); h2.connect(wet); wet.connect(master); return;
    }
    if (!ac.createConvolver) return; const n = Math.floor(ac.sampleRate * 2.2), b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const k = i / n; lp += ((Math.random() * 2 - 1) - lp) * (.75 - .5 * k); d[i] = lp * Math.pow(1 - k, 3.2); } }
    hall = ac.createConvolver(); hall.buffer = b; const w = ac.createGain(); w.gain.value = .55; music.connect(hall); hall.connect(w); w.connect(master);
  }
  // one held note: detuned waves through a filter that opens and settles
  function voice(n, t, len, { v = .1, w = ['sawtooth', 'sawtooth'], det = 7, a = .03, r = .16, f0 = 500, f1 = 1500, f2 = 1000, vib = 0 } = {}) {
    const g = ac.createGain(), b = ac.createBiquadFilter(), e = t + Math.max(a + .02, len), fr = N(n); b.type = 'lowpass'; b.Q.value = .6; b.frequency.automationRate = 'k-rate';   // cheaper on phones
    b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + a * 1.6); b.frequency.setTargetAtTime(f2, t + a * 1.6, .25);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(v * .72, t + a, .3); g.gain.setTargetAtTime(.0001, e, r / 3); b.connect(g); g.connect(music);
    let l = null; if (vib && len > .4) { l = ac.createOscillator(); l.frequency.setValueAtTime(5.4, t); const lg = ac.createGain(); lg.gain.setValueAtTime(.0001, t); lg.gain.exponentialRampToValueAtTime(fr * vib, t + .45); l.connect(lg); l.lg = lg; l.start(t); l.stop(e + r + .1); }
    w.forEach((ty, i) => { const s = ac.createOscillator(); s.type = ty; s.frequency.setValueAtTime(fr * Math.pow(2, (i - (w.length - 1) / 2) * det / 1200), t); if (l) l.lg.connect(s.frequency); s.connect(b); s.start(t); s.stop(e + r + .1); });
  }
  const horn = (n, t, l, v = .15) => voice(n, t, l * .92, { v, a: .045, r: .2, f0: 420, f1: 3000, f2: 1800, det: 9 }), strings = (n, t, l, v = .05, a = .14) => voice(n, t, l, { v, a, r: .35, f0: 700, f1: 1700, f2: 1500, det: 13 }), violin = (n, t, l, v = .1) => voice(n, t, l * .96, { v, a: .06, r: .2, f0: 1200, f1: 4600, f2: 3800, det: 10, vib: .006 }), flute = (n, t, l, v = .16) => voice(n, t, l * .94, { v, w: ['triangle', 'sine'], a: .05, r: .2, f0: 1200, f1: 3200, f2: 2600, det: 3, vib: .007 }), low = (n, t, l, v) => voice(n, t, l, { v, a: .012, r: .07, f0: 700, f1: 2400, f2: 1000, det: 11 });
  const drum = (n, at, v) => { tone(N(n) * 1.25, .5, { to: N(n) * .96, v, at, out: music, type: 'sine' }); noise(.05, { f: 500, v: v * .3, at, out: music }); }, snare = (at, v) => { noise(.11, { f: 2100, q: .7, v, at, type: 'bandpass', out: music }); }, crash = at => noise(2, { f: 5200, q: .5, v: .13, at, type: 'highpass', a: .01, out: music });
  const SNARE = { 0: 1, 4: .55, 6: .4, 7: .4, 8: .9, 12: .6, 14: .45, 15: .55 };
  function tick() {
    if (!ac || ac.state !== 'running') return; room(); if (nextT < ac.currentTime - .5) nextT = ac.currentTime + .05; const G = GF.G, calm = G.phase === 'title', dgr = G.phase === 'play' ? Math.max(0, G.S.slot / G.N) : 0;
    while (nextT < ac.currentTime + .25) {
      const t = Math.max(ac.currentTime, nextT), at = t - ac.currentTime, s16 = 60 / (122 + dgr * 38) / 4, bar = Math.floor(beat / 16) % 24, q = beat % 16, part = Math.floor(bar / 8), c = CH[BARS[bar]], full = part === 2, m = MEL[bar][q], sing = part === 1;
      if (q === 0) { music.gain.setTargetAtTime(calm ? .2 : [.2, .22, .28][part], t, .25); for (const n of c.slice(1)) { strings(n, t, 15.5 * s16, .045); if (full && !calm) voice(n + 12, t, 15.5 * s16, { v: .03, w: ['sawtooth'], a: .25, r: .35, f0: 900, f1: 2600, f2: 2200 }); } if (!calm && bar % 8 === 0) crash(at); }
      if (q % 8 === 0) voice(c[0] + (c[0] < 34 ? 12 : 0), t, 7 * s16, { v: calm ? .1 : .17, w: ['triangle', 'sawtooth'], a: .02, r: .12, f0: 200, f1: 520, f2: 320, det: 4 });
      // the melody: horns, then a flute over the harp, then horns and violins together with a second horn below
      if (m) { const [n, l] = m, d = l * s16; if (calm || sing) { flute(n, t, d, calm ? .11 : .17); if (sing && !calm) violin(n, t, d, .045); } else if (!full) { horn(n, t, d, .17); horn(n - 12, t, d, .08); } else { horn(n - 12, t, d, .16); violin(n, t, d, .125); if (l >= 4) { const under = [...c.slice(1), ...c.slice(1).map(x => x + 12)].filter(x => x <= n - 15); if (under.length) horn(Math.max(...under), t, d, .08); } } }
      if (calm || sing) { if (q % 2 === 0) { const L = [c[1], c[2], c[3], c[1] + 12, c[2] + 12, c[1] + 12, c[3], c[2]]; tone(N(L[q / 2]), .55, { type: 'triangle', v: calm ? .1 : .13, at, out: music }); } }
      if (!calm) {
        if (!sing ? q % 4 !== 1 : q % 8 === 0 || q % 8 === 6) low(c[0] + 12 + [0, 0, 7, 12][q >> 2] - (c[0] > 38 ? 12 : 0), t, s16 * .55, q % 4 === 0 ? .13 : .085);   // galloping low strings
        if (q % 8 === 0 && (!sing || bar % 2 === 0)) drum(38 + ((c[0] - 38 + 24) % 12), at, q ? .26 : .36); if (bar % 8 === 7 && q >= 8) drum(45, at, .1 + (q - 8) * .045);   // timpani, with a roll into each part
        if ((bar >= 4 && !sing) || (sing && bar >= 14)) { const v = SNARE[q]; if (v) snare(at, v * (full ? .3 : .2)); }
        if (dgr > .5 && q % 4 === 2) drum(38, at, .24); if (dgr > .75) voice(c[1 + (beat % 3)] + 24, t, s16 * .7, { v: .03, a: .01, r: .06, f0: 1500, f1: 3800, f2: 3000 });
      }
      beat++; nextT += s16;
    }
  }
  A.tick = tick;
}
