import type { MarvelHeroArchetypeId } from './characterTokens';

export interface MarvelHeroShaderConfig {
  index: number;
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  accentRgb: [number, number, number];
  shakeStrength: number;
}

export const MARVEL_HERO_SHADER_INDEX: Record<MarvelHeroArchetypeId, MarvelHeroShaderConfig> = {
  hero_iron: {
    index: 0,
    primaryRgb: [0.22, 0.74, 0.98],
    secondaryRgb: [0.92, 0.18, 0.18],
    accentRgb: [0.98, 0.8, 0.08],
    shakeStrength: 3.5,
  },
  hero_cap: {
    index: 1,
    primaryRgb: [0.15, 0.45, 0.95],
    secondaryRgb: [0.9, 0.16, 0.22],
    accentRgb: [0.94, 0.97, 1.0],
    shakeStrength: 3.0,
  },
  hero_thor: {
    index: 2,
    primaryRgb: [0.38, 0.92, 1.0],
    secondaryRgb: [0.2, 0.48, 0.96],
    accentRgb: [0.96, 0.98, 1.0],
    shakeStrength: 5.5,
  },
  hero_hulk: {
    index: 3,
    primaryRgb: [0.16, 0.88, 0.36],
    secondaryRgb: [0.58, 0.22, 0.88],
    accentRgb: [0.74, 0.98, 0.48],
    shakeStrength: 8.5,
  },
  hero_spidey: {
    index: 4,
    primaryRgb: [0.92, 0.18, 0.22],
    secondaryRgb: [0.18, 0.44, 0.95],
    accentRgb: [0.96, 0.97, 0.99],
    shakeStrength: 2.5,
  },
  hero_panther: {
    index: 5,
    primaryRgb: [0.72, 0.42, 0.98],
    secondaryRgb: [0.26, 0.14, 0.48],
    accentRgb: [0.92, 0.82, 1.0],
    shakeStrength: 4.5,
  },
  hero_widow: {
    index: 6,
    primaryRgb: [0.22, 0.82, 0.98],
    secondaryRgb: [0.94, 0.22, 0.26],
    accentRgb: [0.85, 0.96, 1.0],
    shakeStrength: 2.8,
  },
  hero_strange: {
    index: 7,
    primaryRgb: [0.98, 0.68, 0.14],
    secondaryRgb: [0.92, 0.24, 0.12],
    accentRgb: [0.36, 0.92, 0.56],
    shakeStrength: 3.2,
  },
  hero_scarlet: {
    index: 8,
    primaryRgb: [0.96, 0.22, 0.36],
    secondaryRgb: [0.68, 0.08, 0.22],
    accentRgb: [1.0, 0.72, 0.78],
    shakeStrength: 4.8,
  },
  hero_wolverine: {
    index: 9,
    primaryRgb: [0.98, 0.82, 0.12],
    secondaryRgb: [0.16, 0.32, 0.76],
    accentRgb: [0.94, 0.96, 1.0],
    shakeStrength: 4.8,
  },
};

export interface MarvelShaderUniforms {
  u_time: number;
  u_resolution: [number, number];
  u_heroIndex: number;
  u_primary: [number, number, number];
  u_secondary: [number, number, number];
  u_accent: [number, number, number];
  u_pulse: number;
  u_surge: number;
}

export function getHeroCameraShakeOffset(
  heroId: MarvelHeroArchetypeId | null,
  elapsedMs: number,
  reducedMotion: boolean,
): { x: number; y: number; rotDeg: number } {
  if (!heroId || reducedMotion) {
    return { x: 0, y: 0, rotDeg: 0 };
  }
  const cfg = MARVEL_HERO_SHADER_INDEX[heroId];
  const t = elapsedMs * 0.001;
  // Opening slam impact + periodic hero shockwave pulses
  const openingEnv = Math.exp(-t * 2.1);
  const pulseCycle = (t % 1.45) / 1.45;
  const beatEnv = Math.exp(-pulseCycle * 5.2) * (heroId === 'hero_hulk' ? 0.95 : 0.45);
  const amp = cfg.shakeStrength * Math.max(openingEnv, beatEnv);
  if (amp < 0.08) return { x: 0, y: 0, rotDeg: 0 };
  return {
    x: Math.sin(t * 43.0) * amp,
    y: Math.cos(t * 51.0) * amp * 0.85,
    rotDeg: Math.sin(t * 37.0) * amp * 0.12,
  };
}

