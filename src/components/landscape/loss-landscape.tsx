"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import type { SurfaceKind } from "./surface-math";

const Canvas = dynamic(() => import("./landscape-canvas"), { ssr: false });

export function LossLandscapeView({ kind }: { kind: SurfaceKind }) {
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const unavailable = useCallback(() => setFailed(true), []);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const preference = window.matchMedia("(min-width: 900px) and (prefers-reduced-motion: no-preference)");
    const update = () => setEnabled(preference.matches);
    update(); preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  return (
    <div className="landscape-frame">
      {enabled && !failed ? <Canvas key={kind} kind={kind} onUnavailable={unavailable} /> : <div className="space-y-2 py-2">
        <Image src={`/landscapes/${kind}.webp`} width={1120} height={700} alt={`${kind} loss surface with an amber gradient-descent path.`} unoptimized priority className="w-full max-h-[440px] object-contain" />
        <p className="text-center text-xs text-muted-foreground">
          Static 3D render of the {kind} loss surface and descent path{failed ? " — interactive WebGL unavailable" : " — lightweight view for mobile and reduced motion"}.
        </p>
      </div>}
    </div>
  );
}
