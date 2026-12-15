import { Vector2 } from 'three';
import { places, arrivalRadius } from './places';

export const walkSpeed = 10;

const bindings: Record<string, string> = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' };

export class Walker {
  position = new Vector2();
  keys = new Set<string>();
  stick = new Vector2();
  velocity = new Vector2();
  facing = 0;
  height = 0;
  lift = 0;

  private input = new Vector2();

  key(name: string, down: boolean) {
    const key = bindings[name] ?? name;
    if (!['w', 'a', 's', 'd'].includes(key)) return false;
    if (down) this.keys.add(key);
    else this.keys.delete(key);
    return true;
  }

  clear() {
    this.keys.clear();
    this.stick.set(0, 0);
    this.velocity.set(0, 0);
  }

  jump() {
    if (this.height === 0 && this.lift === 0) this.lift = 5.5;
  }

  get section() {
    return places.findIndex((p) => Math.hypot(this.position.x, this.position.y - p.z) < arrivalRadius);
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
    this.velocity.lerp(input.multiplyScalar(walkSpeed), 1 - Math.exp(-dt * 14));
    if (this.velocity.lengthSq() < 0.0001) this.velocity.set(0, 0);
    this.position.addScaledVector(this.velocity, dt);
    if (this.velocity.lengthSq() > 0.04) {
      const delta = Math.atan2(-this.velocity.x, -this.velocity.y) - this.facing;
      this.facing += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 14));
    }
    this.lift -= dt * 16;
    this.height = Math.max(0, this.height + this.lift * dt);
    if (!this.height) this.lift = 0;
  }
}
