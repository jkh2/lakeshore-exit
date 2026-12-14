import * as THREE from "three";
// Group static parts by geometry so hundreds of boards, rails and posts
// share one draw. Dimensions are full extents in metres.
export function batch(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material) {
  const obj = new THREE.Object3D(),
    poses: THREE.Matrix4[] = [],
    colors: THREE.Color[] = [];
  function place(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    roll = 0,
    yaw = 0,
    pitch = 0,
  ) {
    obj.position.set(x, y, z);
    obj.rotation.set(pitch, yaw, roll, "YXZ");
    obj.scale.set(w, h, d);
    obj.updateMatrix();
    poses.push(obj.matrix.clone());
    colors.push(new THREE.Color(color));
  }
  function draw() {
    const group = new THREE.InstancedMesh(geo, mat, poses.length);
    poses.forEach((p, i) => {
      group.setMatrixAt(i, p);
      group.setColorAt(i, colors[i]!);
    });
    parent.add(group);
    return group;
  }
  return { place, draw };
}
