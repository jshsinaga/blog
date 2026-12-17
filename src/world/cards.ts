import * as T from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { cardWidth, cardX, places } from './places';
import { shadow } from './models';

// Each section stays on one sheet. Its resting pose belongs to the grid,
// while the reading pose is a plane parallel to the camera.
export function createCards(scene: T.Scene, container: HTMLElement) {
  const renderer = new CSS3DRenderer({ element: container });
  const layer = new T.Scene();
  const material = new T.MeshStandardMaterial({ roughness: 0.9, fog: false });
  const paper = new T.BoxGeometry();
  const local = new T.Vector3();
  const frustum = new T.Frustum();
  const clip = new T.Matrix4();
  let viewportHeight = 1;

  const cards = Array.from(container.querySelectorAll<HTMLElement>('.sheet'), (sheet, i) => {
    const face = new CSS3DObject(sheet);
    const section = sheet.querySelector('section')!;
    const preview = sheet.querySelector<HTMLButtonElement>('button.preview')!;
    const body = new T.Mesh(paper, material);
    const shade = shadow(scene, 12, 1.55, 0.3);
    const home = new T.Object3D();
    home.position.z = places[i].cardZ;
    home.rotation.y = i % 2 === 0 ? 0.34 : -0.34;
    const normal = new T.Vector3(0, 0, 1).applyQuaternion(home.quaternion);
    shade.rotation.order = 'YXZ';
    shade.rotation.y = home.rotation.y;
    shade.position.set(0, 0.01, home.position.z);
    scene.add(body);
    layer.add(face);
    return {
      face,
      section,
      preview,
      body,
      shade,
      home,
      normal,
      radius: 0,
      opacity: -1,
      progress: 0,
      reverse: false,
      width: 0,
      height: 0,
    };
  });
  return {
    setDark(dark: boolean) {
      material.color.setHex(dark ? 0x555555 : 0xd5d5d5);
    },
    resize(width: number, height: number) {
      renderer.setSize(width, height);
      viewportHeight = height;
      const aspect = width / height;
      cards.forEach((card, i) => {
        const { home, face, shade } = card;
        card.width = face.element.offsetWidth;
        card.height = face.element.offsetHeight;
        const scale = Math.min(cardWidth(aspect) / card.width, (aspect < 1 ? 4.15 : 5.8) / card.height);
        home.scale.setScalar(scale);
        home.position.x = shade.position.x = cardX(i, aspect);
        // Align the bottom edges on portrait screens, regardless of content height.
        const clearance = i < 2 ? 0.85 : 0.85 + 0.75 * T.MathUtils.smoothstep(aspect, 1, 1.25);
        home.position.y = (card.height * scale) / 2 + clearance;
        card.radius = Math.hypot(card.width, card.height) * scale / 2 + 2 * scale;
        shade.scale.x = (scale * card.width) / 10.6;
      });
    },
    setActive(active: number) {
      cards.forEach(({ face, section, preview }, i) => {
        const open = i === active;
        face.element.classList.toggle('reading', open);
        section.inert = !open;
        preview.hidden = open;
      });
    },
    render(camera: T.PerspectiveCamera, distance: number, target: number, step: number, level: number) {
      const visibility = 1 - T.MathUtils.smoothstep(Math.abs(level), 1, 4.8);
      const focal = (viewportHeight * camera.projectionMatrix.elements[5]) / 2;
      const top = camera.aspect <= 1 ? viewportHeight * 0.27 + 35 : viewportHeight * 0.31;
      const front = 5;
      let dim = 0;
      let inFlight = false;
      for (const card of cards) {
        const goal = card === cards[target] ? 1 : 0;
        const delta = T.MathUtils.clamp(goal - card.progress, -step, step);
        card.progress += delta;
        if (card.progress !== goal) inFlight = true;
        dim = Math.max(dim, card.progress);
      }
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const card of cards) {
        const { face, body, home, normal, shade } = card;
        const t = T.MathUtils.smoothstep(card.progress, 0, 1);
        local.copy(home.position).applyMatrix4(camera.matrixWorldInverse);
        const depth = -local.z;
        // Keep the flight in front of the near plane, even after a U-turn.
        const start = Math.max(depth, distance * 0.85);
        const visible = T.MathUtils.smoothstep(depth / distance, 0.73, 1.11);
        const background = 1 - 0.65 * (dim - card.progress);
        const opacity = T.MathUtils.lerp(visible * background * visibility, 1, t);
        // Keep shadows independent of sheet visibility. A shadow can
        // still be in frame when its sheet is just outside the viewport.
        shade.material.opacity = 0.3 * (1 - t) * visibility;
        shade.visible = shade.material.opacity > 0;
        if (t === 0 || t === 1) card.reverse = normal.dot(camera.position) < normal.dot(home.position);
        const resting = t === 0 && start === depth;
        // CSS3D has no far clip. Only reject sheets outside the four
        // side planes so distant previews remain visible on the horizon.
        let hidden = opacity < 0.05;
        if (resting && !hidden) {
          for (let i = 0; i < 4; i++) {
            if (frustum.planes[i].distanceToPoint(home.position) < -card.radius) {
              hidden = true;
              break;
            }
          }
        }
        const nextOpacity = hidden ? 0 : opacity;
        if (nextOpacity !== card.opacity) {
          if (hidden || card.opacity <= 0) face.element.style.visibility = hidden ? 'hidden' : 'visible';
          if (!hidden) face.element.style.opacity = String(opacity);
          card.opacity = nextOpacity;
        }
        body.visible = !hidden && opacity === 1 && t < 1;
        if (hidden) continue;

        // A resting sheet has a fixed world transform. Round-tripping it
        // through the camera adds tiny differences to the CSS matrix.
        const blend = (t * start) / T.MathUtils.lerp(front, start, t);
        if (resting) {
          face.position.copy(home.position);
        } else {
          // Compensate for perspective so the projected center and size both
          // ease continuously, including if the player reverses mid-flight.
          local.z = -T.MathUtils.lerp(start, front, blend);
          // Pull toward the center a little faster than the sheet grows.
          local.x *= (1 - blend) * (1 - t);
          local.y = T.MathUtils.lerp(local.y, ((viewportHeight / 2 - top) * front) / focal, blend);
          face.position.copy(local).applyMatrix4(camera.matrixWorld);
        }
        const scale = T.MathUtils.lerp(home.scale.x, front / focal, blend);
        face.scale.setScalar(scale);
        face.quaternion.copy(home.quaternion);
        if (card.reverse) face.rotateY(Math.PI);
        face.quaternion.slerp(camera.quaternion, t);

        if (!body.visible) continue;
        body.position.copy(face.position);
        body.quaternion.copy(face.quaternion);
        body.scale.set(card.width, card.height, 2).multiplyScalar(scale);
        body.translateZ(-scale);
      }
      renderer.render(layer, camera);
      return inFlight;
    },
  };
}
