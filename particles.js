/* Particle layout and GLSL for the Apache-2.0 starlit-christmas-tree adaptation. */
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const FLOOR = -10.15;
export const TIP = 9.1;
export const RADIUS = 6.2;

export function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const bronze = new THREE.Color('#4a2c0a');
const amber = new THREE.Color('#7a4c14');
const softGold = new THREE.Color('#e8b85a');
const champagne = new THREE.Color('#ffd98a');
const ivory = new THREE.Color('#fff6dc');

export function treeRadius(t) {
  return RADIUS * Math.pow(1 - Math.min(t, 1), 0.93) + 0.06;
}

export function helix(t, secondary = false) {
  const angle = 0.38 + TAU * (3.36 * t + 0.10 * t * t) + (secondary ? 0.16 : 0);
  const radius = treeRadius(t) * (1.035 + 0.012 * Math.sin(t * 24)) + 0.13;
  return new THREE.Vector3(
    radius * Math.cos(angle),
    FLOOR + 0.88 + (TIP - FLOOR - 1.04) * t + (secondary ? 0.10 : 0),
    radius * Math.sin(angle)
  );
}

const boughs = Array.from({ length: 10 }, (_, level) => {
  const t = 0.057 + level * 0.093;
  const branches = 10 - Math.floor(level * 0.54);
  return {
    height: FLOOR + (TIP - FLOOR) * t,
    thickness: 0.49 - level * 0.019,
    weight: Math.pow(1 - t, 1.07),
    branches: Array.from({ length: branches }, (_, branch) => {
      const base = level * GOLDEN_ANGLE + branch * TAU / branches;
      return {
        angle: base + Math.sin(base * 1.39) * 0.13,
        length: treeRadius(t) * (0.87 + 0.16 * (0.5 + 0.5 * Math.sin(base * 2.19))),
        droop: (0.58 - 0.033 * level) * (0.82 + 0.18 * Math.cos(base * 2.7))
      };
    })
  };
});

const totalWeight = boughs.reduce((sum, tier) => sum + tier.weight, 0);
const pickTier = (random) => {
  let pick = random() * totalWeight;
  return boughs.find(tier => (pick -= tier.weight) <= 0) ?? boughs.at(-1);
};

function branchPoint(random, outer) {
  const tier = pickTier(random);
  const branch = tier.branches[Math.floor(random() * tier.branches.length)];
  const along = outer ? 0.30 + 0.72 * Math.pow(random(), 0.54) : 0.12 + 0.91 * random();
  const spread = (random() + random() - 1) * Math.sin(Math.PI * along * 0.94);
  const sway = Math.sin(along * 16 + branch.angle * 4) * 0.065;
  const offAxis = (spread + sway) * branch.length * 0.28;
  const radius = along * branch.length;
  const y = tier.height + 0.23 * Math.sin(branch.angle * 1.82) + 0.52 * Math.sin(along * Math.PI)
    - branch.droop * along * along + (random() + random() - 1) * tier.thickness;
  return {
    p: new THREE.Vector3(
      Math.cos(branch.angle) * radius - Math.sin(branch.angle) * offAxis,
      y,
      Math.sin(branch.angle) * radius + Math.cos(branch.angle) * offAxis
    ),
    surface: along
  };
}

function innerPoint(random) {
  const t = random();
  const angle = random() * TAU;
  const radius = treeRadius(t) * Math.pow(random(), 0.59) * (0.66 + t * 0.26);
  return {
    p: new THREE.Vector3(radius * Math.cos(angle), FLOOR + (TIP - FLOOR) * t, radius * Math.sin(angle)),
    surface: radius / treeRadius(t) * 0.62
  };
}

export function galaxyPoint(random, mobile, wide = 1) {
  const reach = (mobile ? 12.3 : 26.0) * wide;
  const radius = 0.4 + reach * Math.pow(random(), 0.72);
  const arm = Math.floor(random() * 3);
  const spread = (random() + random() - 1) * (0.74 - 0.40 * radius / reach);
  const angle = arm * TAU / 3 + radius / reach * 5.3 + spread;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  return new THREE.Vector3(
    x,
    z * (mobile ? 0.64 : 0.47) + x * 0.16 + (random() + random() - 1) * (2.25 + 0.043 * radius),
    z * 0.56 + (random() - 0.5) * 3
  );
}

