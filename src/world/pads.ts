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
  // Both switches use the same four layers. Batch the pair per layer,
  // keeping the two top transforms independent for presses and picking.
  const directions = [-1, 1];
  const border = new T.InstancedMesh(baseShape, frame, 2);
  const inset = new T.InstancedMesh(insetShape, rim, 2);
  const top = new T.InstancedMesh(buttonShape, surface, 2);
  const arrows = new T.InstancedMesh(glyph, white, 2);
  group.add(border, inset, top, arrows);
  group.position.z = projectZ;
  const transform = new T.Matrix4();
  const heights = [0.245, 0.245];
  const flip = new T.Matrix4().makeRotationZ(Math.PI);

  function positionTop(i: number, y: number) {
    const x = directions[i] * padOffset;
    top.setMatrixAt(i, transform.makeTranslation(x, y, 0));
    transform.makeRotationX(-Math.PI / 2);
    if (directions[i] < 0) transform.multiply(flip);
    arrows.setMatrixAt(i, transform.setPosition(x, y + 0.132, 0));
  }

  directions.forEach((direction, i) => {
    const x = direction * padOffset;
    shadow(group, 3.1, 3.5, 0.58).position.set(x, 0.009, 0);
    border.setMatrixAt(i, transform.makeTranslation(x, 0.05, 0));
    inset.setMatrixAt(i, transform.makeTranslation(x, 0.085, 0));
    positionTop(i, heights[i]);
  });
  const ray = new T.Raycaster();
  return {
    position: group.position,
    hit(pointer: T.Vector2, camera: T.Camera) {
      ray.setFromCamera(pointer, camera);
      const id = ray.intersectObject(top, false)[0]?.instanceId;
      return id === undefined ? 0 : directions[id];
    },
    update(dt: number, held: number, animate: boolean) {
      let lift = 0;
      let changed = false;
      for (let i = 0; i < directions.length; i++) {
        const pressed = held === directions[i];
        const target = pressed ? 0.042 : 0.245;
        if (heights[i] !== target) {
          const y = animate ? T.MathUtils.damp(heights[i], target, pressed ? 32 : 17, dt) : target;
          heights[i] = Math.abs(y - target) < 0.00001 ? target : y;
          positionTop(i, heights[i]);
          changed = true;
        }
        if (pressed) lift = heights[i] + 0.13;
      }
      if (changed) {
        top.instanceMatrix.needsUpdate = arrows.instanceMatrix.needsUpdate = true;
        top.computeBoundingSphere();
        arrows.computeBoundingSphere();
      }
      return lift;
    },
  };
}
