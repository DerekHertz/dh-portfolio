// Shared WGSL (WebGPU) and GLSL 300 es (WebGL2) shaders for the 3D card stack

export const CARD_WGSL = /* wgsl */ `
struct CardUniforms {
  mvp: mat4x4<f32>,
  model: mat4x4<f32>,
  angle: vec2f,
  phase: f32,
  eclipse: f32,
  cardId: f32,
  night: f32,
  parallaxAmt: f32,
  enamelAmt: f32,
  thickness: f32,
  flash: f32,
  hoverGlow: f32,
  winCenterY: f32,
  foilColor: vec4f,
  camPos: vec4f,
}

@group(0) @binding(0) var<uniform> u: CardUniforms;
@group(0) @binding(1) var texSampler: sampler;
@group(0) @binding(2) var artTex: texture_2d<f32>;
@group(0) @binding(3) var distantTex: texture_2d<f32>;
@group(0) @binding(4) var zonesTex: texture_2d<f32>;
@group(0) @binding(5) var frameTex: texture_2d<f32>;
@group(0) @binding(6) var backTex: texture_2d<f32>;

struct VIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
  @location(2) uv: vec2f,
  @location(3) faceId: f32,
}

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) worldPos: vec3f,
  @location(1) worldNorm: vec3f,
  @location(2) uv: vec2f,
  @location(3) faceId: f32,
}

@vertex fn vsMain(v: VIn) -> VOut {
  var out: VOut;
  let scaled = vec3f(v.pos.x, v.pos.y, v.pos.z * u.thickness);
  let wp = u.model * vec4f(scaled, 1.0);
  out.worldPos = wp.xyz;
  out.worldNorm = normalize((u.model * vec4f(v.norm, 0.0)).xyz);
  out.uv = v.uv;
  out.faceId = v.faceId;
  out.clip = u.mvp * vec4f(scaled, 1.0);
  return out;
}

const TAU: f32 = 6.2831853;

fn gauss(t: f32) -> f32 { return exp(-t * t); }

fn noise2(p: vec2f) -> f32 {
  var v = fract(p.xyx * vec3f(0.1031, 0.1030, 0.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}

fn turn2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(c, s, -s, c);
}

fn spot(q: vec2f) -> f32 { return exp(-dot(q, q)); }

fn burst(v: vec2f) -> f32 {
  let a = abs(v);
  return 0.85 * exp(-a.x * 1.25 - a.y * 17.0) +
         0.67 * exp(-a.x * 18.0 - a.y * 0.88) +
         0.32 * spot(v);
}

// Micron-scale rotated opal flecks with sweeping rainbow line & star glints
fn enamel(ink: vec3f, p: vec2f, weight: f32, tint: f32) -> vec3f {
  let a = p * vec2f(1.0, 1.54);
  let ang = clamp(u.angle, vec2f(-1.1), vec2f(1.1));
  let v = 0.79 * p.x + 0.52 * p.y - 0.695 + 0.93 * ang.x - 0.42 * ang.y + 0.10 * sin(u.phase);
  let opal = 0.54 + 0.46 * cos(vec3f(0.0, 4.19, 2.09) + v * 9.7 + p.y * 2.3 + tint);
  let line = gauss(v * 4.1);
  let fine = gauss((v - 0.117) * 30.0);
  let light = 0.02 + 0.115 * line + 0.042 * fine;
  let grid = turn2(0.48) * a * 37.0;
  let tile = floor(grid);
  let seed = noise2(tile);
  let loc = fract(grid) - 0.16 - 0.68 * vec2f(noise2(tile + 19.0), noise2(tile - 8.0));
  let fleck = (1.0 - smoothstep(0.026, 0.082, length(loc))) * step(0.50, seed);
  let shine = gauss((v + 0.44 * (seed - 0.5)) * 8.0);
  let glint = select(0.0, burst(loc * 3.7), seed > 0.84) * shine;
  let prism = gauss(6.5 * (v + 0.54));
  let f = 0.13 * prism + light + 0.62 * fleck * (0.16 + shine) + glint * 0.82;
  return ink + weight * (0.1 + 0.9 * opal) * f * (1.0 - ink * 0.74) + 0.036 * weight * line;
}

fn voronoi(uv: vec2f) -> vec3f {
  let g = floor(uv);
  let f = fract(uv);
  var d1 = 4.0;
  var d2 = 4.0;
  var cell = vec2f(0.0);
  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) {
      let o = vec2f(f32(i), f32(j));
      let id = g + o;
      let rnd = vec2f(noise2(id + 3.1), noise2(id + 17.7));
      let pt = o + 0.14 + 0.72 * rnd - f;
      let d = length(pt);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        cell = rnd;
      } else {
        d2 = min(d2, d);
      }
    }
  }
  let edge = 1.0 - smoothstep(0.0, 0.075, d2 - d1);
  return vec3f(cell, edge);
}

fn collectorRim(p: vec2f, borderDist: f32) -> vec3f {
  let ang = clamp(u.angle, vec2f(-1.2), vec2f(1.2));
  let v = dot(p, vec2f(1.0, 0.51)) - 0.74 + ang.x * 0.95 - ang.y * 0.25;
  let iridescence = 0.56 + 0.44 * cos(vec3f(0.4, 2.9, 5.1) + v * 11.0 + ang.y * 4.0);
  let line = gauss((v + 0.08) * 14.0);
  let brush = (noise2(p * vec2f(420.0, 26.0)) - 0.5) * 0.09;
  let metal = vec3f(0.56, 0.61, 0.70) + iridescence * 0.34 + brush + 0.26 * line;
  let chamfer = metal * (0.86 + 0.22 * cos(v * 20.0));
  let innerDark = mix(vec3f(0.04, 0.06, 0.12), u.foilColor.rgb * 0.38, 0.26);
  let ring = mix(chamfer, innerDark, smoothstep(0.011, 0.014, borderDist));
  let lip = mix(ring, metal * 1.18, smoothstep(0.025, 0.028, borderDist) * (1.0 - smoothstep(0.033, 0.036, borderDist)));
  return lip;
}

@fragment fn fsMain(v: VOut) -> @location(0) vec4f {
  let lightTint = mix(vec3f(1.02, 1.0, 0.985), vec3f(0.92, 0.94, 1.055), u.night);

  // Extruded metallic rim strip
  if (v.faceId > 1.5) {
    let N = normalize(v.worldNorm);
    let V = normalize(u.camPos.xyz - v.worldPos);
    let L1 = normalize(vec3f(-0.4, 0.68, 1.0));
    let L2 = normalize(vec3f(0.75, 0.32, 0.65));
    let H1 = normalize(L1 + V);
    let H2 = normalize(L2 + V);
    let spec1 = pow(max(dot(N, H1), 0.0), 42.0);
    let spec2 = pow(max(dot(N, H2), 0.0), 28.0);
    let ndl1 = max(dot(N, L1), 0.0);
    let ndl2 = max(dot(N, L2), 0.0);
    let fres = pow(1.0 - max(dot(N, V), 0.0), 2.5);
    let brush = (noise2(vec2f(v.uv.x * 16.0, v.uv.y * 220.0)) - 0.5) * 0.08;
    let iri = 0.55 + 0.45 * cos(vec3f(0.2, 2.4, 4.6) + v.uv.x * 9.5 + u.angle.x * 6.0);
    var edgeCol = (vec3f(0.42, 0.47, 0.56) + brush) * (0.45 + 0.55 * ndl1 + 0.35 * ndl2);
    edgeCol += vec3f(1.0, 0.97, 0.94) * spec1 * 0.95;
    edgeCol += vec3f(0.78, 0.92, 1.0) * spec2 * 0.65;
    edgeCol += mix(iri, u.foilColor.rgb, 0.35) * fres * 0.62;
    edgeCol = edgeCol * lightTint * (1.0 - 0.55 * u.eclipse);
    return vec4f(edgeCol, 1.0);
  }

  let p = v.uv;
  let aspect = vec2f(1.0, 3.30 / 2.14);
  let s = abs((p - 0.5) * aspect) - (0.5 * aspect - vec2f(0.068));
  let borderDist = 0.068 - (length(max(s, vec2f(0.0))) + min(max(s.x, s.y), 0.0));
  let ang = clamp(u.angle, vec2f(-1.1), vec2f(1.1)) * vec2f(1.0, 0.72);
  let rim = collectorRim(p, borderDist);
  let rimCut = 0.018;
  let innerMask = smoothstep(rimCut, rimCut + 0.005, borderDist);

  // Back face: DH-2001 smoked obsidian Voronoi holographic plate (+ ornate Greed Island filigree)
  if (v.faceId > 0.5) {
    let bp = (p - 0.5) * aspect;
    let par = ang * 0.032 * u.parallaxAmt;
    let cell = voronoi((bp + par + 1.0) * 4.8);
    let normal = normalize(vec3f((cell.xy - 0.5) * 0.95, 1.0));
    let view = normalize(vec3f(ang * 0.65 - bp * 0.28, 1.0));
    let inc = clamp(dot(normal, view), 0.0, 1.0);
    let fres = pow(1.0 - inc, 2.2);
    let film = 0.5 + 0.5 * cos(vec3f(44.0, 53.0, 66.0) * inc + cell.x * 3.0 + bp.y * 4.0);
    let stripe = dot(bp - ang * 0.46, vec2f(0.86, 0.51)) + 0.05 * sin(u.phase * 1.4);
    let beam = exp(-stripe * stripe * 22.0);
    let diag = vec2f(bp.x + bp.y, bp.x - bp.y);
    let etch = pow(0.5 + 0.5 * cos(diag * 210.0), vec2f(5.0));

    var backCol = vec3f(0.032, 0.044, 0.11) + u.foilColor.rgb * (0.12 + 0.16 * cell.y);
    backCol += film * (0.06 + cell.z * 0.15 + pow(inc, 32.0) * 0.22 + fres * 0.36) * (0.45 + 0.55 * u.enamelAmt);
    backCol += vec3f(0.75, 0.9, 1.0) * (etch.x + etch.y) * 0.026;
    backCol += beam * (film * 0.34 + u.foilColor.rgb * 0.16) * (0.45 + 0.55 * u.enamelAmt);

    {
      let bk = textureSampleLevel(backTex, texSampler, p, 0.0);
      let metalLum = dot(bk.rgb, vec3f(0.299, 0.587, 0.114));
      let foilSheen = smoothstep(0.45, 0.92, metalLum) * (0.28 + 0.72 * beam);
      let ornateLit = bk.rgb * (0.94 + 0.38 * foilSheen) + film * foilSheen * 0.28 * u.enamelAmt;
      let inCenter = step(118.0 / 600.0, p.x) * step(p.x, 482.0 / 600.0)
                   * step(76.0 / 925.0, p.y) * step(p.y, 849.0 / 925.0);
      let ornateAlpha = bk.a * mix(1.0, u.foilColor.w, inCenter);
      backCol = mix(backCol, ornateLit, ornateAlpha);
    }

    backCol = enamel(backCol, p, 0.42 * u.enamelAmt, 1.1);
    let innerShadow = 0.62 + 0.38 * smoothstep(rimCut, rimCut + 0.036, borderDist);
    var outBack = mix(rim, backCol * innerShadow, innerMask);
    outBack += vec3f(0.18, 0.24, 0.3) * u.flash * beam;
    outBack = outBack * lightTint * (1.0 - 0.56 * u.eclipse);
    return vec4f(outBack, 1.0);
  }

  // Front face: Pure rigid 2-plane separated parallax (zero per-pixel UV warping)
  let winMin = vec2f(38.0 / 600.0, 120.0 / 925.0);
  let winMax = vec2f(562.0 / 600.0, 676.0 / 925.0);
  let winLocal = (p - winMin) / (winMax - winMin);
  let greedSpan = vec2f(0.93, 0.93 * (556.0 / 524.0) * (600.0 / 925.0));
  let baseUV = vec2f(0.5, u.winCenterY) + (clamp(winLocal, vec2f(-0.08), vec2f(1.08)) - 0.5) * greedSpan;
  let drift = vec2f(0.0022 * cos(2.0 * u.phase), 0.0016 * sin(3.0 * u.phase)) * u.parallaxAmt;
  let nearUV = clamp(baseUV - ang * 0.011 * u.parallaxAmt - drift, vec2f(0.002), vec2f(0.998));
  let farUV = clamp(baseUV + ang * 0.017 * u.parallaxAmt + drift, vec2f(0.002), vec2f(0.998));

  let zones = textureSampleLevel(zonesTex, texSampler, nearUV, 0.0).rgb;
  let mask = smoothstep(0.24, 0.78, zones.r);
  let farCol = textureSampleLevel(distantTex, texSampler, farUV, 0.0).rgb;
  let nearCol = textureSampleLevel(artTex, texSampler, nearUV, 0.0).rgb;
  var art = mix(farCol, nearCol, mask);

  // Subtle per-card registered animated glints
  if (u.cardId < 0.5) {
    let tube = gauss((farUV.y - 0.24 + ang.y * 0.08) * 14.0) * (0.55 + 0.45 * cos(u.phase * 5.0));
    art += vec3f(0.08, 0.09, 0.12) * tube * (1.0 - mask * 0.4);
    let b1 = spot((nearUV - vec2f(0.24, 0.67)) * 10.0);
    let b2 = spot((nearUV - vec2f(0.75, 0.77)) * 10.0);
    art += vec3f(0.95, 0.26, 0.42) * (b1 + b2) * 0.18 * (0.5 + 0.5 * sin(u.phase * 4.0 + ang.x * 3.0));
  } else if (u.cardId < 1.5) {
    let core = (nearUV - vec2f(0.49, 0.44)) * vec2f(1.0, 1.5);
    let pulse = 0.55 + 0.45 * cos(u.phase * 3.5);
    art += vec3f(0.92, 0.86, 0.55) * burst(core * 9.0) * 0.34 * pulse;
  } else {
    let sg = nearUV * vec2f(9.0, 13.0) + vec2f(0.2 * sin(u.phase * 2.0 + nearUV.y * 6.0), u.phase * 2.2);
    let tid = floor(sg);
    let rnd = noise2(tid + 21.0);
    let sp = fract(sg) - 0.2 - 0.6 * vec2f(noise2(tid - 7.0), noise2(tid + 13.0));
    let amp = smoothstep(0.66, 0.96, rnd) * (0.5 + 0.5 * cos(u.phase * 5.0 + rnd * 28.0));
    art += vec3f(1.0, 0.85, 0.42) * spot(sp * 11.0) * amp * 0.42;
  }

  var holo = enamel(art, p, 0.72 * u.enamelAmt + 0.16 * u.hoverGlow, 0.42 + zones.b * 0.85);
  let vSweep = dot(p, vec2f(1.0, 0.51)) - 0.74 + ang.x * 0.95 - ang.y * 0.22;
  let iri = 0.56 + 0.44 * cos(vec3f(0.4, 2.9, 5.1) + vSweep * 11.0);
  let flashBloom = u.flash * gauss(vSweep * 3.5) * 0.16;

  {
    // Subtle recessed bevel drop-shadow inside the sunken artwork window
    let eDist = min(min(winLocal.x, 1.0 - winLocal.x), min(winLocal.y, 1.0 - winLocal.y));
    let recessShadow = 0.72 + 0.28 * smoothstep(0.0, 0.065, eDist);
    holo *= recessShadow;

    let fr = textureSampleLevel(frameTex, texSampler, p, 0.0);
    let fLum = dot(fr.rgb, vec3f(0.299, 0.587, 0.114));
    let sheenMask = smoothstep(0.22, 0.5, fLum) * (1.0 - smoothstep(0.76, 0.96, fLum));
    let beamLine = gauss((vSweep + 0.08) * 6.5);
    let rankArea = step(0.73, p.x) * step(p.y, 0.13);
    let frameLit = fr.rgb + (iri * (0.14 * beamLine * (0.4 + 0.6 * sheenMask) + 0.22 * rankArea * beamLine)) * u.enamelAmt;
    holo = mix(holo, frameLit, fr.a);
  }

  let innerShadow = 0.66 + 0.34 * smoothstep(rimCut, rimCut + 0.032, borderDist);
  var outCol = mix(rim, holo * innerShadow + iri * flashBloom, innerMask);
  outCol = outCol * lightTint * (1.0 - 0.54 * u.eclipse);
  return vec4f(outCol, 1.0);
}
`;

