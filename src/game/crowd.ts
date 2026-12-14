import * as THREE from "three";
import { shade } from "./furniture";
import { along, joint } from "./stride";
import { rng, SUN_DIR } from "./world";

type Walker = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  span: number;
  phase: number;
  pingpong?: boolean;
  color?: THREE.Color;
};

// Drive the skeletons from the same absolute clock as the traffic. A replay can
// seek in either direction without retaining any previous frame's pose.
export function createCrowd(
  parent: THREE.Object3D,
  people: Walker[],
  skins: THREE.Color[],
  lite: boolean,
) {
  const group = new THREE.Group();
  parent.add(group);
  const random = rng(1017);
  const hair = ["#342527", "#482f22", "#18151b", "#9e6833", "#c8ad78"].map(
    (c) => new THREE.Color(c),
  );
  const ink = new THREE.Color("#182133"),
    ivory = new THREE.Color("#f5f0e2"),
    slate = new THREE.Color("#394966");
  const shadow = shade(group);
  const cast = people.map((p) => {
    shadow.place(0, 0, 0, 1, 1, 1, "#150e25");
    return {
      p,
      skin: skins[Math.floor(random() * skins.length)]!,
      cap: hair[Math.floor(random() * hair.length)]!,
      scale: 0.9 + 0.18 * random(),
      offset: random() * 6.28,
      shorts: random() < 0.66 ? ink : slate,
    };
  });
  const shadows = shadow.draw();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  const bikes = people.filter((p) => p.speed > 5).length;
  const rods = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.43, 0.54, 1, 6),
    mat,
    people.length * 16 + bikes * 10,
  );
  const rounds = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.5, 8, 5),
    mat,
    people.length * 9,
  );
  const wheels = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.32, 0.027, 5, 20).rotateY(Math.PI / 2),
    mat,
    bikes * 2,
  );
  group.add(rods, rounds, wheels);
  const batches = [rods, rounds, wheels, shadows];
  for (const m of batches) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, ink);
    m.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  }
  const body = new THREE.Object3D(),
    piece = new THREE.Object3D(),
    vertical = new THREE.Vector3(0, 1, 0),
    axis = new THREE.Vector3();
  const frustum = new THREE.Frustum(),
    clip = new THREE.Matrix4();
  const bounds = new THREE.Sphere(new THREE.Vector3(), 7);
  const hinge = { y: 0, f: 0 };
  const sunYaw = Math.atan2(SUN_DIR.x, SUN_DIR.z);
  const reach = Math.min(6, (1.6 * Math.hypot(SUN_DIR.x, SUN_DIR.z)) / Math.max(0.22, SUN_DIR.y));
  function draw(m: THREE.InstancedMesh, c: THREE.Color) {
    piece.updateMatrix();
    piece.matrix.premultiply(body.matrix);
    m.setMatrixAt(m.count, piece.matrix);
    m.setColorAt(m.count++, c);
  }
  // Local coordinates are sideways, height and forward (negative Z).
  function oval(x: number, y: number, f: number, w: number, h: number, d: number, c: THREE.Color) {
    piece.position.set(x, y, -f);
    piece.quaternion.identity();
    piece.scale.set(w, h, d);
    draw(rounds, c);
  }
  function link(
    x: number,
    y: number,
    f: number,
    xx: number,
    yy: number,
    ff: number,
    w: number,
    c: THREE.Color,
    depth = w,
  ) {
    axis.set(xx - x, yy - y, f - ff);
    piece.scale.set(w, axis.length() + 0.022, depth);
    piece.position.set((x + xx) * 0.5, (y + yy) * 0.5, -(f + ff) * 0.5);
    piece.quaternion.setFromUnitVectors(vertical, axis.normalize());
    draw(rods, c);
  }
  return (time: number, camera: THREE.Camera) => {
    const eye = camera.position;
    group.visible = eye.y < 650 && Math.abs(eye.x) < 900 && Math.abs(eye.z) < 900;
    if (!group.visible) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const m of batches) m.count = 0;
    for (const { p, skin, cap, scale, offset, shorts } of cast) {
      const s = along(time, p.speed, p.span, p.phase, !!p.pingpong);
      const x = p.x - Math.sin(p.yaw) * s,
        z = p.z - Math.cos(p.yaw) * s;
      const distance = (eye.x - x) ** 2 + (eye.y - p.y) ** 2 + (eye.z - z) ** 2;
      if (distance < 2.4 ** 2 || distance > (lite ? 340 : 670) ** 2) continue;
      bounds.center.set(x, p.y + 1, z);
      if (!frustum.intersectsSphere(bounds)) continue;
      const turn = p.pingpong && (time * p.speed + p.phase) % (2 * p.span) > p.span;
      const yaw = p.yaw + (turn ? Math.PI : 0);
      const bike = p.speed > 5,
        run = !bike && p.speed > 2,
        walk = p.speed > 0 && !bike;
      const size =
        scale *
        (p.speed > 0 && !p.pingpong
          ? THREE.MathUtils.smoothstep(Math.min(s, p.span - s), 0, 16)
          : 1);
      if (size < 0.01) continue;
      const near = distance < (lite ? 34 : 80) ** 2;
      const shirt = p.color ?? ivory;
      const angle = offset + time * (bike ? p.speed * 1.12 : run ? p.speed * 2.85 : p.speed * 4.7);
      const bob = Math.sin(time * 1.8 + offset);
      const hip = bike
        ? 1.005
        : walk
          ? 0.865 - (run ? 0.082 : 0.042) * Math.sin(angle) ** 2
          : 0.89 + 0.006 * bob;
      const lean = bike ? 0.385 : run ? 0.126 : 0.025 * bob;
      const shoulder = hip + (bike ? 0.378 : 0.521);
      body.position.set(x, p.y, z);
      body.rotation.y = yaw;
      body.scale.setScalar(size);
      body.updateMatrix();
      link(0, shoulder, lean, 0, hip + 0.044, 0, 0.418, shirt, 0.265);
      oval(0, hip, 0, 0.39, 0.24, 0.256, shorts);
      oval(0, shoulder + 0.197, lean * 1.2, 0.225, 0.299, 0.241, skin);
      oval(
        0,
        shoulder + 0.285,
        lean * 1.2 - 0.024,
        bike ? 0.29 : 0.246,
        0.16,
        bike ? 0.35 : 0.264,
        bike ? ivory : cap,
      );
      if (near) link(0, shoulder - 0.04, lean, 0, shoulder + 0.134, lean * 1.2, 0.132, skin);
      for (let side = -1; side <= 1; side += 2) {
        const swing = Math.sin(angle) * side,
          lift = Math.max(0, Math.cos(angle) * side);
        const foot = bike
          ? 0.34 + 0.16 * Math.cos(angle) * side
          : walk
            ? 0.077 + lift * (run ? 0.33 : 0.12)
            : 0.067;
        const stride = bike
          ? 0.16 * swing
          : walk
            ? (run ? 0.405 : 0.29) * swing - lift * (run ? 0.22 : 0)
            : side * 0.081;
        const leg = side * 0.103;
        joint(hip, 0, foot, stride, 0.446, 1, hinge);
        link(leg, hip, 0, leg, hinge.y, hinge.f, 0.152, shorts);
        link(leg, hinge.y, hinge.f, leg, foot, stride, 0.109, skin);
        if (near) oval(leg, foot, stride + 0.04, 0.118, 0.125, 0.252, walk ? ivory : ink);
        const wave =
          !bike && !walk && p.y >= 0 && offset < 1.35 && side === 1
            ? THREE.MathUtils.smoothstep(Math.sin(time * 0.85 + offset * 5), 0.14, 0.86)
            : 0;
        const handY = bike
          ? 1.014
          : run
            ? hip + 0.275 - 0.096 * swing
            : hip - 0.084 + (walk ? 0.12 * swing * swing : 0.03 * bob) + 1.06 * wave;
        const handF = bike
          ? 0.535
          : run
            ? 0.27 - 0.233 * swing
            : walk
              ? 0.05 - 0.264 * swing
              : 0.112 + wave * 0.104;
        const lat = side * (0.238 + wave * (0.16 + Math.sin(time * 6) * 0.124));
        joint(shoulder, lean, handY, handF, 0.325, -1, hinge);
        link(side * 0.176, shoulder, lean, side * 0.254, hinge.y, hinge.f, 0.119, shirt);
        link(side * 0.254, hinge.y, hinge.f, lat, handY, handF, 0.082, skin);
        if (near) oval(lat, handY, handF, 0.087, 0.121, 0.087, skin);
        if (bike) {
          piece.position.set(0, 0.35, side * 0.525);
          piece.quaternion.identity();
          piece.scale.setScalar(1);
          draw(wheels, ink);
          link(0, 0.35, side * 0.525, 0, 0.34, 0, 0.036, slate);
          link(0, 0.35, side * 0.525, 0, 0.857, side < 0 ? 0.465 : 0, 0.044, shirt);
          link(0, 0.34, 0, leg, foot, stride, 0.026, ink);
        }
      }
      if (bike) {
        link(0, 0.34, 0, 0, 0.975, 0, 0.052, slate);
        link(0, 0.34, 0, 0, 0.857, 0.465, 0.062, shirt);
        link(0, 0.824, 0, 0, 0.857, 0.465, 0.054, shirt);
        link(0, 0.857, 0.465, 0, 1.014, 0.535, 0.043, ink);
        link(-0.25, 1.014, 0.535, 0.25, 1.014, 0.535, 0.038, ink);
      }
      if (p.y >= 0) {
        const length = reach * size;
        piece.rotation.set(0, sunYaw, 0);
        piece.position.set(
          x - 0.42 * length * Math.sin(sunYaw),
          0.138,
          z - 0.42 * length * Math.cos(sunYaw),
        );
        piece.scale.set((bike ? 1.65 : 0.92) * size, 1, length + 0.9);
        piece.updateMatrix();
        shadows.setMatrixAt(shadows.count++, piece.matrix);
      }
    }
    for (const m of batches) {
      m.instanceMatrix.needsUpdate = true;
      if (m !== shadows) m.instanceColor!.needsUpdate = true;
    }
  };
}
