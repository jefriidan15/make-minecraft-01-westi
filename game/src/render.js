// The renderer: one interleaved draw per chunk, a dyed fog, eight nearest glow lights passed as
// uniforms, an animated lava surface rebuilt as the tide moves, additive particles for chips,
// sparks and embers, and a wireframe cage around the block under the crosshair.

import { createContext, createProgram, uniformsOf, makeBuffer, makeTexture, perspective, lookAt } from './gl.js';
import { buildBlockTexture } from './textures.js';
import { meshChunk, boxLines, FLOATS_PER_VERTEX } from './mesher.js';
import { CHUNK } from './cavern.js';
import { LAVA, T_LAVA, BLOCKS, TIDE_LOW, TIDE_HIGH } from './palette.js';

const BLOCK_VS = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute float aShade;
attribute float aEmit;
attribute float aLava;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uEye;
varying vec2 vUV;
varying vec3 vWorld;
varying float vShade;
varying float vEmit;
varying float vLava;
varying float vDist;
void main() {
  vUV = aUV;
  vWorld = aPos;
  vShade = aShade;
  vEmit = aEmit;
  vLava = aLava;
  vDist = distance(aPos, uEye);
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const BLOCK_FS = `
precision highp float;
uniform sampler2D uTex;
uniform vec3 uEye;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uLantern;
uniform int uLightCount;
uniform vec3 uLightPos[8];
uniform vec3 uLightCol[8];
uniform float uLightRadius[8];
uniform float uTime;
varying vec2 vUV;
varying vec3 vWorld;
varying float vShade;
varying float vEmit;
varying float vLava;
varying float vDist;

void main() {
  vec4 texel = texture2D(uTex, vUV);
  vec3 tex = texel.rgb;
  if (vLava > 0.5) {
    float flow = sin(vWorld.x * 0.62 + uTime * 1.7) * cos(vWorld.z * 0.51 - uTime * 1.1);
    float bands = sin((vWorld.x + vWorld.z) * 0.8 + vWorld.y * 1.4 + uTime * 2.2) * 0.5 + 0.5;
    tex = mix(tex, vec3(1.0, 0.72, 0.18), 0.18 + bands * 0.25);
    tex *= 0.9 + flow * 0.22;
  }
  vec3 light = vec3(0.085, 0.095, 0.14) + vec3(0.48) * vShade;
  float lant = 1.0 / (1.0 + 0.085 * vDist * vDist);
  light += uLantern * lant;
  for (int i = 0; i < 8; i++) {
    if (i >= uLightCount) break;
    vec3 d = uLightPos[i] - vWorld;
    float dist = length(d);
    float att = max(0.0, 1.0 - dist / uLightRadius[i]);
    light += uLightCol[i] * att * att * 1.25;
  }
  vec3 col = tex * (light + vec3(vEmit) * 0.72);
  if (vEmit > 0.3) col += tex * vEmit * 0.1;
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDist * vDist);
  col = mix(col, uFogColor, clamp(fog, 0.0, 0.94));
  gl_FragColor = vec4(col, 1.0);
}`;

const PARTICLE_VS = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aSize;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uEye;
varying vec3 vColor;
void main() {
  vColor = aColor;
  float d = max(0.6, distance(aPos, uEye));
  gl_PointSize = clamp(aSize * 330.0 / d, 1.0, 44.0);
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const PARTICLE_FS = `
precision mediump float;
varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord - vec2(0.5);
  float r = length(p);
  if (r > 0.5) discard;
  float a = smoothstep(0.5, 0.08, r);
  gl_FragColor = vec4(vColor * (0.6 + a * 0.7), a * 0.9);
}`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uProj;
uniform mat4 uView;
void main() { gl_Position = uProj * uView * vec4(aPos, 1.0); }`;

const LINE_FS = `
precision mediump float;
uniform vec4 uColor;
void main() { gl_FragColor = uColor; }`;

function faceBuffer(gl) {
  return gl.createBuffer();
}

export class Renderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.world = world;
    this.gl = createContext(canvas);
    this.chunks = new Map();
    this.lavaLevel = -1;
    this.lavaBuffer = null;
    this.lavaVertices = 0;
    this.particleData = new Float32Array(7 * 900);
    this.dpr = 1;
    this.init();
  }

  init() {
    const gl = this.gl;
    this.blockProgram = createProgram(gl, BLOCK_VS, BLOCK_FS, ['aPos', 'aUV', 'aShade', 'aEmit', 'aLava']);
    this.blockUniforms = uniformsOf(gl, this.blockProgram, [
      'uProj', 'uView', 'uEye', 'uFogColor', 'uFogDensity', 'uLantern',
      'uLightCount', 'uLightPos', 'uLightCol', 'uLightRadius', 'uTime', 'uTex',
    ]);
    this.particleProgram = createProgram(gl, PARTICLE_VS, PARTICLE_FS, ['aPos', 'aColor', 'aSize']);
    this.particleUniforms = uniformsOf(gl, this.particleProgram, ['uProj', 'uView', 'uEye']);
    this.lineProgram = createProgram(gl, LINE_VS, LINE_FS, ['aPos']);
    this.lineUniforms = uniformsOf(gl, this.lineProgram, ['uProj', 'uView', 'uColor']);
    this.atlas = makeTexture(gl, buildBlockTexture());
    this.particleBuffer = gl.createBuffer();
    this.highlightBuffer = gl.createBuffer();
    this.highlightVerts = 0;
    this.lavaBuffer = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0.03, 0.025, 0.055, 1);
    this.buildAllChunks();
    this.buildLava(TIDE_LOW + 0.5);
  }

  resize() {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    gl.viewport(0, 0, w, h);
  }

  key(cx, cy, cz) {
    return `${cx},${cy},${cz}`;
  }

  dispose() {
    for (const chunk of this.chunks.values()) this.gl.deleteBuffer(chunk.buffer);
    this.chunks.clear();
  }

  buildAllChunks() {
    const cxCount = Math.ceil(this.world.w / CHUNK);
    const cyCount = Math.ceil(this.world.h / CHUNK);
    const czCount = Math.ceil(this.world.d / CHUNK);
    for (let cy = 0; cy < cyCount; cy += 1) {
      for (let cz = 0; cz < czCount; cz += 1) {
        for (let cx = 0; cx < cxCount; cx += 1) this.rebuildChunk(cx, cy, cz);
      }
    }
  }

  rebuildChunk(cx, cy, cz) {
    const gl = this.gl;
    if (cx < 0 || cy < 0 || cz < 0) return;
    if (cx * CHUNK >= this.world.w || cy * CHUNK >= this.world.h || cz * CHUNK >= this.world.d) return;
    const verts = meshChunk(this.world, cx, cy, cz);
    const k = this.key(cx, cy, cz);
    const existing = this.chunks.get(k);
    if (!existing) {
      const buffer = faceBuffer(gl);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      this.chunks.set(k, { buffer, count: verts.length / FLOATS_PER_VERTEX });
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, existing.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      existing.count = verts.length / FLOATS_PER_VERTEX;
    }
  }

  flushDirty() {
    if (this.world.dirtyChunks.size === 0) return;
    for (const k of this.world.dirtyChunks) {
      const [cx, cy, cz] = k.split(',').map(Number);
      this.rebuildChunk(cx, cy, cz);
    }
    this.world.dirtyChunks.clear();
  }

  setLavaLevel(level) {
    if (Math.abs(level - this.lavaLevel) > 0.12) this.buildLava(level);
  }

  buildLava(level) {
    const gl = this.gl;
    const w = this.world;
    const y = level;
    const cellY = Math.floor(level);
    if (cellY < 1 || cellY >= w.h - 2) return;
    this.lavaLevel = level;
    const out = [];
    const lavaTileUV = (() => {
      const tx = T_LAVA % 4;
      const ty = Math.floor(T_LAVA / 4);
      return [tx / 4, ty / 4, (tx + 1) / 4, (ty + 1) / 4];
    })();
    const [u0, v0, u1, v1] = lavaTileUV;
    for (let z = 3; z < w.d - 3; z += 1) {
      for (let x = 3; x < w.w - 3; x += 1) {
        if (w.get(x, cellY, z) !== 0) continue;
        if (w.get(x, cellY + 1, z) !== 0) continue;
        const emit = 1;
        const push = (px, pz, u, v) => {
          out.push(px, y, pz, u, v, 1, emit, 1);
        };
        // Two triangles, mapped onto one lava atlas tile.
        push(x, z, u0, v0);
        push(x + 1, z, u1, v0);
        push(x + 1, z + 1, u1, v1);
        push(x, z, u0, v0);
        push(x + 1, z + 1, u1, v1);
        push(x, z + 1, u0, v1);
      }
    }
    const data = new Float32Array(out);
    this.lavaVertices = data.length / FLOATS_PER_VERTEX;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lavaBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  nearestLights(eye, max = 8) {
    const scored = [];
    const glow = this.world.glow;
    for (let i = 0; i < glow.length; i += 1) {
      const g = glow[i];
      if (!g) continue;
      const dx = g.x - eye[0];
      const dy = g.y - eye[1];
      const dz = g.z - eye[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 56 * 56) continue;
      scored.push({ g, d2 });
    }
    scored.sort((a, b) => a.d2 - b.d2);
    const pos = new Float32Array(24);
    const col = new Float32Array(24);
    const rad = new Float32Array(8);
    const n = Math.min(max, scored.length);
    for (let i = 0; i < n; i += 1) {
      const { g } = scored[i];
      pos[i * 3] = g.x;
      pos[i * 3 + 1] = g.y;
      pos[i * 3 + 2] = g.z;
      col[i * 3] = g.r;
      col[i * 3 + 1] = g.g;
      col[i * 3 + 2] = g.b;
      rad[i] = g.radius;
    }
    return { pos, col, rad, n };
  }

  draw(camera, opts) {
    const gl = this.gl;
    this.resize();
    this.flushDirty();
    const width = this.canvas.width;
    const height = this.canvas.height;
    const aspect = width / Math.max(1, height);
    const proj = perspective(new Float32Array(16), (camera.fov || 64) * Math.PI / 180, aspect, 0.08, 260);
    const eye = [camera.x, camera.y, camera.z];
    const cp = Math.cos(camera.pitch);
    const forward = [Math.sin(camera.yaw) * cp, Math.sin(camera.pitch), Math.cos(camera.yaw) * cp];
    const target = [eye[0] + forward[0], eye[1] + forward[1], eye[2] + forward[2]];
    const view = lookAt(new Float32Array(16), eye, target, [0, 1, 0]);
    const tideT = Math.max(0, Math.min(1, (opts.lavaLevel - TIDE_LOW) / (TIDE_HIGH - TIDE_LOW)));
    const fog = [
      0.026 + tideT * 0.13,
      0.021 + tideT * 0.055,
      0.05 - tideT * 0.012,
    ];
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const lights = this.nearestLights(eye);
    gl.useProgram(this.blockProgram);
    const u = this.blockUniforms;
    gl.uniformMatrix4fv(u.uProj, false, proj);
    gl.uniformMatrix4fv(u.uView, false, view);
    gl.uniform3f(u.uEye, eye[0], eye[1], eye[2]);
    gl.uniform3f(u.uFogColor, fog[0], fog[1], fog[2]);
    gl.uniform1f(u.uFogDensity, 0.0165);
    gl.uniform3f(u.uLantern, opts.lantern ? 1.15 : 0, opts.lantern ? 0.78 : 0, opts.lantern ? 0.42 : 0);
    gl.uniform1i(u.uLightCount, lights.n);
    gl.uniform3fv(u.uLightPos, lights.pos);
    gl.uniform3fv(u.uLightCol, lights.col);
    gl.uniform1fv(u.uLightRadius, lights.rad);
    gl.uniform1f(u.uTime, opts.time || 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(u.uTex, 0);

    const stride = FLOATS_PER_VERTEX * 4;
    const bindChunkAttribs = (buffer) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 20);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 24);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 28);
    };
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.enableVertexAttribArray(2);
    gl.enableVertexAttribArray(3);
    gl.enableVertexAttribArray(4);
    for (const chunk of this.chunks.values()) {
      if (chunk.count === 0) continue;
      bindChunkAttribs(chunk.buffer);
      gl.drawArrays(gl.TRIANGLES, 0, chunk.count);
    }
    if (this.lavaVertices > 0) {
      bindChunkAttribs(this.lavaBuffer);
      gl.drawArrays(gl.TRIANGLES, 0, this.lavaVertices);
    }

    // Additive particles: mining chips, forge sparks and rising embers.
    if (opts.particles && opts.particles.count > 0) {
      const p = opts.particles;
      gl.useProgram(this.particleProgram);
      gl.uniformMatrix4fv(this.particleUniforms.uProj, false, proj);
      gl.uniformMatrix4fv(this.particleUniforms.uView, false, view);
      gl.uniform3f(this.particleUniforms.uEye, eye[0], eye[1], eye[2]);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, p.data.subarray(0, p.count * 7), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
      gl.drawArrays(gl.POINTS, 0, p.count);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    if (opts.target) {
      this.drawHighlight(proj, view, opts.target, opts.mineProgress || 0);
    }
  }

  drawHighlight(proj, view, target, progress) {
    const gl = this.gl;
    const verts = boxLines(target.x, target.y, target.z, 1.004);
    gl.useProgram(this.lineProgram);
    gl.uniformMatrix4fv(this.lineUniforms.uProj, false, proj);
    gl.uniformMatrix4fv(this.lineUniforms.uView, false, view);
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.006);
    const out = progress > 0 ? [1.0, 0.72, 0.34, 0.95] : [0.9, 0.98, 1.0, 0.45 + pulse * 0.25];
    gl.uniform4f(this.lineUniforms.uColor, out[0], out[1], out[2], out[3]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.highlightBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
    gl.disableVertexAttribArray(3);
    gl.disableVertexAttribArray(4);
    gl.drawArrays(gl.LINES, 0, verts.length / 3);
    gl.disable(gl.BLEND);
  }
}

export { BLOCKS, LAVA };
