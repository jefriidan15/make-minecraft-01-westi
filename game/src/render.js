// The raw WebGL renderer: a procedural sky with sun and clouds, the chunked voxel terrain shaded by
// facing, occlusion and the tide, a rippling translucent sea, glowing pearls, a lighthouse beam and
// mining debris. One canvas, no libraries, no textures: every colour is computed here.
import { cameraBasis, clamp, createBuffer, createProgram, lookAt, multiply, perspective } from './gl.js';
import { buildChunkMesh, CHUNK_SIZE } from './mesher.js';

const SKY_VERTEX = `
attribute vec2 aPos;
varying vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const SKY_FRAGMENT = `
precision highp float;
varying vec2 vNdc;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uSun;
uniform float uTanHalf;
uniform float uAspect;
uniform float uTime;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += noise(p) * a;
    p = p * 2.03 + 17.0;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(uForward + uRight * vNdc.x * uTanHalf * uAspect + uUp * vNdc.y * uTanHalf);
  float h = clamp(dir.y, -1.0, 1.0);
  vec3 top = vec3(0.27, 0.55, 0.82);
  vec3 horizon = vec3(0.78, 0.89, 0.90);
  vec3 col = mix(horizon, top, smoothstep(0.0, 0.6, h));
  float s = max(dot(dir, uSun), 0.0);
  col += vec3(1.0, 0.93, 0.72) * (pow(s, 1200.0) * 1.4 + pow(s, 14.0) * 0.16);
  if (dir.y > 0.02) {
    vec2 uv = dir.xz / dir.y * 0.10 + vec2(uTime * 0.0035, uTime * 0.0016);
    float c = fbm(uv * 3.2);
    float cover = smoothstep(0.50, 0.78, c) * smoothstep(0.0, 0.3, dir.y);
    col = mix(col, vec3(0.97, 0.985, 0.99), cover * 0.9);
  }
  col = mix(col, vec3(0.55, 0.74, 0.79), smoothstep(0.05, -0.08, h) * 0.6);
  col = floor(col * 40.0 + 0.5) / 40.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const TERRAIN_VERTEX = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aGlow;
