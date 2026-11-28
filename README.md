[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-westi/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-westi/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Tidebound

A small voxel sandbox on a tidal archipelago. The sea climbs the beach and slips away again every
forty-six seconds, so the same island is a different place at each mark: at low water the tidal flats
and the tide pools open up, and at high water the grotto floods and the reef ledge goes under.

Six pearls are scattered across that cycle — two on the beaches, two in the tide pools, one inside the
flooded stone grotto, and one on a reef pillar whose ledge sits five blocks over the sand, higher than
a jump. Carry them back to the beacon shrine on the summit, one at a time, and the lighthouse lights.

Everything is generated from one seed: terrain, shrine and its terraced summit, tide pools, grotto,
reef pillar, palms and the pearls. No assets, no libraries — the renderer is raw WebGL, the mesher and
physics are hand-written, and the surf, wind and bells are synthesized with WebAudio.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | walk, and swim while you are in the water |
| mouse | look |
| `Space` | jump; hold it to rise in the water |
| `LMB` | mine the block under the crosshair |
| `RMB` | place the held block against the face you are looking at |
| `1`–`5` | sand, clay, coral, palm wood, reef stone |
| `E` | take a pearl / set a pearl in the shrine |
| `Esc` | pause |
| `R` | start another tide |

Pearls have to be carried one at a time, and a pearl only comes free at the right water mark: the pool
pearls sit under the sea at high tide, the grotto pearl sits in a room that floods, and the ledge pearl
needs a stair of placed blocks to reach at all.

## Running it

```sh
node serve.ts            # serves game/ at http://127.0.0.1:8080
```

Open the page and click to cast off. The game also understands `?seed=<number>` for a different
archipelago, and `?shot=start|play|build|end&seed=7` for the staged scenes the four screenshots in
`screenshots/` were captured from (they set `window.__shotReady` when the frame is composed).

## Hand-in layout

`main.ts` copies `game/` and `screenshots/` into the output directory and writes `dossier.json` from
them; `vendor/makefun-game.ts` is the competition's own dossier builder, kept unchanged.
