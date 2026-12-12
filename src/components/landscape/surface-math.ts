export type SurfaceKind = "valley" | "bowl" | "saddle";

export function heightAt(kind: SurfaceKind, x: number, z: number) {
  if (kind === "bowl") return .255 * (x * x + z * z) - .59;
  if (kind === "saddle") return .3 * (x * x - z * z) + .08 * x * z + .04;
  return .29 * (z - .73 * Math.sin(1.53 * x)) ** 2 + .075 * x * x - .58;
}

// Finite-difference gradient descent on the actual rendered function.
export function descentPath(kind: SurfaceKind, steps = 110) {
  let x = 1.55, z = kind === "saddle" ? .18 : -1.4;
  const points: [number, number, number][] = [];
  for (let i = 0; i < steps; i++) {
    points.push([x, heightAt(kind, x, z) + .035, z]);
    const e = .0001;
    const dx = (heightAt(kind, x + e, z) - heightAt(kind, x - e, z)) / (2 * e);
    const dz = (heightAt(kind, x, z + e) - heightAt(kind, x, z - e)) / (2 * e);
    x = Math.max(-1.8, Math.min(1.8, x - .09 * dx));
    z = Math.max(-1.8, Math.min(1.8, z - .09 * dz));
  }
  return points;
}
