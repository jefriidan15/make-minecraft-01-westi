[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-westi/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-westi/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# EMBERDEEP

EMBERDEEP is a first-person voxel sandbox set in a living underground cavern. You are a delver with a pick and a lantern. The cavern breathes: a **lava tide** rises and falls on a slow cycle, flooding low ground. **Glow-crystals** are the only light and the currency. **Heat** is the survival meter — lava and the deep dark raise it, crystal light and the camp cool it. Mine crystals, feed the **forge** at camp to upgrade your pick, dig deeper, collect 12 **ember shards**, and light the **Ember Heart** to win.

Everything is procedural: canvas textures, WebAudio oscillators and noise, raw WebGL. Nothing is taken from Minecraft.

## How to play

1. Open `game/index.html` in desktop Chrome (or run `node serve.ts` and visit `http://localhost:8080`).
2. Click the start overlay to lock the pointer and begin.
3. Mine glow-crystals for currency and light; place crystals (key 5) to cool heat nearby.
4. Upgrade your pick at the camp forge (press E, 10 crystals per tier).
5. Collect all 12 ember shards deep down, then reach the Ember Heart and press E to light it.
6. Watch the lava tide gauge — at 100 heat you collapse and respawn at camp, keeping your crystals.

## Controls

- `W A S D` — move, `Space` — jump, `Shift` — sprint
- Mouse — look, hold `LMB` — mine, `RMB` — place selected block
- `1`–`6` — select block, `F` — lantern, `E` — forge / heart, `M` — mute, `Esc` — pause

## Build / hand-in

- `node main.ts` (Node 22) writes `game/`, `screenshots/`, and `dossier.json` to `/output`.
- `node serve.ts` serves `game/` on `http://localhost:8080`.
- Two runs of `main.ts` produce byte-identical output.

Built for the make.fun **Make Minecraft** bounty, round 11.
