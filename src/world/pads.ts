import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { padOffset, projectZ } from './places';
import { shadow } from './models';

const width = 1.7,
  depth = 2.05;

// Each pad fires once on contact. Leaving the pad (including a jump)
// releases the switch so landing on it again advances another project.
export class PadSwitch {
  held = 0;
  update(x: number, z: number, height: number, walking = true) {
    const pressed =
      walking &&
      height === 0 &&
      Math.abs(z - projectZ) <= depth / 2 &&
      Math.abs(Math.abs(x) - padOffset) <= width / 2
        ? Math.sign(x)
        : 0;
    const change = pressed === this.held ? 0 : pressed;
    this.held = pressed;
    return change;
  }
}

export function makePads(scene: T.Scene) {
  const group = new T.Group();
  scene.add(group);
  const frame = new T.MeshStandardMaterial({ color: 0xc4c4c4, roughness: 0.46 });
  const rim = new T.MeshStandardMaterial({ color: 0x101010 });
  const surface = new T.MeshStandardMaterial({ color: 0x333333, roughness: 0.52 });
  const white = new T.MeshBasicMaterial({ color: 0xffffff });
  const baseShape = new RoundedBoxGeometry(width + 0.19, 0.1, depth + 0.19, 4, 0.08);
  const insetShape = new RoundedBoxGeometry(width + 0.08, 0.11, depth + 0.08, 4, 0.07);
  const buttonShape = new RoundedBoxGeometry(width, 0.26, depth, 5, 0.12);
  const path = new T.Shape();
  path.moveTo(-0.51, -0.095);
  for (const [x, y] of [
    [0.13, -0.095],
    [-0.12, -0.41],
    [0.02, -0.55],
    [0.53, 0],
    [0.02, 0.55],
    [-0.12, 0.41],
    [0.13, 0.095],
    [-0.51, 0.095],
  ]) {
    path.lineTo(x, y);
  }
  path.closePath();
  const glyph = new T.ShapeGeometry(path);
  const pads = [-1, 1].map((direction) => {
    const base = new T.Group();
    base.position.set(direction * padOffset, 0, projectZ);
    group.add(base);
    shadow(base, 3.1, 3.5, 0.58).position.y = 0.009;
    const border = new T.Mesh(baseShape, frame);
    border.position.y = 0.05;
    const inset = new T.Mesh(insetShape, rim);
    inset.position.y = 0.085;
    const top = new T.Mesh(buttonShape, surface);
    top.position.y = 0.245;
    const arrow = new T.Mesh(glyph, white);
    arrow.position.y = 0.132;
    arrow.rotation.x = -Math.PI / 2;
    arrow.rotation.z = direction < 0 ? Math.PI : 0;
    top.add(arrow);
    base.add(border, inset, top);
    return { direction, top };
  });
  const ray = new T.Raycaster();
  return {
    position: group.position,
    hit(pointer: T.Vector2, camera: T.Camera) {
      ray.setFromCamera(pointer, camera);
      return pads.find(({ top }) => ray.intersectObject(top, false).length)?.direction ?? 0;
    },
    update(dt: number, held: number, animate: boolean) {
      let lift = 0;
      pads.forEach(({ direction, top }) => {
        const pressed = held === direction;
        const target = pressed ? 0.042 : 0.245;
        top.position.y = animate ? T.MathUtils.damp(top.position.y, target, pressed ? 32 : 17, dt) : target;
        if (pressed) lift = top.position.y + 0.13;
      });
      return lift;
    },
  };
}
