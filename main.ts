// Tidebound's hand-in program (Node 22, standard library only). The game is this repository's game/
// folder: static files a desktop browser loads offline, raw WebGL and no library at all. Running this
// copies game/ and screenshots/ beside it into the output directory and writes dossier.json, the
// summary the judge reads, with the vendored make.fun library. Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game locally with `node serve.ts` and open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// A run of the program is reproducible: the output directory starts empty, so a second run writes
// the same files and not a mixture of two.
for (const dir of ['game', 'screenshots']) rmSync(join(out, dir), { recursive: true, force: true });
rmSync(join(out, 'dossier.json'), { force: true });

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes, the rest refuse an entry the scorer
// would refuse (more than four screenshots or one over 256 KiB, more than 993 entries under game/ or
// 48 MiB of game files, a path under game/ over 1000 bytes).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
