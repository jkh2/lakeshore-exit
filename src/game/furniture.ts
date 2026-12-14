import type { Surfaces } from "./shore";
import { batch } from "./batch";
import { grove, bakeShade } from "./grove";
import * as THREE from "three";
import { rng } from "./world";
import { COAST, dunesAt, shoreAt } from "./geography";

export function shade(parent: THREE.Object3D) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!,
    grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "#ffffffff");
  grad.addColorStop(0.45, "#ffffffbb");
  grad.addColorStop(1, "#ffffff00");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -10,
  });
  return batch(parent, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
}

export function beachFurniture(
  scene: THREE.Scene,
  lite: boolean,
  night: boolean,
  clock: THREE.IUniform<number>,
  renderer: THREE.WebGLRenderer,
  maps: Surfaces,
) {
  const props = new THREE.Group();
  scene.add(props);
  const r = rng(130);
  const timber = new THREE.MeshStandardMaterial({
    roughness: 0.79,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -12,
  });
  const cuboids = batch(props, new THREE.BoxGeometry(), timber),
    box = cuboids.place;
  const poles = batch(props, new THREE.CylinderGeometry(0.5, 0.5, 1, 8), timber),
    pole = poles.place;
  const shadows = shade(props),
    lights = batch(props, new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const chalk = "#fbf4df",
    red = "#ec3922",
    wood = "#a4815c",
    metal = "#344356";
  // Asphalt cycleway and concrete promenade, with a broken center stripe.
  for (const walk of [true, false]) {
    const width = walk ? 2.8 : 6.12;
    const g = new THREE.PlaneGeometry(width, 380, 1, 48).rotateX(-Math.PI / 2);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) * width) / 4.8, (uv.getY(i) * 380) / 4.8);
    const path = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        map: maps.get(walk ? "concrete_pavement_02" : "asphalt_02"),
        normalMap: walk || lite ? null : maps.get("asphalt_02-normal"),
        normalScale: new THREE.Vector2(0.52, 0.52),
        roughness: walk ? 0.92 : 0.76,
        polygonOffset: true,
        polygonOffsetUnits: -10,
        polygonOffsetFactor: 0,
      }),
    );
    path.position.set(walk ? 3.5 : 7.96, walk ? 0.07 : 0.08, 0);
    path.receiveShadow = true;
    props.add(path);
  }
  box(4.84, 0.079, 0, 0.16, 0.018, 380, chalk);
  box(10.87, 0.079, 0, 0.16, 0.018, 380, chalk);
  for (let z = -187; z <= 187; z += 5) {
    box(7.85, 0.083, z, 0.11, 0.018, 2, "#efbc5c");
    box(3.44, 0.073, z, 2.6, 0.013, 0.04, metal);
  }
  for (let z = -173; z < 180; z += 22) {
    const x = 1.6;
    pole(x, 2.68, z, 0.13, 5.36, 0.13, metal);
    pole(x, 0.36, z, 0.28, 0.71, 0.28, metal);
    box(x + 0.55, 5.32, z, 1.34, 0.11, 0.14, metal);
    box(x + 1, 5.25, z, 0.74, 0.14, 0.34, metal);
    lights.place(x + 1, 5.16, z, 0.62, 0.06, 0.28, night ? "#ffe3a3" : "#c5b49a");
    for (const side of [-1, 1]) box(13, 0.32, z + 2 + side, 0.49, 0.6, 0.085, metal);
    for (let i = 0; i < 4; i++) box(12.81 + 0.13 * i, 0.65, z + 2, 0.119, 0.065, 2.5, wood);
    for (let i = 0; i < 3; i++) box(12.73, 0.79 + 0.15 * i, z + 2, 0.078, 0.13, 2.5, wood, -0.14);
  }
  // Plank walks into the cove. Neither path enters the jump target.
  for (const z of [-60, 49]) {
    for (let i = 0; i < 160; i++) {
      box(
        11.1 + i * 0.235,
        0.096,
        z,
        0.224,
        0.085,
        2.45,
        ["#af9270", "#bca586", "#a78f73", "#b19979"][Math.floor(r() * 4)]!,
      );
    }
  }
  // Low revetment around the promontory. Follow the same vertices as
  // the lake mesh so the stonework meets the water around tight corners.
  for (let i = 1; i < COAST.length; i++) {
    const [z, x] = COAST[i]!,
      [prevZ, prevX] = COAST[i - 1]!;
    if (prevZ < -345 || z > -145) continue;
    const dx = x - prevX,
      dz = z - prevZ;
    const length = Math.hypot(dx, dz),
      yaw = Math.atan2(dx, dz);
    const blocks = Math.ceil(length / 3.7);
    for (let k = 0; k < blocks; k++) {
      const t = (k + 0.5) / blocks;
      box(
        prevX + dx * t,
        0.21,
        prevZ + dz * t,
        1.2,
        0.8,
        length / blocks - 0.026,
        k % 3 ? "#938678" : "#837869",
        0,
        yaw,
      );
    }
  }
  for (let z = -201; z > -327; z -= 18) {
    pole(1.6, 2.6, z, 0.16, 5.2, 0.16, metal);
    lights.place(1.6, 5.24, z, 0.55, 0.4, 0.55, night ? "#ffe3a3" : "#d1cdc3");
  }
  // A pop-up sun shelter outside the painted rings.
  for (const x of [37, 42]) for (const z of [39, 44]) pole(x, 1.35, z, 0.075, 2.7, 0.075, chalk);
  for (const s of [-1, 1]) {
    box(39.5 + s * 1.37, 3.07, 41.5, 2.93, 0.08, 5.6, "#1f6385", -s * 0.36);
    box(39.5 + s * 2.74, 2.46, 41.5, 0.064, 0.27, 5.6, "#fbac30");
    box(39.5, 2.46, 41.5 + s * 2.75, 5.5, 0.27, 0.064, "#fbac30");
  }
  box(39.5, 0.82, 42, 3.6, 0.09, 1.2, chalk);
  for (const x of [38, 41]) box(x, 0.42, 42, 0.09, 0.8, 1, metal);
  // Two raised lifeguard seats with red sun roofs and ladders.
  for (const [x, z] of [
    [121, -72],
    [116, 62],
  ] as const) {
    for (const side of [-1, 1]) {
      for (const end of [-1, 1])
        box(x + side * 0.99, 1.36, z + end * 0.9, 0.15, 2.84, 0.15, chalk, side * 0.16);
      pole(x - 0.45, 3.7, z + side * 0.93, 0.1, 2.2, 0.1, chalk);
      box(x, 3.45, z + side * 1.04, 2.55, 0.09, 0.09, chalk);
      box(x - 1.6, 1.38, z + side * 0.56, 0.11, 2.97, 0.11, chalk, -0.41);
      box(x + 0.5, 3.07, z + side * 0.82, 0.094, 0.8, 0.1, chalk);
    }
    for (let i = 1; i <= 7; i++) box(x - 2.15 + i * 0.113, 0.346 * i, z, 0.21, 0.086, 1.22, wood);
    box(x, 2.71, z, 2.55, 0.18, 2.36, chalk);
    box(x, 2.98, z, 0.99, 0.39, 1.89, red);
    box(x - 0.46, 3.32, z, 0.14, 0.65, 1.89, chalk);
    box(x, 4.82, z, 2.8, 0.135, 2.8, red, 0.054);
    box(x + 1.31, 2.35, z, 0.12, 0.8, 1.82, red);
    box(x + 1.39, 2.35, z, 0.05, 0.62, 0.19, chalk);
    box(x + 1.39, 2.35, z, 0.05, 0.19, 0.62, chalk);
  }
  // Windsock at the boundary, pointing downwind.
  pole(108, 3.37, 18, 0.119, 6.74, 0.119, "#ddd6c4");
  pole(108, 0.31, 18, 0.45, 0.53, 0.45, red);
  const sock = new THREE.Group();
  sock.position.set(108, 6.7, 18);
  props.add(sock);
  for (let i = 0; i < 7; i++) {
    const segment = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49 - 0.047 * (i + 1), 0.49 - 0.047 * i, 0.48, 14, 1, true),
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: i % 2 ? chalk : "#ff4b16" }),
    );
    segment.rotation.z = Math.PI / 2;
    segment.position.x = -(i + 0.5) * 0.48;
    sock.add(segment);
  }
  // Glacial rock armoring at both ends of the beach.
  const riprap = batch(props, new THREE.DodecahedronGeometry(0.62, 0), timber);
  for (const z of [-137, 138]) {
    for (let i = 0; i < (lite ? 90 : 225); i++) {
      const p = z + (r() - 0.5) * 9,
        x = shoreAt(p) - 32 + r() * 37,
        s = 1 + r() * 2.6;
      riprap.place(
        x,
        0.23 + r() * 0.4,
        p,
        s,
        0.8 + r() * 2,
        s,
        ["#796c62", "#988d78", "#807b72", "#675d52"][Math.floor(r() * 4)]!,
        r(),
        r() * 6,
        r(),
      );
    }
  }
  riprap.draw();
  if (!lite) {
    // Ragged patches of marram, with individual tapered blades near the pilot.
    const blades = new THREE.BufferGeometry(),
      pos: number[] = [],
      colors: number[] = [];
    const tone = new THREE.Color();
    for (let i = 0; i < 490; i++) {
      const z = r() * 246 - 123,
        x = dunesAt(z) - r() * 8;
      if (Math.min(Math.abs(z - 49), Math.abs(z + 60)) < 2.2) continue;
      shadows.place(x, 0.064, z, 2.45, 1, 1.67, "#342f20");
      for (let k = 0; k < 32; k++) {
        const bx = x + r() * 1.5 - 0.75,
          bz = z + r() * 1.3 - 0.65,
          angle = r() * 6.28;
        const dx = 0.036 * Math.sin(angle),
          dz = 0.036 * Math.cos(angle);
        pos.push(
          bx - dx,
          0.04,
          bz - dz,
          bx + dx,
          0.04,
          bz + dz,
          bx + r() * 0.35,
          0.22 + r() * 0.65,
          bz + r() * 0.42 - 0.21,
        );
        tone.setHSL(0.122 + r() * 0.105, 0.3 + r() * 0.24, 0.29 + r() * 0.19);
        colors.push(0.06, 0.073, 0.014, 0.1, 0.095, 0.01, tone.r, tone.g, tone.b);
      }
    }
    blades.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    blades.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const reeds = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    reeds.onBeforeCompile = (s) => {
      s.uniforms.wind = clock;
      s.vertexShader =
        "uniform float wind;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
     float gust=sin(wind*2.1+position.z*.66+position.x*.46);
     transformed.x-=position.y*position.y*(.32+.37*gust);
     transformed.z+=position.y*.14*sin(wind*3.+position.x*1.8);`,
        );
    };
    props.add(new THREE.Mesh(blades, reeds));
  }
  grove(props, lite, clock);
  cuboids.draw();
  poles.draw();
  shadows.draw();
  lights.draw();
  bakeShade(renderer, props, lite, night);
  return (t: number, camera: THREE.Camera) => {
    sock.rotation.y = Math.sin(t * 1.5) * 0.1 + 0.055 * Math.sin(t * 4);
    sock.rotation.z = 0.14 + 0.08 * Math.sin(t * 3.1);
    props.visible = camera.position.lengthSq() < (lite ? 570 : 1350) ** 2;
  };
}
