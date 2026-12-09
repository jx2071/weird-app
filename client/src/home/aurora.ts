import * as THREE from 'three';

/** One game's light: the colour at a curtain's lower edge, and the colour it fades into above. */
export interface AuroraPalette { low: string; high: string }

export interface Aurora {
  group: THREE.Group;
  /** Fit the curtains to a view `w` wide and `h` high, in scene units, at the depth they hang. */
  fit: (w: number, h: number, pixels: THREE.Vector2) => void;
  /** Where the page is, from 0 (the first game) to the last game's index. Sets the colours and bends the curves. */
  setProgress: (p: number) => void;
  update: (dt: number) => void;
}

/** How far behind the pieces the light hangs. */
export const AURORA_DEPTH = 4;

const vertex = /* glsl */ `
  uniform float uTime, uScroll, uAmp, uFreq, uSeed, uLen;
  varying vec2 vUv;
  varying float vWave;
  void main() {
    vUv = uv;
    vec3 p = position;
    // Along the curtain in scene units, so the waves keep their size however wide the stage is.
    float x = (uv.x - 0.5) * uLen;
    // Three waves of different lengths, drifting at different speeds: the curve never quite repeats.
    float w = sin(x * uFreq + uTime * 0.35 + uScroll * 1.6 + uSeed) * 0.55
            + sin(x * uFreq * 2.3 - uTime * 0.52 + uSeed * 2.1 + uScroll * 0.9) * 0.22
            + sin(x * uFreq * 0.45 + uTime * 0.18 + uSeed * 3.0 - uScroll * 0.7) * 0.4;
    p.y += w * uAmp;
    // The curtain folds toward and away from the viewer, so its brightness ripples along its length.
    p.z += sin(x * 0.8 + uTime * 0.3 + uSeed) * 0.5;
    vWave = w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uLow, uHigh;
  uniform float uTime, uSeed, uAlpha, uCore, uRays;
  uniform vec2 uView;
  varying vec2 vUv;
  varying float vWave;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), smoothstep(0.0, 1.0, f)); }
  void main() {
    float y = vUv.y;
    // A bright lower edge that fades upward, like light falling down a curtain.
    float body = smoothstep(0.0, 0.1, y) * pow(1.0 - y, 1.7);
    // Fine vertical rays, slowly shimmering.
    float rays = mix(1.0, (0.35 + 0.65 * noise(vUv.x * 70.0 + uSeed * 13.0 + uTime * 0.7)) * (0.5 + 0.5 * noise(vUv.x * 19.0 - uTime * 0.35 + uSeed)), uRays);
    // Both ends fade out, so no edge of the stage ever cuts a curtain off.
    float ends = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
    // And the light thins out toward the canvas edges on screen, most of all on the side next to the words.
    vec2 s = gl_FragCoord.xy / uView;
    ends *= smoothstep(0.0, 0.35, s.x) * smoothstep(1.0, 0.9, s.x) * smoothstep(0.0, 0.12, s.y) * smoothstep(1.0, 0.88, s.y);
    // A thin hot line along the curve: the streak of a ray.
    float core = uCore * exp(-pow((y - 0.06) * 30.0, 2.0));
    vec3 colour = mix(uLow, uHigh, clamp(y * 1.5 + vWave * 0.25, 0.0, 1.0));
    float a = (body * rays + core) * ends * uAlpha;
    gl_FragColor = vec4(colour * a + vec3(core * ends * uAlpha * 0.45), a);
  }
`;

/** Each curtain: its height, how tall its waves are, how tight, its brightness, the thin core, the rays, and its tilt. */
const CURTAINS = [
  { h: 2.6, amp: 0.9, freq: 0.55, alpha: 0.5, core: 0.0, rays: 1, tilt: -0.22, y: -0.3, seed: 1.3 },
  { h: 1.9, amp: 0.7, freq: 0.8, alpha: 0.38, core: 0.0, rays: 1, tilt: -0.08, y: 0.55, seed: 4.1 },
  { h: 1.4, amp: 0.6, freq: 1.05, alpha: 0.28, core: 0.0, rays: 0.8, tilt: 0.15, y: -1.1, seed: 7.7 },
  // Two thin streaks with bright cores, the "cosmic rays" crossing the curtains.
  { h: 0.22, amp: 1.0, freq: 0.62, alpha: 0.55, core: 1.1, rays: 0, tilt: -0.3, y: 0.1, seed: 2.6 },
  { h: 0.16, amp: 0.8, freq: 0.9, alpha: 0.4, core: 0.9, rays: 0, tilt: 0.05, y: -0.7, seed: 9.2 },
];

/** Curtains of light behind the pieces. Their colours follow the game in view; scrolling bends them. */
export function createAurora(palettes: AuroraPalette[], still: boolean): Aurora {
  const group = new THREE.Group();
  group.position.z = -AURORA_DEPTH;
  const low = palettes.map(p => new THREE.Color(p.low)), high = palettes.map(p => new THREE.Color(p.high));
  const shared = { uTime: { value: 0 }, uScroll: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) }, uLow: { value: low[0]!.clone() }, uHigh: { value: high[0]!.clone() } };

  const meshes = CURTAINS.map((c, i) => {
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        ...shared,
        uAmp: { value: c.amp }, uFreq: { value: c.freq }, uSeed: { value: c.seed }, uLen: { value: 1 },
        uAlpha: { value: c.alpha }, uCore: { value: c.core }, uRays: { value: c.rays },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      premultipliedAlpha: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    // Long and thin, with many points along its length so the curve stays smooth.
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, c.h, 200, 1), material);
    mesh.rotation.z = c.tilt;
    mesh.position.y = c.y;
    mesh.renderOrder = -1 - i;
    group.add(mesh);
    return mesh;
  });

  let target = 0, shown = 0;
  const setColours = (p: number) => {
    const k = Math.max(0, Math.min(palettes.length - 1, p));
    const i = Math.min(Math.floor(k), palettes.length - 2), f = palettes.length > 1 ? k - i : 0;
    const j = Math.max(0, i);
    shared.uLow.value.copy(low[j]!).lerp(low[Math.min(j + 1, low.length - 1)]!, f);
    shared.uHigh.value.copy(high[j]!).lerp(high[Math.min(j + 1, high.length - 1)]!, f);
    shared.uScroll.value = k;
  };
  setColours(0);

  return {
    group,
    fit: (w, h, pixels) => {
      shared.uView.value.copy(pixels);
      // Wider than the view, so the curtains run off both sides once tilted; their ends fade anyway.
      for (const m of meshes) {
        m.scale.x = w * 1.5;
        (m.material as THREE.ShaderMaterial).uniforms.uLen!.value = w * 1.5;
      }
      // Taller views get taller curtains; the width is already set per curtain.
      group.scale.y = Math.max(0.6, Math.min(1.4, h / 6));
    },
    setProgress: p => { target = p; if (still) { shown = p; setColours(p); } },
    update: dt => {
      if (!still) shared.uTime.value += dt;
      // The colours glide to where the page is rather than jumping with every scroll event.
      shown += (target - shown) * Math.min(1, dt * 4);
      setColours(shown);
    },
  };
}