const vertex = /* glsl */[
  'uniform float uTime, uMorph, uPixels, uMotion, uIntro, uPointerStrength;',
  'uniform vec3 uPointerPos;',
  'attribute vec3 aScatter, aTint;',
  'attribute vec4 aData;',
  'varying vec3 vTint;',
  'varying float vPeak, vOpacity, vPhase, vHeat;',
  'void main() {',
  '  float phase = aData.x;',
  '  float delay = (0.16 * phase + float(KIND) * 0.027);',
  '  float m = smoothstep(delay, 0.9 + delay * 0.25, uMorph);',
  '  vec3 pos = mix(position, aScatter, m);',
  '  float air = uTime * (0.36 + phase * 0.27) + phase * 31.0;',
  '  pos += vec3(sin(air), cos(air*0.72), sin(air*0.83)) * mix(0.025, 0.24, m) * uMotion;',
  '  float size = aData.y;',
  '  vTint = aTint;',
  '  vOpacity = aData.z;',
  '  vPeak = 0.0;',
  '  vPhase = phase;',
  '  vHeat = 0.0;',
  '#if KIND == 0',
  '  vOpacity *= (0.77 + 0.23 * sin(air * 1.3)) * (1.0 - 0.16 * m);',
  '#elif KIND == 1',
  '  float fast = 0.5 + 0.5 * sin(uTime * (0.75 + 2.6 * phase) + phase * 79.0);',
  '  float gate = 0.5 + 0.5 * sin(uTime * (0.27 + phase * 0.78) + phase * 199.0);',
  '  vPeak = pow(fast, 19.0) * pow(gate, 4.0) * uMotion;',
  '  size *= 1.0 + vPeak * 3.4;',
  '#elif KIND == 2',
  '  vOpacity *= (0.79 + 0.21 * sin(air * 0.55)) * (1.0 - 0.35 * m);',
  '#elif KIND == 3',
  '  if (aData.w < 0.5) {',
  '    float rise = fract(phase + uTime * (0.018 + aData.w * 0.05) * uMotion);',
  '    pos.y += (rise - phase) * 19.0 * (1.0 - m);',
  '    pos.xz += vec2(cos(rise * 10.0 + phase * 51.0), sin(rise * 10.0 + phase * 51.0)) * 0.44 * uMotion;',
  '    vOpacity *= mix(smoothstep(0.0, 0.16, rise) * (1.0 - smoothstep(0.78, 1.0, rise)), 1.0, m);',
  '  }',
  '#elif KIND == 4',
  '  float wave = abs(fract(aData.w - uTime * 0.23 + 0.5) - 0.5);',
  '  vPeak = exp(-wave * wave * 740.0) * (1.0 - m) * uMotion;',
  '  size *= 1.0 + vPeak * 0.63;',
  '#elif KIND == 5',
  '  vOpacity *= 1.0 - m;',
  '#endif',
  '#if KIND == 0 || KIND == 1 || KIND == 2 || KIND == 4',
  '  if (uIntro < 1.0) {',
  '    float h = clamp((position.y + 10.15) / 19.25, 0.0, 1.0);',
  '    float local = clamp((uIntro - h * 0.76 - phase * 0.025) / 0.215, 0.0, 1.0);',
  '    float settled = smoothstep(0.0, 1.0, local);',
  '    float wave = smoothstep(0.0, 0.14, local) * (1.0 - smoothstep(0.52, 0.99, local));',
  '    float angle = atan(position.z, position.x + 0.00001);',
  '    float curl = 6.28318 * (3.36 * h + 0.10 * h * h) + 0.38;',
  '    float spin = (1.0 - local) * (4.2 + 0.95 * phase) * uMotion;',
  '    float feeder = curl - spin + (phase - 0.5) * 0.94;',
  '    vec2 swivel = vec2(cos(feeder), sin(feeder));',
  '    vec2 target = vec2(cos(angle + spin * 0.34), sin(angle + spin * 0.34));',
  '    float r = length(position.xz);',
  '    float lift = smoothstep(0.0, 0.27, local);',
  '    float outer = mix(7.15, 7.15 * (1.0 - h) + 0.8, lift) * (0.73 + phase * 0.34);',
  '    pos.xz = mix(swivel * outer, target * r, settled) * (1.0 + 0.22 * wave);',
  '    float rise = max(position.y + 10.15, 0.0);',
  '    float finalClimb = (1.0 - settled) * min(rise, 3.7 + 2.9 * h);',
  '    pos.y -= mix(rise, finalClimb, lift);',
  '    vOpacity *= smoothstep(0.0, 0.17, local) * (1.0 + 0.40 * wave);',
  '    vHeat += wave * (0.30 + 0.40 * phase);',
  '    size *= 1.0 + wave * 0.82;',
  '  }',
  '#endif',
  '#if KIND == 0 || KIND == 1 || KIND == 4',
  '  if (uPointerStrength > 0.001) {',
  '    vec3 pull = uPointerPos - pos;',
  '    float distanceToTip = length(vec3(pull.xy, pull.z * 0.57));',
  '    float influence = 1.0 - smoothstep(0.24, 2.95, distanceToTip);',
  '    float touch = influence * uPointerStrength;',
  '    pos += (pull * 0.39 + vec3(-pull.y, pull.x, 0.0) * 0.24) * touch;',
  '    vHeat += touch * 0.65;',
  '    size *= 1.0 + 0.35 * touch;',
  '  }',
  '#endif',
  '#if KIND == 5',
  '  vOpacity *= smoothstep(0.0, 0.16, uIntro);',
  '#endif',
  '  vec4 viewPos = modelViewMatrix * vec4(pos, 1.0);',
  '#if KIND == 0',
  '  vOpacity *= clamp((66.0 + viewPos.z) * 0.018 + 0.49, 0.49, 1.19);',
  '#endif',
  '#if KIND == 2',
  '  size *= 0.75 + 0.055 * abs(position.z);',
  '#endif',
  '  gl_Position = projectionMatrix * viewPos;',
  '  gl_PointSize = clamp(size * uPixels / max(15.0, -viewPos.z), 1.0, 43.0);',
  '}'
].join('\n');

