// All sound is made in code with Web Audio: effects plus a small looping tune that speeds up as Smashy gets closer.
'use strict';
{
  const GF = window.GF; let ac = null, master, music, fxBus, noiseBuf, muted = false, timer = null, beat = 0, nextT = 0;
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
    music(on) { clearInterval(timer); timer = null; if (!on || !ac) return; beat = 0; nextT = ac.currentTime + .1; timer = setInterval(tick, 90); },
    suspend(p) { if (ac) (p ? ac.suspend() : ac.resume()).catch(() => { }); }
  };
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
  // tune: four chords, a plucked melody and a soft beat
  const CH = [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [55, 59, 62, 67]], MEL = [76, 0, 79, 0, 83, 0, 79, 76, 0, 72, 0, 76, 74, 0, 0, 0, 76, 0, 79, 0, 84, 0, 83, 79, 0, 81, 0, 79, 76, 0, 74, 0];
  function tick() {
    if (!ac || ac.state !== 'running') return; if (nextT < ac.currentTime - .5) nextT = ac.currentTime + .05; const G = GF.G, dgr = G.phase === 'play' ? Math.max(0, G.S.slot / G.N) : 0;
    while (nextT < ac.currentTime + .25) {
      const at = nextT - ac.currentTime, c = CH[Math.floor(beat / 8) % 4], i = beat % 32, o = { out: music, at: Math.max(0, at) };
      if (beat % 8 === 0) c.forEach(n => tone(N(n), 1.5, { ...o, v: .09, a: .12, type: 'triangle' })); if (beat % 4 === 0) tone(N(c[0] - 24 + (beat % 8 ? 7 : 0)), .34, { ...o, v: .5, type: 'triangle' });
      if (MEL[i] && (G.phase !== 'title' || beat % 64 < 32)) tone(N(MEL[i]), .32, { ...o, v: .3, type: 'triangle' }); if (beat % 2) noise(.035, { ...o, f: 7000, type: 'highpass', v: .09 }); if (dgr > .5 && beat % 2 === 0) tone(110, .1, { ...o, to: 45, v: .6 }); if (dgr > .75) tone(N(c[(beat) % 4] + 12), .1, { ...o, v: .13, type: 'square' });
      beat++; nextT += 60 / (108 + dgr * 46) / 2;
    }
  }
}
