# Secret Santa lock server

Without this server, each player's reveal locks on **their own device only**.
With it, the first reveal locks that player for **everyone, everywhere**.

## Deploy on Railway (about 5 minutes)

1. New Project → Deploy from GitHub repo → `jreeher/reeherygood`.
2. Service Settings → **Root Directory**: `secret-santa/server`.
3. Add a **Volume** mounted at `/data` so locks survive restarts.
4. Variables: `RESET_TOKEN` = any secret phrase (for undoing mistakes).
5. Settings → Networking → **Generate Domain**.
6. In `secret-santa/index.html`, set `const LOCK_API = 'https://<your-domain>';` and push.

## Undo a lock (organizer only)

```
curl -X POST https://<your-domain>/reset -H "X-Reset-Token: <token>" -H "Content-Type: application/json" -d '{"name":"Jake"}'
```

Send `{}` instead to unlock everyone.

## Mrs Claus leaderboard

Stored separately in `/data/scores.json` (the locks stay in `/data/locks.json`).
`GET /leaderboard` lists everyone's farthest floor. Floor 21 means they cleared all 20.

Runs report each floor with no name (`POST /progress`). When a run ends in the top 5, the player types any name (`POST /claim`, letters/numbers, up to 14). The same name in other capitals updates that entry and keeps its spelling; a name's floor only goes up. The old `POST /score` (family names only) still works for old copies of the page.

Wipe the leaderboard without touching the locks:

```
curl -X POST https://<your-domain>/reset-scores -H "X-Reset-Token: <token>"
```

## Kids' game (reeherygood.com/secret-santa-kids)

The kids' locks are separate: their own names and their own file, `/data/kids-locks.json`.
`GET /kids/locks` lists opened names, `POST /kids/lock` opens one.

Undo a kid's lock (or send `{}` to unlock every kid; the grown-ups' locks stay as they are):

```
curl -X POST https://<your-domain>/kids/reset -H "X-Reset-Token: <token>" -H "Content-Type: application/json" -d '{"name":"Ruby"}'
```

### Mrs Claus leaderboard (kids' game)

Best time per name, top 10 shown, in `/data/kids-scores.json`. Remove one name, or send `{}` to wipe it:

```
curl -X POST https://<your-domain>/kids/reset-scores -H "X-Reset-Token: <token>" -H "Content-Type: application/json" -d '{"name":"Grandpa"}'
```
