import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DZ_X, DZ_Z } from "./constants";
import {
  airliner as airlinerGeo,
  airlinerLights,
  contrail,
  lightPlane,
  propDisk,
} from "./aircraft";
import { streets } from "./roads";
import { DRIVE, dunesAt, shoreAt } from "./geography";
import { rng, SUN_DIR } from "./world";
import { createCrowd } from "./crowd";

// The city going about its evening: traffic on Lake Shore Drive and the streets, boats on the
// lake, airliners crossing over the water with contrails high above, light planes along the
// shore, and people on the beach and the lakefront trail.
// Vehicles move on the GPU: each instance has a start point and heading in its matrix and
// a speed, path length and phase in `aMove`, and the vertex shader slides it along its path
// from the clock, so thousands of cars cost no work per frame on the CPU.

type Rgb = readonly [number, number, number];

type Mover = {
  x: number;
  y: number;
  z: number;
  /** Heading: 0 travels toward -z (north), PI toward +z. */
  yaw: number;
  speed: number;
  /** Path length; the mover wraps back to the start, or turns around if `pingpong`. */
  span: number;
  phase: number;
  pingpong?: boolean;
  color?: THREE.Color;
};

/** People and umbrellas this close to the camera step out of the way: they aren't drawn. */
const PERSONAL_M = 2.4;

const MOVE_SHADER = /* glsl */ `
  uniform float uTime;
  attribute vec4 aMove;
  // Distance along the path, +1 going out or -1 coming back, and a size that grows from
  // nothing over the first and last stretch of a path that wraps, so nothing pops in or out.
  // People standing still have no speed and keep their size.
  vec3 moverAt() {
    float t = aMove.z + uTime * aMove.x;
    if (aMove.w > 0.5) {
      float f = fract(t / aMove.y * 0.5);
      return f < 0.5 ? vec3(aMove.y * f * 2.0, 1.0, 1.0) : vec3(aMove.y * (2.0 - f * 2.0), -1.0, 1.0);
    }
    float d = mod(t, aMove.y);
    if (aMove.x == 0.0) return vec3(d, 1.0, 1.0);
    return vec3(d, 1.0, smoothstep(0.0, 40.0, d) * (1.0 - smoothstep(aMove.y - 40.0, aMove.y, d)));
  }`;

/**
 * Patches a material so each instance slides along its local -z by its `aMove` path. With
 * `nearM`, an instance closer than that to the camera isn't drawn, so a replay camera set down
 * on the beach isn't left staring into someone's shirt.
 */
