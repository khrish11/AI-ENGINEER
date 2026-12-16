"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { SpatialPhase } from "./spatial-map";

// Deterministic 3D layout: phases follow a winding path in plan space;
// height encodes sequence progression, not arbitrary decoration.
function nodePosition(i: number): THREE.Vector3 {
  const col = i % 5;
  const row = Math.floor(i / 5);
  const x = (col - 2) * 1.35 + (row % 2 === 1 ? 0.65 : 0);
  const z = (row - 1.5) * 1.5 + Math.sin(i * 0.9) * 0.28;
  const y = 0.22 + i * 0.055;
  return new THREE.Vector3(x, y, z);
}

const COLORS = {
  completed: new THREE.Color(0x3fae9f),
  current: new THREE.Color(0xf1b955),
  started: new THREE.Color(0x6fbfae),
  upcoming: new THREE.Color(0x55503f),
};

export default function SpatialMap3D({
  phases,
  selected,
  onSelect,
  onUnavailable,
}: {
  phases: SpatialPhase[];
  selected: number | null;
  onSelect: (index: number) => void;
  onUnavailable: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ select: (i: number | null) => void } | null>(null);
  const selRef = useRef(selected);
  selRef.current = selected;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    } catch {
      onUnavailable();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = true; controls.enablePan = false;
    controls.minPolarAngle = 0.35; controls.maxPolarAngle = Math.PI / 2.15;

    // Three-point observatory lighting: cool sky fill, warm key, teal back-rim
    // so node silhouettes read against the ground plane.
    scene.add(new THREE.HemisphereLight(0xcfeae4, 0x33291b, 1.6));
    const key = new THREE.DirectionalLight(0xfff0d8, 2.1); key.position.set(2.5, 5.5, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(0x63d8c6, 1.1); rim.position.set(-3.5, 2.5, -4); scene.add(rim);

    // Ground technical grid.
    const grid = new THREE.GridHelper(9, 18, 0x3d382d, 0x2a2620);
    grid.position.y = -0.02; scene.add(grid);

    const positions = phases.map((_, i) => nodePosition(i));
    const sphere = new THREE.SphereGeometry(0.19, 24, 16);
    const mats = phases.map((p) => new THREE.MeshStandardMaterial({
      color: COLORS[p.status], roughness: 0.35, metalness: 0.2,
      emissive: COLORS[p.status], emissiveIntensity: p.status === "current" ? 0.55 : p.status === "upcoming" ? 0.04 : 0.22,
      transparent: p.status === "upcoming", opacity: p.status === "upcoming" ? 0.6 : 1,
    }));
    const nodes = positions.map((pos, i) => {
      const m = new THREE.Mesh(sphere, mats[i]);
      m.position.copy(pos); m.userData.index = i; scene.add(m); return m;
    });

    // Phase-number sprite labels — canvas-drawn, always legible against the grid.
    const labels: THREE.Sprite[] = positions.map((pos, i) => {
      const canvas = document.createElement("canvas");
      canvas.width = 96; canvas.height = 96;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.font = "600 44px ui-monospace, monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = phases[i].status === "current" ? "#f5c878" : phases[i].status === "completed" ? "#9fe8dd" : "#8a857a";
        ctx.fillText(String(phases[i].number).padStart(2, "0"), 48, 52);
      }
      const texture = new THREE.CanvasTexture(canvas);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
      sprite.scale.set(0.34, 0.34, 1);
      sprite.userData.index = i;
      sprite.position.set(pos.x, pos.y + 0.33, pos.z);
      scene.add(sprite);
      return sprite;
    });

    // Sequence edges — curriculum order, not prerequisites.
    const edgePos = positions.slice(1).flatMap((p, i) => [positions[i], p]);
    const edgeGeom = new THREE.BufferGeometry().setFromPoints(edgePos);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x5a726f, transparent: true, opacity: 0.6 });
    scene.add(new THREE.LineSegments(edgeGeom, edgeMat));

    // Drop-lines to the ground plane for spatial legibility.
    const dropPos = positions.flatMap((p) => [p, new THREE.Vector3(p.x, 0, p.z)]);
    scene.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(dropPos),
      new THREE.LineBasicMaterial({ color: 0x3d382d, transparent: true, opacity: 0.7 }),
    ));

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.02, 10, 40),
      new THREE.MeshBasicMaterial({ color: 0xf1b955 }),
    );
    ring.rotation.x = Math.PI / 2; ring.visible = false; scene.add(ring);

    // Camera framing derived from the actual node layout, not constants.
    const bounds = new THREE.Box3().setFromPoints(positions);
    const center = bounds.getCenter(new THREE.Vector3());
    const radius = Math.max(2.2, bounds.getSize(new THREE.Vector3()).length() / 2);
    controls.target.copy(center);
    // Fit the full bounding sphere inside BOTH the vertical and horizontal
    // frustum — narrower panels need more distance than the vertical fov alone.
    const aspect0 = element.clientWidth / Math.max(1, element.clientHeight);
    const vFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hFov = Math.atan(Math.tan(vFov) * aspect0);
    const fit = (radius / Math.sin(Math.min(vFov, hFov))) * 1.08;
    const dir = new THREE.Vector3(0.62, 0.55, 0.8).normalize();
    camera.position.copy(center).addScaledVector(dir, fit);
    controls.minDistance = fit * 0.35; controls.maxDistance = fit * 1.8;
    controls.update();

    const ray = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const camTarget = center.clone();
    const pickAt = (clientX: number, clientY: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(pointer, camera);
      // Labels participate in picking so clicking a visible label selects
      // ITS phase rather than whatever node happens to sit behind it.
      return ray.intersectObjects([...nodes, ...labels], false)[0] ?? null;
    };
    // Drag-vs-click guard: orbiting must not select a node.
    let downX = 0, downY = 0;
    const onDown = (e: PointerEvent) => { downX = e.clientX; downY = e.clientY; };
    const onPointer = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hit = pickAt(e.clientX, e.clientY);
      if (hit) onSelect(hit.object.userData.index as number);
    };
    // Hover affordance: pointer cursor + node scale/emissive lift.
    let hovered: THREE.Mesh | null = null;
    const onMove = (e: PointerEvent) => {
      const hit = pickAt(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      // Only node meshes get the hover lift — sprites must not rescale.
      const mesh = hit && nodes.includes(hit.object as (typeof nodes)[number]) ? (hit.object as THREE.Mesh) : null;
      if (mesh === hovered) return;
      if (hovered) {
        hovered.scale.setScalar(1);
        (hovered.material as THREE.MeshStandardMaterial).emissiveIntensity = baseEmissive[hovered.userData.index as number];
      }
      hovered = mesh;
      if (hovered) {
        hovered.scale.setScalar(1.18);
        (hovered.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.75;
      }
    };
    const baseEmissive = mats.map((m) => m.emissiveIntensity);
    renderer.domElement.style.cursor = "grab";
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onPointer);
    renderer.domElement.addEventListener("pointermove", onMove);

    api.current = {
      select: (i) => {
        ring.visible = i !== null;
        if (i !== null) {
          ring.position.copy(positions[i]);
          camTarget.copy(positions[i]);
        } else camTarget.copy(center);
      },
    };
    api.current.select(selRef.current);

    const clock = new THREE.Clock();
    let frame = 0, running = true;
    const tick = () => {
      frame = 0;
      if (!running || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      // Damped camera focus — 350-550ms feel per the motion contract.
      controls.target.lerp(camTarget, Math.min(1, dt * 6));
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };
    const resume = () => { if (!frame && running && !document.hidden) frame = requestAnimationFrame(tick); };
    const resize = new ResizeObserver(() => {
      const w = element.clientWidth, h = element.clientHeight;
      camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
      renderer.setSize(w, h); renderer.render(scene, camera);
    });
    resize.observe(element);
    document.addEventListener("visibilitychange", resume);
    const lost = (e: Event) => {
      e.preventDefault();
      running = false;
      onUnavailable();
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    resume();
    return () => {
      running = false; cancelAnimationFrame(frame);
      resize.disconnect(); controls.dispose();
      document.removeEventListener("visibilitychange", resume);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onPointer);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      sphere.dispose(); mats.forEach((m) => m.dispose());
      labels.forEach((sprite) => {
        (sprite.material as THREE.SpriteMaterial).map?.dispose();
        (sprite.material as THREE.SpriteMaterial).dispose();
      });
      edgeGeom.dispose(); edgeMat.dispose();
      ring.geometry.dispose(); (ring.material as THREE.Material).dispose();
      renderer.dispose(); renderer.domElement.remove(); api.current = null;
    };
  }, [phases, onSelect, onUnavailable]);

  useEffect(() => { api.current?.select(selected); }, [selected]);

  return (
    <div
      ref={host}
      className="h-[420px] w-full rounded-lg border border-border bg-surface/50"
      role="img"
      aria-label="Interactive 3D curriculum sequence map. Select phases using the adjacent list; edges show order only."
    />
  );
}
