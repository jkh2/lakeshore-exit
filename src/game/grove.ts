import * as THREE from "three";
import { batch } from "./batch";
import { rng, SUN_DIR } from "./world";

// Sprays of individual leaves. Shared across thousands of differently tilted
// clusters, including the horizontally oriented ones seen from a parachute.
function leafSpray() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!,
    r = rng(611);
  g.translate(128, 128);
  for (let b = 0; b < 47; b++) {
    const angle = r() * Math.PI * 2,
      length = Math.sqrt(r()) * 98;
    const x = Math.cos(angle) * length,
      y = Math.sin(angle) * length;
    g.strokeStyle = "#423820";
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(x * 0.35, y * 0.7, x, y);
    g.stroke();
    for (let j = 0; j < 25; j++) {
      const t = 0.47 + r() * 0.59,
        u = x * t + (r() - 0.5) * 36,
        v = y * t + (r() - 0.5) * 39;
      const shade = Math.round(75 + r() * 103 + t * 67);
      g.fillStyle = "rgb(" + shade + "," + shade + "," + Math.round(shade * 0.86) + ")";
      g.beginPath();
      g.ellipse(u, v, 2.7 + r() * 4.6, 2 + r() * 1.55, angle + r() * 2 - 1, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function grove(parent: THREE.Group, lite: boolean, clock: THREE.IUniform<number>) {
  const r = rng(4166);
  const wood = new THREE.MeshStandardMaterial({ roughness: 1 });
  const bark = batch(parent, new THREE.CylinderGeometry(0.32, 0.56, 1, 6), wood);
  const crowns = new THREE.MeshStandardMaterial({
    map: leafSpray(),
    roughness: 1,
    alphaTest: 0.245,
    side: THREE.DoubleSide,
    emissive: "#152009",
    emissiveIntensity: 0.42,
  });
  crowns.onBeforeCompile = (s) => {
    s.uniforms.breeze = clock;
    s.vertexShader =
      "uniform float breeze;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
   vec3 anchor=instanceMatrix[3].xyz;
   transformed.x+=.026*(uv.y+.4)*sin(1.87*breeze+anchor.z*.31+anchor.y*.56);
   transformed.y+=.017*sin(breeze*2.7+anchor.x*.82+uv.x);`,
      );
  };
  // Bow the sprays in two directions so a low, grazing view still has thickness.
  const spray = new THREE.PlaneGeometry(1, 1, 3, 3);
  const pos = spray.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i);
    pos.setZ(i, 0.108 - 0.47 * (x * x + y * y) + 0.048 * Math.sin(i * 4.1));
  }
  spray.computeVertexNormals();
  const leaves = batch(parent, spray, crowns);
  const up = new THREE.Vector3(0, 1, 0),
    dir = new THREE.Vector3();
  const matrix = new THREE.Quaternion(),
    angles = new THREE.Euler(0, 0, 0, "YXZ");
  function branch(a: THREE.Vector3, b: THREE.Vector3, w: number) {
    dir.subVectors(b, a);
    const length = dir.length();
    angles.setFromQuaternion(matrix.setFromUnitVectors(up, dir.normalize()));
    bark.place(
      (a.x + b.x) * 0.5,
      (a.y + b.y) * 0.5,
      (a.z + b.z) * 0.5,
      w,
      length,
      w,
      "#5e4d3f",
      angles.z,
      angles.y,
      angles.x,
    );
  }
  const tint = new THREE.Color();
  function cottonwood(x: number, z: number, scale: number) {
    const tone = 0.192 + r() * 0.064;
    const fork = new THREE.Vector3(x + r() * 0.48, scale * 3.1, z - r() * 0.3);
    branch(new THREE.Vector3(x, 0, z), fork, 0.49 * scale);
    for (let i = 0; i < 9; i++) {
      const a = 2.39996 * i + r() * 0.43,
        reach = scale * (i < 6 ? 2 + r() * 1.12 : r() * 1.45);
      const tip = new THREE.Vector3(
        x + Math.cos(a) * reach,
        (4.65 + i * 0.39 + r() * 0.78) * scale,
        z + Math.sin(a) * reach,
      );
      const elbow = fork.clone().lerp(tip, 0.45);
      elbow.y -= scale * r() * 0.94;
      branch(fork, elbow, 0.19 * scale);
      branch(elbow, tip, 0.12 * scale);
      for (let j = 0; j < (lite ? 6 : 14); j++) {
        const b = r() * Math.PI * 2,
          spread = r() * 1.42 * scale,
          dy = r() * 2.8 - 1.2;
        const w = (2.8 + r() * 1.6) * scale;
        tint.setHSL(
          tone + r() * 0.032,
          0.34 + r() * 0.22,
          0.245 + i * 0.02 + dy * 0.056 + r() * 0.105,
        );
        leaves.place(
          tip.x + Math.cos(b) * spread,
          tip.y + dy * scale,
          tip.z + Math.sin(b) * spread,
          w,
          w * 0.88,
          w,
          "#" + tint.getHexString(),
          r() * Math.PI,
          b,
          j % 4 === 0 ? Math.PI * 0.47 : r() * 1.4 - 0.58,
        );
      }
    }
  }
  for (let z = -169; z < 168; z += 14 + r() * 9) cottonwood(-4 - r() * 5, z, 0.86 + r() * 0.56);
  for (let i = 0; i < (lite ? 18 : 42); i++)
    cottonwood(-17 - r() * 43, r() * 336 - 168, 0.68 + r() * 0.86);
  for (const z of [-145, -121, -80, -31, 17, 74, 102, 128, 148])
    cottonwood(16.7, z, 0.7 + r() * 0.35);
  for (let z = -207; z >= -322; z -= 21) {
    cottonwood(-4, z, 0.93 + r() * 0.41);
    if (z > -280) cottonwood(20, z, 0.82 + r() * 0.35);
  }
  bark.draw();
  leaves.draw();
}

// Project the beach geometry once when the sun preset changes. The city shadow
// atlas spans kilometres, so it cannot resolve railings or gaps between leaves.
export function bakeShade(
  renderer: THREE.WebGLRenderer,
  props: THREE.Group,
  lite: boolean,
  night: boolean,
) {
  const pass = new THREE.Scene(),
    camera = new THREE.Camera();
  const target = new THREE.WebGLRenderTarget(lite ? 512 : 1536, lite ? 896 : 2560, {
    depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const materials = new Map<THREE.Texture | null, THREE.ShaderMaterial>();
  const sources: THREE.InstancedMesh[] = [];
  props.traverse((o) => {
    if (
      !(o instanceof THREE.InstancedMesh) ||
      o.material.transparent ||
      o.material.isMeshBasicMaterial
    )
      return;
    const map = o.material.map as THREE.Texture | null;
    let m = materials.get(map);
    if (!m) {
      m = new THREE.ShaderMaterial({
        uniforms: { leaf: { value: map }, sun: { value: SUN_DIR } },
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `uniform vec3 sun;
      varying vec2 st;
      void main(){
       vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
       vec2 loc=p.xz-sun.xz*max(0.,p.y-.09)/max(.22,sun.y);
       st=uv;
       if(instanceMatrix[3].y<.18){gl_Position=vec4(-2.,-2.,0.,1.);return;}
       gl_Position=vec4((loc.x-60.)/120.,-(loc.y+75.)/275.,0.,1.);
      }`,
        fragmentShader: map
          ? `uniform sampler2D leaf;varying vec2 st;
       void main(){if(texture2D(leaf,st).a<.46)discard;gl_FragColor=vec4(.76);}`
          : "void main(){gl_FragColor=vec4(1.);}",
      });
      materials.set(map, m);
    }
    const copy = new THREE.InstancedMesh(o.geometry, m, o.count);
    copy.instanceMatrix.copy(o.instanceMatrix);
    copy.frustumCulled = false;
    pass.add(copy);
    sources.push(copy);
  });
  const prev = renderer.getRenderTarget(),
    clear = renderer.getClearColor(new THREE.Color()),
    alpha = renderer.getClearAlpha();
  const pending = renderer.shadowMap.needsUpdate;
  try {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(pass, camera);
  } finally {
    renderer.setRenderTarget(prev);
    renderer.setClearColor(clear, alpha);
    renderer.shadowMap.needsUpdate = pending;
    materials.forEach((m) => m.dispose());
    sources.forEach((o) => o.dispose());
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: { mask: { value: target.texture }, strength: { value: night ? 0.24 : 0.52 } },
    depthWrite: false,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -16,
    vertexShader: `varying vec2 vUv;
  void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform sampler2D mask;uniform float strength;
  void main(){vec2 d=vec2(.00054,.00037);
    float a=texture2D(mask,vUv).r*2.+texture2D(mask,vUv+d).r+texture2D(mask,vUv-d).r+
      texture2D(mask,vUv+vec2(d.x,-d.y)).r+texture2D(mask,vUv+vec2(-d.x,d.y)).r;
    gl_FragColor=vec4(.028,.054,.12,strength*a/6.);
  }`,
  });
  mat.addEventListener("dispose", () => target.dispose());
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(240, 550, 12, 28), mat);
  plane.position.set(60, 0.149, -75);
  plane.rotation.x = -Math.PI / 2;
  props.add(plane);
}
