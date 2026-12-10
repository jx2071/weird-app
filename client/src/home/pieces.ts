import * as THREE from 'three';

/** One 3D piece per game on the home page. Each is about two units tall and centred on the origin. */
export type PieceBuilder = () => THREE.Group;

const ivory = () => new THREE.MeshPhysicalMaterial({ color: 0xe8dfcb, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });

const BRUSH = "'Kaiti SC', 'STKaiti', 'KaiTi', 'BiauKai', 'Songti SC', serif";

/** A piece's face: cream with a vermilion ring, and a character if given. */
function faceTexture(char: string | null, size = 1024): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const c = size / 2;
  const glaze = g.createRadialGradient(c * 0.76, c * 0.6, 0, c, c, c);
  glaze.addColorStop(0, '#fffdf7');
  glaze.addColorStop(1, '#ece3cf');
  g.fillStyle = glaze;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = '#b3261e';
  g.lineWidth = size * 0.028;
  g.beginPath();
  g.arc(c, c, size * 0.4, 0, Math.PI * 2);
  g.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const write = () => {
    if (!char) return;
    g.fillStyle = '#b3261e';
    g.font = `700 ${size * 0.5}px ${BRUSH}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(char, c, c * 1.04);
    texture.needsUpdate = true;
  };
  // Wait for the font, if the browser knows it, so the character is not drawn in a fallback face.
  void document.fonts.load(`700 64px ${BRUSH}`, char ?? '').finally(write);
  return texture;
}

/** A Chinese chess disc standing on its edge: a bevelled ivory side, 帥 on the front and a plain back. */
export const xiangqiPiece: PieceBuilder = () => {
  const group = new THREE.Group();
  const r = 1, h = 0.42, bevel = 0.07;
  // The side, turned from a profile so its edges are softly rounded.
  const profile = [
    [0, -h / 2], [r - bevel, -h / 2], [r - bevel * 0.3, -h / 2 + bevel * 0.3], [r, -h / 2 + bevel],
    [r, h / 2 - bevel], [r - bevel * 0.3, h / 2 - bevel * 0.3], [r - bevel, h / 2], [0, h / 2],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  group.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 96), ivory()));
  for (const side of [1, -1]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r - bevel * 0.9, 96),
      new THREE.MeshPhysicalMaterial({ map: faceTexture(side === 1 ? '帥' : null), roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 }));
    disc.position.y = (side * h) / 2 + side * 0.001;
    disc.rotation.x = -side * Math.PI / 2;
    group.add(disc);
  }
  // Stand it up, face to the camera.
  group.rotation.x = Math.PI / 2;
  const holder = new THREE.Group();
  holder.add(group);
  holder.scale.setScalar(1.25);
  return holder;
};

/** A chess king, turned on a lathe like a real Staunton piece, with a cross on top. */
export const chessPiece: PieceBuilder = () => {
  const group = new THREE.Group();
  const material = ivory();
  // [radius, height] from the base up.
  const profile: [number, number][] = [
    [0, 0], [0.78, 0], [0.8, 0.06], [0.78, 0.14], [0.66, 0.2], [0.62, 0.28], [0.68, 0.34], [0.6, 0.4],
    [0.46, 0.5], [0.38, 0.75], [0.32, 1.1], [0.3, 1.32], [0.44, 1.38], [0.46, 1.44], [0.34, 1.5],
    [0.38, 1.56], [0.52, 1.84], [0.54, 1.9], [0.4, 1.96], [0.22, 2.0], [0, 2.02],
  ];
  group.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 96), material));
  const bar = (w: number, hgt: number, y: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, 0.13), material);
    m.position.y = y;
    group.add(m);
  };
  bar(0.13, 0.5, 2.22);
  bar(0.38, 0.13, 2.26);
  group.position.y = -1.2;
  const holder = new THREE.Group();
  holder.add(group);
  return holder;
};

const SEAL = '#b3261e', INK = '#1d212b', CARD = '#f7f2e6';

/** A heart or a spade one unit tall, centred on (0, 0), y down. Drawn as paths so no font turns them into emoji. */
function suit(g: CanvasRenderingContext2D, kind: 'heart' | 'spade', x: number, y: number, size: number) {
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.beginPath();
  if (kind === 'heart') {
    g.moveTo(0, 0.42);
    g.bezierCurveTo(-0.06, 0.34, -0.5, 0.08, -0.5, -0.16);
    g.bezierCurveTo(-0.5, -0.44, -0.12, -0.5, 0, -0.24);
    g.bezierCurveTo(0.12, -0.5, 0.5, -0.44, 0.5, -0.16);
    g.bezierCurveTo(0.5, 0.08, 0.06, 0.34, 0, 0.42);
  } else {
    g.moveTo(0, -0.5);
    g.bezierCurveTo(-0.06, -0.4, -0.5, -0.14, -0.5, 0.1);
    g.bezierCurveTo(-0.5, 0.34, -0.18, 0.38, -0.05, 0.2);
    g.lineTo(-0.16, 0.5);
    g.lineTo(0.16, 0.5);
    g.lineTo(0.05, 0.2);
    g.bezierCurveTo(0.18, 0.38, 0.5, 0.34, 0.5, 0.1);
    g.bezierCurveTo(0.5, -0.14, 0.06, -0.4, 0, -0.5);
  }
  g.fill();
  g.restore();
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** An ace's face: the index in two corners and one large suit in the middle. */
const aceFace = (kind: 'heart' | 'spade') => canvasTexture(500, 700, g => {
  const color = kind === 'heart' ? SEAL : INK;
  g.fillStyle = CARD;
  g.fillRect(0, 0, 500, 700);
  g.fillStyle = color;
  for (const corner of [0, 1]) {
    g.save();
    if (corner) { g.translate(500, 700); g.rotate(Math.PI); }
    g.font = "600 84px Georgia, 'Times New Roman', serif";
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText('A', 62, 104);
    suit(g, kind, 62, 150, 52);
    g.restore();
  }
  suit(g, kind, 250, 350, 230);
});

/** The back: jade, with a fine lattice inside a cream border. */
const cardBack = () => canvasTexture(500, 700, g => {
  g.fillStyle = CARD;
  g.fillRect(0, 0, 500, 700);
  g.fillStyle = '#3f7a64';
  g.fillRect(34, 34, 432, 632);
  g.strokeStyle = 'rgb(247 242 230 / .35)';
  g.lineWidth = 3;
  for (let d = -700; d < 1200; d += 36) {
    g.beginPath(); g.moveTo(34 + d, 34); g.lineTo(34 + d + 632, 666); g.stroke();
    g.beginPath(); g.moveTo(34 + d, 666); g.lineTo(34 + d + 632, 34); g.stroke();
  }
  g.strokeStyle = CARD;
  g.lineWidth = 6;
  g.strokeRect(52, 52, 396, 596);
});

/** A rounded rectangle centred on the origin. */
function cardShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

/** A playing card: a thin cream body, a face in front and a back behind. */
function card(kind: 'heart' | 'spade') {
  const w = 1.25, h = 1.75, depth = 0.016;
  const shape = cardShape(w, h, 0.09);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 }),
    new THREE.MeshPhysicalMaterial({ color: CARD, roughness: 0.5 })).translateZ(-depth / 2));
  for (const [map, z] of [[aceFace(kind), 1], [cardBack(), -1]] as const) {
    const geometry = new THREE.ShapeGeometry(shape, 8);
    // Stretch the shape's own coordinates over the picture, 0 to 1 each way.
    const pos = geometry.attributes.position!, uv = geometry.attributes.uv!;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, z === 1 ? pos.getX(i) / w + 0.5 : 0.5 - pos.getX(i) / w, pos.getY(i) / h + 0.5);
    const face = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ map, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
    face.position.z = z * (depth / 2 + 0.001);
    if (z === -1) face.rotation.y = Math.PI;
    group.add(face);
  }
  return group;
}

/** A clay chip: vermilion with cream inserts round its edge and a cream ring on each face. */
function chip() {
  const edge = canvasTexture(512, 32, g => {
    g.fillStyle = SEAL;
    g.fillRect(0, 0, 512, 32);
    g.fillStyle = CARD;
    for (let i = 0; i < 8; i++) g.fillRect(i * 64 + 20, 0, 24, 32);
  });
  const top = canvasTexture(256, 256, g => {
    g.fillStyle = SEAL;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = CARD;
    g.lineWidth = 10;
    g.setLineDash([22, 18]);
    g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.lineWidth = 4;
    g.beginPath(); g.arc(128, 128, 70, 0, Math.PI * 2); g.stroke();
  });
  const sheen = { roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.4 };
  const faceMaterial = new THREE.MeshPhysicalMaterial({ map: top, ...sheen });
  return new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.11, 64),
    [new THREE.MeshPhysicalMaterial({ map: edge, ...sheen }), faceMaterial, faceMaterial]);
}

/** Texas Hold'em: a pair of aces, fanned, with a short stack of chips in front. */
export const pokerPiece: PieceBuilder = () => {
  const group = new THREE.Group();
  for (const [kind, side] of [['spade', -1], ['heart', 1]] as const) {
    const c = card(kind);
    c.position.set(side * 0.46, 0.12, side * 0.03);
    c.rotation.z = -side * 0.22;
    group.add(c);
  }
  for (let i = 0; i < 3; i++) {
    const c = chip();
    c.position.set(0.72 + (i % 2) * 0.03, -0.95 + i * 0.115, 0.55);
    c.rotation.y = i * 0.7;
    group.add(c);
  }
  const holder = new THREE.Group();
  holder.add(group);
  holder.scale.setScalar(1);
  return holder;
};

/**
 * Gems: one cut ruby, a round brilliant seen a little from above. Built facet by facet (table, crown, girdle,
 * pavilion, culet) with flat normals, in a deep red that lets light through like glass.
 */
export const rubyPiece: PieceBuilder = () => {
  const ring = (n: number, r: number, y: number, turn = 0) =>
    Array.from({ length: n }, (_, i) => new THREE.Vector3(r * Math.cos((i / n) * Math.PI * 2 + turn), y, r * Math.sin((i / n) * Math.PI * 2 + turn)));
  const table = ring(8, 0.56, 0.42), top = ring(16, 1, 0.06), low = ring(16, 1, -0.02), mid = ring(8, 0.52, -0.52);
  const crown = new THREE.Vector3(0, 0.42, 0), culet = new THREE.Vector3(0, -1.02, 0);
  const tris: THREE.Vector3[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => tris.push(a, b, c);
  for (let k = 0; k < 8; k++) {
    const t0 = table[k]!, t1 = table[(k + 1) % 8]!, m0 = mid[k]!, m1 = mid[(k + 1) % 8]!;
    const g = (j: number) => top[(2 * k + j) % 16]!, b = (j: number) => low[(2 * k + j) % 16]!;
    tri(crown, t1, t0);
    // Crown: a kite between two table corners and three girdle points.
    tri(t0, g(1), g(0)); tri(t0, t1, g(1)); tri(t1, g(2), g(1));
    // Pavilion: the mirror of it below, down to the point.
    tri(m0, b(0), b(1)); tri(m0, b(1), m1); tri(m1, b(1), b(2));
    tri(culet, m0, m1);
  }
  for (let j = 0; j < 16; j++) {
    const a = top[j]!, b = top[(j + 1) % 16]!, c = low[j]!, d = low[(j + 1) % 16]!;
    tri(a, b, c); tri(b, d, c);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(tris);
  geometry.computeVertexNormals();
  const stone = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({
    color: 0xb0102a, emissive: 0x4a0410, roughness: 0.06, metalness: 0.1, transmission: 0.2, thickness: 1.2, ior: 1.77,
    attenuationColor: new THREE.Color(0x6a0414), attenuationDistance: 0.6, clearcoat: 1, clearcoatRoughness: 0.02,
    specularIntensity: 1, specularColor: new THREE.Color(0xffc2cc), envMapIntensity: 2.2, side: THREE.DoubleSide,
  }));
  // Centred on its middle, and tilted toward the camera so the table and the crown's facets catch the light.
  stone.position.y = 0.3;
  const tilt = new THREE.Group();
  tilt.add(stone);
  tilt.rotation.x = 0.55;
  const holder = new THREE.Group();
  holder.add(tilt);
  holder.scale.setScalar(1.15);
  return holder;
};

/** The face of a mahjong tile: ivory with one character, drawn again once the brush font has loaded. */
function tileFace(char: string, color: string) {
  const w = 600, h = 800;
  let paint = () => {};
  const texture = canvasTexture(w, h, g => {
    paint = () => {
      const glaze = g.createLinearGradient(0, 0, 0, h);
      glaze.addColorStop(0, '#fbf7ec');
      glaze.addColorStop(1, '#ece3cf');
      g.fillStyle = glaze;
      g.fillRect(0, 0, w, h);
      g.fillStyle = color;
      g.font = `400 ${h * 0.56}px ${BRUSH}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(char, w / 2, h * 0.52);
    };
    paint();
  });
  void document.fonts.load(`400 64px ${BRUSH}`, char).finally(() => { paint(); texture.needsUpdate = true; });
  return texture;
}