export function computeMarvelShaderUniforms(
  heroId: MarvelHeroArchetypeId,
  width: number,
  height: number,
  elapsedMs: number,
  surgeStrength = 0,
  reducedMotion = false,
): MarvelShaderUniforms {
  const cfg = MARVEL_HERO_SHADER_INDEX[heroId] || MARVEL_HERO_SHADER_INDEX.hero_iron;
  const uTime = reducedMotion ? 0.45 : Math.max(0, elapsedMs * 0.001);
  const pulseCycle = (uTime % 1.45) / 1.45;
  const uPulse = reducedMotion ? 0.25 : Math.exp(-pulseCycle * 3.8);
  return {
    u_time: uTime,
    u_resolution: [Math.max(1, width), Math.max(1, height)],
    u_heroIndex: cfg.index,
    u_primary: cfg.primaryRgb,
    u_secondary: cfg.secondaryRgb,
    u_accent: cfg.accentRgb,
    u_pulse: uPulse,
    u_surge: Math.max(0, Math.min(1.5, surgeStrength)),
  };
}

export const MARVEL_VERTEX_SHADER_SRC = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const MARVEL_FRAGMENT_SHADER_SRC = `
precision mediump float;
uniform float u_time;
uniform vec2 u_resolution;
uniform float u_heroIndex;
uniform vec3 u_primary;
uniform vec3 u_secondary;
uniform vec3 u_accent;
uniform float u_pulse;
uniform float u_surge;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  float r = length(uv);
  float ang = atan(uv.y, uv.x);

  // 3D perspective depth tunnel plasma streaks
  float depth = 0.22 / (r + 0.06);
  float streakAngle = floor((ang + 3.14159) * 10.0);
  float raySeed = hash21(vec2(streakAngle, 2.0));
  float tunnel = smoothstep(0.55, 0.98, sin(depth * 2.2 - u_time * 4.5 + raySeed * 6.28));
  float angularMask = pow(max(0.0, sin((ang + 3.14159) * 10.0)), 6.0);
  float streaks = tunnel * angularMask * smoothstep(0.08, 0.55, r);

  // Expanding 3D shockwave pulse rings
  float waveR = fract(u_time * 0.68);
  float shockRing = exp(-abs(r - waveR * 1.15) * (24.0 - u_surge * 8.0)) * (1.0 - waveR);
  float surgeRing = u_surge > 0.01 ? exp(-abs(r - (1.0 - u_surge) * 0.9) * 18.0) * u_surge : 0.0;

  // Hero-specific procedural shader layers
  float heroFx = 0.0;

  // Sky Blazer (0): Anamorphic HUD reticles + photon core flare
  if (u_heroIndex < 0.5) {
    float hudRing = exp(-abs(r - 0.42) * 38.0) * (0.5 + 0.5 * cos(ang * 8.0 - u_time * 2.5));
    float anamorphic = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 2.2);
    heroFx = hudRing + anamorphic * 0.9;
  }
  // Aegis Knight (1): Alloy concentric star rings
  else if (u_heroIndex < 1.5) {
    float star = abs(cos(ang * 2.5) * 0.14 + 0.36 - r);
    heroFx = exp(-star * 26.0) * 0.85 + exp(-abs(r - 0.55) * 24.0) * 0.45;
  }
  // Storm Titan (2): Branching jagged lightning bolts & prism ring
  else if (u_heroIndex < 2.5) {
    float n1 = noise(vec2(r * 6.0 - u_time * 3.0, ang * 4.0));
    float bolt = exp(-abs(sin(ang * 3.0 + n1 * 3.2)) * 18.0) * smoothstep(0.1, 0.9, r);
    float bifrost = exp(-abs(r - 0.48) * 18.0);
    heroFx = bolt * (0.65 + 0.5 * u_pulse) + bifrost * 0.55;
  }
  // Jade Colossus (3): Ground Voronoi-style seismic fissures + shockwaves
  else if (u_heroIndex < 3.5) {
    float nFissure = abs(noise(uv * 5.5 + vec2(0.0, u_time * 0.35)) - 0.5);
    float crack = exp(-nFissure * 34.0) * smoothstep(0.12, 0.85, r);
    heroFx = crack * (0.9 + u_pulse * 0.8) + shockRing * 0.6;
  }
  // Neon Acrobat (4): Dimensional kinetic ring vortex
  else if (u_heroIndex < 4.5) {
    float radialWeb = exp(-abs(sin(ang * 8.0)) * 22.0);
    float ringWeb = exp(-abs(sin(r * 22.0 - u_time * 2.0)) * 14.0);
    heroFx = (radialWeb * 0.45 + ringWeb * 0.55) * smoothstep(0.08, 0.85, r);
  }
  // Night Jaguar (5) & Cyber Fang (9): Kinetic triple slash shock arcs
  else if (u_heroIndex < 5.5 || u_heroIndex > 8.5) {
    float diag = uv.x * 0.72 + uv.y * 0.68;
    float slash = exp(-abs(sin((diag - fract(u_time * 0.55) * 1.4 + 0.7) * 14.0)) * 14.0)
                * step(abs(diag), 0.36);
    heroFx = slash * 0.85;
  }
  // Crimson Agent (6): Twin high-voltage electric arc rings
  else if (u_heroIndex < 6.5) {
    float arc1 = exp(-abs(r - 0.38 - 0.03 * sin(ang * 6.0 + u_time * 8.0)) * 32.0);
    heroFx = arc1 * 0.95;
  }
  // Astral Sage (7) & Starlight Mystic (8): Rotating rune & starlight sacred geometry
  else {
    float rotA = ang + u_time * (u_heroIndex < 7.5 ? 1.2 : -1.4);
    float square1 = max(abs(cos(rotA)), abs(sin(rotA))) * r;
    float square2 = max(abs(cos(rotA + 0.7854)), abs(sin(rotA + 0.7854))) * r;
    float rune = exp(-abs(square1 - 0.34) * 32.0) + exp(-abs(square2 - 0.34) * 32.0);
    heroFx = rune * 0.75;
  }

  vec3 col = vec3(0.0);
  col += u_primary * (streaks * 0.85 + shockRing * 0.95 + heroFx * 0.78);
  col += u_secondary * (smoothstep(0.85, 0.1, r) * 0.26 + streaks * 0.35);
  col += u_accent * (heroFx * 0.45 + surgeRing * 1.2 + u_pulse * 0.14);

  float alpha = clamp(streaks * 0.58 + shockRing * 0.72 + heroFx * 0.68 + surgeRing * 0.75 + smoothstep(0.75, 0.08, r) * 0.22, 0.0, 0.86);
  gl_FragColor = vec4(col, alpha);
}
`;

