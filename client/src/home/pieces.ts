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
