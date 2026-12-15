import {useEffect, useRef} from 'react';
import * as THREE from 'three';

// Exact Ringkas Ribbon-R silhouette from public/favicon.svg (viewBox 0 0 364 345)
const LOGO_POINTS: readonly [number, number][] = [
  [150, 14],
  [278, 14],
  [192, 202],
  [237, 289],
  [272, 289],
  [229, 202],
  [315, 14],
  [360, 14],
  [275, 202],
  [339, 331],
  [210, 331],
  [146, 202],
  [212, 56],
  [177, 56],
  [49, 331],
  [3, 331],
];

type LogoZone = 'left' | 'right' | 'top' | 'bottom';

interface DriftingLogo {
  mesh: THREE.Mesh;
  zone: LogoZone;
  baseZ: number;
  vx: number;
  vy: number;
  vz: number;
  vrx: number;
  vry: number;
  vrz: number;
  phaseX: number;
  phaseY: number;
  phaseZ: number;
  freqX: number;
  freqY: number;
  ampX: number;
  ampY: number;
  ampZ: number;
}

function createLogoGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  LOGO_POINTS.forEach(([px, py], index) => {
    const x = (px - 181.5) / 330;
    const y = (172.5 - py) / 330;
    if (index === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  });
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.028,
    bevelSegments: 4,
    curveSegments: 6,
  });
  geometry.center();
  geometry.computeVertexNormals();
  return geometry;
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function randSign(): number {
  return Math.random() < 0.5 ? -1 : 1;
}

/* Batas gerak per logo: hanya di pinggiran layar, tidak pernah masuk zona
   tengah tempat teks hero, judul, dan form berada. */
function zoneBounds(zone: LogoZone, halfW: number, halfH: number, halfSize: number) {
  // Di layar potret sempit, konten hero hampir selebar layar, jadi pinggiran
  // yang aman dimulai jauh lebih ke tepi daripada di layar lebar.
  const aspect = halfW / Math.max(halfH, 0.001);
  const inner = (aspect < 0.8 ? 0.85 : aspect < 1.4 ? 0.68 : 0.55) * halfW;
  switch (zone) {
    case 'left':
      return {xMin: -halfW + halfSize, xMax: -inner, yMin: -halfH * 0.85, yMax: halfH * 0.85};
    case 'right':
      return {xMin: inner, xMax: halfW - halfSize, yMin: -halfH * 0.85, yMax: halfH * 0.85};
    case 'top':
      return {xMin: -halfW * 0.75, xMax: halfW * 0.75, yMin: halfH * 0.62, yMax: halfH - halfSize * 0.5};
    case 'bottom':
      return {xMin: -halfW * 0.75, xMax: halfW * 0.75, yMin: -halfH + halfSize * 0.5, yMax: -halfH * 0.62};
  }
}