/** Mahjong: a 中 tile standing up, ivory in front and jade behind, its edges softly rounded. */
export const mahjongPiece: PieceBuilder = () => {
  const group = new THREE.Group();
  const w = 1.2, h = 1.62, r = 0.14;
  const shape = cardShape(w, h, r);
  const bevel = { bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 5, curveSegments: 12 };
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.46, ...bevel }), ivory());
  group.add(body);
  const back = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.24, ...bevel }),
    new THREE.MeshPhysicalMaterial({ color: 0x127a55, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 }));
  back.position.z = -0.36;
  group.add(back);
  const geometry = new THREE.ShapeGeometry(shape, 12);
  const pos = geometry.attributes.position!, uv = geometry.attributes.uv!;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  const face = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ map: tileFace('中', '#c2312a'), roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  face.position.z = 0.46 + 0.06 + 0.002;
  group.add(face);
  group.position.z = -0.05;
  const holder = new THREE.Group();
  holder.add(group);
  holder.scale.setScalar(1.15);
  return holder;
};

/** 五子棋: a black and a white stone, lens-shaped like real ones, one a little in front of the other. */
export const gomokuPiece: PieceBuilder = () => {
  const group = new THREE.Group();
  const stone = (color: number, roughness: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.72, 64, 32),
      new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.9, clearcoatRoughness: 0.18 }));
    mesh.scale.set(1, 1, 0.42);
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  stone(0x141414, 0.32, -0.42, 0.3, -0.15);
  stone(0xf1eee6, 0.4, 0.42, -0.32, 0.2);
  const holder = new THREE.Group();
  holder.add(group);
  holder.scale.setScalar(1.05);
  return holder;
};