uniform mat4 uViewProj;
varying vec3 vWorld;
varying vec3 vColor;
varying float vGlow;
void main() {
  vWorld = aPos;
  vColor = aColor;
  vGlow = aGlow;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const TERRAIN_FRAGMENT = `
precision highp float;
varying vec3 vWorld;
varying vec3 vColor;
varying float vGlow;
uniform vec3 uCam;
uniform float uSea;
uniform float uTime;

void main() {
  vec3 col = vColor;
  float depth = uSea - vWorld.y;
  if (depth > 0.0) {
    float k = clamp(depth / 7.0, 0.0, 1.0);
    col = mix(col, col * vec3(0.34, 0.57, 0.72), 0.55 + 0.4 * k);
  }
  col += vGlow * (0.55 + 0.1 * sin(uTime * 2.0)) * vec3(1.0, 0.7, 0.3);
  float d = length(vWorld - uCam);
  float fog = smoothstep(104.0, 178.0, d);
  col = mix(col, vec3(0.62, 0.77, 0.82), fog * 0.7);
  col = floor(col * 44.0 + 0.5) / 44.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const WATER_VERTEX = `
attribute vec3 aPos;
uniform mat4 uViewProj;
uniform float uSea;
uniform float uTime;
varying vec3 vWorld;
void main() {
  float y = uSea + 0.055 * sin(aPos.x * 0.6 + uTime * 1.2) + 0.055 * cos(aPos.z * 0.47 + uTime * 0.9);
  vec3 p = vec3(aPos.x, y, aPos.z);
  vWorld = p;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

const WATER_FRAGMENT = `
precision highp float;
varying vec3 vWorld;
uniform vec3 uCam;
uniform float uTime;

void main() {
  float d = length(vWorld - uCam);
  vec3 shallow = vec3(0.22, 0.60, 0.64);
  vec3 deep = vec3(0.05, 0.26, 0.43);
  vec3 col = mix(shallow, deep, clamp(d / 72.0, 0.0, 1.0));
  float sp = pow(max(0.0, sin(vWorld.x * 1.7 + uTime * 1.4) * cos(vWorld.z * 1.9 - uTime * 1.1)), 22.0);
  col += vec3(0.85, 0.95, 0.92) * sp * 0.35;
  float fog = smoothstep(112.0, 186.0, d);
  col = mix(col, vec3(0.62, 0.78, 0.83), fog * 0.75);
  col = floor(col * 44.0 + 0.5) / 44.0;
  gl_FragColor = vec4(col, 0.80);
}`;

const GLOW_VERTEX = `
attribute vec2 aQuad;
uniform mat4 uViewProj;
uniform vec3 uCenter;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uSize;
varying vec2 vUv;
void main() {
  vUv = aQuad;
  vec3 p = uCenter + uRight * aQuad.x * uSize.x + uUp * aQuad.y * uSize.y;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

const GLOW_FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float halo = smoothstep(1.0, 0.15, r);
  float core = smoothstep(0.45, 0.0, r);
  float a = (halo * 0.5 + core * 0.9) * uAlpha;
  gl_FragColor = vec4(uColor * (0.85 + core * 0.8), a);
}`;

const POINT_VERTEX = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aSize;
uniform mat4 uViewProj;
uniform float uPixels;
varying vec3 vColor;
void main() {
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  gl_PointSize = aSize * uPixels / max(1.0, clip.w);
  vColor = aColor;
}`;

const POINT_FRAGMENT = `
precision highp float;
varying vec3 vColor;
void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  if (dot(d, d) > 0.25) discard;
  gl_FragColor = vec4(vColor, 1.0);
}`;

const SUN = [-0.42, 0.62, -0.66];
const FOV = (70 * Math.PI) / 180;

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL is not available in this browser');
  // No ordered dithering in the colour gradients: it is noise, and the screenshots must stay small.
  gl.disable(gl.DITHER);

  const sky = createProgram(gl, SKY_VERTEX, SKY_FRAGMENT, ['aPos'], ['uForward', 'uRight', 'uUp', 'uSun', 'uTanHalf', 'uAspect', 'uTime']);
  const terrain = createProgram(gl, TERRAIN_VERTEX, TERRAIN_FRAGMENT, ['aPos', 'aColor', 'aGlow'], ['uViewProj', 'uCam', 'uSea', 'uTime']);
  const water = createProgram(gl, WATER_VERTEX, WATER_FRAGMENT, ['aPos'], ['uViewProj', 'uSea', 'uTime', 'uCam']);
  const glow = createProgram(gl, GLOW_VERTEX, GLOW_FRAGMENT, ['aQuad'], ['uViewProj', 'uCenter', 'uSize', 'uColor', 'uAlpha', 'uRight', 'uUp']);
  const points = createProgram(gl, POINT_VERTEX, POINT_FRAGMENT, ['aPos', 'aColor', 'aSize'], ['uViewProj', 'uPixels']);

  const quad = createBuffer(gl);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const waterBuffer = createBuffer(gl);
  {
    const verts = [];
    const step = 2.5;
    for (let z = -12; z < 108; z += step) {
      for (let x = -12; x < 108; x += step) {
        verts.push(x, 0, z, x + step, 0, z, x + step, 0, z + step);
        verts.push(x, 0, z, x + step, 0, z + step, x, 0, z + step);
      }
    }
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  }

  const chunkBuffers = new Map();
  let world = null;
  const scratch = [];
  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProj = new Float32Array(16);
  const pointBuffer = createBuffer(gl);
  const pointData = new Float32Array(4096 * 7);

  function resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    return dpr;
  }

  function buildChunk(cx, cz) {
    const mesh = buildChunkMesh(world, cx, cz, scratch);
    let entry = chunkBuffers.get(cx + ',' + cz);
    if (!entry) {
      entry = { buffer: createBuffer(gl), count: 0 };
      chunkBuffers.set(cx + ',' + cz, entry);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.DYNAMIC_DRAW);
    entry.count = mesh.count;
  }

  function setWorld(next) {
    world = next;
    for (const entry of chunkBuffers.values()) gl.deleteBuffer(entry.buffer);
    chunkBuffers.clear();
    const nx = Math.ceil(world.width / CHUNK_SIZE);
    const nz = Math.ceil(world.depth / CHUNK_SIZE);
    for (let cz = 0; cz < nz; cz += 1) for (let cx = 0; cx < nx; cx += 1) buildChunk(cx, cz);
  }

  /** Rebuild the chunk a changed block sits in, and its neighbours when it sits on a shared edge. */
  function rebuildAt(x, z) {
    if (!world) return;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const xs = [cx];
    const zs = [cz];
    if (x % CHUNK_SIZE === 0) xs.push(cx - 1);
    if (x % CHUNK_SIZE === CHUNK_SIZE - 1) xs.push(cx + 1);
    if (z % CHUNK_SIZE === 0) zs.push(cz - 1);
    if (z % CHUNK_SIZE === CHUNK_SIZE - 1) zs.push(cz + 1);
    for (const ax of xs) for (const az of zs) if (ax >= 0 && az >= 0 && ax < Math.ceil(world.width / CHUNK_SIZE) && az < Math.ceil(world.depth / CHUNK_SIZE)) buildChunk(ax, az);
  }

  function bindTerrain() {
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.enableVertexAttribArray(terrain.a.aPos);
    gl.enableVertexAttribArray(terrain.a.aColor);
    gl.enableVertexAttribArray(terrain.a.aGlow);
  }

  /** Paint one frame of `game`: sky, land, sea, pearls, the lit lighthouse and any debris. */
  function draw(game) {
    const { body, run, tide } = game;
    const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
    const eye = game.player.eye();
    const eyePoint = [eye.x, eye.y, eye.z];
    const basis = cameraBasis(body.yaw, body.pitch);
    perspective(proj, FOV, aspect, 0.08, 240);
    lookAt(view, eyePoint, [eyePoint[0] + basis.forward[0], eyePoint[1] + basis.forward[1], eyePoint[2] + basis.forward[2]], [0, 1, 0]);
    multiply(viewProj, proj, view);

    gl.clearColor(0.58, 0.76, 0.84, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky: a full-screen quad before anything else, with no depth.
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(sky.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(sky.a.aPos);
    gl.vertexAttribPointer(sky.a.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(sky.u.uForward, basis.forward);
    gl.uniform3fv(sky.u.uRight, basis.right);
    gl.uniform3fv(sky.u.uUp, basis.up);
    gl.uniform3fv(sky.u.uSun, SUN);
    gl.uniform1f(sky.u.uTanHalf, Math.tan(FOV / 2));
    gl.uniform1f(sky.u.uAspect, aspect);
    gl.uniform1f(sky.u.uTime, game.clock);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(sky.a.aPos);

    // Land.
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(terrain.program);
    bindTerrain();
    gl.uniformMatrix4fv(terrain.u.uViewProj, false, viewProj);
    gl.uniform3f(terrain.u.uCam, eyePoint[0], eyePoint[1], eyePoint[2]);
    gl.uniform1f(terrain.u.uSea, tide.level);
    gl.uniform1f(terrain.u.uTime, game.clock);
    for (const entry of chunkBuffers.values()) {
      if (!entry.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
      gl.vertexAttribPointer(terrain.a.aPos, 3, gl.FLOAT, false, 28, 0);
      gl.vertexAttribPointer(terrain.a.aColor, 3, gl.FLOAT, false, 28, 12);
      gl.vertexAttribPointer(terrain.a.aGlow, 1, gl.FLOAT, false, 28, 24);
      gl.drawArrays(gl.TRIANGLES, 0, entry.count);
    }
    gl.disableVertexAttribArray(terrain.a.aPos);
    gl.disableVertexAttribArray(terrain.a.aColor);
    gl.disableVertexAttribArray(terrain.a.aGlow);

    // Sea: translucent, no depth writes so the bottom shows through.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(water.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, waterBuffer);
    gl.enableVertexAttribArray(water.a.aPos);
    gl.vertexAttribPointer(water.a.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(water.u.uViewProj, false, viewProj);
    gl.uniform1f(water.u.uSea, tide.level);
    gl.uniform1f(water.u.uTime, game.clock);
    gl.uniform3f(water.u.uCam, eyePoint[0], eyePoint[1], eyePoint[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 6 * 48 * 48);
    gl.disableVertexAttribArray(water.a.aPos);
    gl.depthMask(true);

    // Glowing things: the pearls still out there, the lamp at the lighthouse, its beam once lit.
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.useProgram(glow.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(glow.a.aQuad);
    gl.vertexAttribPointer(glow.a.aQuad, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(glow.u.uViewProj, false, viewProj);
    gl.uniform3fv(glow.u.uRight, basis.right);
    gl.uniform3fv(glow.u.uUp, basis.up);
    const bob = Math.sin(game.clock * 1.6) * 0.09;
    for (const pearl of game.world.features.pearls) {
      if (pearl.taken) continue;
      if (Math.hypot(pearl.x - eyePoint[0], pearl.z - eyePoint[2]) > 90) continue;
      gl.uniform3f(glow.u.uCenter, pearl.x, pearl.y + bob, pearl.z);
      gl.uniform2f(glow.u.uSize, 0.55, 0.55);
      gl.uniform3f(glow.u.uColor, 1.0, 0.93, 0.78);
      gl.uniform1f(glow.u.uAlpha, 0.95);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    const lamp = game.world.features.lighthouse;
    gl.uniform3f(glow.u.uCenter, lamp.x, lamp.y + 0.5, lamp.z);
    gl.uniform2f(glow.u.uSize, run.won ? 2.4 : 0.9, run.won ? 2.4 : 0.9);
    gl.uniform3f(glow.u.uColor, 1.0, 0.78, 0.42);
    gl.uniform1f(glow.u.uAlpha, run.won ? 1.0 : 0.35);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (run.won) {
      gl.uniform3f(glow.u.uCenter, lamp.x, lamp.y + 6, lamp.z);
      gl.uniform2f(glow.u.uSize, 2.2, 8.0);
      gl.uniform3f(glow.u.uColor, 1.0, 0.82, 0.46);
      gl.uniform1f(glow.u.uAlpha, 0.22);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disableVertexAttribArray(glow.a.aQuad);
    gl.depthMask(true);

    // Debris from mining.
    const debris = game.particles;
    if (debris.length > 0) {
      gl.disable(gl.BLEND);
      gl.useProgram(points.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
      let n = 0;
      for (const p of debris) {
        if (n >= 4096) break;
        const o = n * 7;
        pointData[o] = p.x;
        pointData[o + 1] = p.y;
        pointData[o + 2] = p.z;
        pointData[o + 3] = p.color[0];
        pointData[o + 4] = p.color[1];
        pointData[o + 5] = p.color[2];
        pointData[o + 6] = 0.055;
        n += 1;
      }
      gl.bufferData(gl.ARRAY_BUFFER, pointData.subarray(0, n * 7), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(points.a.aPos);
      gl.enableVertexAttribArray(points.a.aColor);
      gl.enableVertexAttribArray(points.a.aSize);
      gl.vertexAttribPointer(points.a.aPos, 3, gl.FLOAT, false, 28, 0);
      gl.vertexAttribPointer(points.a.aColor, 3, gl.FLOAT, false, 28, 12);
      gl.vertexAttribPointer(points.a.aSize, 1, gl.FLOAT, false, 28, 24);
      gl.uniformMatrix4fv(points.u.uViewProj, false, viewProj);
      gl.uniform1f(points.u.uPixels, gl.drawingBufferHeight * 0.75);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.disableVertexAttribArray(points.a.aPos);
      gl.disableVertexAttribArray(points.a.aColor);
      gl.disableVertexAttribArray(points.a.aSize);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  return {
    gl,
    resize,
    setWorld,
    rebuildAt,
    draw,
    debug: () => ({
      chunks: chunkBuffers.size,
      vertices: [...chunkBuffers.values()].reduce((n, e) => n + e.count, 0),
      attribs: { terrain: terrain.a, water: water.a, sky: sky.a },
      uniforms: { terrain: terrain.u, water: water.u, sky: sky.u },
    }),
    get aspect() { return gl.drawingBufferWidth / gl.drawingBufferHeight; },
  };
}
