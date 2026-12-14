import * as THREE from "three";
import { COAST, shoreAt, dunesAt } from "./geography";
import { DZ_X, DZ_Z } from "./constants";
import { rng } from "./world";
import { beachFurniture } from "./furniture";

export function surfaces(aniso: number) {
  const loader = new THREE.TextureLoader();
  const maps = new Map<string, THREE.Texture>();
  function get(name: string) {
    let tex = maps.get(name);
    if (!tex) {
      tex = loader.load(`${import.meta.env.BASE_URL}textures/surface/${name}.webp`);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (!name.endsWith("-normal")) tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = aniso;
      maps.set(name, tex);
    }
    return tex;
  }
  return {
    get,
    dispose() {
      maps.forEach((t) => t.dispose());
    },
  };
}
export type Surfaces = ReturnType<typeof surfaces>;

// The first coordinate is distance up from the water, the second distance
// down from the dune edge. Keep both interpolations on the same cross-sections.
function strand() {
  const pos: number[] = [],
    uv: number[] = [],
    bounds: number[] = [],
    index: number[] = [];
  const rows = [
    ...new Set([
      ...COAST.map((p) => p[0]).filter((z) => z >= -345 && z < 208),
      ...Array.from({ length: 277 }, (_, i) => i * 2 - 344),
    ]),
  ].sort((a, b) => a - b);
  const count = 32;
  for (let j = 0; j < rows.length; j++) {
    const z = rows[j]!,
      front = shoreAt(z),
      back = dunesAt(z);
    for (let i = 0; i <= count; i++) {
      const x = THREE.MathUtils.lerp(-80, front, i / count),
        k = pos.length / 3;
      pos.push(x, 0.048, z);
      uv.push(x / 6, -z / 6);
      bounds.push(front - x, x - Math.min(back, 400));
      if (i && j) index.push(k - count - 2, k - 1, k, k - count - 2, k, k - count - 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("beach", new THREE.Float32BufferAttribute(bounds, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// Trails of alternating heel and toe impressions, two parallel tire tracks
// and their raised edges. One packed mask covers the entire beach.
function traces() {
  const c = document.createElement("canvas");
  c.width = c.height = 2048;
  const g = c.getContext("2d")!,
    random = rng(1123);
  g.fillStyle = "#aaaaaa";
  g.fillRect(0, 0, c.width, c.height);
  g.scale(12, 8);
  g.translate(0, 128);
  for (let trail = 0; trail < 29; trail++) {
    const along = trail < 17;
    const from = along ? -110 + random() * 110 : 19;
    const across = along ? 30 + random() * 101 : -94 + random() * 184;
    const bend = random() * 2 - 1;
    for (let k = 0; k < 160; k++) {
      const s = k * 0.76,
        t = across + Math.sin(k * 0.043 + trail) * 3 + bend * s * 0.26 + (k % 2 ? 0.105 : -0.105);
      const x = along ? t : s + from,
        z = along ? s + from : t;
      if (x < dunesAt(z) || x > shoreAt(z) - 2 || random() < 0.085) continue;
      g.save();
      g.translate(x, z);
      g.rotate((along ? 0 : -Math.PI / 2) + 0.1 * (k % 2 ? 1 : -1) + random() * 0.11);
      for (const sign of [1, -1]) {
        g.fillStyle = sign > 0 ? "#fff7" : "#211c18c4";
        g.beginPath();
        g.ellipse(0.025 * sign, 0.068, 0.064, 0.092, 0, 0, Math.PI * 2);
        g.ellipse(0.025 * sign, -0.068, 0.047, 0.062, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
  for (const offset of [0, 1.69]) {
    for (let j = 0; j < 1100; j++) {
      const z = -114 + j * 0.208,
        x = shoreAt(z) - 17 + Math.sin(z * 0.09) * 0.86 + offset;
      g.fillStyle = j % 2 ? "#4b392950" : "#4b392934";
      g.fillRect(x, z, 0.29, 0.2);
      g.fillStyle = "#fff4";
      g.fillRect(x + 0.29, z, 0.06, 0.2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  return t;
}

export function createBeach(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  maps: Surfaces,
  lite: boolean,
  clock: THREE.IUniform<number>,
  night: boolean,
) {
  const sand = maps.get("coast_sand_02"),
    lawn = maps.get("grass_ground");
  const prints = lite ? null : traces();
  const material = new THREE.MeshStandardMaterial({
    map: sand,
    normalMap: lite ? null : maps.get("coast_sand_02-normal"),
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -7,
  });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      lawn: { value: lawn },
      traces: { value: prints },
      beachTime: clock,
      center: { value: new THREE.Vector2(DZ_X, DZ_Z) },
    });
    s.vertexShader =
      "attribute vec2 beach; varying vec4 strandData;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
  strandData=vec4(position.xz,beach);`,
      );
    s.fragmentShader =
      `varying vec4 strandData;
  uniform sampler2D lawn,traces;
  uniform float beachTime;
  uniform vec2 center;
  float softBand(float x,float r,float w){
    float pixel=min(1.7,fwidth(x))*.47+.012;
    return 1.-smoothstep(w-pixel,w+pixel,abs(x-r));
  }
  ` +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
   vec2 p=strandData.xy;
   vec2 q=mat2(.82,.57,-.57,.82)*p;
   float up=strandData.z;
   float dist=length(vViewPosition);
   vec3 grains=texture2D(map,vMapUv).rgb;
   grains=mix(grains,texture2D(map,q*.097).rgb,.16+.51*smoothstep(7.,60.,dist));
   float coarse=mix(texture2D(map,q*.018).g,texture2D(map,p*.009).g,.5);
   float mottling=texture2D(map,p*.0067).r;
   vec3 turf=texture2D(lawn,q*.17).rgb;
   float edge=strandData.w + (coarse-.21)*16. + (grains.r-.25)*4.;
   float grass=1.-smoothstep(-4.,1.5,edge);
   // A feathered margin against the underlying aerial imagery.
   float fade=max((p.y-170.)/37.,(-p.x-42.)/37.);
   if(fade>.05+min(1.,coarse*3.))discard;
   float lap=sin(p.y*.25+beachTime*1.1)*.48+sin(p.y*.73+beachTime*2.)*.31;
   float wet=1.-smoothstep(2.,10.,up+lap+coarse*6.);
   float wash=1.-smoothstep(0.,1.4,up+lap);
   vec3 dry=mix(vec3(.81,.58,.31),grains*vec3(2.1,2.32,2.5),.57);
   dry*=.63+coarse*.98+mottling*.57;
   vec3 sandTint=dry*mix(vec3(1.),vec3(.48,.44,.39),wet);
   sandTint=mix(sandTint,vec3(.12,.215,.20),wash*.61);
   #ifdef USE_NORMALMAP
    float track=texture2D(traces,vec2(p.x*12.,(p.y+128.)*8.)/2048.).r;
    sandTint*=1.+(track-.6667)*.85;
   #endif
   vec3 lawnColor=mix(turf,texture2D(lawn,p*.067).rgb,.49)*vec3(.58,1.09,.59)*(.76+mottling*1.5);
   lawnColor=mix(lawnColor,lawnColor*vec3(1.5,1.19,.85),smoothstep(-14.,0.,edge));
   vec3 ground=mix(sandTint,lawnColor,grass);
   // Follow the inside of the coast around the planetarium. A paved apron
   // and the trail spur connect the steps to the lakefront path.
   if(p.y< -147.){
     float north=smoothstep(147.,161.,-p.y);
     float plaza=length(p-vec2(96.,-293.));
     float path=min(max(abs(p.x-6.6)-4.5,p.y+190.),max(abs(p.y+289.)-5.,p.x-97.));
     float edgeM=min(up-7.,min(plaza-37.,path));
     vec3 stone=vec3(.41,.385,.345)*(.71+grains.g*1.2);
     ground=mix(ground,mix(stone,lawnColor,smoothstep(-.18,.18,edgeM)),north);
   }
   // Pigment sits in the sand and shares its grain and normal. No floating rings.
   vec2 dz=p-center;
   float radius=length(dz);
   float worn=mix(.68,1.,smoothstep(.12,.34,grains.r));
   float segmented=smoothstep(.11,.14,abs(sin(atan(dz.y,dz.x)*4.)));
   float mark=softBand(radius,32.,.88)*mix(segmented,1.,smoothstep(220.,580.,dist));
   ground=mix(ground,vec3(1.54,1.58,1.52),mark*worn);
   ground=mix(ground,vec3(1.,.34,.008),softBand(radius,15.7,.74)*worn);
   ground=mix(ground,vec3(.94,.026,.008),softBand(radius,4.8,.54)*worn);
   float arrow=step(7.,dz.x)*step(dz.x,29.)*step(abs(dz.y),max(.65,step(24.,dz.x)*(29.-dz.x)*.64));
   ground=mix(ground,vec3(1.,.48,.009),worn*max(arrow,1.-smoothstep(1.45,1.6,radius)));
   diffuseColor.rgb=ground;
   float gloss=(wet*.55+wash*.27)*(1.-grass);
   `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
    roughnessFactor=max(.15,roughnessFactor-gloss);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
     totalEmissiveRadiance+= (mark*vec3(.27)+vec3(.49,.162,.02)*(arrow+softBand(radius,15.7,.74))+vec3(.52,.02,.01)*softBand(radius,4.8,.54))*smoothstep(25.,150.,dist);`,
        );
  };
  if (prints) material.addEventListener("dispose", () => prints.dispose());
  const land = new THREE.Mesh(strand(), material);
  land.receiveShadow = true;
  scene.add(land);
  return beachFurniture(scene, lite, night, clock, renderer, maps);
}
