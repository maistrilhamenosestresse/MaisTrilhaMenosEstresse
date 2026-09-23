"use client";

import { useEffect, useRef, useState } from "react";
import { Compass, RotateCcw } from "lucide-react";

const initialRotation = { x: -0.14, y: 0.16 };

export default function InteractiveCompass({ activateOnMobile = false }: { activateOnMobile?: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rotationRef = useRef({ ...initialRotation });
  const renderRef = useRef<(() => void) | null>(null);
  const [enabled, setEnabled] = useState(activateOnMobile);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [touchDevice, setTouchDevice] = useState(false);

  useEffect(() => setTouchDevice(window.matchMedia("(pointer: coarse)").matches), []);

  useEffect(() => {
    if ((!enabled && touchDevice) || !hostRef.current) return;
    let disposed = false;
    let cleanup = () => {};

    void (async () => {
      try {
        setLoading(true);
        const THREE = await import("three");
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        if (disposed || !hostRef.current) return;

        const host = hostRef.current;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, host.clientWidth / host.clientHeight, 0.1, 100);
        camera.position.set(0, 4.5, 7.1);
        camera.lookAt(0, -0.25, 0);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        renderer.setSize(host.clientWidth, host.clientHeight);
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        host.appendChild(renderer.domElement);

        const contextLost = (event: Event) => {
          event.preventDefault();
          if (!disposed) setFailed(true);
        };
        renderer.domElement.addEventListener("webglcontextlost", contextLost);

        const explorer = new THREE.Group();
        explorer.name = "compass_explorer";
        scene.add(explorer);

        const gltf = await new GLTFLoader().loadAsync("/models/compass/scene.gltf");
        if (disposed) return;
        const model = gltf.scene;
        model.name = "compass_textured";
        model.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.castShadow = true;
          object.receiveShadow = true;
          if (object.name.toLowerCase().includes("environment")) object.visible = false;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => {
            material.side = THREE.DoubleSide;
            const textureSlots = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"] as const;
            textureSlots.forEach((slot) => {
              const texture = material[slot];
              if (texture) texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            });
          });
        });

        const sourceBox = new THREE.Box3().setFromObject(model);
        const sourceSize = sourceBox.getSize(new THREE.Vector3());
        const sourceCenter = sourceBox.getCenter(new THREE.Vector3());
        model.position.sub(sourceCenter);
        const normalizedAsset = new THREE.Group();
        normalizedAsset.name = "compass_normalized_asset";
        normalizedAsset.scale.setScalar(7.4 / Math.max(sourceSize.x, sourceSize.y, sourceSize.z));
        normalizedAsset.position.y = 0.08;
        normalizedAsset.add(model);
        explorer.add(normalizedAsset);

        const key = new THREE.DirectionalLight(0xffd2a0, 3.15);
        key.position.set(-4, 7, 5);
        key.castShadow = true;
        scene.add(key);
        const rim = new THREE.DirectionalLight(0x9dc9de, 1.35);
        rim.position.set(5, 2, -3);
        scene.add(rim);
        scene.add(new THREE.HemisphereLight(0xffead2, 0x172b3f, 1.75));

        const render = () => {
          explorer.rotation.set(rotationRef.current.x, rotationRef.current.y, 0);
          renderer.render(scene, camera);
        };
        renderRef.current = render;
        render();
        setLoading(false);

        const resize = () => {
          if (!host.clientWidth) return;
          camera.aspect = host.clientWidth / host.clientHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(host.clientWidth, host.clientHeight);
          render();
        };
        const observer = new ResizeObserver(resize);
        observer.observe(host);

        let drag: { x: number; y: number } | null = null;
        const pointerDown = (event: PointerEvent) => {
          drag = { x: event.clientX, y: event.clientY };
          host.setPointerCapture(event.pointerId);
        };
        const pointerMove = (event: PointerEvent) => {
          if (!drag) return;
          rotationRef.current.y += (event.clientX - drag.x) * 0.009;
          rotationRef.current.x = Math.max(-0.42, Math.min(0.2, rotationRef.current.x + (event.clientY - drag.y) * 0.006));
          drag = { x: event.clientX, y: event.clientY };
          render();
        };
        const pointerUp = () => { drag = null; };
        host.addEventListener("pointerdown", pointerDown);
        host.addEventListener("pointermove", pointerMove);
        host.addEventListener("pointerup", pointerUp);

        cleanup = () => {
          observer.disconnect();
          host.removeEventListener("pointerdown", pointerDown);
          host.removeEventListener("pointermove", pointerMove);
          host.removeEventListener("pointerup", pointerUp);
          renderer.domElement.removeEventListener("webglcontextlost", contextLost);
          scene.traverse((object) => {
            if (!(object instanceof THREE.Mesh)) return;
            object.geometry.dispose();
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach((material) => {
              material.map?.dispose();
              material.normalMap?.dispose();
              material.roughnessMap?.dispose();
              material.metalnessMap?.dispose();
              material.aoMap?.dispose();
              material.dispose();
            });
          });
          renderer.dispose();
          if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
          renderRef.current = null;
        };
      } catch {
        if (!disposed) {
          setLoading(false);
          setFailed(true);
        }
      }
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [enabled, touchDevice]);

  const reset = () => {
    rotationRef.current = { ...initialRotation };
    renderRef.current?.();
  };
  const alignNorth = () => {
    rotationRef.current = { x: initialRotation.x, y: 0 };
    renderRef.current?.();
  };
  const rotate = (amount: number) => {
    rotationRef.current.y += amount;
    renderRef.current?.();
  };

  const showFallback = failed || (touchDevice && !enabled);

  return <div className="interactive-compass">
    <div
      ref={hostRef}
      className="interactive-compass-canvas"
      aria-label="Bússola tridimensional: arraste para girar"
      role="application"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") rotate(-0.18);
        if (event.key === "ArrowRight") rotate(0.18);
        if (event.key === "Home") reset();
      }}
    >
      {loading && !showFallback && <div className="site-3d-loading" role="status">Preparando bússola 3D…</div>}
      {showFallback && <div className="interactive-compass-fallback">
        <Compass size={110} />
        <p>{failed ? "Visualização 3D indisponível neste aparelho." : "Explore a bússola em 3D."}</p>
        {!failed && <button className="site-button" onClick={() => setEnabled(true)}>Abrir 3D</button>}
      </div>}
    </div>
    {!failed && (!touchDevice || enabled) && <div className="interactive-compass-actions">
      <button type="button" className="interactive-compass-reset" onClick={alignNorth}><Compass size={15} /> Vista frontal</button>
      <button type="button" className="interactive-compass-reset" onClick={reset}><RotateCcw size={15} /> Restaurar</button>
    </div>}
    <p className="interactive-compass-help">Arraste ou use as setas do teclado para girar.</p>
  </div>;
}