/** The materials the 飛行棋 plane's parts were sorted into when it was converted, by name. */
const PLANE_FINISH: Record<string, () => THREE.Material> = {
  red: () => new THREE.MeshPhysicalMaterial({ color: 0xd4291a, roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06 }),
  dark: () => new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.55 }),
  glass: () => new THREE.MeshPhysicalMaterial({ color: 0x1a2a3e, roughness: 0.04, metalness: 0.2, clearcoat: 1 }),
  metal: () => new THREE.MeshPhysicalMaterial({ color: 0xc8ccd2, roughness: 0.22, metalness: 0.9 }),
};

/**
 * 飛行棋: a red biplane (a Beechcraft 17 Staggerwing), banking toward the viewer. The model loads after the stage
 * is up, from a compressed glTF; its normals are rebuilt with a crease so panels stay sharp and curves stay smooth.
 */
export const flightPiece: PieceBuilder = () => {
  const holder = new THREE.Group();
  void Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    import('three/examples/jsm/utils/BufferGeometryUtils.js')])
    .then(async ([{ GLTFLoader }, { MeshoptDecoder }, { toCreasedNormals }]) => {
      const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/art/flight/plane.glb');
      const model = gltf.scene;
      model.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const name = (o.material as THREE.Material).name;
        o.geometry = toCreasedNormals(o.geometry, Math.PI / 5);
        o.material = (PLANE_FINISH[name] ?? PLANE_FINISH.red!)();
      });
      // Centred on its middle, about 2.6 units wingtip to wingtip.
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      model.position.sub(mid);
      const fit = new THREE.Group();
      fit.add(model);
      fit.scale.setScalar(2.6 / Math.max(size.x, size.y, size.z));
      // The nose (+z in the model) turned to the right and a little toward the viewer, top tipped toward the camera.
      fit.rotation.set(0.42, 1.0, -0.12);
      holder.add(fit);
    })
    .catch(() => { /* the section keeps its words and light without the plane */ });
  return holder;
};
