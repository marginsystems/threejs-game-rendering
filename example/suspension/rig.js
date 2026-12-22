// CR-07, right-hand +Z corner. Caldera Run 6e82ba0, MIT. See README.md.
import {
  Vector3,
  Matrix4,
  Group,
  Mesh,
  MeshStandardMaterial,
  BoxGeometry,
  CylinderGeometry,
  BufferAttribute,
  MathUtils,
} from "three";
export const limits = { droop: -0.34, rest: 0.036, bump: 0.135 };
export const parts = [
  "swing_axle",
  "portal",
  "wheel",
  "coilover_upper",
  "coilover_lower",
  "coilover_spring",
];
const v = (...args) => new Vector3(...args);
const axis = v(0, 0, 1);
const radial = 0.9;
const offset = (a, b, d) => a.clone().lerp(b, d / a.distanceTo(b));

// Use the exported 8-turn helix. Move each wire section with its turn rather
// than scaling the wire diameter as the two spring perches move apart.
function springMorph(model) {
  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry,
      pos = g.attributes.position;
    const delta = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const phase = Math.atan2(-pos.getZ(i), pos.getX(i)) / (2 * Math.PI);
      const turns = phase + Math.round(pos.getY(i) * 0.008 - phase);
      delta[3 * i + 1] = 1000 * MathUtils.clamp(turns / 8, 0, 1);
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new BufferAttribute(delta, 3)];
    mesh.updateMorphTargets();
    mesh.frustumCulled = false;
  });
}

function place(item, a, b, r, length, sign) {
  const y = b.clone().sub(a).normalize();
  const x = sign ? v(0, 0, sign) : v(1, 0, 0);
  const z = x.clone().cross(y).normalize();
  x.crossVectors(y, z);
  item.position.copy(a);
  item.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
  item.scale.set(r, length, r);
}

export function corner(w, models) {
  const root = new Group(),
    arm = new Group(),
    hub = new Group(),
    wheel = models.wheel,
    portal = models.portal;
  const dx = w.wheel_rest_x - w.diff_pivot_x,
    dy = w.wheel_rest_y - w.diff_pivot_y;
  root.add(arm);
  arm.add(models.swing_axle, hub);
  hub.add(wheel, portal);
  hub.position.set(dx, dy, 0);
  portal.position.x = -w.portal_offset_x;
  const fixed = (x, y, z) => v(x - w.diff_pivot_x, y - w.diff_pivot_y, z);
  const mount = fixed(
    w.arm_pivot_x,
    w.arm_pivot_y,
    w.arm_pivot_abs_z - w.local_z,
  );
  const radius = new Mesh(
    new BoxGeometry(0.14, 1, 0.18).translate(0, 0.5, 0),
    new MeshStandardMaterial({
      color: 0x555e68,
      metalness: 0.72,
      roughness: 0.39,
    }),
  );
  root.add(radius);
  springMorph(models.coilover_spring);
  const legs = [1, -1].map((sign) => {
    const top = fixed(
      w.coilover_hull_x,
      w.coilover_hull_y,
      sign * w.coilover_dz,
    );
    const local = v(w.shock_arm_u, w.shock_arm_dy, top.z);
    const upper = models.coilover_upper.clone(),
      lower = models.coilover_lower.clone(),
      spring = models.coilover_spring.clone();
    const piston = new Mesh(
      new CylinderGeometry(0.114, 0.114, 1, 32).translate(0, 0.5, 0),
      new MeshStandardMaterial({
        color: 0xeaeff4,
        metalness: 0.87,
        roughness: 0.22,
      }),
    );
    root.add(upper, lower, spring, piston);
    return { top, local, upper, lower, spring, piston };
  });
  // Enclose all tread vertices between parallel planes normal to the axle.
  const halfWidth = 0.638;
  const armPoint = (p, angle) => p.clone().applyAxisAngle(axis, angle);
  const restY = armPoint(hub.position, limits.rest).y;
  function update(angle, steer, spin = 0) {
    angle = MathUtils.clamp(angle, limits.droop, limits.bump);
    steer = MathUtils.clamp(steer, -w.max_steer_rad, w.max_steer_rad);
    arm.rotation.z = angle;
    hub.rotation.y = steer;
    wheel.rotation.x = spin;
    const center = armPoint(hub.position, angle);
    const normal = armPoint(v(Math.cos(steer), 0, -Math.sin(steer)), angle);
    const lug = armPoint(v(w.radius_arm_u, 0.04, -0.175), angle);
    place(radius, mount, lug, 1, mount.distanceTo(lug), 0);
    let gap = Infinity,
      length;
    for (const { top, local, upper, lower, spring, piston } of legs) {
      const bottom = armPoint(local, angle);
      length = bottom.distanceTo(top);
      const barrel = MathUtils.clamp((length - 0.24) / 1.16, 0.55, radial);
      place(upper, top, bottom, radial, barrel, 1);
      place(lower, bottom, top, radial, radial, -1);
      const start = 0.14 * radial;
      place(
        piston,
        offset(bottom, top, start),
        top,
        radial,
        length - 0.36 * barrel - start,
        -1,
      );
      const a = offset(top, bottom, 0.505 * barrel);
      const b = offset(bottom, top, 0.225 * radial);
      place(spring, a, b, radial, 1, 1);
      spring.traverse((mesh) => {
        if (mesh.isMesh) mesh.morphTargetInfluences[0] = a.distanceTo(b) - 1;
      });
      // Conservative projected separation, not a solid-to-solid distance.
      const envelope =
        (w.coilover_spring_major_r + w.coilover_spring_wire_r) * radial;
      gap = Math.min(
        gap,
        center.dot(normal) -
          Math.max(a.dot(normal), b.dot(normal)) -
          halfWidth -
          envelope,
      );
    }
    return { angle, steer, length, travel: center.y - restY, gap, center, lug };
  }
  update(limits.rest, 0);
  return { root, arm, hub, wheel, portal, legs, radius, mount, update };
}
