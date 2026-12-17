import * as T from 'three';

// Recycle a small pool of dust motes. Each dot stays in world space after
// leaving the underside of Key, even when the camera changes direction.
export function makeTrails(scene: T.Scene) {
  const capacity = 40;
  const positions = new T.BufferAttribute(new Float32Array(capacity * 3), 3);
  const sizes = new T.BufferAttribute(new Float32Array(capacity), 1);
  positions.setUsage(T.DynamicDrawUsage);
  sizes.setUsage(T.DynamicDrawUsage);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('size', sizes);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { dark: { value: 0 }, pixels: { value: 1 } },
    vertexShader: `
      attribute float size;
      uniform float pixels;
      varying float opacity;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_PointSize = max(1., pixels * size * projectionMatrix[1][1] / gl_Position.w);
        opacity = min(1.,size*22.);
      }`,
    fragmentShader: `
      uniform float dark;
      varying float opacity;
      void main() {
        float radius = length(gl_PointCoord - .5);
        float alpha = 1. - smoothstep(.18,.5,radius);
        gl_FragColor = vec4(vec3(dark), alpha * opacity * .57);
      }`,
  });
  const dots = new T.Points(geometry, material);
  dots.frustumCulled = false;
  dots.visible = false;
  scene.add(dots);
  const pool = Array.from({ length: capacity }, () => ({
    position: new T.Vector3(),
    velocity: new T.Vector3(),
    life: 0,
    radius: 0,
  }));
  const previous = new T.Vector3();
  const origin = new T.Vector3();
  let index = 0,
    fraction = 0;
  function clear() {
    dots.visible = false;
    fraction = 0;
    for (const dot of pool) dot.life = 0;
  }
  function update(
    key: T.Object3D,
    dt: number,
    speed: number,
    airborne: boolean,
    dark: number,
    pixels: number,
  ) {
    if (!dots.visible && !airborne && !speed) return;
    if (!dots.visible) previous.copy(key.position);
    const rate = Math.max(airborne ? 24 : 0, speed * 21);
    fraction += rate * dt;
    // Interpolate along the step to avoid bunching dots on slower devices.
    while (fraction >= 1) {
      fraction--;
      const dot = pool[index++ % capacity];
      const side = Math.random() < 0.5 ? -1 : 1;
      dot.position.set(side * (0.25 + Math.random() * 0.29), -0.055, 0.44);
      origin.lerpVectors(key.position, previous, fraction / (rate * dt));
      dot.position.applyQuaternion(key.quaternion).add(origin);
      dot.velocity.set(side * (0.25 + Math.random()), Math.random() * 0.75, Math.random() * 0.5);
      dot.velocity.applyQuaternion(key.quaternion);
      dot.life = 1;
      dot.radius = 0.045 + Math.random() * 0.052;
    }
    previous.copy(key.position);
    let count = 0;
    for (const dot of pool) {
      if (dot.life <= 0) continue;
      dot.life -= dt / 0.49;
      dot.velocity.y -= 3.8 * dt;
      dot.position.addScaledVector(dot.velocity, dt);
      const { x, y, z } = dot.position;
      positions.setXYZ(count, x, Math.max(0.04, y), z);
      sizes.setX(count, dot.radius * Math.max(0, dot.life));
      count++;
    }
    dots.visible = count > 0;
    geometry.setDrawRange(0, count);
    positions.needsUpdate = sizes.needsUpdate = true;
    material.uniforms.dark.value = dark;
    material.uniforms.pixels.value = pixels;
  }
  return { update, clear };
}
