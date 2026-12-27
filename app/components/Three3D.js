'use client';
import { useEffect, useRef } from 'react';

// Shared three.js stage for the 3D trees. In the 3:4 art box the camera frames world y -0.075..1.175,
// so world y maps to box top% = (1.175 - y) / 1.25 * 100. Tree.js places ornaments with this mapping.
// The canvas overflows the box by SPILL below and on each side (see .three3d in globals.css) so wide crowns and the pot shadow fit.
const SPILL = 0.1;
// build(THREE, pivot, fixed, env) adds the model to pivot (turns with rot) or fixed (does not), and may return tick(t).
// onReady fires once the first frame is on screen (TreeArt keeps ornaments hidden until then).
export default function Three3D({ rot, build, onReady }) {
  const box = useRef(null);
  const rotRef = useRef(rot);
  rotRef.current = rot;
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  useEffect(() => {
    let renderer;
    let pivot;
    let fixed;
    let env;
    let sun;
    let ro;
    let io;
    let disposed = false;
    // renderer.dispose() frees none of these; without this every 2D/3D switch leaks GPU memory.
    const free = () =>
      [pivot, fixed].forEach((g) => g?.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material ?? []].flat()) {
          for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
          m.dispose();
        }
      }));
    (async () => {
      const [THREE, { RoomEnvironment }] = await Promise.all([
        import('three'),
        import('three/addons/environments/RoomEnvironment.js'),
        import('three/addons/utils/BufferGeometryUtils.js'), // used by build (Blossom3D); fetched here so it doesn't queue behind the other two
      ]);
      if (disposed) return;
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      // Reflection map for glossy parts (the pots); materials opt in via envMap.
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      env = pmrem.fromScene(room, 0.04).texture;
      room.dispose();
      pmrem.dispose();

      pivot = new THREE.Group();
      fixed = new THREE.Group();
      const tick = await build(THREE, pivot, fixed, env);
      if (disposed) return free(); // unmounted while building; cleanup already disposed the renderer and env
      const el = box.current;
      el.appendChild(renderer.domElement);

      // Rolls bright spots off instead of clipping them, so sunlit petals keep their shading.
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.shadowMap.enabled = true;
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfffaf2, 0xa8876a, 2.7));
      sun = new THREE.DirectionalLight(0xfff8e8, 3.2);
      sun.position.set(2.4, 4, 3);
      sun.target.position.set(0, 0.55, 0);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.radius = 2;
      sun.shadow.intensity = 0.8; // petals let some light through
      sun.shadow.bias = -0.006; // about half a flower, so a flower does not shade itself
      Object.assign(sun.shadow.camera, { left: -0.75, right: 0.75, top: 0.75, bottom: -0.75, near: 4, far: 6.2 });
      sun.shadow.camera.layers.enable(1); // shadow-only stand-ins (Blossom3D)
      sun.shadow.autoUpdate = false; // only the tree casts shadows, so they change only when it turns (frame)
      sun.shadow.needsUpdate = true;
      scene.add(sun, sun.target);
      scene.add(pivot, fixed);

      // Narrow fov from far away: little perspective, so the near side of the tree's hem stays in frame
      // and the flat ornament overlay lines up with the surface.
      const FOV = 12;
      // Same scale as an unspilled 1.25-tall view at FOV, just a taller frame whose center sits lower.
      const dist = 0.625 / Math.tan((FOV / 2) * (Math.PI / 180));
      const height = 1.25 * (1 + SPILL);
      const cy = 1.175 - height / 2;
      const camera = new THREE.PerspectiveCamera((2 * Math.atan(height / 2 / dist) * 180) / Math.PI, 3 / 4, 0.1, 100);
      camera.position.set(0, cy, dist);
      camera.lookAt(0, cy, 0);

      const resize = () => {
        renderer.setSize(el.clientWidth, el.clientHeight);
        camera.aspect = el.clientWidth / el.clientHeight;
        camera.updateProjectionMatrix();
      };
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(el);

      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const start = performance.now();
      const frame = (t) => {
        // Follow the page's rotation when given (tree page), otherwise spin slowly on its own (previews).
        const turn = rotRef.current ?? (still ? 0 : (t - start) * 0.0004);
        if (turn !== pivot.rotation.y) sun.shadow.needsUpdate = true;
        pivot.rotation.y = turn;
        if (!still) tick?.(t);
        renderer.render(scene, camera);
      };
      renderer.setAnimationLoop(frame);
      // Draw only while on screen (hidden tabs already pause requestAnimationFrame).
      io = new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? frame : null));
      io.observe(el);
      requestAnimationFrame(() => !disposed && readyRef.current?.());
    })().catch(() => !disposed && readyRef.current?.()); // no WebGL etc.: still show the ornaments
    return () => {
      disposed = true;
      renderer?.setAnimationLoop(null);
      ro?.disconnect();
      io?.disconnect();
      free();
      env?.dispose();
      sun?.dispose(); // its shadow map
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, [build]);

  return <div ref={box} className="three3d" aria-hidden />;
}
