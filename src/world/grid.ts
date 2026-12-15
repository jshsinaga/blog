import * as T from 'three';
import { places, spacing } from './places';

// All intersections share one plane. Screen-space derivatives keep distant
// lines thin and fade them before they start aliasing near the horizon.
export function grid(scene: T.Scene) {
  const uniforms = {
    time: { value: 0 },
    dark: { value: 0 },
    stops: { value: [] as number[] },
    player: { value: new T.Vector2() },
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
      uniform float time,dark,motion;
      uniform vec2 player;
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
        vec2 grid=pos/1.15;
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
        float power=max(pulse,nearKey*.47);

        // A disk in world space foreshortens with the floor. Only the
        // antialiasing width depends on the projected pixel size.
        float r=length(cell);
        float edge=max(.0001,fwidth(r)*.55);
        float radius=.016+power*.062;
        float node=1.-smoothstep(radius-edge,radius+edge,r);
        float ink=fade*(.109*line+node*(.19+power*.35)*min(1.,radius/edge));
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