export interface MarvelWebGLRenderer {
  render: (uniforms: MarvelShaderUniforms) => void;
  dispose: () => void;
}

export function createMarvelWebGLRenderer(canvas: HTMLCanvasElement): MarvelWebGLRenderer | null {
  try {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
    });
    if (!gl) return null;

    const compileShader = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compileShader(gl.VERTEX_SHADER, MARVEL_VERTEX_SHADER_SRC);
    const fs = compileShader(gl.FRAGMENT_SHADER, MARVEL_FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }

    const program = gl.createProgram();
    if (!program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }

    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const aPos = gl.getAttribLocation(program, 'a_position');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uResolution = gl.getUniformLocation(program, 'u_resolution');
    const uHeroIndex = gl.getUniformLocation(program, 'u_heroIndex');
    const uPrimary = gl.getUniformLocation(program, 'u_primary');
    const uSecondary = gl.getUniformLocation(program, 'u_secondary');
    const uAccent = gl.getUniformLocation(program, 'u_accent');
    const uPulse = gl.getUniformLocation(program, 'u_pulse');
    const uSurge = gl.getUniformLocation(program, 'u_surge');

    return {
      render(uniforms: MarvelShaderUniforms) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        gl.uniform1f(uTime, uniforms.u_time);
        gl.uniform2f(uResolution, uniforms.u_resolution[0], uniforms.u_resolution[1]);
        gl.uniform1f(uHeroIndex, uniforms.u_heroIndex);
        gl.uniform3f(uPrimary, uniforms.u_primary[0], uniforms.u_primary[1], uniforms.u_primary[2]);
        gl.uniform3f(uSecondary, uniforms.u_secondary[0], uniforms.u_secondary[1], uniforms.u_secondary[2]);
        gl.uniform3f(uAccent, uniforms.u_accent[0], uniforms.u_accent[1], uniforms.u_accent[2]);
        gl.uniform1f(uPulse, uniforms.u_pulse);
        gl.uniform1f(uSurge, uniforms.u_surge);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
      dispose() {
        try {
          if (posBuffer) gl.deleteBuffer(posBuffer);
          gl.deleteProgram(program);
          gl.deleteShader(vs);
          gl.deleteShader(fs);
        } catch {}
      },
    };
  } catch {
    return null;
  }
}

