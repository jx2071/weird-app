import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { PieceBuilder } from './pieces.ts';

export interface Stage {
  /** Each piece's outer group, which the scroll timeline moves. Its child turns slowly on its own. */
  pieces: THREE.Object3D[];
  /** How far above or below the middle a piece must go to be fully out of view. */
  offscreen: () => number;
  dispose: () => void;
}

/** A transparent 3D scene in `host`, holding one piece per game. Draws only while on screen. */
export function createStage(host: HTMLElement, builders: PieceBuilder[], still: boolean): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  const key = new THREE.DirectionalLight(0xfff1dc, 1.5);
  key.position.set(-4, 6, 6);
  // A cool jade light from behind, to lift the pieces off the dark page.
  const rim = new THREE.DirectionalLight(0x8fd1b6, 2.4);
  rim.position.set(5, 2, -6);
  scene.add(key, rim, new THREE.HemisphereLight(0xf2f7f4, 0x1a1e28, 0.35));

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.3, 9);
  camera.lookAt(0, 0, 0);

  const spinners: THREE.Object3D[] = [];
  const pieces = builders.map((build, i) => {
    const outer = new THREE.Group();
    const spinner = build();
    outer.add(spinner);
    spinners.push(spinner);
    outer.visible = i === 0;
    scene.add(outer);
    return outer;
  });

  /** How far below the middle of the stage the pieces sit, as a share of its height. Phones keep the text above them. */
  let shift = 0;
  // From the pieces' resting place to the stage's farther edge, plus a piece's own height.
  const offscreen = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * (1 + 2 * shift) + 1.6;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // On a tall, narrow stage (a phone) the pieces are smaller and sit low, under the words.
    const narrow = w / h < 0.8;
    camera.position.z = narrow ? 11 : 9;
    shift = narrow ? 0.2 : 0;
    if (shift) camera.setViewOffset(w, h, 0, -shift * h, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  let visible = true;
  const seen = new IntersectionObserver(([entry]) => { visible = entry?.isIntersecting ?? true; });
  seen.observe(host);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    if (!visible) return;
    for (const [i, s] of spinners.entries()) {
      // Only pieces in view are drawn. A slow turn keeps them alive while the page is still.
      const outer = pieces[i]!;
      outer.visible = Math.abs(outer.position.y) < offscreen();
      if (!still) s.rotation.y += dt * 0.35;
    }
    renderer.render(scene, camera);
  });

  return {
    pieces,
    offscreen,
    dispose: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      seen.disconnect();
      scene.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat() as THREE.Material[]) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
          m.dispose();
        }
      });
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