export const SHADOW_WGSL = /* wgsl */ `
struct ShadowUniforms {
  mvp: mat4x4<f32>,
  opacity: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
}
@group(0) @binding(0) var<uniform> s: ShadowUniforms;

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vsMain(@location(0) pos: vec3f, @location(1) uv: vec2f) -> VOut {
  var o: VOut;
  o.clip = s.mvp * vec4f(pos, 1.0);
  o.uv = uv;
  return o;
}

@fragment fn fsMain(v: VOut) -> @location(0) vec4f {
  let q = v.uv - 0.5;
  let d = exp(-dot(q * q, vec2f(22.0, 40.0))) * 0.16 +
          exp(-dot(q * q, vec2f(38.0, 165.0))) * 0.34;
  let a = clamp(d * s.opacity, 0.0, 1.0);
  let col = vec3f(0.035, 0.055, 0.13);
  return vec4f(col * a, a);
}
`;

export const CARD_GLSL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;
layout(location = 3) in float aFaceId;

uniform mat4 uMvp;
uniform mat4 uModel;
uniform float uThickness;

out vec3 vWorldPos;
out vec3 vWorldNorm;
out vec2 vUv;
out float vFaceId;

void main() {
  vec3 scaled = vec3(aPos.x, aPos.y, aPos.z * uThickness);
  vec4 wp = uModel * vec4(scaled, 1.0);
  vWorldPos = wp.xyz;
  vWorldNorm = normalize((uModel * vec4(aNorm, 0.0)).xyz);
  vUv = aUv;
  vFaceId = aFaceId;
  gl_Position = uMvp * vec4(scaled, 1.0);
}`;

export const CARD_GLSL_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vWorldNorm;
in vec2 vUv;
in float vFaceId;

uniform sampler2D uArtTex;
uniform sampler2D uDistantTex;
uniform sampler2D uZonesTex;
uniform sampler2D uFrameTex;
uniform sampler2D uBackTex;
uniform vec2 uAngle;
uniform float uPhase;
uniform float uEclipse;
uniform float uCardId;
uniform float uNight;
uniform float uParallaxAmt;
uniform float uEnamelAmt;
uniform float uFlash;
uniform float uHoverGlow;
uniform float uWinCenterY;
uniform vec3 uFoilColor;
uniform float uOrnateAmt;
uniform vec3 uCamPos;

out vec4 fragColor;

float gauss(float t) { return exp(-t * t); }
float noise2(vec2 p) {
  vec3 v = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
mat2 turn2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float spot(vec2 q) { return exp(-dot(q, q)); }
float burst(vec2 v) {
  vec2 a = abs(v);
  return 0.85 * exp(-a.x * 1.25 - a.y * 17.0) +
         0.67 * exp(-a.x * 18.0 - a.y * 0.88) +
         0.32 * spot(v);
}

vec3 enamel(vec3 ink, vec2 p, float weight, float tint) {
  vec2 a = p * vec2(1.0, 1.54);
  vec2 ang = clamp(uAngle, vec2(-1.1), vec2(1.1));
  float v = 0.79 * p.x + 0.52 * p.y - 0.695 + 0.93 * ang.x - 0.42 * ang.y + 0.10 * sin(uPhase);
  vec3 opal = 0.54 + 0.46 * cos(vec3(0.0, 4.19, 2.09) + v * 9.7 + p.y * 2.3 + tint);
  float line = gauss(v * 4.1);
  float fine = gauss((v - 0.117) * 30.0);
  float light = 0.02 + 0.115 * line + 0.042 * fine;
  vec2 grid = turn2(0.48) * a * 37.0;
  vec2 tile = floor(grid);
  float seed = noise2(tile);
  vec2 loc = fract(grid) - 0.16 - 0.68 * vec2(noise2(tile + 19.0), noise2(tile - 8.0));
  float fleck = (1.0 - smoothstep(0.026, 0.082, length(loc))) * step(0.50, seed);
  float shine = gauss((v + 0.44 * (seed - 0.5)) * 8.0);
  float glint = (seed > 0.84 ? burst(loc * 3.7) : 0.0) * shine;
  float prism = gauss(6.5 * (v + 0.54));
  float f = 0.13 * prism + light + 0.62 * fleck * (0.16 + shine) + glint * 0.82;
  return ink + weight * (0.1 + 0.9 * opal) * f * (1.0 - ink * 0.74) + 0.036 * weight * line;
}

vec3 voronoi(vec2 uv) {
  vec2 g = floor(uv);
  vec2 f = fract(uv);
  float d1 = 4.0, d2 = 4.0;
  vec2 cell = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 id = g + o;
      vec2 rnd = vec2(noise2(id + 3.1), noise2(id + 17.7));
      vec2 pt = o + 0.14 + 0.72 * rnd - f;
      float d = length(pt);
      if (d < d1) { d2 = d1; d1 = d; cell = rnd; }
      else { d2 = min(d2, d); }
    }
  }
  return vec3(cell, 1.0 - smoothstep(0.0, 0.075, d2 - d1));
}

vec3 collectorRim(vec2 p, float borderDist) {
  vec2 ang = clamp(uAngle, vec2(-1.2), vec2(1.2));
  float v = dot(p, vec2(1.0, 0.51)) - 0.74 + ang.x * 0.95 - ang.y * 0.25;
  vec3 iridescence = 0.56 + 0.44 * cos(vec3(0.4, 2.9, 5.1) + v * 11.0 + ang.y * 4.0);
  float line = gauss((v + 0.08) * 14.0);
  float brush = (noise2(p * vec2(420.0, 26.0)) - 0.5) * 0.09;
  vec3 metal = vec3(0.56, 0.61, 0.70) + iridescence * 0.34 + brush + 0.26 * line;
  vec3 chamfer = metal * (0.86 + 0.22 * cos(v * 20.0));
  vec3 innerDark = mix(vec3(0.04, 0.06, 0.12), uFoilColor * 0.38, 0.26);
  vec3 ring = mix(chamfer, innerDark, smoothstep(0.011, 0.014, borderDist));
  return mix(ring, metal * 1.18, smoothstep(0.025, 0.028, borderDist) * (1.0 - smoothstep(0.033, 0.036, borderDist)));
}

void main() {
  vec3 lightTint = mix(vec3(1.02, 1.0, 0.985), vec3(0.92, 0.94, 1.055), uNight);
  if (vFaceId > 1.5) {
    vec3 N = normalize(vWorldNorm);
    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 L1 = normalize(vec3(-0.4, 0.68, 1.0));
    vec3 L2 = normalize(vec3(0.75, 0.32, 0.65));
    float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 42.0);
    float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 28.0);
    float ndl1 = max(dot(N, L1), 0.0);
    float ndl2 = max(dot(N, L2), 0.0);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.5);
    float brush = (noise2(vec2(vUv.x * 16.0, vUv.y * 220.0)) - 0.5) * 0.08;
    vec3 iri = 0.55 + 0.45 * cos(vec3(0.2, 2.4, 4.6) + vUv.x * 9.5 + uAngle.x * 6.0);
    vec3 edgeCol = (vec3(0.42, 0.47, 0.56) + brush) * (0.45 + 0.55 * ndl1 + 0.35 * ndl2);
    edgeCol += vec3(1.0, 0.97, 0.94) * spec1 * 0.95 + vec3(0.78, 0.92, 1.0) * spec2 * 0.65;
    edgeCol += mix(iri, uFoilColor, 0.35) * fres * 0.62;
    fragColor = vec4(edgeCol * lightTint * (1.0 - 0.55 * uEclipse), 1.0);
    return;
  }

  vec2 p = vUv;
  vec2 aspect = vec2(1.0, 3.30 / 2.14);
  vec2 s = abs((p - 0.5) * aspect) - (0.5 * aspect - vec2(0.068));
  float borderDist = 0.068 - (length(max(s, vec2(0.0))) + min(max(s.x, s.y), 0.0));
  vec2 ang = clamp(uAngle, vec2(-1.1), vec2(1.1)) * vec2(1.0, 0.72);
  vec3 rim = collectorRim(p, borderDist);
  float rimCut = 0.018;
  float innerMask = smoothstep(rimCut, rimCut + 0.005, borderDist);

  if (vFaceId > 0.5) {
    vec2 bp = (p - 0.5) * aspect;
    vec3 cell = voronoi((bp + ang * 0.032 * uParallaxAmt + 1.0) * 4.8);
    vec3 normal = normalize(vec3((cell.xy - 0.5) * 0.95, 1.0));
    vec3 view = normalize(vec3(ang * 0.65 - bp * 0.28, 1.0));
    float inc = clamp(dot(normal, view), 0.0, 1.0);
    float fres = pow(1.0 - inc, 2.2);
    vec3 film = 0.5 + 0.5 * cos(vec3(44.0, 53.0, 66.0) * inc + cell.x * 3.0 + bp.y * 4.0);
    float stripe = dot(bp - ang * 0.46, vec2(0.86, 0.51)) + 0.05 * sin(uPhase * 1.4);
    float beam = exp(-stripe * stripe * 22.0);
    vec2 diag = vec2(bp.x + bp.y, bp.x - bp.y);
    vec2 etch = pow(0.5 + 0.5 * cos(diag * 210.0), vec2(5.0));
    vec3 backCol = vec3(0.032, 0.044, 0.11) + uFoilColor * (0.12 + 0.16 * cell.y);
    backCol += film * (0.06 + cell.z * 0.15 + pow(inc, 32.0) * 0.22 + fres * 0.36) * (0.45 + 0.55 * uEnamelAmt);
    backCol += vec3(0.75, 0.9, 1.0) * (etch.x + etch.y) * 0.026;
    backCol += beam * (film * 0.34 + uFoilColor * 0.16) * (0.45 + 0.55 * uEnamelAmt);
    {
      vec4 bk = textureLod(uBackTex, p, 0.0);
      float metalLum = dot(bk.rgb, vec3(0.299, 0.587, 0.114));
      float foilSheen = smoothstep(0.45, 0.92, metalLum) * (0.28 + 0.72 * beam);
      vec3 ornateLit = bk.rgb * (0.94 + 0.38 * foilSheen) + film * foilSheen * 0.28 * uEnamelAmt;
      float inCenter = step(118.0 / 600.0, p.x) * step(p.x, 482.0 / 600.0)
                   * step(76.0 / 925.0, p.y) * step(p.y, 849.0 / 925.0);
      float ornateAlpha = bk.a * mix(1.0, uOrnateAmt, inCenter);
      backCol = mix(backCol, ornateLit, ornateAlpha);
    }
    backCol = enamel(backCol, p, 0.42 * uEnamelAmt, 1.1);
    float innerShadow = 0.62 + 0.38 * smoothstep(rimCut, rimCut + 0.036, borderDist);
    vec3 outBack = mix(rim, backCol * innerShadow, innerMask) + vec3(0.18, 0.24, 0.3) * uFlash * beam;
    fragColor = vec4(outBack * lightTint * (1.0 - 0.56 * uEclipse), 1.0);
    return;
  }

  vec2 winMin = vec2(38.0 / 600.0, 120.0 / 925.0);
  vec2 winMax = vec2(562.0 / 600.0, 676.0 / 925.0);
  vec2 winLocal = (p - winMin) / (winMax - winMin);
  vec2 greedSpan = vec2(0.93, 0.93 * (556.0 / 524.0) * (600.0 / 925.0));
  vec2 baseUV = vec2(0.5, uWinCenterY) + (clamp(winLocal, -0.08, 1.08) - 0.5) * greedSpan;
  vec2 drift = vec2(0.0022 * cos(2.0 * uPhase), 0.0016 * sin(3.0 * uPhase)) * uParallaxAmt;
  vec2 nearUV = clamp(baseUV - ang * 0.011 * uParallaxAmt - drift, 0.002, 0.998);
  vec2 farUV = clamp(baseUV + ang * 0.017 * uParallaxAmt + drift, 0.002, 0.998);
  vec3 zones = textureLod(uZonesTex, nearUV, 0.0).rgb;
  float mask = smoothstep(0.24, 0.78, zones.r);
  vec3 art = mix(textureLod(uDistantTex, farUV, 0.0).rgb, textureLod(uArtTex, nearUV, 0.0).rgb, mask);
  if (uCardId < 0.5) {
    float tube = gauss((farUV.y - 0.24 + ang.y * 0.08) * 14.0) * (0.55 + 0.45 * cos(uPhase * 5.0));
    art += vec3(0.08, 0.09, 0.12) * tube * (1.0 - mask * 0.4);
    art += vec3(0.95, 0.26, 0.42) * (spot((nearUV - vec2(0.24, 0.67)) * 10.0) + spot((nearUV - vec2(0.75, 0.77)) * 10.0)) * 0.18;
  } else if (uCardId < 1.5) {
    vec2 core = (nearUV - vec2(0.49, 0.44)) * vec2(1.0, 1.5);
    art += vec3(0.92, 0.86, 0.55) * burst(core * 9.0) * 0.34 * (0.55 + 0.45 * cos(uPhase * 3.5));
  } else {
    vec2 sg = nearUV * vec2(9.0, 13.0) + vec2(0.2 * sin(uPhase * 2.0 + nearUV.y * 6.0), uPhase * 2.2);
    vec2 tid = floor(sg);
    float rnd = noise2(tid + 21.0);
    vec2 sp = fract(sg) - 0.2 - 0.6 * vec2(noise2(tid - 7.0), noise2(tid + 13.0));
    art += vec3(1.0, 0.85, 0.42) * spot(sp * 11.0) * smoothstep(0.66, 0.96, rnd) * (0.5 + 0.5 * cos(uPhase * 5.0 + rnd * 28.0)) * 0.42;
  }
  vec3 holo = enamel(art, p, 0.72 * uEnamelAmt + 0.16 * uHoverGlow, 0.42 + zones.b * 0.85);
  float vSweep = dot(p, vec2(1.0, 0.51)) - 0.74 + ang.x * 0.95 - ang.y * 0.22;
  vec3 iri = 0.56 + 0.44 * cos(vec3(0.4, 2.9, 5.1) + vSweep * 11.0);
  {
    float eDist = min(min(winLocal.x, 1.0 - winLocal.x), min(winLocal.y, 1.0 - winLocal.y));
    holo *= 0.72 + 0.28 * smoothstep(0.0, 0.065, eDist);
    vec4 fr = textureLod(uFrameTex, p, 0.0);
    float fLum = dot(fr.rgb, vec3(0.299, 0.587, 0.114));
    float sheenMask = smoothstep(0.22, 0.5, fLum) * (1.0 - smoothstep(0.76, 0.96, fLum));
    float beamLine = gauss((vSweep + 0.08) * 6.5);
    float rankArea = step(0.73, p.x) * step(p.y, 0.13);
    vec3 frameLit = fr.rgb + (iri * (0.14 * beamLine * (0.4 + 0.6 * sheenMask) + 0.22 * rankArea * beamLine)) * uEnamelAmt;
    holo = mix(holo, frameLit, fr.a);
  }
  float innerShadow = 0.66 + 0.34 * smoothstep(rimCut, rimCut + 0.032, borderDist);
  vec3 outCol = mix(rim, holo * innerShadow + iri * (uFlash * gauss(vSweep * 3.5) * 0.16), innerMask);
  fragColor = vec4(outCol * lightTint * (1.0 - 0.54 * uEclipse), 1.0);
}`;

export const SHADOW_GLSL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
uniform mat4 uMvp;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uMvp * vec4(aPos, 1.0);
}`;

export const SHADOW_GLSL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uOpacity;
out vec4 fragColor;
void main() {
  vec2 q = vUv - 0.5;
  float d = exp(-dot(q * q, vec2(22.0, 40.0))) * 0.16 +
            exp(-dot(q * q, vec2(38.0, 165.0))) * 0.34;
  float a = clamp(d * uOpacity, 0.0, 1.0);
  fragColor = vec4(vec3(0.035, 0.055, 0.13) * a, a);
}`;