function rgbTupleToRgba([r, g, b]: [number, number, number], alpha: number): string {
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${Math.max(0, Math.min(1, alpha))})`;
}

/**
 * High-contrast Canvas2D procedural backup renderer mirroring the 3D shader aesthetic
 * (3D perspective plasma streaks, shockwave rings, jagged impact shards) when WebGL is unavailable.
 */
export function renderMarvelHero2DFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: {
    heroId: MarvelHeroArchetypeId;
    elapsedMs: number;
    surgeStrength?: number;
    reducedMotion?: boolean;
  },
): void {
  const { heroId, elapsedMs, surgeStrength = 0, reducedMotion = false } = opts;
  const uniforms = computeMarvelShaderUniforms(
    heroId,
    width,
    height,
    elapsedMs,
    surgeStrength,
    reducedMotion,
  );

  ctx.clearRect(0, 0, width, height);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.max(width, height) * 0.72;
  const t = uniforms.u_time;

  // Radial energy core glow
  const glow = ctx.createRadialGradient(cx, cy, maxR * 0.04, cx, cy, maxR * 0.88);
  glow.addColorStop(0, rgbTupleToRgba(uniforms.u_primary, 0.36 + uniforms.u_surge * 0.25));
  glow.addColorStop(0.5, rgbTupleToRgba(uniforms.u_secondary, 0.16));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 3D perspective plasma warp streaks
  const streakCount = 24;
  for (let i = 0; i < streakCount; i++) {
    const ang = (i / streakCount) * Math.PI * 2 + t * 0.18;
    const progress = reducedMotion ? 0.55 : (t * 0.95 + (i * 0.37) % 1) % 1;
    const r0 = maxR * (0.1 + progress * 0.58);
    const r1 = r0 + maxR * (0.14 + progress * 0.22);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.strokeStyle = rgbTupleToRgba(
      i % 3 === 0 ? uniforms.u_accent : uniforms.u_primary,
      (1 - progress) * 0.68,
    );
    ctx.lineWidth = 2 + progress * 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Concentric 3D shockwave pulse rings
  for (let w = 0; w < 2; w++) {
    const waveProg = reducedMotion ? 0.45 + w * 0.3 : (t * 0.68 + w * 0.5) % 1;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * 0.78 * waveProg, 0, Math.PI * 2);
    ctx.strokeStyle = rgbTupleToRgba(
      w === 0 ? uniforms.u_primary : uniforms.u_accent,
      (1 - waveProg) * 0.62,
    );
    ctx.lineWidth = 3 + (1 - waveProg) * 4;
    ctx.stroke();
  }

  // Angular jagged energy impact shards (zero confetti rectangles)
  for (let s = 0; s < 14; s++) {
    const ang = (s / 14) * Math.PI * 2 + t * 0.55;
    const dist = maxR * (0.2 + (((s * 0.29 + t * 0.42) % 0.72)));
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist;
    const shardR = 5 + (s % 3) * 3;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(ang) * shardR * 1.4, sy + Math.sin(ang) * shardR * 1.4);
    ctx.lineTo(sx + Math.cos(ang + 2.2) * shardR * 0.7, sy + Math.sin(ang + 2.2) * shardR * 0.7);
    ctx.lineTo(sx + Math.cos(ang - 2.2) * shardR * 0.7, sy + Math.sin(ang - 2.2) * shardR * 0.7);
    ctx.closePath();
    ctx.fillStyle = rgbTupleToRgba(s % 2 === 0 ? uniforms.u_accent : uniforms.u_primary, 0.75);
    ctx.fill();
  }
}
