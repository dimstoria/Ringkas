import * as THREE from 'three';
import type {CatMood} from '../lib/cat-mood.js';
import {createCat} from './cat.js';
import {CAT_ASPECT} from './frame.js';
import {LIGHT} from './materials.js';
import type {CatShapes} from './shape.js';

function loadShapes(): Promise<CatShapes> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./shape.worker.ts', import.meta.url), {type: 'module'});
    worker.onmessage = (event: MessageEvent<CatShapes>) => {
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message));
    };
  });
}

export interface CatRenderer {
  resize: (width: number) => void;
  /** Kurangi ketajaman di perangkat yang lambat. */
  lowerDetail: () => void;
  lookAt: (x: number, y: number) => void;
  setMood: (mood: CatMood) => void;
  render: (time: number, dt: number) => void;
  dispose: () => void;
}

export async function createCatRenderer(
  canvas: HTMLCanvasElement,
  firstWidth: number,
): Promise<CatRenderer> {
  const shapes = await loadShapes();
  const renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true});
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.copy(LIGHT.key);
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x777777, 1.4));

  const camera = new THREE.PerspectiveCamera(24, CAT_ASPECT, 0.1, 40);
  camera.position.set(0.62, 2.58, 9.2);
  camera.lookAt(0.62, 1.1, 0.3);
  camera.updateMatrixWorld();

  // Kucing kecil cukup dengan bulu yang lebih jarang; bulu rapat malah tampak berkedip.
  const cat = createCat(
    shapes,
    firstWidth > 420 ? {layers: 26, density: 0.85} : {layers: 18, density: 0.6},
  );
  scene.add(cat.object);

  // Bulu halus butuh piksel lebih rapat daripada layar biasa.
  let ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio));
  let width = 0;
  function apply() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, Math.round(width / CAT_ASPECT), false);
  }

  return {
    resize(next) {
      if (next === width) return;
      width = next;
      apply();
    },
    lowerDetail() {
      ratio = 1;
      apply();
    },
    lookAt: cat.lookAt,
    setMood: cat.setMood,
    render(time, dt) {
      cat.update(time, dt);
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      });
      renderer.dispose();
    },
  };
}
