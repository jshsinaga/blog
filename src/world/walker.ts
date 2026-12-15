import { Vector2 } from 'three';
import { places, arrivalRadius, cardX } from './places';

export const walkSpeed = 10;
export const sprintSpeed = 17;

// Keep the same apex with a brisker, 440 ms flight.
const gravity = 38;
const launchSpeed = 8.4;

const bindings: Record<string, string> = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' };

export class Walker {
  aspect = 1;
  sprinting = false;
  position = new Vector2();
  keys = new Set<string>();
  stick = new Vector2();
  velocity = new Vector2();
  facing = 0;
  height = 0;
  lift = 0;

  private input = new Vector2();

  key(name: string, down: boolean) {
    if (name === 'shift') {
      this.sprinting = down;
      // Leave Shift+Tab and other browser shortcuts alone.
      return false;
    }
    const key = bindings[name] ?? name;
    if (!['w', 'a', 's', 'd'].includes(key)) return false;
    if (down) this.keys.add(key);
    else this.keys.delete(key);
    return true;
  }

  clear() {
    this.keys.clear();
    this.sprinting = false;
    this.stick.set(0, 0);
    this.velocity.set(0, 0);
  }

  jump() {
    if (this.height === 0 && this.lift === 0) this.lift = launchSpeed;
  }

  get section() {
    const { x, y: z } = this.position;
    return places.findIndex((place, i) => {
      const center = cardX(i, this.aspect);
      // Leave the center path clear even when narrow screens bring cards closer.
      const radius = Math.min(arrivalRadius, Math.abs(center) * 0.86);
      return Math.hypot(x - center, z - place.cardZ) < radius;
    });
  }

  update(dt: number, yaw: number) {
    const pressed = (k: string) => Number(this.keys.has(k));
    const input = this.input
      .set(pressed('d') - pressed('a'), pressed('s') - pressed('w'))
      .add(this.stick)
      .clampLength(0, 1);
    if (input.lengthSq() > 0) {
      const { x, y } = input;
      input.set(x * Math.cos(yaw) + y * Math.sin(yaw), y * Math.cos(yaw) - x * Math.sin(yaw));
    }
    this.velocity.lerp(
      input.multiplyScalar(this.sprinting ? sprintSpeed : walkSpeed),
      1 - Math.exp(-dt * 14),
    );
    if (this.velocity.lengthSq() < 0.0001) this.velocity.set(0, 0);
    this.position.addScaledVector(this.velocity, dt);
    if (this.velocity.lengthSq() > 0.04) {
      const delta = Math.atan2(-this.velocity.x, -this.velocity.y) - this.facing;
      this.facing += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 14));
    }
    if (this.height > 0 || this.lift > 0) {
      this.height = Math.max(0, this.height + (this.lift - 0.5 * gravity * dt) * dt);
      this.lift = this.height > 0 ? this.lift - gravity * dt : 0;
    }
  }
}
