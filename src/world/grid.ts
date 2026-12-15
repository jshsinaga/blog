import * as T from 'three';
import { places, spacing } from './places';

// All intersections share one plane. Screen-space derivatives keep distant
// lines thin and fade them before they start aliasing near the horizon.
export function grid(scene: T.Scene) {
  const uniforms = {
    time: { value: 0 },
    startup: { value: 0 },
    dark: { value: 0 },
    stops: { value: [] as number[] },
    player: { value: new T.Vector2() },
    wave: { value: new T.Vector3(0, 0, -10) },
    motion: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 pos;
      void main(){
        // Move the ground under the camera, keeping the pattern in world space.
        vec4 point=modelMatrix*vec4(position,1.);
        point.xz+=cameraPosition.xz;
        pos=point.xz;
        gl_Position=projectionMatrix*viewMatrix*point;
      }`,
    fragmentShader: `
      varying vec2 pos;
      uniform float time,dark,motion,startup;
      uniform vec2 player;
      uniform vec3 wave;
      uniform float stops[${places.length}];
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
        vec2 grid=surface/1.15;
        vec2 id=floor(grid+.5);
        vec2 cell=abs(grid-id);
        vec2 unit=max(fwidth(grid),vec2(.0001));
        vec2 dist=cell/unit;
        float line=1.-smoothstep(.05,.96,min(dist.x,dist.y));
        float range=length(pos-cameraPosition.xz);
        float fade=1.-smoothstep(10.,40.,range);
        // Each intersection gets a staggered chance to light during a cycle.
        float t=time*motion+hash(id+11.)*7.;
        vec2 seed=id+floor(t/7.);
        float hold=1.+4.*hash(seed+53.);
        float phase=mod(t,7.);
        float pulse=step(.9,hash(seed))*smoothstep(0.,.17,phase)
                   *(1.-smoothstep(hold+.17,hold+.39,phase));
        float nearKey=1.-smoothstep(0.,1.85,length(id*1.15-player));
        float power=max(max(pulse,nearKey*.47),ring);

        // Light the grid outwards from Key. Tiny timing offsets let individual
        // intersections blink without flashing the entire floor.
        if (startup < 1.) {
          float front = startup * (22. + startup * 38.) - length(id * 1.15 - player);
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
        float radius=.016+power*.062;
        float node=1.-smoothstep(radius-edge,radius+edge,r);
        float ink=fade*((.109+.26*ring)*line+node*(.19+power*.35)*min(1.,radius/edge));
        vec2 pixel = unit*1.15;
        float route = path(vec2(pos.x,-pos.y), spacing*${places.length.toFixed(1)}, pixel);
        int stop = clamp(int(floor(-pos.y/spacing+.5)),1,${places.length});
        float x = stops[stop-1];
        float branch = path(vec2(pos.y+float(stop)*spacing, pos.x*sign(x)), abs(x), pixel.yx);
        ink += (route+branch)*fade;
        float paper=mix(1.,.078,dark);
        gl_FragColor=vec4(vec3(paper+ink*mix(-1.,.86,dark)),1.);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(200, 200), material);
  mesh.rotation.x = -Math.PI / 2;
  // The vertex shader positions the plane, independently of the CPU bounds.
  mesh.frustumCulled = false;
  scene.add(mesh);
  return uniforms;
}