const fragment = /* glsl */[
  'varying vec3 vTint;',
  'varying float vPeak, vOpacity, vPhase, vHeat;',
  'void main() {',
  '  vec2 p = abs(gl_PointCoord * 2.0 - 1.0);',
  '  float r = length(p);',
  '  if (r > 1.0) discard;',
  '  float intensity = (1.0 - smoothstep(0.12, 0.99, r));',
  '  vec3 tint = vTint;',
  '#if KIND == 0',
  '  intensity *= intensity;',
  '#elif KIND == 1',
  '  float narrow = exp(-31.0 * min(p.x, p.y));',
  '  float arms = narrow * (1.0 - smoothstep(0.42, 0.91, r));',
  '  float diamond = exp(-4.5 * (p.x + p.y));',
  '  float rim = pow(max(0.0, 1.0 - r / 0.94), 2.2);',
  '  intensity = (diamond * (0.83 - 0.22 * vPeak) + arms * vPeak * 1.23) * rim;',
  '  tint *= 1.0 + vPeak * 5.6;',
  '#elif KIND == 2',
  '  float softDisc = 1.0 - smoothstep(0.25, 0.99, r);',
  '  float ring = exp(-pow((r - 0.68) * 9.0, 2.0));',
  '  intensity = 0.77 * softDisc + 0.14 * ring * (1.0 - smoothstep(0.75, 0.96, r));',
  '#elif KIND == 4',
  '  intensity *= intensity;',
  '  tint *= 1.0 + vPeak * 2.7;',
  '#endif',
  '  tint = mix(tint, vec3(2.2, 1.3, 0.62), min(0.70, vHeat * 0.52));',
  '  gl_FragColor = vec4(tint, intensity * vOpacity);',
  '  #include <tonemapping_fragment>',
  '  #include <colorspace_fragment>',
  '}'
].join('\n');

