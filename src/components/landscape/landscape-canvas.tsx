"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { descentPath, heightAt, type SurfaceKind } from "./surface-math";

export default function LandscapeCanvas({ kind, onUnavailable }: { kind: SurfaceKind; onUnavailable: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const actions = useRef<{ rotate: (angle: number) => void; replay: () => void; reset: () => void; pause: () => void } | null>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" }); }
    catch { onUnavailable(); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.domElement.setAttribute("aria-hidden", "true");
    element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, .1, 100);
    camera.position.set(5, 4.2, 5.5);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false; controls.enablePan = false;
    controls.minPolarAngle = .3; controls.maxPolarAngle = Math.PI / 2.1;
    controls.target.set(0, -.15, 0); controls.update(); controls.saveState();
    scene.add(new THREE.HemisphereLight(0xc0f2ec, 0x332719, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2.5); light.position.set(1, 4, 3); scene.add(light);
    // 64x64 keeps the surface smooth while roughly halving vertex cost
    // versus 96x96 — meaningful on software-GL and integrated GPUs.
    const geometry = new THREE.PlaneGeometry(3.6, 3.6, 64, 64);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position;
    let minH = Infinity, maxH = -Infinity;
    for (let i = 0; i < positions.count; i++) {
      const h = heightAt(kind, positions.getX(i), positions.getZ(i));
      positions.setY(i, h);
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
    geometry.computeVertexNormals();
    // Custom observatory shader: height-ramp teal surface, iso-contour
    // lines, technical grid, warm key light and a subtle fresnel rim.
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uMin: { value: minH },
        uMax: { value: maxH },
        uDeep: { value: new THREE.Color(0x0d2928) },
        uMesh: { value: new THREE.Color(0x3fae9f) },
        uRim: { value: new THREE.Color(0x9fe8dd) },
        uLight: { value: new THREE.Vector3(0.42, 0.86, 0.3).normalize() },
      },
      vertexShader: `
        varying float vH; varying vec3 vN; varying vec3 vW; varying vec2 vUv;
        void main() {
          vH = position.y; vN = normalize(normalMatrix * normal); vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform float uMin; uniform float uMax; uniform vec3 uDeep; uniform vec3 uMesh; uniform vec3 uRim; uniform vec3 uLight;
        varying float vH; varying vec3 vN; varying vec3 vW; varying vec2 vUv;
        void main() {
          float t = clamp((vH - uMin) / max(uMax - uMin, 1e-4), 0.0, 1.0);
          vec3 base = mix(uDeep, uMesh, pow(t, 0.8));
          float diff = 0.42 + 0.58 * max(dot(normalize(vN), uLight), 0.0);
          // Iso-contours on the loss function itself.
          float iso = abs(fract(vH * 9.0) - 0.5);
          float isoLine = 1.0 - smoothstep(0.0, 0.045, iso);
          // Technical projection grid.
          vec2 g = abs(fract(vUv * 24.0) - 0.5);
          float grid = (1.0 - smoothstep(0.0, 0.06, min(g.x, g.y))) * 0.14;
          // Fresnel rim toward the camera.
          vec3 vDir = normalize(cameraPosition - vW);
          float rim = pow(1.0 - abs(dot(vDir, normalize(vN))), 3.0) * 0.55;
          vec3 col = base * diff + uRim * (isoLine * 0.34 + grid + rim);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material); scene.add(mesh);
    const points = descentPath(kind).map(p => new THREE.Vector3(...p));
    // A narrow tube stays legible on high-DPI screens where WebGL lines are 1px.
    const curve = new THREE.CatmullRomCurve3(points);
    const pathGeometry = new THREE.TubeGeometry(curve, points.length - 1, .016, 6, false);
    const pathMaterial = new THREE.MeshBasicMaterial({ color: 0xf1b955 });
    scene.add(new THREE.Mesh(pathGeometry, pathMaterial));
    const beadGeometry = new THREE.SphereGeometry(.062, 14, 10);
    const beadMaterial = new THREE.MeshBasicMaterial({ color: 0xffd586 });
    const bead = new THREE.Mesh(beadGeometry, beadMaterial); scene.add(bead);
    controls.autoRotate = true; controls.autoRotateSpeed = 0.55;
    let frame = 0, step = 1, last = 0, playing = true, visible = true;
    const draw = () => renderer.render(scene, camera);
    const tick = (now: number) => {
      frame = 0;
      if (!visible || document.hidden || !playing) return;
      if (step < points.length && now - last >= 40) {
        step = Math.min(points.length, step + 1); last = now;
        pathGeometry.setDrawRange(0, (step - 1) * 36); bead.position.copy(curve.getPointAt((step - 1) / (points.length - 1)));
      }
      controls.update(); draw();
      frame = requestAnimationFrame(tick);
    };
    const start = () => { if (!frame && playing && visible && !document.hidden) frame = requestAnimationFrame(tick); };
    pathGeometry.setDrawRange(0, 0); bead.position.copy(points[0]);
    controls.addEventListener("change", draw);
    const resize = new ResizeObserver(() => {
      const w = element.clientWidth, h = element.clientHeight;
      camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); renderer.setSize(w, h); draw();
    }); resize.observe(element);
    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; start(); }); visibility.observe(element);
    document.addEventListener("visibilitychange", start);
    const lost = (event: Event) => { event.preventDefault(); onUnavailable(); };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    actions.current = {
      rotate: angle => { camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle); controls.update(); draw(); },
      reset: () => { controls.reset(); draw(); },
      replay: () => { step = 1; playing = true; setPaused(false); start(); },
      pause: () => { playing = !playing; setPaused(!playing); start(); },
    };
    draw(); start();
    return () => {
      cancelAnimationFrame(frame); resize.disconnect(); visibility.disconnect(); controls.dispose();
      document.removeEventListener("visibilitychange", start);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      geometry.dispose(); material.dispose();
      pathGeometry.dispose(); pathMaterial.dispose(); beadGeometry.dispose(); beadMaterial.dispose();
      renderer.dispose(); renderer.domElement.remove(); actions.current = null;
    };
  }, [kind, onUnavailable]);
  return <div>
    <div ref={host} className="landscape-canvas" role="img" aria-label={`Interactive ${kind} loss surface. Use the controls below to rotate and replay gradient descent.`} />
    <div className="landscape-controls" role="group" aria-label="3D view controls">
      <button type="button" onClick={() => actions.current?.rotate(-.3)}>Rotate left</button>
      <button type="button" onClick={() => actions.current?.rotate(.3)}>Rotate right</button>
      <button type="button" onClick={() => actions.current?.reset()}>Reset view</button>
      <button type="button" aria-pressed={paused} onClick={() => actions.current?.pause()}>{paused ? "Play" : "Pause"}</button>
      <button type="button" onClick={() => actions.current?.replay()}>Replay descent</button>
    </div>
  </div>;
}