function moving<M extends THREE.Material>(
  mat: M,
  time: THREE.IUniform<number>,
  key: string,
  nearM = 0,
): M {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${MOVE_SHADER}`)
      .replace(
        "#include <beginnormal_vertex>",
        "#include <beginnormal_vertex>\nobjectNormal.xz *= moverAt().y;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         vec3 mv = moverAt();
         transformed *= mv.z;
         transformed.xz *= mv.y;
         transformed.z -= mv.x;`,
      );
    if (nearM > 0) {
      const near = "#include <common>\nvarying float vNear;";
      shader.vertexShader = shader.vertexShader.replace("#include <common>", near).replace(
        "#include <project_vertex>",
        `#include <project_vertex>
         vNear = distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, -mv.x, 1.0)).xyz, cameraPosition);`,
      );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", near)
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>\nif (vNear < ${nearM.toFixed(2)}) discard;`,
        );
    }
  };
  mat.customProgramCacheKey = () => `mover-${key}`;
  return mat;
}

/** A box with one shade on top and another on the sides, as RGBA vertex colors. */
function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  top: Rgb,
  side: Rgb = top,
  a = 1,
) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y, z);
  return paint(g, (face) => (face === 2 ? top : side), a);
}

/** RGBA vertex colors by face: a non-indexed box has faces +x, -x, +y, -y, +z, -z, 6 vertices each. */
function paint(g: THREE.BufferGeometry, color: (face: number) => Rgb, alpha: number) {
  const n = g.getAttribute("position").count;
  const c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const rgb = color(Math.floor(i / 6));
    c.set([rgb[0], rgb[1], rgb[2], alpha], i * 4);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 4));
  if (g.getAttribute("uv")) g.deleteAttribute("uv");
  return g;
}

/** A flat shape on the ground from `pts` (x, z, alpha), as a triangle fan around the first point. */
function decal(pts: readonly (readonly [number, number, number])[], y: number, rgb: Rgb) {
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    for (const p of [pts[0]!, pts[i]!, pts[i + 1]!]) {
      pos.push(p[0], y, p[1]);
      col.push(rgb[0], rgb[1], rgb[2], p[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  return g;
}

function merge(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  if (!g) throw new Error("life: geometry merge failed");
  return g;
}

/** One instanced mesh per part, all sharing the movers' paths. */
function fleet(
  root: THREE.Object3D,
  movers: readonly Mover[],
  parts: readonly { geo: THREE.BufferGeometry; mat: THREE.Material; tint?: boolean }[],
) {
  if (!movers.length) return;
  const move = new THREE.InstancedBufferAttribute(new Float32Array(movers.length * 4), 4);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const at = new THREE.Vector3();
  movers.forEach((v, i) =>
    move.setXYZW(i, v.speed, Math.max(v.span, 0.01), v.phase, v.pingpong ? 1 : 0),
  );
  for (const part of parts) {
    const geo = part.geo.clone();
    geo.setAttribute("aMove", move);
    const mesh = new THREE.InstancedMesh(geo, part.mat, movers.length);
    movers.forEach((v, i) => {
      q.setFromAxisAngle(up, v.yaw);
      mesh.setMatrixAt(i, m.compose(at.set(v.x, v.y, v.z), q, one));
      if (part.tint) mesh.setColorAt(i, v.color ?? new THREE.Color(1, 1, 1));
    });
    // Instances travel far from where their matrices put them.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
}

const pick = <T>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length)]!;
const hex = (h: string) => new THREE.Color(h);

const CAR_PAINT = [
  "#f2f3f4",
  "#f2f3f4",
  "#e9eaeb",
  "#16181b",
  "#16181b",
  "#22262b",
  "#9aa1a8",
  "#8b9197",
  "#5f666d",
  "#1e3354",
  "#7d1d1d",
  "#a8261f",
  "#2f4f3a",
  "#d9b23a",
].map(hex);
const SHIRTS = [
  "#e8463c",
  "#f2a33a",
  "#f4d35e",
  "#2f8fd8",
  "#1f4f8f",
  "#f4f4f2",
  "#2a2a2e",
  "#43a36b",
  "#d1497e",
  "#8a5bd6",
].map(hex);
const SKIN = ["#f1c7a1", "#e0ac84", "#c68a62", "#9a6440", "#6e4429"].map(hex);
const BRIGHT = [
  "#e8463c",
  "#f2a33a",
  "#f4d35e",
  "#2f8fd8",
  "#43a36b",
  "#d1497e",
  "#f4f4f2",
  "#18a3a8",
].map(hex);

export type Life = { pose: (camera: THREE.Camera) => void; update: (time: number) => void };

export function createLife(
  scene: THREE.Scene,
  opts: {
    coarse: boolean;
    night: boolean;
    /** The sunlight's color, which tints the contrails. */
    sunColor: string;
    onTop: (m: THREE.Material, k: number) => THREE.Material;
  },
): Life {
  const { coarse, night, onTop } = opts;
  const time = { value: 0 };
  const root = new THREE.Group();
  root.name = "life";
  scene.add(root);
  const r = rng(91);

  const solid = (key: string, side: THREE.Side = THREE.FrontSide, nearM = 0) =>
    moving(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side }),
      time,
      key,
      nearM,
    );
  // Cars sit a hair over the road, which is itself pulled forward in depth; keep them on top of it.
  const carMat = onTop(solid("car"), 4);
  const glowMat = (key: string) =>
    onTop(
      moving(
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
        time,
        key,
      ),
      6,
    );

  // ---- Vehicles ----
  const glass: Rgb = [0.18, 0.2, 0.23];
  const car = merge([
    box(1.8, 0.75, 4.4, 0, 0.58, 0, [1, 1, 1]),
    ...[-1.4, 1.4].map((z) =>
      paint(
        new THREE.CylinderGeometry(0.331, 0.331, 1.85, 10)
          .rotateZ(Math.PI / 2)
          .translate(0, 0.33, z)
          .toNonIndexed(),
        () => [0.026, 0.026, 0.03],
        1,
      ),
    ),
    box(1.68, 0.13, 3.18, 0, 1.01, 0.18, glass),
    box(1.6, 0.6, 2.3, 0, 1.27, 0.25, [1, 1, 1], glass),
  ]);
  const bus = merge([
    box(2.55, 2.9, 12, 0, 1.6, 0, [0.92, 0.93, 0.94], [0.92, 0.93, 0.94]),
    box(2.6, 0.9, 10.6, 0, 2.1, 0.2, [0.92, 0.93, 0.94], glass),
  ]);
  // Headlights throw a fan of warm light down the road; taillights glow red behind.
  const lights = (front: number, back: number) =>
    merge([
      decal(
        [
          [0, front, 0.55],
          [-1.1, front - 1, 0.5],
          [-3.6, front - 20, 0],
          [0, front - 22, 0],
          [3.6, front - 20, 0],
          [1.1, front - 1, 0.5],
        ],
        0.22,
        [1, 0.84, 0.6],
      ),
      box(1.7, 0.08, 0.35, 0, 0.75, front, [1, 0.93, 0.78], [1, 0.93, 0.78]),
      box(1.7, 0.08, 0.3, 0, 0.8, back, [1, 0.06, 0.04], [1, 0.06, 0.04]),
      decal(
        [
          [0, back, 0.35],
          [-1.2, back, 0.3],
          [0, back + 4, 0],
          [1.2, back, 0.3],
        ],
        0.21,
        [1, 0.08, 0.04],
      ),
    ]);
  const carLights = lights(-2.25, 2.25);
  const busLights = lights(-6.05, 6.05);

  const cars: Mover[] = [];
  const buses: Mover[] = [];
  const add = (m: Mover) => (r() < 0.03 ? buses : cars).push({ ...m, color: pick(r, CAR_PAINT) });

  // Lake Shore Drive: three lanes each way, northbound nearest the lake.
  const LSD_Z0 = DRIVE[1];
  const LSD_Z1 = DRIVE[3];
  const driveYaw = Math.atan2(DRIVE[2] - DRIVE[0], LSD_Z1 - LSD_Z0);
  const lanes: { x: number; north: boolean; speed: number }[] = [
    { x: -15.2, north: true, speed: 24 },
    { x: -12.0, north: true, speed: 27.5 },
    { x: -8.8, north: true, speed: 30 },
    { x: -20.8, north: false, speed: 30.5 },
    { x: -24.0, north: false, speed: 27 },
    { x: -27.2, north: false, speed: 23.5 },
  ];
  const lsdGap = coarse ? 150 : 72;
  for (const lane of lanes) {
    const span = LSD_Z1 - LSD_Z0;
    for (let s = r() * 40; s < span; s += lsdGap * (0.35 + r() * 1.3)) {
      add({
        x: lane.x + 18 + (lane.north ? DRIVE[2] : DRIVE[0]),
        y: 0.07,
        z: lane.north ? LSD_Z1 : LSD_Z0,
        yaw: driveYaw + (lane.north ? 0 : Math.PI),
        speed: lane.speed,
        span,
        phase: s,
      });
    }
  }

  // The same center lines as the visible asphalt. Populate the longer
  // blocks; the mover shader fades each car at the ends of its run.
  for (const { x, z, dx, dz, length, half } of streets) {
    if (length < 93 || half === 12 || (coarse && half < 8 && (z > 100 || z < -3350 || x < -2800)))
      continue;
    const n = Math.floor(r() + (length * (half === 9 ? 1.65 : 1)) / (coarse ? 470 : 155));
    for (let k = 0; k < n; k++) {
      const back = r() < 0.5;
      const d = back ? -1 : 1;
      const offset = d * (half === 9 && r() < 0.37 ? 6.72 : 2.9);
      add({
        x: x + (back ? dx * length : 0) - dz * offset,
        z: z + (back ? dz * length : 0) + dx * offset,
        y: 0.075,
        yaw: Math.atan2(-dx * d, -dz * d),
        speed: (half === 9 ? 12 : 9) + r() * 3,
        span: length,
        phase: r() * length,
      });
    }
  }

  // Cars tucked against the curb add a stationary reference for speed.
  if (!coarse) {
    const parked: Mover[] = [];
    for (const { x, z, dx, dz, length, half } of streets) {
      if (half !== 6 || length < 78 || r() > 0.27) continue;
      const sign = r() < 0.5 ? -1 : 1;
      for (let s = 18 + r() * 6; s < length - 18; s += 7.2) {
        if (r() < 0.41) continue;
        parked.push({
          x: x + dx * s - dz * sign * 4.85,
          z: z + dz * s + dx * sign * 4.85,
          y: 0.082,
          yaw: Math.atan2(-dx * sign, -dz * sign),
          speed: 0,
          phase: 0,
          span: 1,
          color: pick(r, CAR_PAINT),
        });
      }
    }
    fleet(root, parked, [{ geo: car, mat: carMat, tint: true }]);
  }
  fleet(root, cars, [
    { geo: car, mat: carMat, tint: true },
    ...(night ? [{ geo: carLights, mat: glowMat("car-lights") }] : []),
  ]);
  fleet(root, buses, [
    { geo: bus, mat: carMat },
    ...(night ? [{ geo: busLights, mat: glowMat("bus-lights") }] : []),
  ]);

  // ---- Boats ----
  const white: Rgb = [0.95, 0.96, 0.96];
  const motor = merge([
    box(2.4, 1, 7, 0, 0.4, 0, white),
    box(1.2, 1, 1.2, 0, 0.4, -3.9, white),
    box(1.8, 0.9, 2.2, 0, 1.3, 0.6, white, [0.25, 0.3, 0.35]),
  ]);
  const tour = merge([
    box(7, 2.4, 30, 0, 0.7, 0, white),
    box(6.2, 2.2, 22, 0, 3, 1.5, white, [0.2, 0.24, 0.3]),
    box(5.6, 1.8, 12, 0, 5, 3, white, [0.2, 0.24, 0.3]),
  ]);
  const sailGeo = (() => {
    const sail = new THREE.BufferGeometry();
    sail.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 1.6, -0.6, 0, 12.5, -0.4, 0, 1.6, 3.6], 3),
    );
    sail.setAttribute("normal", new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
    paint(sail, () => [0.97, 0.96, 0.92], 1);
    const jib = new THREE.BufferGeometry();
    jib.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 1.4, -3.8, 0, 11.5, -0.7, 0, 1.4, -0.9], 3),
    );
    jib.setAttribute("normal", new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
    paint(jib, () => [0.95, 0.95, 0.93], 1);
    return merge([
      box(2, 0.9, 8, 0, 0.35, 0, white),
      box(0.12, 12, 0.12, 0, 6.5, -0.6, [0.7, 0.7, 0.72]),
      sail,
      jib,
    ]);
  })();
  const wake = (len: number, half: number, stern: number) =>
    merge([
      decal(
        [
          [0, stern, 0.55],
          [-half * 0.5, stern + 1, 0.5],
          [-half * 4, stern + len, 0],
          [half * 4, stern + len, 0],
          [half * 0.5, stern + 1, 0.5],
        ],
        0.25,
        [0.92, 0.96, 0.97],
      ),
      decal(
        [
          [0, stern, 0.6],
          [-half, stern + 0.5, 0.55],
          [-half * 0.6, stern + len * 0.6, 0],
          [half * 0.6, stern + len * 0.6, 0],
          [half, stern + 0.5, 0.55],
        ],
        0.27,
        [0.97, 0.99, 1],
      ),
    ]);
  const foamMat = moving(
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    time,
    "wake",
  );

  const motors: Mover[] = [];
  const sails: Mover[] = [];
  const tours: Mover[] = [];
  const boatN = coarse ? 0.5 : 1;
  // Open water: east of the lighthouse breakwater, which is the farthest thing out from shore.
  const OPEN_X = 2050;
  const offshore = (x: number, yaw: number, len: number) => {
    const end = x - Math.sin(yaw) * len;
    return x + Math.max(0, OPEN_X - Math.min(x, end));
  };
  for (let i = 0; i < Math.round(18 * boatN); i++) {
    const north = r() < 0.5;
    const yaw = (north ? 0 : Math.PI) + (r() - 0.5) * 0.24;
    const span = 9000;
    motors.push({
      // Start far enough back that each crossing passes the beach.
      x: offshore(OPEN_X + r() * 3200, yaw, span),
      y: 0.35,
      z: north ? 4500 : -4500,
      yaw,
      speed: 9 + r() * 8,
      span,
      phase: r() * span,
      color:
        r() < 0.75 ? hex("#ffffff") : pick(r, [hex("#1f3a66"), hex("#a8261f"), hex("#262a30")]),
    });
  }
  for (let i = 0; i < Math.round(22 * boatN); i++) {
    const yaw = r() * Math.PI * 2;
    sails.push({
      x: offshore(OPEN_X + 200 + r() * 3000, yaw, 1600),
      y: 0.3,
      z: -4200 + r() * 7000,
      yaw,
      speed: 2.5 + r() * 2.5,
      span: 1600,
      phase: r() * 350,
      pingpong: true,
    });
  }
  // Closer in, boats run up and down the shore past the beach, outside Monroe Harbor's wall
  // and south of Navy Pier and the lighthouse breakwater, and sailboats tack off the beach.
  for (let i = 0; i < Math.round(8 * boatN); i++) {
    const north = i % 2 === 0;
    const span = 5500;
    motors.push({
      x: 900 + r() * 950,
      y: 0.35,
      z: north ? 3000 : 3000 - span,
      yaw: north ? 0 : Math.PI,
      speed: 8 + r() * 7,
      span,
      phase: r() * span,
      color: r() < 0.7 ? hex("#ffffff") : pick(r, [hex("#1f3a66"), hex("#a8261f")]),
    });
  }
  for (let i = 0; i < Math.round(14 * boatN); i++) {
    const yaw = r() * Math.PI * 2;
    const span = 300 + r() * 400;
    // Keep each tack inside the bay: east of the harbor wall, clear of the beach.
    const x = 450 + r() * 1300;
    const z = -900 + r() * 3600;
    const ex = x - Math.sin(yaw) * span;
    const ez = z - Math.cos(yaw) * span;
    if (ex < 450 || ex > 1850 || ez < -1000 || ez > 3000) continue;
    sails.push({
      x,
      y: 0.3,
      z,
      yaw,
      speed: 2.5 + r() * 2.5,
      span,
      phase: r() * span * 2,
      pingpong: true,
    });
  }
  // Lake cruises run between Navy Pier and Museum Campus, inside the lighthouse breakwater.
  for (let i = 0; i < 2; i++) {
    tours.push({
      x: 1000 + i * 130,
      y: 0.4,
      z: -2900,
      yaw: Math.PI,
      speed: 5.5,
      span: 3600,
      phase: i * 3600,
      pingpong: true,
    });
  }
  fleet(root, motors, [
    { geo: motor, mat: solid("motor"), tint: true },
    { geo: wake(38, 1.2, 3.6), mat: foamMat },
  ]);
  fleet(root, sails, [{ geo: sailGeo, mat: solid("sail", THREE.DoubleSide) }]);
  fleet(root, tours, [
    { geo: tour, mat: solid("tour") },
    { geo: wake(70, 3.4, 15), mat: foamMat },
  ]);

  // ---- Aircraft ----
  const jetMat = moving(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.3 }),
    time,
    "jet",
  );
  const liveryMat = moving(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 }),
    time,
    "livery",
  );
  const navMat = moving(
    new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    time,
    "nav",
  );
  const airliner = airlinerGeo();
  const LIVERY = ["#1d3f8f", "#c8202f", "#0f6e8c", "#e2a400", "#5b2a86", "#1f7a44", "#20242b"].map(
    hex,
  );
  // Arrivals come in low off the lake toward O'Hare and Midway; departures climb out east; a
  // few run north and south along the shore. Paths are 60 km long, staggered so one is usually
  // somewhere over the lakefront.
  const jets: Mover[] = [
    { x: 30000, y: 1250, z: -2600, yaw: Math.PI / 2, speed: 95, span: 60000, phase: 0 },
    {
      x: -30000,
      y: 2200,
      z: 5000,
      yaw: -Math.PI / 2 - 0.05,
      speed: 130,
      span: 60000,
      phase: 20000,
    },
    { x: 30000, y: 1700, z: -9000, yaw: Math.PI / 2 + 0.03, speed: 110, span: 60000, phase: 40000 },
    { x: -30000, y: 3200, z: 12000, yaw: -Math.PI / 2, speed: 160, span: 60000, phase: 8000 },
    { x: 30000, y: 1500, z: 2500, yaw: Math.PI / 2 - 0.02, speed: 100, span: 60000, phase: 52000 },
    { x: 6000, y: 2600, z: -30000, yaw: Math.PI, speed: 140, span: 60000, phase: 30000 },
    { x: 3500, y: 3900, z: 30000, yaw: 0.04, speed: 150, span: 60000, phase: 14000 },
    { x: -30000, y: 950, z: -6000, yaw: -Math.PI / 2 + 0.04, speed: 88, span: 60000, phase: 46000 },
  ];
  // High overhead, cruising between the coasts with contrails behind.
  const cruisers: Mover[] = [
    { x: 70000, y: 10600, z: -26000, yaw: Math.PI / 2 + 0.38, speed: 235, span: 150000, phase: 0 },
    {
      x: -70000,
      y: 11200,
      z: 9000,
      yaw: -Math.PI / 2 + 0.22,
      speed: 250,
      span: 150000,
      phase: 62000,
    },
    { x: 26000, y: 10900, z: 70000, yaw: -0.36, speed: 240, span: 150000, phase: 104000 },
  ];
  for (const j of [...jets, ...cruisers]) j.color = pick(r, LIVERY);
  for (const list of [jets, cruisers]) {
    fleet(root, list, [
      { geo: airliner.body, mat: jetMat },
      { geo: airliner.colors, mat: liveryMat, tint: true },
      ...(night ? [{ geo: airlinerLights(), mat: navMat }] : []),
    ]);
  }
  const trailTint = new THREE.Color(opts.sunColor).lerp(new THREE.Color(1, 1, 1), 0.55);
  if (night) trailTint.multiplyScalar(0.62);
  fleet(root, cruisers, [
    {
      geo: contrail(2600),
      mat: moving(
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          color: trailTint,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        }),
        time,
        "contrail",
      ),
    },
  ]);
  // Light planes up and down the lakefront corridor, a thousand-odd feet over the water.
  const small = lightPlane();
  const flyers: Mover[] = [
    { x: 900, y: 330, z: 4000, yaw: 0, speed: 52, span: 16000, phase: 0, pingpong: true },
    {
      x: 1500,
      y: 450,
      z: -12000,
      yaw: Math.PI,
      speed: 48,
      span: 16000,
      phase: 9000,
      pingpong: true,
    },
    { x: 2200, y: 380, z: 4000, yaw: 0, speed: 55, span: 16000, phase: 21000, pingpong: true },
    {
      x: 1200,
      y: 520,
      z: -12000,
      yaw: Math.PI,
      speed: 50,
      span: 16000,
      phase: 27000,
      pingpong: true,
    },
  ];
  for (const l of flyers) l.color = pick(r, LIVERY);
  fleet(root, flyers, [
    { geo: small.body, mat: jetMat },
    { geo: small.colors, mat: liveryMat, tint: true },
    {
      geo: propDisk(),
      mat: moving(
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
        time,
        "prop",
      ),
    },
  ]);

  // ---- People ----
  const skinPart = merge([
    paint(
      new THREE.SphereGeometry(0.129, 8, 6)
        .scale(0.91, 1.12, 1)
        .translate(0, 1.58, 0)
        .toNonIndexed(),
      () => [1, 1, 1],
      1,
    ),
    box(0.13, 0.8, 0.13, -0.11, 0.4, 0, [1, 1, 1]),
    box(0.13, 0.8, 0.13, 0.11, 0.4, 0, [1, 1, 1]),
    box(0.1, 0.55, 0.1, -0.29, 1.12, 0, [1, 1, 1]),
    box(0.1, 0.55, 0.1, 0.29, 1.12, 0, [1, 1, 1]),
  ]);
  const clothesPart = merge([
    paint(
      new THREE.CylinderGeometry(0.252, 0.21, 0.62, 9)
        .scale(1, 1, 0.66)
        .translate(0, 1.15, 0)
        .toNonIndexed(),
      () => [1, 1, 1],
      1,
    ),
    paint(
      new THREE.SphereGeometry(0.134, 8, 5, 0, Math.PI * 2, 0, 1.32)
        .translate(0, 1.604, 0)
        .toNonIndexed(),
      () => [0.13, 0.089, 0.064],
      1,
    ),
    box(0.42, 0.26, 0.24, 0, 0.74, 0, [0.35, 0.37, 0.42]),
  ]);
  // Lying on a towel: the same body tipped onto its back.
  const lie = (g: THREE.BufferGeometry) => {
    const c = g.clone();
    c.rotateX(-Math.PI / 2);
    c.translate(0, 0.12, -0.85);
    return c;
  };
  const towel = box(0.9, 0.02, 1.9, 0, 0.03, 0, [1, 1, 1]);
  // Alternate sewn panels with a curved profile and a scalloped valance.
  function panels(parity: number) {
    const vertices: number[] = [];
    for (let i = parity; i < 12; i += 2) {
      const point = (j: number, r: number, h: number) => {
        const a = ((i + j / 4) * Math.PI) / 6;
        return [r * Math.cos(a), h, r * Math.sin(a)];
      };
      for (let j = 0; j < 4; j++) {
        const a = point(j, 0.86, 2.304),
          b = point(j + 1, 0.86, 2.304);
        const c = point(j, 1.36, 2.008),
          d = point(j + 1, 1.36, 2.008);
        const hem = (k: number) => point(k, 1.36, 1.97 - 0.09 * Math.sin((Math.PI * k) / 4));
        vertices.push(
          0,
          2.49,
          0,
          ...b,
          ...a,
          ...a,
          ...b,
          ...d,
          ...a,
          ...d,
          ...c,
          ...c,
          ...d,
          ...hem(j + 1),
          ...c,
          ...hem(j + 1),
          ...hem(j),
        );
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    g.computeVertexNormals();
    return paint(g, () => [1, 1, 1], 1);
  }
  const parasol = merge([panels(1), box(0.052, 2.48, 0.052, 0, 1.24, 0, [0.78, 0.73, 0.65])]);
  const standing: Mover[] = [];
  const lying: Mover[] = [];
  const umbrellas: Mover[] = [];
  const keepClear = (x: number, z: number) =>
    x < dunesAt(z) + 4 ||
    x > shoreAt(z) - 5 ||
    Math.hypot(x - DZ_X, z - DZ_Z) < 48 ||
    (Math.abs(x - (DZ_X - 10)) < 22 && Math.abs(z - (DZ_Z - 2)) < 26);
  const person = (m: Omit<Mover, "color">, list = standing) =>
    list.push({ ...m, color: undefined });
  const n = coarse ? 0.5 : 1;
  for (let i = 0, made = 0; i < 400 && made < 60 * n; i++) {
    const x = 34 + r() * 112;
    const z = -102 + r() * 205;
    if (keepClear(x, z)) continue;
    person({ x, y: 0.05, z, yaw: r() * 6.28, speed: 0, span: 1, phase: 0 });
    made++;
  }
  for (let i = 0, made = 0; i < 400 && made < 50 * n; i++) {
    const x = 40 + r() * 100;
    const span = 30 + r() * 55;
    const z = -100 + span + r() * (202 - span);
    if (keepClear(x, z) || keepClear(x, z - span) || keepClear(x, z - span / 2)) continue;
    person({
      x,
      y: 0.05,
      z,
      yaw: 0,
      speed: 1.1 + r() * 0.5,
      span,
      phase: r() * span * 2,
      pingpong: true,
    });
    made++;
  }
  // Wading at the water's edge.
  for (let i = 0; i < 14 * n; i++) {
    const z = -106 + r() * 210;
    if (Math.abs(z - DZ_Z) < 30) continue;
    person({
      x: shoreAt(z) + 2 + r() * 22,
      y: -0.55,
      z,
      yaw: r() * 6.28,
      speed: 0,
      span: 1,
      phase: 0,
    });
  }
  // Runners and cyclists on the Lakefront Trail.
  for (let i = 0; i < 50 * n; i++) {
    const north = r() < 0.5;
    const bike = r() < 0.4;
    person({
      x: bike ? (north ? 8.7 : 5.9) + r() * 0.6 : (north ? 3.55 : 2.5) + r() * 0.45,
      y: 0.09,
      z: north ? 175 : -175,
      yaw: north ? 0 : Math.PI,
      speed: bike ? 5.5 + r() * 2 : 2.6 + r(),
      span: 350,
      phase: r() * 350,
    });
  }
  // Watching the landings from beside the tent.
  for (let i = 0; i < 9; i++) {
    const x = DZ_X - 33 + r() * 7;
    const z = DZ_Z + 33 + r() * 6;
    // Facing the target: local -z points along (DZ - here).
    person({
      x,
      y: 0.05,
      z,
      yaw: Math.atan2(x - DZ_X, z - DZ_Z) + (r() - 0.5) * 0.6,
      speed: 0,
      span: 1,
      phase: 0,
    });
  }
  // Small groups around the edge of the landing area, out to see who sticks it.
  for (const [gx, gz] of [
    [DZ_X + 5, DZ_Z - 56],
    [DZ_X + 32, DZ_Z - 47],
    [DZ_X - 4, DZ_Z + 57],
    [DZ_X + 36, DZ_Z + 45],
  ] as const) {
    for (let i = 0; i < 5; i++) {
      const x = gx + (r() - 0.5) * 7;
      const z = gz + (r() - 0.5) * 5;
      person({
        x,
        y: 0.05,
        z,
        yaw: Math.atan2(x - DZ_X, z - DZ_Z) + (r() - 0.5) * 0.7,
        speed: 0,
        span: 1,
        phase: 0,
      });
    }
  }
  for (let i = 0, made = 0; i < 300 && made < 34 * n; i++) {
    const x = 46 + r() * 80;
    const z = -102 + r() * 205;
    if (keepClear(x, z)) continue;
    const yaw = r() * 6.28;
    person({ x, y: 0.05, z, yaw, speed: 0, span: 1, phase: 0 }, lying);
    if (r() < 0.6)
      umbrellas.push({
        x: x + 1.4,
        y: 0,
        z: z - 0.4,
        yaw: 0,
        speed: 0,
        span: 1,
        phase: 0,
        color: pick(r, BRIGHT),
      });
    made++;
  }
  for (const p of standing) p.color = pick(r, SHIRTS);
  for (const p of lying) p.color = pick(r, BRIGHT);
  const skinTone = (list: Mover[]) => list.map((p) => ({ ...p, color: pick(r, SKIN) }));
  const pose = createCrowd(root, standing, SKIN, coarse);
  const throwM = 2.14 / Math.max(SUN_DIR.y, 0.24);
  const cast = umbrellas.map((p) => ({
    ...p,
    x: p.x - throwM * SUN_DIR.x,
    z: p.z - throwM * SUN_DIR.z,
  }));
  for (const [list, radius] of [
    [cast, 1.83],
    [lying, 0.8],
  ] as const) {
    const outline = Array.from({ length: 13 }, (_, i): [number, number, number] => [
      Math.cos((i * Math.PI) / 6) * radius,
      Math.sin((i * Math.PI) / 6) * radius * (list === cast ? 1 : 1.44),
      0,
    ]);
    const shadowGeo = decal([[0, 0, 0.73], ...outline], 0.077, [0.012, 0.008, 0.027]);
    const shadowMat = moving(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetUnits: -14,
      }),
      time,
      "contact",
      PERSONAL_M,
    );
    fleet(root, list, [{ geo: shadowGeo, mat: shadowMat }]);
  }
  const flesh = solid("flesh", THREE.FrontSide, PERSONAL_M);
  const cloth = solid("cloth", THREE.FrontSide, PERSONAL_M);
  fleet(root, skinTone(lying), [{ geo: lie(skinPart), mat: flesh, tint: true }]);
  fleet(root, lying, [
    { geo: lie(clothesPart), mat: cloth },
    { geo: towel, mat: cloth, tint: true },
  ]);
  const canopy = solid("umbrella", THREE.DoubleSide, PERSONAL_M);
  fleet(root, umbrellas, [
    { geo: parasol, mat: canopy },
    { geo: panels(0), mat: canopy, tint: true },
  ]);

  return {
    pose(camera) {
      pose(time.value, camera);
    },
    update(t) {
      time.value = t;
    },
  };
}
