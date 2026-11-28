[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-westi/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-westi/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Tidebound

Tidebound is a first-person voxel sandbox on a procedurally generated archipelago — and the sea itself is the twist. Every ~45 seconds the tide turns: low ground floods at high tide and drains at low tide, pearl beds and coral are only exposed when the water drops, and the flooded grotto is swimmable at high tide and walkable at low tide.

## What you're playing

Several sand islands joined by shallow flats, with clay, coral, stone and wood blocks, palm trees, shells on the beach, tide pools, and one flooded grotto under the tallest island. A tide gauge on the HUD counts down to the next turn and sounds a low horn a few seconds before the water moves.

## Rules

- **Mine and place blocks.** Carve, bridge, and build your way up — one pearl sits on a high ledge that only block-placing can reach.
- **Collect six pearls** — two on the beaches, two in tide pools that are only reachable at low tide, one in the grotto, one on the high ledge. Carry them to the beacon shrine (the stone ring on the tallest island) and place them there to light the lighthouse: that is the win.
- **Don't drown.** Underwater your air meter drains; if it hits zero you lose. Fall out of the world and you lose too.
- **R restarts.** Immediately. No confirm dialog, no loading screen.

## Controls

Pointer-lock mouse look, WASD move, Space jump, LMB mine, RMB place, 1–5 hotbar (sand, clay, coral, wood, stone), E pick up a pearl / place pearls at the shrine, Esc pause. All sounds are synthesized with WebAudio — waves, mine thock, place thunk, pearl chime, tide horn, splash, win fanfare. No audio files, no external assets, no libraries.

## Running it

```bash
node serve.ts
```

Then open the printed address in desktop Chrome. `?seed=N` fixes the world seed; `?shot=start|play|build|end` stages the four screenshot scenes.