function makeLayer(count, kind, seed, mobile, sample) {
  const random = randomSource(seed);
  const formed = new Float32Array(count * 3);
  const spread = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const phase = random();
    const info = sample(random, phase);
    info.p.toArray(formed, i * 3);
    const destination = info.scatter ?? galaxyPoint(random, mobile);
    destination.toArray(spread, i * 3);
    info.color.toArray(color, i * 3);
    data.set([phase, info.size, info.opacity, info.parameter ?? 0], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(formed, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(spread, 3));
  geometry.setAttribute('aTint', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('aData', new THREE.BufferAttribute(data, 4));
  const material = new THREE.ShaderMaterial({
    defines: { KIND: kind },
    uniforms: {
      uTime: { value: 0 }, uMorph: { value: 0 }, uPixels: { value: 1 }, uMotion: { value: 1 },
      uIntro: { value: 1 }, uPointerPos: { value: new THREE.Vector3() }, uPointerStrength: { value: 0 }
    },
    vertexShader: vertex, fragmentShader: fragment,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = [2, 3, 4, 1, 3, 1][kind];
  return points;
}

export function createParticles(mobile) {
  const counts = {
    boughs: mobile ? 26200 : 52000,
    glints: mobile ? 4800 : 10800,
    bokeh: mobile ? 330 : 590,
    ambient: mobile ? 870 : 1080,
    trail: mobile ? 1240 : 1720,
    floor: mobile ? 380 : 680
  };
  const core = makeLayer(counts.boughs, 0, 68, mobile, random => {
    const { p, surface } = random() < 0.75 ? branchPoint(random, false) : innerPoint(random);
    const hue = bronze.clone().lerp(amber, Math.min(surface * 1.85, 1));
    hue.lerp(softGold, Math.pow(surface, 1.62) * (0.56 + random() * 0.36));
    hue.lerp(champagne, Math.pow(surface, 3.3) * random() * 0.35);
    if (random() > 0.86) hue.lerp(ivory, 0.28 * surface);
    return { p, color: hue, size: 0.050 + 0.105 * Math.pow(random(), 2.0), opacity: 0.18 + 0.53 * random() };
  });
  const needles = makeLayer(counts.glints, 1, 981, mobile, random => {
    const { p, surface } = random() < 0.85 ? branchPoint(random, true) : innerPoint(random);
    p.y += (random() - 0.5) * 0.43;
    return {
      p, color: softGold.clone().lerp(ivory, random() * 0.82 + 0.13 * surface),
      size: 0.054 + 0.060 * Math.pow(random(), 1.6), opacity: 0.30 + 0.54 * random()
    };
  });
  const bokeh = makeLayer(counts.bokeh, 2, 938, mobile, random => {
    const t = random();
    const angle = random() * TAU;
    const radius = treeRadius(t) * (0.91 + random() * 0.64) + random() * 2.2;
    return {
      p: new THREE.Vector3(Math.cos(angle) * radius, FLOOR + (TIP - FLOOR) * t + (random() - 0.5) * 2.1, Math.sin(angle) * radius * 1.72),
      scatter: galaxyPoint(random, mobile, 1.33),
      color: amber.clone().lerp(champagne, Math.pow(random(), 2.4)),
      size: 0.13 + Math.pow(random(), 3) * 0.91, opacity: 0.029 + 0.092 * Math.pow(random(), 1.5)
    };
  });
  const dust = makeLayer(counts.ambient, 3, 567, mobile, (random, phase) => {
    if (random() < 0.58) {
      const p = new THREE.Vector3((random() - 0.5) * 130, (random() - 0.5) * 92, -14 - random() * 34);
      return { p, scatter: p.clone().multiplyScalar(0.86), color: softGold.clone().lerp(ivory, random() * 0.29),
        size: 0.09 + Math.pow(random(), 2) * 0.12, opacity: 0.16 + random() * 0.52, parameter: 1 };
    }
    const angle = random() * TAU;
    const radius = 3.8 + random() * 7.8;
    return { p: new THREE.Vector3(radius * Math.cos(angle), FLOOR + phase * 19.0, radius * Math.sin(angle)),
      scatter: galaxyPoint(random, mobile, 1.22), color: softGold.clone().lerp(ivory, random() * 0.62),
      size: 0.055 + Math.pow(random(), 2.3) * 0.13, opacity: 0.17 + 0.54 * random(), parameter: random() * 0.47 };
  });
  const trail = makeLayer(counts.trail, 4, 2026, mobile, random => {
    const t = random();
    const p = helix(t);
    const width = 0.08 + 0.19 * (1 - t);
    p.x += (random() + random() - 1) * width * 2.1;
    p.z += (random() + random() - 1) * width * 2.1;
    p.y += (random() + random() - 1) * width * 1.25;
    return { p, color: softGold.clone().lerp(ivory, random() * 0.81), size: 0.048 + 0.088 * random(),
      opacity: 0.16 + 0.38 * random(), parameter: t };
  });
  const floor = makeLayer(counts.floor, 5, 389, mobile, random => {
    const angle = random() * TAU;
    const radius = Math.sqrt(random()) * 8.7;
    const p = new THREE.Vector3(radius * Math.cos(angle), FLOOR - 0.15 + 0.19 * random(), radius * Math.sin(angle));
    return { p, color: amber.clone().lerp(champagne, random() * 0.65), size: 0.07 + random() * 0.15,
      opacity: 0.55 * Math.pow(1 - radius / 9.2, 0.65), scatter: galaxyPoint(random, mobile, 1.06) };
  });
  return { counts, tree: [core, needles, bokeh, trail], atmosphere: [dust, floor] };
}
