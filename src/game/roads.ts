import * as THREE from "three";
import type { Surfaces } from "./shore";
import paths from "./streets.json";
import { DRIVE, inLake } from "./geography";
import { batch } from "./furniture";

// A single set of center lines feeds the road surfaces, markings, sidewalk
// cuts and traffic. All coordinates are in the same space as the city lots.
function runs() {
  const result = [];
  for (const row of paths) {
    for (let i = 1; i + 3 < row.length; i += 2) {
      const x = row[i]!,
        z = row[i + 1]!,
        dx = row[i + 2]! - x,
        dz = row[i + 3]! - z;
      const length = Math.hypot(dx, dz);
      if (length < 0.1 || inLake(x + dx * 0.5, z + dz * 0.5)) continue;
      result.push({
        x,
        z,
        dx: dx / length,
        dz: dz / length,
        length,
        half: row[0]!,
        start: i === 1,
        end: i === row.length - 4,
      });
    }
  }
  const [x, z, x1, z1] = DRIVE;
  const length = Math.hypot(x1 - x, z1 - z);
  result.push({
    x,
    z,
    dx: (x1 - x) / length,
    dz: (z1 - z) / length,
    length,
    half: 12,
    start: false,
    end: false,
  });
  return result;
}
export const streets = runs();

function pavement(sidewalk: boolean, lite: boolean) {
  const position: number[] = [],
    surface: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (const { x, z, dx, dz, half, length, start, end } of streets) {
    if (lite && (length < 20 || (half === 6 && (z > 100 || z < -3350 || x < -2800)))) continue;

    const from = sidewalk ? (start ? 5.8 : -2) : -1;
    const to = length + (sidewalk ? (end ? -5.8 : 2) : 1);
    if (to <= from) continue;
    for (const side of sidewalk ? [-1, 1] : [1]) {
      const inner = sidewalk ? half - 0.06 : -half,
        outer = sidewalk ? half + 3.45 : half;
      const count = Math.ceil((to - from) / 65);
      for (let k = 0; k <= count; k++) {
        const s = from + ((to - from) * k) / count;
        for (const offset of [inner, outer]) {
          const across = side * offset;
          const wx = x + dx * s - dz * across,
            wz = z + dz * s + dx * across;
          position.push(wx, sidewalk ? 0.038 : 0.064, wz);
          uv.push(wx * 0.28, -wz * 0.28);
          surface.push(across, s, half, length);
          if (k > 0 && offset === outer) {
            const n = position.length / 3 - 1;
            if (side === 1) idx.push(n - 3, n - 2, n, n - 3, n, n - 1);
            else idx.push(n - 3, n, n - 2, n - 3, n - 1, n);
          }
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("road", new THREE.Float32BufferAttribute(surface, 4));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

const paint = `
 vec4 lane=roadCoords;
 float s=lane.y;
 float halfWidth=lane.z;
 float side=abs(lane.x);
 float curb=halfWidth-side;
 float longitudinal=min(s,lane.w-s);
 float distanceM=length(vViewPosition);
 float streetFade=1.-smoothstep(460.,1350.,distanceM);
 float crack=texture2D(map,roadWorld*.044).r;
 vec3 second=texture2D(map,mat2(.09,.063,-.063,.09)*roadWorld).rgb;
 vec3 tarmac=mix(diffuseColor.rgb,second,clamp(.23+crack*2.,.26,.75));
 float track=1.-smoothstep(.04,.72,abs(abs(side-3.2)-.86));
 tarmac*=vec3(.85,.94,1.01)*(.86+.89*crack-.21*track-.27*(1.-smoothstep(0.,.43,curb)));
 float through=step(15.,longitudinal);
 float dash=1.-step(3.,mod(s,9.));
 float drive=step(11.,halfWidth);
 float white=through*max(line(curb-.38,.085),step(8.,halfWidth)*dash*line(side-5.23,.09));
 float yellow=through*line(side-.14,.071);
 if(drive>.5){
   white=max(line(curb-.5,.1),dash*max(line(side-4.4,.09),line(side-7.6,.09)));
   yellow=line(side-1.2,.1);
   tarmac=mix(tarmac,vec3(.25,.225,.18),1.-smoothstep(.68,.78,side));
 }else if(lane.w>40.){
   float zebra=step(10.,longitudinal)*step(longitudinal,13.45)*step(.34,curb);
   white=max(white,zebra*line(fract(lane.x*.94)-.5,.26));
   white=max(white,step(.01,lane.x)*line(longitudinal-14.72,.21));
 }
 float wear=clamp(.42+diffuseColor.r*3.,.42,.97);
 tarmac=mix(tarmac,vec3(.83,.48,.071),yellow*wear*streetFade);
 tarmac=mix(tarmac,vec3(.84,.84,.78),white*wear*streetFade);
 diffuseColor.rgb=tarmac;
`;
const walk = `
 float s=roadCoords.y;
 float halfWidth=roadCoords.z;
 float curb=abs(roadCoords.x)-halfWidth;
 float side=abs(roadCoords.x);
 float longitudinal=min(s,roadCoords.w-s);
 float distanceM=length(vViewPosition);
 vec2 coord=vec2(curb,s);
 vec3 slabs=texture2D(map,coord/5.21).rgb*1.36;
 float joint=1.-smoothstep(.0,.037,min(abs(fract((curb-.36)*.65)-.5),abs(fract(s*.63)-.5)));
 slabs*=1.-joint*.34*(1.-smoothstep(44.,140.,distanceM));
 slabs=mix(vec3(.45,.41,.36),slabs,smoothstep(.19,.26,curb));
 slabs*=1.-.44*line(curb-.26,.025);
 vec2 dots=fract(coord*13.)-.5;
 float pad=step(longitudinal,9.8)*step(9.,longitudinal)*step(curb,1.52);
 slabs=mix(slabs,vec3(.79,.36,.04)*(.79+.24*step(.3,length(dots))),pad);
 diffuseColor.rgb=slabs;
`;

export function createRoads(scene: THREE.Scene, maps: Surfaces, lite: boolean, night: boolean) {
  const network = new THREE.Group();
  scene.add(network);
  for (const sidewalk of [false, true]) {
    const mat = new THREE.MeshStandardMaterial({
      map: maps.get(sidewalk ? "concrete_pavement_02" : "asphalt_02"),
      normalMap: lite || sidewalk ? null : maps.get("asphalt_02-normal"),
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: sidewalk ? 0.93 : 0.78,
      polygonOffset: true,
      polygonOffsetFactor: 0,
      polygonOffsetUnits: sidewalk ? -5 : -7,
    });
    mat.customProgramCacheKey = () => `pavement-${sidewalk}-${night}`;
    mat.onBeforeCompile = (shader) => {
      const vars = "varying vec4 roadCoords; varying vec2 roadWorld;\n";
      shader.vertexShader =
        "attribute vec4 road;" +
        vars +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nroadCoords=road;roadWorld=position.xz;",
        );
      shader.fragmentShader =
        vars +
        `
   float line(float coord,float w){
     float aa=min(.32,.5*fwidth(coord))+.001;
     return 1.-smoothstep(w-aa,w+aa,abs(coord));
   }
   ` +
        shader.fragmentShader
          .replace(
            "#include <map_fragment>",
            "#include <map_fragment>\n" + (sidewalk ? walk : paint),
          )
          .replace(
            "#include <emissivemap_fragment>",
            night
              ? `
     float along=mod(s-19.+17.,34.)-17.;
     float pool=exp(-.016*(along*along+(side-halfWidth)*(side-halfWidth)));
     totalEmissiveRadiance=vec3(.23,.11,.042)*pool;
   `
              : "#include <emissivemap_fragment>",
          );
    };
    const mesh = new THREE.Mesh(pavement(sidewalk, lite), mat);
    mesh.receiveShadow = true;
    network.add(mesh);
  }
  const detail = new THREE.Group();
  network.add(detail);
  const fittings = batch(
    detail,
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ roughness: 0.54, metalness: 0.4 }),
  );
  const lights = batch(network, new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  for (const { x, z, dx, dz, length, half } of streets) {
    if (length < 49 || (lite && half < 8)) continue;
    for (let s = 19; s < length - 12; s += 34) {
      for (const sign of [-1, 1]) {
        const px = x + s * dx - sign * dz * (half + 0.59),
          pz = z + s * dz + sign * dx * (half + 0.59);
        const yaw = Math.atan2(-dz, dx);
        if (!lite) {
          fittings.place(px, 4, pz, 0.133, 8, 0.133, "#4d565b");
          fittings.place(px, 0.5, pz, 0.34, 1, 0.34, "#373e41");
          fittings.place(
            px + dz * sign * 0.79,
            8,
            pz - dx * sign * 0.79,
            0.16,
            0.134,
            1.74,
            "#687076",
            0,
            yaw,
          );
        }
        if (night)
          lights.place(
            px + dz * sign * 1.55,
            7.94,
            pz - dx * sign * 1.55,
            0.55,
            0.24,
            0.9,
            "#ffe6b0",
            0,
            yaw,
          );
      }
    }
  }
  fittings.draw();
  lights.draw();
  return (camera: THREE.Camera) => {
    detail.visible = camera.position.y < 235 && camera.position.x < 0;
    network.visible = camera.position.y < (lite ? 1700 : 3800);
  };
}