export default function LogoBackground3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let cancelled = false;
    let rafId: number | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setClearColor(0xffffff, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const rect = container.getBoundingClientRect();
    const initW = Math.max(1, rect.width || window.innerWidth);
    const initH = Math.max(1, rect.height || window.innerHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 60);
    camera.position.set(0, 0, 13.5);
    renderer.setSize(initW, initH, false);

    // Bright, clean white architectural studio lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe4e4e7, 1.15);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
    keyLight.position.set(6, 9, 10);
    const fillLight = new THREE.DirectionalLight(0xeef2ff, 0.85);
    fillLight.position.set(-7, -4, 6);
    const rimLight = new THREE.DirectionalLight(0xf4f4f5, 0.65);
    rimLight.position.set(0, 5, -8);
    scene.add(ambientLight, hemiLight, keyLight, fillLight, rimLight);

    const geometry = createLogoGeometry();

    // Material sangat terang dan semi-transparan: ornamen hanya bayangan tipis
    // di pinggiran, tidak pernah menjadi elemen kontras di belakang teks.
    const porcelainMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8f8fa,
      roughness: 0.35,
      metalness: 0.02,
      clearcoat: 0.3,
      clearcoatRoughness: 0.3,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });

    const silverMat = new THREE.MeshPhysicalMaterial({
      color: 0xe7e7ea,
      roughness: 0.3,
      metalness: 0.18,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    const logos: DriftingLogo[] = [];
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const isMobile = initW < 640;
    const logoCount = isMobile ? 5 : 7;
    const scaleFactor = isMobile ? 0.6 : 1;
    // Hanya pinggir kiri/kanan: zona atas/bawah dihapus agar tidak ada serpihan
    // ornamen yang lewat dekat eyebrow/judul hero di tengah layar.
    const zones: readonly LogoZone[] = ['left', 'right', 'left', 'right'];

    for (let i = 0; i < logoCount; i += 1) {
      const zone = zones[i % zones.length];
      const isSilver = i % 3 === 0;
      const mat = isSilver ? silverMat : porcelainMat;

      const mesh = new THREE.Mesh(geometry, mat);
      const z = randRange(-5.5, -1);
      const dist = camera.position.z - z;
      const halfH = Math.tan(fovRad / 2) * dist;
      const halfW = halfH * (initW / initH);

      const s = randRange(0.34, 0.62) * scaleFactor;
      const bounds = zoneBounds(zone, halfW, halfH, s * 0.55);
      const x = randRange(bounds.xMin, bounds.xMax);
      const y = randRange(bounds.yMin, bounds.yMax);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(s);
      mesh.rotation.set(
        randRange(0, Math.PI * 2),
        randRange(0, Math.PI * 2),
        randRange(0, Math.PI * 2),
      );

      scene.add(mesh);

      logos.push({
        mesh,
        zone,
        baseZ: z,
        vx: randSign() * randRange(0.08, 0.22),
        vy: randSign() * randRange(0.07, 0.2),
        vz: randSign() * randRange(0.05, 0.16),
        vrx: randSign() * randRange(0.08, 0.24),
        vry: randSign() * randRange(0.1, 0.28),
        vrz: randSign() * randRange(0.06, 0.2),
        phaseX: randRange(0, Math.PI * 2),
        phaseY: randRange(0, Math.PI * 2),
        phaseZ: randRange(0, Math.PI * 2),
        freqX: randRange(0.28, 0.58),
        freqY: randRange(0.24, 0.52),
        ampX: randRange(0.08, 0.22),
        ampY: randRange(0.08, 0.22),
        ampZ: randRange(0.25, 0.65),
      });
    }

    const pointer = {x: 0, y: 0, smoothX: 0, smoothY: 0};
    const onPointerMove = (e: PointerEvent) => {
      pointer.x = Math.max(-1, Math.min(1, (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1));
      pointer.y = Math.max(
        -1,
        Math.min(1, (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1),
      );
    };
    window.addEventListener('pointermove', onPointerMove, {passive: true});

    let currentAspect = initW / initH;
    const handleResize = (w: number, h: number) => {
      if (cancelled || w <= 0 || h <= 0) return;
      currentAspect = w / h;
      camera.aspect = currentAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          handleResize(entry.contentRect.width, entry.contentRect.height);
        }
      });
      resizeObserver.observe(container);
    }

    if (reducedMotion) {
      renderer.render(scene, camera);
    } else {
      const startTime = performance.now();
      let lastTime = startTime;

      const animate = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        const elapsed = (now - startTime) / 1000;

        // Subtle pointer parallax
        const damp = 1 - Math.exp(-4.5 * dt);
        pointer.smoothX += (pointer.x - pointer.smoothX) * damp;
        pointer.smoothY += (pointer.y - pointer.smoothY) * damp;
        camera.position.x = pointer.smoothX * 0.45;
        camera.position.y = -pointer.smoothY * 0.35;
        camera.lookAt(0, 0, 0);

        for (const item of logos) {
          const {mesh} = item;

          // Organic random drift + multi-frequency wander
          const wanderX = Math.sin(elapsed * item.freqX + item.phaseX) * item.ampX;
          const wanderY = Math.cos(elapsed * item.freqY + item.phaseY) * item.ampY;

          mesh.position.x += (item.vx + wanderX) * dt;
          mesh.position.y += (item.vy + wanderY) * dt;
          mesh.position.z =
            item.baseZ + Math.sin(elapsed * 0.45 + item.phaseZ) * item.ampZ;

          mesh.rotation.x += item.vrx * dt;
          mesh.rotation.y += item.vry * dt;
          mesh.rotation.z += item.vrz * dt;

          // Wrap di dalam zona pinggiran logo ini saja, supaya drift tidak
          // pernah membawa ornamen masuk ke zona tengah teks/form.
          const dist = camera.position.z - mesh.position.z;
          const halfHAtZ = Math.tan(fovRad / 2) * dist;
          const halfWAtZ = halfHAtZ * currentAspect;
          const zone = zoneBounds(item.zone, halfWAtZ, halfHAtZ, mesh.scale.x * 0.55);

          if (mesh.position.x > zone.xMax) mesh.position.x = zone.xMin;
          else if (mesh.position.x < zone.xMin) mesh.position.x = zone.xMax;

          if (mesh.position.y > zone.yMax) mesh.position.y = zone.yMin;
          else if (mesh.position.y < zone.yMin) mesh.position.y = zone.yMax;
        }

        renderer.render(scene, camera);
        rafId = window.requestAnimationFrame(animate);
      };

      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('pointermove', onPointerMove);
      resizeObserver?.disconnect();
      geometry.dispose();
      porcelainMat.dispose();
      silverMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-white"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
