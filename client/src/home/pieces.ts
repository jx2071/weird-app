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
