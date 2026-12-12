import { describe, expect, it } from "vitest";
import { descentPath, heightAt, type SurfaceKind } from "./surface-math";

describe("rendered loss functions", () => {
  for (const kind of ["valley", "bowl", "saddle"] as SurfaceKind[]) {
    it(`${kind}: the animated trace stays on the surface and descends`, () => {
      const points = descentPath(kind);
      expect(points).toHaveLength(110);
      points.forEach(([x, y, z], i) => {
        expect(y).toBeCloseTo(heightAt(kind, x, z) + .035, 8);
        expect(Math.abs(x)).toBeLessThanOrEqual(1.8);
        expect(Math.abs(z)).toBeLessThanOrEqual(1.8);
        if (i) expect(y).toBeLessThanOrEqual(points[i - 1][1] + 1e-9);
      });
      expect(points.at(-1)![1]).toBeLessThan(points[0][1]);
    });
  }
});
