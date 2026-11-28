// EMBERDEEP hand-in program (Node 22+, standard library only). It copies the static game and the
// four screenshots from this repository into the output directory and writes dossier.json with the
// vendored make.fun library. Nothing is fetched, generated at random or timestamped, so two runs
// produce the same bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// In the grader MAKEFUN_OUTPUT_DIR is unset and /output is the writable mount.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const gameSrc = join(root, 'game');
const shotsSrc = join(root, 'screenshots');

if (!existsSync(join(gameSrc, 'index.html'))) {
  throw new Error('game/index.html is missing: EMBERDEEP is not in this repository');
}
if (!existsSync(shotsSrc)) {
  throw new Error('screenshots/ is missing: the four renders must be committed');
}

mkdirSync(out, { recursive: true });

// Replace the three artifacts from any earlier run, so a stale extra file can never ride along.
for (const name of ['game', 'screenshots', 'dossier.json']) {
  rmSync(join(out, name), { recursive: true, force: true });
}
cpSync(gameSrc, join(out, 'game'), { recursive: true });
cpSync(shotsSrc, join(out, 'screenshots'), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

// A short, deterministic report (no paths from the host, no clock).
const count = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(dir, e.name)) : 1), 0);
const gameLines = (() => {
  let n = 0;
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|html|css|json)$/.test(e.name) && !e.name.endsWith('.min.js')) {
        n += statSync(p).size > 0 ? 1 : 0;
      }
    }
  };
  walk(gameSrc);
  return n;
})();
console.log(`EMBERDEEP: ${count(gameSrc)} game files, ${gameLines} source files, ${readdirSync(shotsSrc).length} screenshots, dossier ${dossier.length} bytes -> ${out}`);
