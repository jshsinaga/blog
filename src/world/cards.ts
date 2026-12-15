import * as T from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { places } from './places';
import { shadow } from './models';

// The small sign stays in world space. The full, readable article opens
// separately so walking around it never turns the text away from the reader.
export function createCards(scene: T.Scene, container: HTMLElement) {
  const renderer = new CSS3DRenderer({ element: container });
  const layer = new T.Scene();
  const cards = Array.from(container.querySelectorAll<HTMLButtonElement>('.preview'), (button, i) => {
    const face = new CSS3DObject(button);
    const shade = shadow(scene, 7.6, 1.45, 0.3);
    const side = i % 2 === 0 ? -1 : 1;
    // Set the further pair a little higher so both rows read from Start.
    face.position.set(side * 3.7, i < 2 ? 1.78 : 3.95, places[i].z);
    face.rotation.y = -side * 0.19;
    const normal = new T.Vector3(0, 0, 1).applyQuaternion(face.quaternion);
    shade.rotation.order = 'YXZ';
    shade.rotation.y = face.rotation.y;
    shade.position.set(face.position.x, 0.01, face.position.z);
    layer.add(face);
    return { face, shade, normal, cardWidth: button.offsetWidth };
  });
  return {
    resize(width: number, height: number) {
      renderer.setSize(width, height);
      const portrait = width < height;
      cards.forEach(({ face, shade, cardWidth }) => {
        face.scale.setScalar((portrait ? 5.8 : 6.55) / cardWidth);
        face.position.x = Math.sign(face.position.x) * (portrait ? 3.15 : 3.7);
        shade.position.x = face.position.x;
      });
    },
    render(camera: T.Camera, active: number) {
      cards.forEach(({ face, shade, normal }, i) => {
        // Print the same label on the reverse of the fixed plane.
        face.element.classList.toggle('reverse', normal.dot(camera.position) < normal.dot(face.position));
        face.visible = shade.visible = i !== active;
      });
      renderer.render(layer, camera);
    },
  };
}
