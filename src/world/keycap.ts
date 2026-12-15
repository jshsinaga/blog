import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Loft rounded squares into a tapered shell. The final rings form the finger dish.
function shell() {
  const geometry = new T.BufferGeometry();
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const profile = [
    [0.64, 0.12, 0.125],
    [0.68, 0.12, 0.139],
    [0.696, 0.125, 0.17],
    [0.694, 0.125, 0.212],
    [0.562, 0.14, 0.746],
    [0.546, 0.14, 0.795],
    [0.523, 0.137, 0.827],
    [0.493, 0.132, 0.84],
    [0.46, 0.129, 0.843],
    [0.414, 0.121, 0.839],
    [0.35, 0.107, 0.829],
    [0.26, 0.09, 0.817],
    [0.165, 0.068, 0.808],
    [0.08, 0.032, 0.802],
    [0.001, 0.0005, 0.8],
  ];
  const segments = 10;
  const count = 4 * (segments + 1);
  profile.forEach(([r, corner, h], ring) => {
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      const cx = Math.sign(Math.cos(a + 0.5)) * (r - corner);
      const cz = Math.sign(Math.sin(a + 0.5)) * (r - corner);
      for (let j = 0; j <= segments; j++) {
        const t = a + ((j / segments) * Math.PI) / 2;
        const x = cx + corner * Math.cos(t),
          z = cz + corner * Math.sin(t);
        const i = vertices.length / 3;
        vertices.push(x, h, z);
        uv.push(0.5 + x / 1.4, 0.5 - z / 1.4);
        if (ring) {
          const next = (i + 1) % count ? i + 1 : i - count + 1;
          indices.push(i - count, i, next, next, next - count, i - count);
        }
      }
    }
  });
  for (let i = 1; i < count - 1; i++) {
    const end = vertices.length / 3 - count;
    indices.push(0, i, i + 1, end, end + i + 1, end + i);
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function legend(text: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6f6f6';
  ctx.fillRect(0, 0, 512, 512);
  ctx.font = '600 164px Figtree, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, 256, 309);
  ctx.fillStyle = '#292929';
  ctx.fillText(text, 256, 305);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function makeKey(scene: T.Scene) {
  const key = new T.Group();
  const cap = new T.Group();
  key.add(cap);
  scene.add(key);
  const normal = legend('Jo');
  const uppercase = legend('JO');
  const surface = new T.MeshStandardMaterial({ map: normal, roughness: 0.58 });
  cap.add(new T.Mesh(shell(), surface));
  const dark = new T.MeshStandardMaterial({ color: 0x151515, roughness: 0.46 });
  const base = new T.Mesh(new RoundedBoxGeometry(1.18, 0.186, 1.18, 3, 0.075), dark);
  base.position.y = 0.03;
  key.add(base);
  const eyes = [-1, 1].map((side) => {
    const eye = new T.Mesh(new T.SphereGeometry(1, 24, 16), dark);
    eye.scale.set(0.043, 0.098, 0.023);
    eye.position.set(side * 0.176, 0.469, 0.642);
    eye.rotation.x = -0.24;
    cap.add(eye);
    return eye;
  });
  return {
    key, cap, eyes,
    setCapsLock(on: boolean) {
      surface.map = on ? uppercase : normal;
    },
  };
}
