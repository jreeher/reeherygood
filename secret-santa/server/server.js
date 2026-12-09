// Tiny lock server for Krampus's Dungeon (Secret Santa).
// Remembers which players have already revealed their name, so it only shows once.
// Also keeps the Mrs Claus leaderboard (in its own file) and the kids' game locks (/kids, in their own file).
const express = require('express');
const fs = require('fs');
const path = require('path');

const PLAYERS = ['David', 'Juli', 'Jordan', 'Erin', 'Dick', 'Dawn', 'Chelsea', 'Jake'];
const ALLOWED = (process.env.ALLOWED_ORIGINS || 'https://reeherygood.com,https://www.reeherygood.com,https://invert-able.com,https://www.invert-able.com').split(',').map(s => s.trim());
const RESET_TOKEN = process.env.RESET_TOKEN || '';

let dataDir = process.env.DATA_DIR || '/data';
try { fs.mkdirSync(dataDir, { recursive: true }); fs.accessSync(dataDir, fs.constants.W_OK); }
catch (e) { dataDir = path.join(__dirname, 'data'); fs.mkdirSync(dataDir, { recursive: true }); }
const FILE = path.join(dataDir, 'locks.json');

let locked = new Set();
try { locked = new Set(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch (e) {}
const save = () => fs.writeFileSync(FILE, JSON.stringify([...locked]));

const app = express();
app.use(express.json({ limit: '1kb' }));
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && ALLOWED.includes(o)) { res.set('Access-Control-Allow-Origin', o); res.set('Vary', 'Origin'); }
  res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, X-Reset-Token');
  res.set('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/', (req, res) => res.json({ ok: true, locked: locked.size, kidsLocked: kidsLocked.size, customNames: true }));
app.get('/locks', (req, res) => res.json({ locked: [...locked] }));

// First call for a name wins (200). Every later call gets 409.
app.post('/lock', (req, res) => {
  const name = req.body && req.body.name;
  if (!PLAYERS.includes(name)) return res.status(400).json({ error: 'unknown player' });
  if (locked.has(name)) return res.status(409).json({ error: 'already revealed' });
  locked.add(name); save();
  res.json({ ok: true });
});

// ---------- Mrs Claus leaderboard (separate file; never touches the locks) ----------
// Floors 1-20 = farthest floor reached. 21 = cleared all 20.
const SCORES = path.join(dataDir, 'scores.json');
const MAX_FLOOR = 21;
let scores = { best: {}, runs: {} };
try { scores = Object.assign(scores, JSON.parse(fs.readFileSync(SCORES, 'utf8'))); } catch (e) {}
const saveScores = () => fs.writeFileSync(SCORES, JSON.stringify(scores));
const board = () => Object.entries(scores.best).map(([name, b]) => ({ name, floor: b.floor, at: b.at }))
  .sort((a, b) => b.floor - a.floor || a.at - b.at);

app.get('/leaderboard', (req, res) => res.json({ top: board() }));

// Honor system with a light check: each run must climb one floor at a time.
app.post('/score', (req, res) => {
  const { name, run, floor } = req.body || {};
  if (!PLAYERS.includes(name)) return res.status(400).json({ error: 'unknown player' });
  if (typeof run !== 'string' || !/^[a-z0-9]{8,32}$/i.test(run)) return res.status(400).json({ error: 'bad run' });
  if (!Number.isInteger(floor) || floor < 1 || floor > MAX_FLOOR) return res.status(400).json({ error: 'bad floor' });
  const r = scores.runs[run];
  if (!r && floor !== 1) return res.status(409).json({ error: 'runs start on floor 1' });
  if (r && r.name !== name) return res.status(409).json({ error: 'run belongs to someone else' });
  if (r && floor > r.floor + 1) return res.status(409).json({ error: 'skipped a floor', last: r.floor });
  if (!r || floor > r.floor){
    scores.runs[run] = { name, floor, t: Date.now() };
    const ids = Object.keys(scores.runs);   // keep the run list small
    if (ids.length > 300) ids.sort((a, b) => scores.runs[a].t - scores.runs[b].t).slice(0, ids.length - 300).forEach(id => delete scores.runs[id]);
    const b = scores.best[name];
    if (!b || floor > b.floor) scores.best[name] = { floor, at: Date.now() };
    saveScores();
  }
  res.json({ ok: true, top: board() });
});

// ---------- Custom names (Dec 2026) ----------
// A run climbs floor by floor with no name (/progress). At the end the player types a name (/claim),
// which only counts if the run makes the top 5 shown in the game. Existing names and floors are kept as they are.
const TOP_SHOWN = 5;
const cleanBoardName = n => typeof n === 'string' ? n.replace(/\s+/g, ' ').trim() : '';
const makesBoard = floor => { const b = board(); return b.length < TOP_SHOWN || floor > b[TOP_SHOWN - 1].floor; };

app.post('/progress', (req, res) => {
  const { run, floor } = req.body || {};
  if (typeof run !== 'string' || !/^[a-z0-9]{8,32}$/i.test(run)) return res.status(400).json({ error: 'bad run' });
  if (!Number.isInteger(floor) || floor < 1 || floor > MAX_FLOOR) return res.status(400).json({ error: 'bad floor' });
  const r = scores.runs[run];
  if (r && r.claimed) return res.status(409).json({ error: 'run is over' });
  if (!r && floor !== 1) return res.status(409).json({ error: 'runs start on floor 1' });
  if (r && floor > r.floor + 1) return res.status(409).json({ error: 'skipped a floor', last: r.floor });
  if (!r || floor > r.floor){
    scores.runs[run] = Object.assign(r || { name: null }, { floor, t: Date.now() });
    const ids = Object.keys(scores.runs);   // keep the run list small
    if (ids.length > 300) ids.sort((a, b) => scores.runs[a].t - scores.runs[b].t).slice(0, ids.length - 300).forEach(id => delete scores.runs[id]);
    saveScores();
  }
  res.json({ ok: true, floor: scores.runs[run].floor, high: makesBoard(scores.runs[run].floor) });
});

app.post('/claim', (req, res) => {
  const { run } = req.body || {};
  const name = cleanBoardName(req.body && req.body.name);
  if (!/^[A-Za-z0-9 .'!-]{1,14}$/.test(name)) return res.status(400).json({ error: 'bad name' });
  const r = typeof run === 'string' && scores.runs[run];
  if (!r) return res.status(409).json({ error: 'unknown run' });
  if (r.claimed) return res.status(409).json({ error: 'already saved', top: board() });
  if (!makesBoard(r.floor)) return res.status(409).json({ error: 'not a high score', top: board() });
  // Same name in any capitals = same entry, keeping its spelling. A name only ever goes up.
  const key = Object.keys(scores.best).find(k => k.toLowerCase() === name.toLowerCase()) || name;
  const b = scores.best[key];
  if (!b || r.floor > b.floor) scores.best[key] = { floor: r.floor, at: Date.now() };
  r.claimed = true; r.name = key;
  saveScores();
  res.json({ ok: true, name: key, top: board() });
});

// ---------- Kids' Secret Santa (own names + own file; never touches the grown-ups' locks) ----------
const KIDS = ['Everly', 'Jesse', 'Dean', 'Ruby', 'Theo', 'Hank', 'Lucy', 'Jori'];
const KIDS_FILE = path.join(dataDir, 'kids-locks.json');
let kidsLocked = new Set();
try { kidsLocked = new Set(JSON.parse(fs.readFileSync(KIDS_FILE, 'utf8'))); } catch (e) {}
const saveKids = () => fs.writeFileSync(KIDS_FILE, JSON.stringify([...kidsLocked]));

app.get('/kids/locks', (req, res) => res.json({ locked: [...kidsLocked] }));

app.post('/kids/lock', (req, res) => {
  const name = req.body && req.body.name;
  if (!KIDS.includes(name)) return res.status(400).json({ error: 'unknown player' });
  if (kidsLocked.has(name)) return res.status(409).json({ error: 'already revealed' });
  kidsLocked.add(name); saveKids();
  res.json({ ok: true });
});

// Organizer only: unlock one kid ({"name":"Ruby"}) or every kid ({}).
app.post('/kids/reset', (req, res) => {
  if (!RESET_TOKEN || req.get('X-Reset-Token') !== RESET_TOKEN) return res.status(403).json({ error: 'nope' });
  const name = req.body && req.body.name;
  if (name) kidsLocked.delete(name); else kidsLocked.clear();
  saveKids();
  res.json({ ok: true, locked: [...kidsLocked] });
});

// ---------- Kids' game: Mrs Claus best-times leaderboard (own file) ----------
// Each run gets a token when it starts; a time only counts if at least that much real time has passed since.
const KIDS_SCORES = path.join(dataDir, 'kids-scores.json');
let kidsScores = { best: {} };   // key: lowercase name -> { name, ticks, at }
try { kidsScores = Object.assign(kidsScores, JSON.parse(fs.readFileSync(KIDS_SCORES, 'utf8'))); } catch (e) {}
const saveKidsScores = () => fs.writeFileSync(KIDS_SCORES, JSON.stringify(kidsScores));
const kidsRuns = new Map();   // run token -> start time (memory only)
const kidsBoard = () => Object.values(kidsScores.best).sort((a, b) => a.ticks - b.ticks || a.at - b.at).slice(0, 10)
  .map(r => ({ name: r.name, ticks: r.ticks }));
const cleanName = n => typeof n === 'string' ? n.replace(/\s+/g, ' ').trim() : '';

app.get('/kids/leaderboard', (req, res) => res.json({ top: kidsBoard() }));

app.post('/kids/run', (req, res) => {
  const now = Date.now();
  for (const [k, t] of kidsRuns) if (now - t > 3 * 3600e3) kidsRuns.delete(k);
  if (kidsRuns.size > 1000) kidsRuns.delete(kidsRuns.keys().next().value);
  const run = require('crypto').randomBytes(9).toString('hex');
  kidsRuns.set(run, now);
  res.json({ run });
});

app.post('/kids/score', (req, res) => {
  const { run, ticks } = req.body || {};
  const name = cleanName(req.body && req.body.name);
  if (!/^[A-Za-z0-9 .'!-]{1,14}$/.test(name)) return res.status(400).json({ error: 'bad name' });
  if (!Number.isInteger(ticks) || ticks < 1200 || ticks > 216000) return res.status(400).json({ error: 'bad time' });
  const start = typeof run === 'string' && kidsRuns.get(run);
  if (!start) return res.status(409).json({ error: 'unknown run' });
  if (Date.now() - start < ticks / 60 * 1000 - 3000) return res.status(409).json({ error: 'too fast' });
  kidsRuns.delete(run);
  const key = name.toLowerCase(), b = kidsScores.best[key];
  if (!b || ticks < b.ticks) { kidsScores.best[key] = { name, ticks, at: Date.now() }; saveKidsScores(); }
  const top = kidsBoard();
  res.json({ ok: true, top, rank: top.findIndex(r => r.name.toLowerCase() === key) + 1, best: kidsScores.best[key].ticks });
});

// Organizer only: remove one name ({"name":"Grandpa"}) or wipe the kids' leaderboard ({}).
app.post('/kids/reset-scores', (req, res) => {
  if (!RESET_TOKEN || req.get('X-Reset-Token') !== RESET_TOKEN) return res.status(403).json({ error: 'nope' });
  const name = cleanName(req.body && req.body.name);
  if (name) delete kidsScores.best[name.toLowerCase()]; else kidsScores = { best: {} };
  saveKidsScores();
  res.json({ ok: true, top: kidsBoard() });
});

// Organizer only: unlock one player ({"name":"Jake"}) or everyone ({}).
app.post('/reset', (req, res) => {
  if (!RESET_TOKEN || req.get('X-Reset-Token') !== RESET_TOKEN) return res.status(403).json({ error: 'nope' });
  const name = req.body && req.body.name;
  if (name) locked.delete(name); else locked.clear();
  save();
  res.json({ ok: true, locked: [...locked] });
});

// Organizer only: wipe the leaderboard (does not touch the locks).
app.post('/reset-scores', (req, res) => {
  if (!RESET_TOKEN || req.get('X-Reset-Token') !== RESET_TOKEN) return res.status(403).json({ error: 'nope' });
  scores = { best: {}, runs: {} }; saveScores();
  res.json({ ok: true });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Secret Santa lock server on :${port}, data in ${FILE}`));
