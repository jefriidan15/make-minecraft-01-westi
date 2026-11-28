// Chunk meshing. Each visible block face becomes two triangles with position, atlas UV, baked
// ambient occlusion, a face shade and two flags (emissive amount, lava animation). Chunks are
// 16x16x16, so the 96x48x96 world is 6 by 3 by 6 of them.

import { AIR, LAVA, BLOCKS } from './palette.js';
import { CHUNK } from './cavern.js';

export const FLOATS_PER_VERTEX = 8;

const FACE_DEFS = [
  { axis: 0, sign: 1, shade: 0.84 },
  { axis: 0, sign: -1, shade: 0.7 },
  { axis: 1, sign: 1, shade: 1.0 },
  { axis: 1, sign: -1, shade: 0.4 },
  { axis: 2, sign: 1, shade: 0.64 },
  { axis: 2, sign: -1, shade: 0.76 },
];

const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

const AO_OFFSETS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

function axisVec(axis, amount) {
  if (axis === 0) return [amount, 0, 0];
  if (axis === 1) return [0, amount, 0];
  return [0, 0, amount];
}

/** Vertex record for one face corner: position, uv, shade, emission, lava flag. */
function pushVertex(out, px, py, pz, u, v, shade, emit, lava) {
  out.push(px, py, pz, u, v, shade, emit, lava);
}

function atlasUV(tile, cu, cv) {
  const tx = tile % 4;
  const ty = Math.floor(tile / 4);
  const inset = 0.0026;
  const u = (tx + (cu === 0 ? inset : 1 - inset)) / 4;
  const v = (ty + (cv === 0 ? inset : 1 - inset)) / 4;
  return [u, v];
}

export function meshChunk(world, cx, cy, cz) {
  const out = [];
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const z0 = cz * CHUNK;
  const x1 = Math.min(x0 + CHUNK, world.w);
  const y1 = Math.min(y0 + CHUNK, world.h);
  const z1 = Math.min(z0 + CHUNK, world.d);
  const solid = (x, y, z) => world.get(x, y, z) !== AIR;

  for (let y = y0; y < y1; y += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let x = x0; x < x1; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const def = BLOCKS[id];
        if (!def) continue;
        for (const face of FACE_DEFS) {
          const nx = x + (face.axis === 0 ? face.sign : 0);
          const ny = y + (face.axis === 1 ? face.sign : 0);
          const nz = z + (face.axis === 2 ? face.sign : 0);
          if (world.get(nx, ny, nz) !== AIR) continue;
          const tile = face.axis === 1 ? def.tiles[face.sign > 0 ? 0 : 2] : def.tiles[1];
          const tangentAxes = face.axis === 0 ? [1, 2] : face.axis === 1 ? [0, 2] : [0, 1];
          const base = [x, y, z];
          const facePos = [x, y, z];
          facePos[face.axis] += face.sign > 0 ? 1 : 0;
          const verts = [];
          for (let c = 0; c < 4; c += 1) {
            const [cu, cv] = CORNERS[c];
            const pos = [...facePos];
            pos[tangentAxes[0]] = base[tangentAxes[0]] + cu;
            pos[tangentAxes[1]] = base[tangentAxes[1]] + cv;
            // Ambient occlusion from the three neighbour cells hugging this corner.
            const a = axisVec(tangentAxes[0], cu === 0 ? -1 : 1);
            const b = axisVec(tangentAxes[1], cv === 0 ? -1 : 1);
            const oa = [nx + a[0], ny + a[1], nz + a[2]];
            const ob = [nx + b[0], ny + b[1], nz + b[2]];
            const oc = [nx + a[0] + b[0], ny + a[1] + b[1], nz + a[2] + b[2]];
            const s1 = solid(oa[0], oa[1], oa[2]) ? 1 : 0;
            const s2 = solid(ob[0], ob[1], ob[2]) ? 1 : 0;
            const sc = solid(oc[0], oc[1], oc[2]) ? 1 : 0;
            const ao = s1 && s2 ? 0.52 : 1 - 0.16 * (s1 + s2 + sc);
            const [u, v] = atlasUV(tile, cu, cv);
            verts.push({ pos, u, v, shade: face.shade * ao });
          }
          const emit = def.emit || 0;
          const lava = id === LAVA ? 1 : 0;
          for (const c of [0, 1, 2, 0, 2, 3]) {
            const vt = verts[c];
            pushVertex(out, vt.pos[0], vt.pos[1], vt.pos[2], vt.u, vt.v, vt.shade, emit, lava);
          }
        }
      }
    }
  }
  return new Float32Array(out);
}


/** A brighter, slightly inflated copy of a block: used for the mining highlight cage. */
export function boxLines(x, y, z, size = 1.002) {
  const a = 0.001;
  const b = size;
  const p = [
    [x + a, y + a, z + a],
    [x + b, y + a, z + a],
    [x + b, y + a, z + b],
    [x + a, y + a, z + b],
    [x + a, y + b, z + a],
    [x + b, y + b, z + a],
    [x + b, y + b, z + b],
    [x + a, y + b, z + b],
  ];
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const out = [];
  for (const [i, j] of edges) {
    out.push(...p[i], ...p[j]);
  }
  return new Float32Array(out);
}
