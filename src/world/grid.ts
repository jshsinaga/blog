import * as T from 'three';
import { places, spacing } from './places';
import { cellSize, floorSpacing, halfWidth } from './floorLoop';

// All intersections share one plane. Screen-space derivatives keep distant
// lines thin and fade them before they start aliasing near the horizon.
export function grid(scene: T.Scene) {
  const uniforms = {
    hole: { value: new T.Vector2() },
    upper: { value: 0 },
    time: { value: 0 },
    startup: { value: 0 },
    dark: { value: 0 },
    stops: { value: [] as number[] },
    player: { value: new T.Vector2() },
    wave: { value: new T.Vector3(0, 0, -10) },
    motion: { value: 1 },
  };
  const planes = `
    uniform float upper;
    varying vec2 pos, lowerPos, upperZW;
    varying float clearance;
    const float floorSpacing = ${floorSpacing.toFixed(1)};
  `;
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      ${planes}
      void main(){
        // Move the ground under the camera, keeping the pattern in world space.
        vec4 point=modelMatrix*vec4(position,1.);
        // The grid fades out at 40 units. Keep the full span during a
        // drop so the lower plane can carry the upper floor's projection.
        point.xz *= mix(41. / 100., 1., upper);
        point.xz+=cameraPosition.xz;
        // Intersect each view ray with both parallel floors once per vertex.
        // Below the rim, the lower plane carries the same pattern to the horizon.
        point.y-=upper*floorSpacing;
        vec2 ray = (point.xz - cameraPosition.xz) / (cameraPosition.y - point.y);
        pos = point.xz + ray * point.y;
        lowerPos = pos + ray * floorSpacing;
        upperZW = (projectionMatrix * viewMatrix * vec4(pos.x, 0., pos.y, 1.)).zw;
        // The near side of the upper floor would otherwise block the camera.
        vec2 back = normalize(vec2(viewMatrix[0].z, viewMatrix[2].z));
        clearance = upper > 0. && cameraPosition.y > 0. ? dot(cameraPosition.xz - pos, back) - 5.2 : 1. - 2.*upper;
        gl_Position=projectionMatrix*viewMatrix*point;
      }`,
    fragmentShader: `
      ${planes}
      uniform float time,dark,motion,startup;
      uniform vec2 player, hole;
      uniform vec3 wave;
      uniform float stops[${places.length}];
      const float halfWidth = ${halfWidth.toFixed(2)};
      const float cellSize = ${cellSize.toFixed(2)};
      float edgeDistance(vec2 p) {
        vec2 d = abs(p - hole);
        return max(d.x,d.y) - halfWidth;
      }
      const float spacing = ${spacing.toFixed(1)};
      // Soft-edged dashes follow the center line and branch to each sheet.
      float path(vec2 p, float end, vec2 pixel) {
        float width = max(.032, pixel.x*.72);
        float line = 1.-smoothstep(width*.25,width+pixel.x*.55,abs(p.x));
        float dash = abs(fract(p.y + .5)-.5);
        float mask = 1.-smoothstep(.22,.29+pixel.y*.45,dash);
        return .26*line*mask*step(0.,p.y)*step(p.y,end);
      }
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main(){
        bool cut = clearance < 0.;
        // A giant landing sends a single expanding pulse through the grid.
        vec2 delta = pos - wave.xy;
        float age = time - wave.z;
        float ring = 0.;
        vec2 surface = pos;
        if (age < 1.25 && motion > 0.) {
          float radius = length(delta);
          float front = radius - age * 17.;
          ring = (1. - smoothstep(0., 1.9, abs(front))) * (1. - smoothstep(.2, 1.25, age));
          surface -= delta / max(radius, .01) * ring * .62;
        }
        // Trace the camera ray through the opening to the next floor.
        // Scale the pixel footprint too, before the grid jumps at the rim.
        float rim = edgeDistance(pos);
        float aa = max(.001, fwidth(rim) * .5);
        vec2 unit = max(fwidth(surface) / cellSize, vec2(.0001));
        vec2 lowerUnit = fwidth(lowerPos) / cellSize;
        if (rim < 0. || cut) {
          surface = lowerPos;
          unit = lowerUnit;
        }
        vec2 grid=surface/cellSize;
        vec2 id=floor(grid+.5);
        vec2 cell=abs(grid-id);
        vec2 dist=cell/unit;
        float line=1.-smoothstep(.05,.96,min(dist.x,dist.y));
        float range=length((cut ? surface : pos)-cameraPosition.xz);
        float fade=1.-smoothstep(10.,40.,range);
        // Each intersection gets a staggered chance to light during a cycle.
        float t=time*motion+hash(id+11.)*7.;
        vec2 seed=id+floor(t/7.);
        float hold=1.+4.*hash(seed+53.);
        float phase=mod(t,7.);
        float pulse=step(.9,hash(seed))*smoothstep(0.,.17,phase)
                   *(1.-smoothstep(hold+.17,hold+.39,phase));
        float nearKey=1.-smoothstep(0.,1.85,length(id*cellSize-player));
        float power=max(max(pulse,nearKey*.47),ring);

        // Light the grid outwards from Key. Tiny timing offsets let individual
        // intersections blink without flashing the entire floor.
        if (startup < 1.) {
          float front = startup * (22. + startup * 38.) - length(id * cellSize - player);
          float tick = front - hash(id + 17.) * 3.;
          float blink = smoothstep(0., 1., tick) * (1. - smoothstep(2., 5., tick));
          power = max(power, blink * .8);
          fade *= smoothstep(-2., 1., front);
          line *= 1. + blink * 1.3;
        }

        // A disk in world space foreshortens with the floor. Only the
        // antialiasing width depends on the projected pixel size.
        float r=length(cell);
        float edge=max(.0001,fwidth(r)*.55);
        float radius=.016+power*(rim < 0. && !cut ? .12 : .062);
        float node=1.-smoothstep(radius-edge,radius+edge,r);
        float ink=fade*((.109+.26*ring)*line+node*(.19+power*.35)*min(1.,radius/edge));
        float paper=mix(1.,.078,dark);
        float floorColor = paper + ink * mix(-1., .86, dark);
        bool solid = rim >= 0.;
        if (cut) {
          // Thin exposed edge of the upper grid.
          const float edgeWidth = .14;
          solid = -clearance < edgeWidth;
          floorColor = mix(.48, floorColor, smoothstep(0., edgeWidth, -clearance));
        } else if (rim < 0.) {
          float lip = edgeDistance(mix(pos, lowerPos, .16 / floorSpacing));
          solid = lip >= 0.;
          // The lower grid shares the surface palette. Only the cut edge
          // interrupts the lines visible through the opening.
          floorColor = mix(floorColor, paper, smoothstep(-aa, aa, lip));
        } else {
          vec2 pixel = unit*cellSize;
          float route = path(vec2(pos.x,-pos.y), spacing*${places.length.toFixed(1)}, pixel);
          int stop = clamp(int(floor(-pos.y/spacing+.5)),1,${places.length});
          float x = stops[stop-1];
          float branch = path(vec2(pos.y+float(stop)*spacing, pos.x*sign(x)), abs(x), pixel.yx);
          floorColor += (route+branch)*fade*mix(-1., .86, dark);
        }
        // During a drop the mesh is on the lower level. Restore the depth
        // of the upper surface and its lip wherever they block the view.
        gl_FragDepth = gl_FragCoord.z;
        if (upper > 0. && solid) {
          gl_FragDepth = .5 + .5 * upperZW.x / upperZW.y;
        }
        float edgeLight = 1. - smoothstep(.025, .025 + aa, abs(rim));
        gl_FragColor = vec4(vec3(mix(floorColor, .48, cut ? 0. : edgeLight * fade)), 1.);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(200, 200), material);
  mesh.rotation.x = -Math.PI / 2;
  // The vertex shader positions the plane, independently of the CPU bounds.
  mesh.frustumCulled = false;
  scene.add(mesh);
  return uniforms;
}
