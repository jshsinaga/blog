import * as T from 'three';

// Soft contact shadows tie the objects to the continuous floor.
function falloff() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const fill = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  fill.addColorStop(0, '#000c');
  fill.addColorStop(0.48, '#0005');
  fill.addColorStop(1, '#0000');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}
let shade: T.CanvasTexture;
export function shadow(parent: T.Object3D, w: number, d: number, opacity: number) {
  const plane = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      map: (shade ??= falloff()),
      transparent: true,
      depthWrite: false,
      opacity,
    }),
  );
  parent.add(plane);
  plane.rotation.x = -Math.PI / 2;
  return plane;
}
