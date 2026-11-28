// Turning the voxel grid into triangles: one mesh per 16 by 16 chunk, with only the faces that touch
// air emitted, each corner shaded by the blocks around it (a cheap ambient occlusion) and each face
// by the way it faces the light. Rebuilt whenever a block in that chunk changes.
import { AIR, BLOCKS, LIGHT } from './config.js';
import { hash3 } from './random.js';

/** The six faces of a cube: its outward step, its four corners, and the two tangents across it. */
const FACES = [
  { dir: [0, 1, 0], corners: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], u: [1, 0, 0], v: [0, 0, 1], light: LIGHT.top },
  { dir: [0, -1, 0], corners: [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]], u: [1, 0, 0], v: [0, 0, 1], light: LIGHT.bottom },
  { dir: [1, 0, 0], corners: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]], u: [0, 1, 0], v: [0, 0, 1], light: LIGHT.sideX },
  { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], u: [0, 1, 0], v: [0, 0, 1], light: LIGHT.sideX },
  { dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], u: [1, 0, 0], v: [0, 1, 0], light: LIGHT.sideZ },
  { dir: [0, 0, -1], corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], u: [1, 0, 0], v: [0, 1, 0], light: LIGHT.sideZ },
];

const AO_SHADE = [0.58, 0.74, 0.9, 1];

/** The side of a chunk, in blocks. */
export const CHUNK_SIZE = 16;

export function chunkCount(world) {
  return Math.ceil(world.width / CHUNK_SIZE) * Math.ceil(world.depth / CHUNK_SIZE);
}

/** Build the mesh of chunk (cx, cz): a flat array of x y z r g b glow vertices, and its vertex count. */
export function buildChunkMesh(world, cx, cz, out = []) {
  out.length = 0;
  const size = CHUNK_SIZE;
  const x0 = cx * size;
  const z0 = cz * size;
  const x1 = Math.min(world.width, x0 + size);
  const z1 = Math.min(world.depth, z0 + size);

  const isSolid = (x, y, z) => BLOCKS[world.get(x, y, z)].solid;

  for (let z = z0; z < z1; z += 1) {
    for (let x = x0; x < x1; x += 1) {
      for (let y = 0; y < world.height; y += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const block = BLOCKS[id];
        const base = block.color;
        const tint = 1 + (hash3(x, y, z) - 0.5) * 2 * LIGHT.jitter;
        for (const face of FACES) {
          const nx = x + face.dir[0];
          const ny = y + face.dir[1];
          const nz = z + face.dir[2];
          if (isSolid(nx, ny, nz)) continue;
          const shade = face.light * tint;
          // One colour per corner, darkened by how enclosed that corner is.
          const corner = [];
          for (let k = 0; k < 4; k += 1) {
            const c = face.corners[k];
            const su = c[0] * face.u[0] + c[1] * face.u[1] + c[2] * face.u[2] > 0 ? 1 : -1;
            const sv = c[0] * face.v[0] + c[1] * face.v[1] + c[2] * face.v[2] > 0 ? 1 : -1;
            const s1 = isSolid(nx + face.u[0] * su, ny + face.u[1] * su, nz + face.u[2] * su) ? 1 : 0;
            const s2 = isSolid(nx + face.v[0] * sv, ny + face.v[1] * sv, nz + face.v[2] * sv) ? 1 : 0;
            const sc = isSolid(nx + face.u[0] * su + face.v[0] * sv, ny + face.u[1] * su + face.v[1] * sv, nz + face.u[2] * su + face.v[2] * sv) ? 1 : 0;
            const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + sc);
            const lit = shade * AO_SHADE[ao];
            corner.push([x + c[0], y + c[1], z + c[2], base[0] * lit, base[1] * lit, base[2] * lit, block.glow]);
          }
          // Two triangles per face: 0 1 2 and 0 2 3.
          for (const k of [0, 1, 2, 0, 2, 3]) out.push(...corner[k]);
        }
      }
    }
  }
  return { vertices: new Float32Array(out), count: out.length / 7 };
}
