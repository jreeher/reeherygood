// Everything drawn as HTML over the 3D view: health, next trick, path map, cards, speech and menus.
'use strict';
{
  const GF = window.GF, W = GF.world, $ = id => document.getElementById(id); const G = GF.G; let sayT = 0, toastT = 0, cardT = 0, lastHp = -1, path = [];
  const ui = GF.ui = {}; const v = new THREE.Vector3();
  const bg = (el, k) => { el.style.backgroundImage = k ? `url(${GF_ART[k]})` : ''; };
  document.querySelectorAll('[data-art]').forEach(e => { if (e.tagName === 'IMG') e.src = GF_ART[e.dataset.art]; else bg(e, e.dataset.art); });
  ui.project = (x, y, z) => { v.set(x, y, z).project(W.camera); return { x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight, off: v.z > 1 }; };

  ui.hud = hurt => {
    if (lastHp !== G.maxHp) { lastHp = G.maxHp; $('hp').innerHTML = Array.from({ length: G.maxHp }, () => '<i></i>').join(''); }
    [...$('hp').children].forEach((e, i) => e.className = i < G.hp ? '' : 'off'); $('hpn').textContent = G.hp; if (hurt) { $('boss').classList.remove('hurt'); void $('boss').offsetWidth; $('boss').classList.add('hurt'); }
    $('shields').innerHTML = '<b></b>'.repeat(Math.min(5, G.shields)); [...$('shields').children].forEach(e => bg(e, 'i_shield'));
    const f = G.meter / GF.RULES.super; $('meter').style.setProperty('--f', f); $('meter').classList.toggle('full', f >= 1); $('mtxt').textContent = f >= 1 ? 'Glitter Pound ready!' : 'Glitter ' + G.meter + '/' + GF.RULES.super;
  };
  // the two flipped tiles, large, so little kids can compare them
  ui.cards = (st, a, b) => {
    const f = st === 'yes' ? [a, b] : G.flips; clearTimeout(cardT); const el = $('cards');
    [0, 1].forEach(i => { const c = el.children[i], t = f[i]; c.className = 'card' + (t ? ' on' : ''); bg(c.firstElementChild, t && t.art); c.style.setProperty('--c', t ? GF.POWERS[t.type].c : 'transparent'); });
    el.className = st || ''; if (st === 'yes') cardT = setTimeout(() => { if (el.className === 'yes') ui.cards(); }, 1100);
  };
  ui.power = (a, b, P) => { const e = $('power'); e.querySelector('strong').textContent = P.name; e.querySelector('span').textContent = P.say; e.style.setProperty('--c', P.c); e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); };
  ui.tele = k => { const A = GF.ACTS[k]; bg($('ticon'), A.icon); $('tname').textContent = A.name + '!'; $('trick').classList.add('soon'); };
  ui.act = () => { setTimeout(() => $('trick').classList.remove('soon'), 1600); };
  ui.toast = (t, s = 2, cls = '') => { const e = $('toast'); e.textContent = t; e.className = cls + (t ? ' on' : ''); toastT = s; };
  ui.say = (t, s = 1.8) => { $('say').textContent = t; $('say').classList.add('on'); sayT = s; };
  ui.flash = () => { if (GF.calm) return; const e = $('flash'); e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); };
  const pops = []; ui.pop = (x, y, z, t, cls) => { let p = pops.find(q => q.life <= 0); if (!p) { if (pops.length > 14) return; p = { el: document.createElement('div') }; $('pops').appendChild(p.el); pops.push(p); } p.el.textContent = t; p.el.className = 'pop ' + cls; Object.assign(p, { x, y, z, life: 1.1 }); p.el.style.opacity = 1; };

  ui.buildPath = () => { $('path').innerHTML = '<em class="mt"></em>' + '<i></i>'.repeat(G.N) + '<em class="gt"></em><s id="pboss"></s>'; bg($('pboss'), 'i_smashy'); path = [...$('path').querySelectorAll('i')]; };
  const arrows = {}; const arrow = (id, x, y, z, art, show) => {
    let a = arrows[id]; if (!a) { a = arrows[id] = document.createElement('div'); a.className = 'arrow'; a.innerHTML = '<u></u><b></b>'; $('pops').appendChild(a); bg(a.lastElementChild, art); }
    const p = show && ui.project(x, y, z), m = 34, w = innerWidth, h = innerHeight; if (!p || (p.x > -10 && p.x < w + 10 && p.y > -10 && p.y < h + 10)) { a.style.display = 'none'; return; }
    const cx = w / 2, cy = h / 2, dx = p.x - cx, dy = p.y - cy, k = Math.min((cx - m) / Math.abs(dx || 1), (cy - m - 46) / Math.abs(dy || 1)); a.style.display = 'block'; a.style.transform = `translate(${cx + dx * k}px,${cy + dy * k}px)`; a.firstElementChild.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  };

  ui.frame = dt => {
    if (sayT > 0) { sayT -= dt; const S = G.S, p = ui.project(S.x, S.y + 6.4, S.z), e = $('say'); e.style.transform = `translate(${GF.clamp(p.x, 110, innerWidth - 110)}px,${GF.clamp(p.y, 96, innerHeight - 60)}px) translate(-50%,-100%)`; if (sayT <= 0) e.classList.remove('on'); }
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').className = '';
    for (const p of pops) if (p.life > 0) { p.life -= dt; const q = ui.project(p.x, p.y + (1.1 - p.life) * 1.6, p.z); p.el.style.transform = `translate(${q.x}px,${q.y}px) translate(-50%,-50%)`; p.el.style.opacity = Math.min(1, p.life * 3); }
    if (G.phase !== 'play') { for (const k in arrows) arrows[k].style.display = 'none'; return; }
    const S = G.S; $('ring').style.setProperty('--p', S.stuck > 0 ? 0 : GF.clamp(1 - G.actionT / GF.RULES.actionEvery, 0, 1)); $('tsec').textContent = S.stuck > 0 ? 'stuck' : Math.max(0, Math.ceil(G.actionT));
    if (!$('trick').classList.contains('soon')) $('tname').textContent = 'Next trick';
    const at = G.tiles; path.forEach((e, i) => { const t = at.find(q => q.slot === i && !q.matched); const c = !t ? 'gone' : t.rock ? 'rock' : ''; if (e.className !== c) e.className = c; });
    const s = GF.clamp(S.slot + 1, 0, G.N + 1); $('pboss').style.left = (s + .5) / (G.N + 2) * 100 + '%'; $('path').classList.toggle('near', S.slot > G.N * .72);
    arrow('boss', S.x, S.y + 3, S.z, 'i_smashy', true); for (let i = 0; i < 5; i++) { const m = G.minions[i]; arrow('m' + i, m ? m.x : 0, 1, m ? m.z : 0, 'i_egg', !!m); }
  };

  const best = m => { try { return +localStorage.getItem('gf3d-best-' + m) || 0; } catch (e) { return 0; } }; ui.best = best;
  const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); ui.mmss = mmss;
  ui.end = won => {
    const s = G.stats, t = G.time; let rec = false; if (won) { const b = best(G.bestKey); if (!b || t < b) { rec = true; try { localStorage.setItem('gf3d-best-' + G.bestKey, t.toFixed(1)); } catch (e) { } } }
    const goals = [[won, won ? G.why : 'Stop Smashy before the castle'], [won && s.home <= 1, 'Tagged by minions once at most'], [won && !s.gate, 'Smashy never reached the Rainbow Gate']];
    $('etitle').textContent = won ? 'You saved the Cloud Kingdom!' : 'Smashy got to the castle!'; $('esub').textContent = won ? 'Smashy is so sparkly that he only wants to dance.' : G.hp <= 3 ? 'So close! He had only ' + G.hp + ' health left.' : 'The castle is a cloud, so it is only a bit squished. Try again!';
    $('stars').innerHTML = goals.map(g => `<li class="${g[0] ? 'got' : ''}"><svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z"/></svg><span></span></li>`).join(''); [...$('stars').querySelectorAll('span')].forEach((e, i) => e.textContent = goals[i][1]);
    $('estats').innerHTML = [['Time', mmss(t) + (rec ? ' (best!)' : '')], ['Matches', s.matches], ['Flips', s.flips], ['Minions popped', s.squash], ['Tickles', s.tickles]].map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('');
    ui.screen('end');
  };
  ui.screen = n => { document.body.dataset.screen = n; for (const s of ['menu', 'help', 'pause', 'end']) $(s).hidden = s !== n; };
}
