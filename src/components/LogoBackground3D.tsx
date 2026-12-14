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

interface DriftingLogo {
  mesh: THREE.Mesh;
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

    const porcelainMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f4f6,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    });

    const silverMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4d4d8,
      roughness: 0.24,
      metalness: 0.32,
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
    });

    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x18181b,
      roughness: 0.28,
      metalness: 0.16,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
    });

    const logoCount = 16;
    const logos: DriftingLogo[] = [];
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const isMobile = initW < 640;
    const scaleFactor = isMobile ? 0.72 : 1;

    for (let i = 0; i < logoCount; i += 1) {
      const isObsidian = i === 14 || i === 15;
      const isSilver = !isObsidian && i % 4 === 0;
      const mat = isObsidian ? obsidianMat : isSilver ? silverMat : porcelainMat;

      const mesh = new THREE.Mesh(geometry, mat);
      const z = isObsidian ? randRange(-4.5, -1.5) : randRange(-5.5, 2.5);
      const dist = camera.position.z - z;
      const halfH = Math.tan(fovRad / 2) * dist;
      const halfW = halfH * (initW / initH);

      // Keep obsidian accents near outer columns so central white space stays calm
      const x = isObsidian
        ? (i === 14 ? -1 : 1) * randRange(halfW * 0.45, halfW * 0.95)
        : randRange(-halfW * 0.95, halfW * 0.95);
      const y = randRange(-halfH * 0.9, halfH * 0.9);

      const s = (isObsidian ? randRange(0.55, 0.85) : randRange(0.62, 1.32)) * scaleFactor;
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
        baseZ: z,
        vx: randSign() * randRange(0.16, 0.44),
        vy: randSign() * randRange(0.14, 0.4),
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

          // Smooth wrap-around at frustum edges for this logo's depth
          const dist = camera.position.z - mesh.position.z;
          const margin = 1.65 * mesh.scale.x;
          const boundH = Math.tan(fovRad / 2) * dist + margin;
          const boundW = Math.tan(fovRad / 2) * dist * currentAspect + margin;

          if (mesh.position.x > boundW) mesh.position.x = -boundW;
          else if (mesh.position.x < -boundW) mesh.position.x = boundW;

          if (mesh.position.y > boundH) mesh.position.y = -boundH;
          else if (mesh.position.y < -boundH) mesh.position.y = boundH;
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
      obsidianMat.dispose();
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
