import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { shadow } from './models';
import { places } from './places';

export const blockCenter = new T.Vector2(24, places[places.length - 1].z - 20);
const side = 10;
const pressRange = 16;

export class CapsLock {
  on = false;
  near = false;
  amount = 0;
  private progress = 0;

  press(position: T.Vector2) {
    if (position.distanceTo(blockCenter) <= pressRange) this.on = true;
  }

  reset() {
    this.on = this.near = false;
    this.progress = this.amount = 0;
  }

  update(position: T.Vector2, dt: number, animate: boolean) {
    const distance = position.distanceTo(blockCenter);
    // Leave enough clearance to run in any direction while enlarged.
    if (distance > 20) this.on = false;
    if (distance <= side / 2 + 3) this.on = true;
    this.near = this.on || distance <= pressRange;
    const target = Number(this.on);
    const step = animate ? dt / 0.55 : 1;
    this.progress += T.MathUtils.clamp(target - this.progress, -step, step);
    this.amount = T.MathUtils.smoothstep(this.progress, 0, 1);
  }
}

function legend() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#363638';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.fillStyle = ctx.strokeStyle = '#fafafa';
  ctx.lineWidth = 27;
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D('M512 276 L702 474 H601 V573 H423 V474 H322 Z M423 650 H601'));
  ctx.font = '500 86px Figtree, sans-serif';
  ctx.fillText('caps lock', 94, 913);
  ctx.beginPath();
  ctx.arc(120, 120, 20, 0, 2 * Math.PI);
  ctx.fill();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function makeCapsLock(scene: T.Scene) {
  const group = new T.Group();
  group.position.set(blockCenter.x, 0, blockCenter.y);
  group.rotation.y = 0.22;
  scene.add(group);
  const shade = shadow(group, 19, 17, 0.7);
  shade.position.y = 0.012;
  const shell = new T.MeshStandardMaterial({ color: 0x363638, roughness: 0.54 });
  const face = new T.MeshStandardMaterial({ map: legend(), roughness: 0.54 });
  const rim = new T.MeshStandardMaterial({ color: 0x171719 });
  const base = new T.Mesh(new RoundedBoxGeometry(9.6, 0.83, 9.6, 4, 0.23), rim);
  base.position.y = 0.43;
  // The four side faces and two legend faces are contiguous in the box.
  const shape = new RoundedBoxGeometry(side, 9.25, side, 6, 0.55);
  const split = shape.groups[4].start;
  shape.clearGroups();
  shape.addGroup(0, split, 0);
  shape.addGroup(split, shape.attributes.position.count - split, 1);
  const key = new T.Mesh(shape, [shell, face]);
  key.position.y = 5.4;
  group.add(base, key);

  const ray = new T.Raycaster();
  const local = new T.Vector3();
  return {
    setDark(dark: boolean) {
      shell.color.setHex(dark ? 0x5c5c60 : 0x363638);
      face.color.setScalar(dark ? 3 : 1);
      rim.color.setHex(dark ? 0x47474a : 0x171719);
    },
    hit(pointer: T.Vector2, camera: T.Camera) {
      if (!group.visible) return false;
      ray.setFromCamera(pointer, camera);
      return ray.intersectObject(key, false).length > 0;
    },
    update(camera: T.Camera, amount: number) {
      // Hide the block when the player goes around the back and the camera
      // would otherwise pass through it. The tiny key stays on the ground.
      local.copy(group.position).applyMatrix4(camera.matrixWorldInverse);
      group.visible = -local.z > 9 * (1 - amount) && -local.z < 55;
      group.scale.setScalar(1 - 0.86 * amount);
      group.scale.y *= 1 - 0.28 * Math.sin(Math.PI * amount);
    },
  };
}
