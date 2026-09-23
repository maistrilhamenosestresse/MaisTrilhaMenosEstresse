"use client";

import { useEffect, useRef, useState } from "react";
import { Rotate3D, RotateCcw } from "lucide-react";

const tips = [
  ["Solado", "Escolha aderência compatível com o terreno e confira o desgaste antes da saída."],
  ["Cadarços", "Ajuste com firmeza, sem apertar a circulação, e faça uma amarração que não solte durante o percurso."],
  ["Cano e ajuste", "Teste o calçado com a meia que usará na trilha e caminhe com ele antes da aventura."],
] as const;

export default function InteractiveBoot() {
  const host = useRef<HTMLDivElement>(null);
  const rotation = useRef({ x: -.16, y: -.62, z: 0 });
  const renderScene = useRef<(() => void) | null>(null);
  const [touch, setTouch] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tip, setTip] = useState(0);

  useEffect(() => setTouch(window.matchMedia("(pointer: coarse)").matches), []);
  useEffect(() => {
    if ((touch && !enabled) || !host.current) return;
    let disposed = false;
    let cleanup = () => {};

    void (async () => {
      try {
        const THREE = await import("three");
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        if (disposed || !host.current) return;

        const target = host.current;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, target.clientWidth / target.clientHeight, .1, 50);
        camera.position.set(0, .65, 6.8);
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        renderer.setSize(target.clientWidth, target.clientHeight);
        renderer.setClearColor(0, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        target.replaceChildren(renderer.domElement);
        const contextLost = (event: Event) => { event.preventDefault(); if (!disposed) setFailed(true); };
        renderer.domElement.addEventListener("webglcontextlost", contextLost);

        const boot = new THREE.Group();
        boot.name = "trekking_boot_explorer";
        scene.add(boot);

        const gltf = await new GLTFLoader().loadAsync("/models/boot/scene.gltf");
        if (disposed) return;
        const model = gltf.scene;
        model.name = "trekking_boot_textured";
        model.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.castShadow = true;
          object.receiveShadow = true;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => {
            if ("roughness" in material) material.roughness = Math.max(.68, material.roughness || 0);
            for (const slot of ["map", "normalMap"] as const) {
              const texture = material[slot];
              if (texture) texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            }
          });
        });

        const sourceBox = new THREE.Box3().setFromObject(model);
        const sourceSize = sourceBox.getSize(new THREE.Vector3());
        const sourceCenter = sourceBox.getCenter(new THREE.Vector3());
        model.position.sub(sourceCenter);
        const normalizedAsset = new THREE.Group();
        normalizedAsset.name = "trekking_boot_normalized_asset";
        normalizedAsset.scale.setScalar(4 / Math.max(sourceSize.x, sourceSize.y, sourceSize.z));
        normalizedAsset.rotation.y = Math.PI / 2;
        normalizedAsset.position.y = .15;
        normalizedAsset.add(model);
        boot.add(normalizedAsset);

        const rock = new THREE.Mesh(
          new THREE.CylinderGeometry(2.5, 2.9, .28, 9),
          new THREE.MeshStandardMaterial({ color: 0x667063, roughness: 1 }),
        );
        rock.position.y = -1.54;
        rock.receiveShadow = true;
        boot.add(rock);

        boot.rotation.set(rotation.current.x, rotation.current.y, rotation.current.z);
        const key = new THREE.DirectionalLight(0xffdfbd, 3); key.position.set(-4, 6, 5); key.castShadow = true; scene.add(key);
        const rim = new THREE.DirectionalLight(0x9fd6ee, 1.5); rim.position.set(4, 2, -3); scene.add(rim);
        scene.add(new THREE.HemisphereLight(0xe8eee7, 0x18251f, 1.7));

        const draw = () => { boot.rotation.set(rotation.current.x, rotation.current.y, rotation.current.z); renderer.render(scene, camera); };
        renderScene.current = draw;
        draw();
        const resize = () => { if (!target.clientWidth) return; camera.aspect = target.clientWidth / target.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(target.clientWidth, target.clientHeight); draw(); };
        const observer = new ResizeObserver(resize); observer.observe(target);
        let drag: { x: number; y: number } | null = null;
        const down = (event: PointerEvent) => { drag = { x: event.clientX, y: event.clientY }; target.setPointerCapture(event.pointerId); };
        const move = (event: PointerEvent) => { if (!drag) return; rotation.current.y += (event.clientX - drag.x) * .012; rotation.current.x = Math.max(-.65, Math.min(.7, rotation.current.x + (event.clientY - drag.y) * .006)); drag = { x: event.clientX, y: event.clientY }; draw(); };
        const up = () => { drag = null; };
        target.addEventListener("pointerdown", down); target.addEventListener("pointermove", move); target.addEventListener("pointerup", up);
        cleanup = () => {
          observer.disconnect();
          target.removeEventListener("pointerdown", down); target.removeEventListener("pointermove", move); target.removeEventListener("pointerup", up);
          renderer.domElement.removeEventListener("webglcontextlost", contextLost);
          scene.traverse((object) => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); const material = object.material; (Array.isArray(material) ? material : [material]).forEach((item) => { item.map?.dispose(); item.dispose(); }); } });
          renderer.dispose(); renderer.domElement.remove(); renderScene.current = null;
        };
      } catch { if (!disposed) setFailed(true); }
    })();
    return () => { disposed = true; cleanup(); };
  }, [enabled, touch]);

  const redraw = () => renderScene.current?.();
  const reset = () => { rotation.current = { x: -.16, y: -.62, z: 0 }; redraw(); };
  const sole = () => { rotation.current = { x: .68, y: -.25, z: 0 }; redraw(); };

  return <section className="site-boot-explorer" aria-labelledby="boot-title">
    <div className="site-boot-scene">
      <div ref={host} className="site-boot-canvas" role="application" aria-label="Bota de trilha tridimensional. Arraste para girar." tabIndex={0} onKeyDown={(event) => { if (event.key === "ArrowLeft") rotation.current.y -= .18; if (event.key === "ArrowRight") rotation.current.y += .18; if (event.key === "ArrowUp") rotation.current.x = Math.max(-.65, rotation.current.x - .1); if (event.key === "ArrowDown") rotation.current.x = Math.min(.7, rotation.current.x + .1); if (event.key === "Home") reset(); redraw(); }}>
        {(failed || (touch && !enabled)) && <div className="site-boot-fallback"><Rotate3D size={64} /><strong>{failed ? "Visualização 3D indisponível" : "Conheça a preparação em cada detalhe"}</strong><p>A experiência continua acessível pelas orientações ao lado.</p>{!failed && <button className="site-button" onClick={() => setEnabled(true)}>Explorar bota em 3D</button>}</div>}
      </div>
      {!failed && (!touch || enabled) && <div className="site-boot-controls"><button onClick={reset}><RotateCcw size={16} /> Restaurar posição</button><button onClick={sole}>Ver solado</button></div>}
    </div>
    <div className="site-boot-copy"><p className="site-eyebrow">PREPARAÇÃO TAMBÉM É CUIDADO</p><h2 id="boot-title">O que nos move em cada trilha.</h2><p>Explore a bota e veja três pontos simples que ajudam a chegar mais preparado. A ilustração não representa uma recomendação de produto.</p><div className="site-boot-tips">{tips.map(([title, text], index) => <button key={title} onClick={() => setTip(index)} aria-pressed={tip === index}><span>{index + 1}</span><strong>{title}</strong><small>{text}</small></button>)}</div></div>
  </section>;
}
