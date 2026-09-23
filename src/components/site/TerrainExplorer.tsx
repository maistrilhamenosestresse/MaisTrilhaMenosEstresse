"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";

export default function TerrainExplorer() {
  const host = useRef<HTMLDivElement>(null);
  const renderRef = useRef<(() => void) | null>(null);
  const cameraRef = useRef<any>(null);
  const terrainRef = useRef<any>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!host.current) return;
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      try {
        const THREE = await import("three");
        if (disposed || !host.current) return;
        const target = host.current;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, target.clientWidth / target.clientHeight, .1, 100); camera.position.set(6, 5.3, 7); camera.lookAt(0, 0, 0); cameraRef.current = camera;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35)); renderer.setSize(target.clientWidth, target.clientHeight); renderer.setClearColor(0, 0); target.replaceChildren(renderer.domElement);
        const contextLost = (event: Event) => { event.preventDefault(); if (!disposed) setFailed(true); };
        renderer.domElement.addEventListener("webglcontextlost", contextLost);
        const terrain = new THREE.Group(); terrain.name = "illustrative_terrain"; terrainRef.current = terrain; scene.add(terrain);
        const geometry = new THREE.PlaneGeometry(7.4, 6, 42, 34); geometry.rotateX(-Math.PI / 2);
        const position = geometry.attributes.position;
        for (let index = 0; index < position.count; index++) { const x = position.getX(index); const z = position.getZ(index); const radial = Math.max(0, 1 - Math.hypot(x / 4, z / 3.3)); const ridge = Math.sin(x * 1.25) * .24 + Math.cos(z * 1.75) * .18 + Math.sin((x + z) * 2.1) * .1; position.setY(index, radial * (1.25 + ridge) - .15); }
        geometry.computeVertexNormals();
        const land = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x456041, roughness: .96, flatShading: true })); land.name = "terrain"; terrain.add(land);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(3.78, 3.25, .72, 28), new THREE.MeshStandardMaterial({ color: 0x4b443b, roughness: 1, flatShading: true })); base.scale.z = .78; base.position.y = -.5; base.name = "rock_base"; terrain.add(base);
        const water = new THREE.Mesh(new THREE.CircleGeometry(1.18, 36), new THREE.MeshStandardMaterial({ color: 0x3a9b9b, roughness: .3, metalness: .12, transparent: true, opacity: .9 })); water.rotation.x = -Math.PI / 2; water.position.set(1.05, .22, .65); water.name = "water"; terrain.add(water);
        const points = [new THREE.Vector3(-2.7,.42,1.3),new THREE.Vector3(-1.6,.72,.55),new THREE.Vector3(-.6,.78,.15),new THREE.Vector3(.35,.66,.05),new THREE.Vector3(1.2,.47,-.2),new THREE.Vector3(2.25,.35,-.75)];
        const curve = new THREE.CatmullRomCurve3(points); const route = new THREE.Mesh(new THREE.TubeGeometry(curve, 70, .045, 8, false), new THREE.MeshStandardMaterial({ color: 0xf47c2c, emissive: 0x7a2400, emissiveIntensity: .3 })); route.name = "route"; terrain.add(route);
        points.filter((_, index) => index % 2 === 0).forEach((point) => { const marker = new THREE.Mesh(new THREE.SphereGeometry(.11, 18, 18), new THREE.MeshStandardMaterial({ color: 0xf4f1e9 })); marker.position.copy(point); marker.position.y += .12; marker.name = "markers"; terrain.add(marker); });
        const light = new THREE.DirectionalLight(0xffddb9, 2.4); light.position.set(-3, 7, 4); scene.add(light); scene.add(new THREE.HemisphereLight(0xcce4df, 0x18251e, 1.6));
        terrain.rotation.y = -.42;
        const draw = () => renderer.render(scene, camera); renderRef.current = draw; draw();
        const resize = () => { camera.aspect = target.clientWidth / target.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(target.clientWidth, target.clientHeight); draw(); }; const observer = new ResizeObserver(resize); observer.observe(target);
        let drag: number | null = null; const down = (event: PointerEvent) => { drag = event.clientX; target.setPointerCapture(event.pointerId); }; const move = (event: PointerEvent) => { if (drag === null) return; terrain.rotation.y += (event.clientX - drag) * .008; drag = event.clientX; draw(); }; const up = () => { drag = null; };
        target.addEventListener("pointerdown", down); target.addEventListener("pointermove", move); target.addEventListener("pointerup", up);
        cleanup = () => { observer.disconnect(); target.removeEventListener("pointerdown", down); target.removeEventListener("pointermove", move); target.removeEventListener("pointerup", up); renderer.domElement.removeEventListener("webglcontextlost", contextLost); scene.traverse((object) => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); const material = object.material; (Array.isArray(material) ? material : [material]).forEach((item) => item.dispose()); } }); renderer.dispose(); renderer.domElement.remove(); };
      } catch { if (!disposed) setFailed(true); }
    })();
    return () => { disposed = true; cleanup(); };
  }, []);
  const zoom = (amount: number) => { if (!cameraRef.current) return; cameraRef.current.position.multiplyScalar(amount); renderRef.current?.(); };
  const reset = () => { if (!cameraRef.current || !terrainRef.current) return; cameraRef.current.position.set(6,5.3,7); cameraRef.current.lookAt(0,0,0); terrainRef.current.rotation.y = -.42; renderRef.current?.(); };
  return <div className="site-terrain"><div ref={host} className="site-terrain-canvas" role="application" aria-label="Relevo ilustrativo tridimensional. Arraste horizontalmente para girar." tabIndex={0} onKeyDown={(event) => { if (!terrainRef.current) return; if (event.key === "ArrowLeft") terrainRef.current.rotation.y -= .15; if (event.key === "ArrowRight") terrainRef.current.rotation.y += .15; if (event.key === "Home") reset(); renderRef.current?.(); }}>{failed && <p>Seu aparelho exibirá a paisagem de referência sem o relevo 3D.</p>}</div><div className="site-terrain-controls"><button onClick={() => zoom(.88)} aria-label="Aproximar"><Plus /></button><button onClick={() => zoom(1.12)} aria-label="Afastar"><Minus /></button><button onClick={reset} aria-label="Restaurar relevo"><RotateCcw /></button></div></div>;
}
