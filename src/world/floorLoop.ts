import { Vector2, Vector3 } from 'three';
import { places, spacing } from './places';
import { gravity, type Walker } from './walker';

export const cellSize = 1.15;
export const halfWidth = 2 * cellSize;
export const floorSpacing = 10.5;
const belowCamera = 5.5; // Clear the 5.4-unit follow camera on both screen layouts.

// Keep the opening on whole grid cells near the right edge of the Start view.
export function holePosition(aspect: number) {
  const across = Math.min(11, Math.max(5, Math.round(aspect * 6)));
  return new Vector2(across, -9).multiplyScalar(cellSize);
}

const baseRadius = 0.7;
// Moment of inertia per unit mass for a 1.4 by 0.9 keycap.
const inertia = ((2 * baseRadius) ** 2 + 0.9 ** 2) / 12;

function overlap(distance: number) {
  return Math.max(0, Math.min(1, 0.5 + (halfWidth - Math.abs(distance)) / (2 * baseRadius)));
}

export class FloorLoop {
  active = false;
  readonly axis = new Vector3();
  tilt = 0;
  private spin = 0;
  private entrySpeed = 0;
  private gap = -1;

  constructor(readonly hole: Vector2) {}

  reset(walker: Walker) {
    if (this.active) walker.height = walker.lift = 0;
    this.active = false;
    this.tilt = this.spin = this.entrySpeed = 0;
    this.axis.set(0, 0, 0);
  }

  private tip(dt: number, elapsed: number) {
    // Resolve the short contact with the ledge even on slow frames.
    const steps = Math.ceil(dt * 120);
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      const t = elapsed + (i + 0.5) * step;
      const depth = 0.5 * gravity * t * t;
      // The supporting strip shrinks toward the trailing edge. Its midpoint
      // is the pivot until the base clears the rim and torque drops to zero.
      const arm = (baseRadius + this.entrySpeed * t) / 2;
      const torque = arm < baseRadius && depth < 0.45 ? gravity * arm / (inertia + arm * arm) : 0;
      // Jo rights himself with a damped spring as the lower floor approaches.
      const balance = depth > 3.6 ? 130 * this.tilt + 13 * this.spin : 0;
      this.spin += (torque - 5.2 * this.spin - balance) * step;
      this.tilt += this.spin * step;
    }
  }

  update(walker: Walker, dt: number, yaw: number, animate: boolean) {
    const { hole } = this;
    const descending = this.active && walker.height <= 0;
    const dx = hole.x - walker.position.x;
    const dz = hole.y - walker.position.y;
    const elapsed = -walker.lift / gravity;
    walker.update(dt, yaw, descending ? -floorSpacing : 0);
    if (!this.active) {
      const p = walker.position;
      if (walker.height || overlap(hole.x - p.x) * overlap(hole.y - p.y) < 0.5 - 1e-9) return;
      this.active = true;
      // Use the support just before crossing so a sprint cannot skip the
      // edge. At corners, both strips contribute to the inward direction.
      this.axis.set(Math.sign(dz) * (1 - overlap(dz)), 0, -Math.sign(dx) * (1 - overlap(dx))).normalize();
      this.entrySpeed = Math.max(0, walker.velocity.y * this.axis.x - walker.velocity.x * this.axis.z);
      this.spin = this.entrySpeed * 0.19;
    } else if (!descending && (!animate || !walker.height)) {
      this.reset(walker);
      return;
    } else if (animate && dt > 0 && this.axis.lengthSq()) {
      this.tip(dt, elapsed);
    }

    // Once the camera is below the upper plane, express the same motion
    // in the next floor's coordinates. Whole cells keep the grid aligned.
    if (!animate || walker.height <= -belowCamera) {
      // Skip the gap containing the opening and the previous landing.
      const gaps = places.length - 1;
      const pick = 1 + Math.floor(Math.random() * (gaps - Number(this.gap >= 0)));
      this.gap = this.gap >= 0 && pick >= this.gap ? pick + 1 : pick;
      const x = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 5);
      const z = -(this.gap + 0.5) * spacing;
      const remaining = animate ? Math.sqrt(2 * floorSpacing / gravity) + walker.lift / gravity : 0;
      const offset = new Vector2(x, z).sub(walker.position).addScaledVector(walker.velocity, -remaining);
      walker.position.add(offset.divideScalar(cellSize).round().multiplyScalar(cellSize));
      walker.height += floorSpacing;
      if (!animate) this.reset(walker);
    }
  }
}
