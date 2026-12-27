import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeHead } from './head.js';
import { shoe } from './shoe.js';

// Fine weave generated once. Surface colour, tangent-space relief, and roughness
// use the same thread directions, so a moving highlight follows the fabric.
function weave() {
  const n = 1024;
  const bytes = () => new Uint8Array(n * n * 4);
  const map = bytes(),
    rough = bytes(),
    normal = bytes();
  const wave = Array.from({ length: n }, (_, i) => Math.sin(((i % 8) * Math.PI) / 4));
  for (let i = 0, j = 0; i < n * n; i++, j += 4) {
    const x = i % 1024,
      y = i >>> 10,
      p = wave[x],
      q = wave[y],
      v = p * q;
    const a = 235 + Math.round(17 * v);
    map[j] = a;
    map[j + 1] = a;
    map[j + 2] = a;
    normal[j] = 128 - 10 * wave[(x + 2) % n] * q;
    normal[j + 1] = 128 - 10 * p * wave[(y + 2) % n];
    normal[j + 2] = 254;
    rough[j + 1] = 210 + 35 * v;
    map[j + 3] = normal[j + 3] = rough[j + 3] = 255;
  }
  const tex = (b, srgb = false) => {
    const m = new T.DataTexture(b, n, n);
    if (srgb) m.colorSpace = T.SRGBColorSpace;
    m.generateMipmaps = true;
    m.magFilter = T.LinearFilter;
    m.minFilter = T.LinearMipMapLinearFilter;
    m.anisotropy = 16;
    m.wrapS = m.wrapT = T.RepeatWrapping;
    m.needsUpdate = true;
    return m;
  };
  return { map: tex(map, true), normalMap: tex(normal), roughnessMap: tex(rough) };
}
// Instances own their materials and texture handles, but share the immutable weave bytes.
let template;
export function dress(actor) {
  const { fit, profile, bones: b } = actor;
  const { build, legs } = profile;
  const weaveMaps = (template ??= weave());
  const thread = {
    map: weaveMaps.map.clone(),
    normalMap: weaveMaps.normalMap.clone(),
    roughnessMap: weaveMaps.roughnessMap.clone(),
  };
  const tint = (hex, gain) => new T.Color(hex).multiplyScalar(gain).getHex();
  const light = 0xfff4de,
    hot = profile.jersey,
    red = tint(hot, 0.55),
    deep = 0x102237,
    sea = profile.trim,
    shoulderColor = tint(hot, 1.26);

  function paint(color, roughness = 0.44, metalness = 0.06, emissive = 0) {
    return new T.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      ...thread,
      normalScale: new T.Vector2(roughness > 0.7 ? 0.85 : 0.14, roughness > 0.7 ? 0.85 : 0.14),
    });
  }
  const skin = paint(profile.skin, 0.64, 0),
    cream = paint(0xfff6e6, 0.8, 0),
    pine = paint(0x123c47, 0.8, 0),
    navy = paint(0x142439, 0.8, 0),
    ember = paint(hot, 0.79, 0),
    black = paint(0x0e1927, 0.52, 0.1),
    steel = paint(0x789191, 0.3, 0.7),
    glass = paint(0x143436, 0.16, 0.55);
  const tau = Math.PI * 2;
  const pow = (x, a) => Math.sign(x) * Math.abs(x) ** a;
  function add(p, g, m, x = 0, y = 0, z = 0) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    p.add(o);
    return o;
  }
  function ball(p, m, x, y, z, w, h, d) {
    const g = new T.SphereGeometry(1, 28, 18);
    g.scale(w, h, d);
    return add(p, g, m, x, y, z);
  }
  function block(p, m, x, y, z, w, h, d, r = 0.007) {
    return add(p, new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z);
  }
  function disc(p, m, x, y, z, r, t) {
    const g = new T.CylinderGeometry(r, r, t, 36);
    g.rotateZ(Math.PI / 2);
    return add(p, g, m, x, y, z);
  }
  // Cross sections [axial distance, width radius, depth radius, centre, lateral shift].
  // Fit smooth organic volumes around the joints, with firmer edges on shells and shoes.
  function shape(p, m, rows, power = 0.87, alongZ = false) {
    const v = [],
      uv = [],
      ix = [],
      N = 32;
    for (let i = 0; i < rows.length; i++) {
      const [h, w, d, c = 0, x = 0] = rows[i];
      for (let k = 0; k <= N; k++) {
        const a = (tau * k) / N,
          A = w * pow(Math.sin(a), power),
          B = d * pow(Math.cos(a), power);
        if (alongZ) v.push(A + x, c - B, h);
        else v.push(A + x, h, B + c);
        uv.push(k / N, (h - rows[0][0]) / (rows.at(-1)[0] - rows[0][0]));
        if (i && k) {
          const a = i * (N + 1) + k,
            b = a - N - 1;
          ix.push(b - 1, b, a, a, a - 1, b - 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    const normal = g.getAttribute('normal');
    for (let i = 0; i < rows.length; i++) {
      const k = i * (N + 1);
      const n = new T.Vector3()
        .fromBufferAttribute(normal, k)
        .add(new T.Vector3().fromBufferAttribute(normal, k + N))
        .normalize();
      normal.setXYZ(k, n.x, n.y, n.z);
      normal.setXYZ(k + N, n.x, n.y, n.z);
    }
    // Scale rigid garment sections around their actual attachment bone.
    if (p === b.hips) g.scale(build, 1, build);
    if (p === b.thighL || p === b.thighR) g.scale(build, legs, build);
    if (p === b.shinL || p === b.shinR) g.scale(Math.max(1, build), legs, Math.max(1, build));
    if (p === b.upperL || p === b.upperR) g.scale(Math.max(0.95, build), 1, Math.max(0.95, build));
    return add(p, g, m);
  }
  function tube(p, m, r, path) {
    const curve = new T.CatmullRomCurve3(path.map((a) => new T.Vector3(...a)));
    return add(p, new T.TubeGeometry(curve, 20, r, 8, false), m);
  }
  function pack(b) {
    const sets = new Map();
    for (const child of [...b.children])
      if (child.isMesh && !child.userData.keep) {
        child.updateMatrix();
        const g = child.geometry;
        const piece = g.index ? g.toNonIndexed() : g;
        piece.applyMatrix4(child.matrix);
        const parts = sets.get(child.material) || [];
        parts.push(piece);
        sets.set(child.material, parts);
        b.remove(child);
      }
    for (const [m, list] of sets) {
      const o = add(b, mergeGeometries(list), m);
      o.castShadow = true;
      o.receiveShadow = true;
      o.name = b.name + ' details';
    }
  }

  // Continuous skin. The outside of each bend follows a spherical arc while
  // the inside of the joint compresses. Sections are defined in millimetres.
  function limb(up, down, rows, side, knee, updates) {
    const N = 32,
      verts = [],
      uv = [],
      ix = [],
      axis = -down.position.y;
    const points = rows.map((r) => [r[0], r[1], r[2], r[3] || 0, r[4] || 0].map((v) => v * 0.001));
    const n = (points.length - 1) * 3,
      blend = knee ? 0.081 : 0.061,
      plan = [];
    for (let j = 0; j <= n; j++) {
      const i = Math.min(points.length - 2, Math.floor(j / 3)),
        u = j / 3 - i;
      const [h, rx, rz, cz, cx] = points[i].map((v, k) => {
        const a = points[Math.max(0, i - 1)][k],
          b = points[i + 1][k],
          c = points[Math.min(points.length - 1, i + 2)][k];
        return v + 0.5 * u * (b - a + u * (2 * a - 5 * v + 4 * b - c + u * (3 * (v - b) + c - a)));
      });
      plan.push(T.MathUtils.smoothstep(h, axis - blend, axis + blend));
      for (let k = 0; k <= N; k++) {
        const t = (k / N) * tau,
          s = Math.sin(t),
          c = Math.cos(t),
          x = s * side;
        const bell = (at, w) => Math.exp(-((h - at) ** 2) / (w * w));
        const width = knee
          ? 1 +
            0.105 * bell(0.363, 0.052) * Math.max(0, -x) * Math.max(0, c) +
            0.085 * bell(0.577, 0.067) * Math.max(0, -x) * Math.max(0, -c)
          : 1 + 0.05 * bell(0.351, 0.06) * x;
        const front = knee
          ? 0.009 * bell(0.438, 0.038) * Math.max(0, c) ** 4 +
            0.004 * bell(0.623, 0.076) * Math.max(0, c) ** 12
          : -0.005 * bell(0.305, 0.023) * Math.max(0, -c) ** 3;
        verts.push(cx * side + rx * s * width, -h, cz + rz * c + front);
        uv.push(k / N, 1 - j / n);
        if (k && j) {
          const a = j * (N + 1) + k,
            b = a - N - 1;
          ix.push(b - 1, a, b, a, b - 1, a - 1);
        }
      }
    }
    const g = new T.BufferGeometry(),
      pos = new T.Float32BufferAttribute(verts, 3);
    g.setAttribute('position', pos);
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    const mesh = add(up, g, skin);
    mesh.name = knee ? 'Runner leg' : 'Runner arm';
    mesh.userData.keep = true;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    const near = new T.Vector3(),
      far = new T.Vector3(),
      mid = new T.Vector3(),
      q = new T.Quaternion();
    const original = pos.array.slice();
    updates.push(() => {
      for (let j = 0; j < plan.length; j++) {
        const w = plan[j];
        if (w === 0) continue;
        q.identity().slerp(down.quaternion, w);
        for (let k = j * (N + 1); k < (j + 1) * (N + 1); k++) {
          near.fromArray(original, k * 3);
          near.y += axis;
          far.copy(near).applyQuaternion(down.quaternion);
          if (w < 1) {
            const outer = T.MathUtils.smoothstep(near.z * (knee ? 1 : -1), -0.014, 0.037);
            mid.copy(near).applyQuaternion(q);
            far.lerp(near, 1 - w).lerp(mid, outer * 0.91);
          }
          pos.setXYZ(k, far.x, far.y - axis, far.z);
        }
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      const normal = g.attributes.normal;
      for (let k = 0; k < pos.count; k += N + 1) {
        near
          .fromBufferAttribute(normal, k)
          .add(far.fromBufferAttribute(normal, k + N))
          .normalize();
        normal.setXYZ(k, near.x, near.y, near.z);
        normal.setXYZ(k + N, near.x, near.y, near.z);
      }
    });
  }
  const legProfile = [
    [76, 54, 58, 0],
    [133, 75, 87, 5],
    [191, 78, 91, 7],
    [261, 70, 84, 10],
    [307, 62, 75, 10],
    [355, 54, 63, 8],
    [389, 51, 55, 5],
    [418, 51, 52, 2],
    [439, 49, 49, 1],
    [459, 47, 49, 3],
    [480, 44, 48, 2],
    [514, 46, 52, -6],
    [554, 51, 59, -14],
    [591, 53, 63, -19, -2],
    [626, 51, 61, -20, -3],
    [669, 44, 52, -16, -3],
    [718, 36, 44, -10, -2],
    [759, 31, 38, -5],
    [803, 28, 35, -4],
    [850, 30, 34, 0],
    [871, 31, 33, 0],
    [890, 19, 22, 3],
  ];
  const armProfile = [
    [-49, 0.01, 0.01, -4, -23],
    [-44, 26, 28, -3, -15],
    [-34, 45, 49, 0, -8],
    [-12, 60, 60, 1, 0],
    [23, 63, 65, 1, 3],
    [59, 60, 63, 3, 4],
    [97, 52, 57, 3, 3],
    [131, 48, 58, 3, 0],
    [166, 49, 60, 4],
    [201, 47, 56, 3],
    [240, 40, 47, 0],
    [273, 36, 40, -2],
    [294, 35, 38, -2],
    [305, 35, 35, -4],
    [324, 35, 36, -2],
    [348, 39, 43, 2],
    [380, 42, 47, 2],
    [409, 40, 44, 3],
    [447, 34, 38, 3],
    [485, 29, 32, 2],
    [522, 24, 29, 1],
    [548, 23, 29, 0],
    [563, 23, 30, 0],
    [578, 16, 21, 0],
  ];

  function hands(b, side, sign, updates) {
    const palm = b['hand' + side],
      w = b['lower' + side];
    shape(palm, skin, [
      [-0.099, 0.008, 0.022, 0],
      [-0.084, 0.02, 0.042, 0],
      [-0.065, 0.023, 0.046, 0.001],
      [-0.041, 0.025, 0.044, 0.005],
      [-0.02, 0.023, 0.036, 0.002],
      [0, 0.023, 0.031, 0],
      [0.023, 0.021, 0.026, 0],
    ]);
    ball(palm, skin, -sign * 0.012, -0.047, 0.023, 0.019, 0.032, 0.022);
    // Three knuckle rotations along each finger. Curl into a loose grip as
    // speed builds, with progressively more flex toward the little finger.
    const N = 12,
      v = [],
      ix = [],
      uv = [];
    const sections = [
      [0, 0.96],
      [0.14, 1],
      [0.28, 1],
      [0.36, 0.96],
      [0.425, 1],
      [0.481, 0.98],
      [0.55, 0.94],
      [0.65, 0.88],
      [0.71, 0.92],
      [0.755, 0.87],
      [0.84, 0.84],
      [0.91, 0.81],
      [0.97, 0.61],
      [0.998, 0.33],
      [1, 0],
    ];
    const pitch = sections.length * (N + 1);
    for (let f = 0; f < 4; f++)
      for (let i = 0; i < sections.length; i++)
        for (let j = 0; j <= N; j++) {
          v.push(0, 0, 0);
          uv.push(j / N, i / sections.length);
          const a = f * pitch + i * (N + 1) + j,
            b = a - N - 1;
          if (i && j) ix.push(b - 1, a, b, a, b - 1, a - 1);
        }
    const g = new T.BufferGeometry(),
      p = new T.Float32BufferAttribute(v, 3);
    g.setAttribute('position', p);
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    const fingers = add(palm, g, skin);
    fingers.userData.keep = true;
    fingers.castShadow = fingers.receiveShadow = true;
    fingers.frustumCulled = false;
    let previous = -1;
    updates.push((speed) => {
      const curl = T.MathUtils.smoothstep(speed, 1.35, 3.25);
      if (Math.abs(previous - curl) < 1e-5) return;
      previous = curl;
      for (let f = 0; f < 4; f++) {
        const L = [0.088, 0.094, 0.089, 0.076][f],
          r = 0.0107 - 0.00051 * f;
        let x = 0.006 * sign,
          y = -0.071 + 0.004 * Math.max(f - 1, 0);
        for (let i = 0; i < sections.length; i++) {
          const [t, mult] = sections[i];
          const rad =
            -sign *
            (0.155 +
              f * 0.047 +
              0.406 * curl +
              (0.67 + 0.66 * curl) * T.MathUtils.smoothstep(t, 0.33, 0.52) +
              (0.42 + 0.31 * curl) * T.MathUtils.smoothstep(t, 0.65, 0.79));
          const delta = (t - (sections[i - 1]?.[0] ?? 0)) * L;
          x += delta * Math.sin(rad);
          y -= delta * Math.cos(rad);
          for (let j = 0; j <= N; j++) {
            const a = (tau * j) / N,
              h = r * mult * Math.sin(a);
            p.setXYZ(
              f * pitch + i * (N + 1) + j,
              x + h * Math.cos(rad),
              y + h * Math.sin(rad),
              0.031 - f * 0.0206 + r * mult * Math.cos(a) - 0.003 * t,
            );
          }
        }
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    });
    tube(palm, skin, 0.013, [
      [-0.01 * sign, -0.029, 0.023],
      [-0.025 * sign, -0.052, 0.043],
      [-0.033 * sign, -0.072, 0.048],
      [-0.035 * sign, -0.093, 0.038],
    ]);
    ball(palm, skin, -0.035 * sign, -0.093, 0.038, 0.013, 0.014, 0.013);
    if (sign > 0) {
      shape(w, black, [
        [-0.237, 0.024, 0.031],
        [-0.235, 0.027, 0.034],
        [-0.212, 0.028, 0.035],
        [-0.209, 0.026, 0.032],
      ]);
      disc(w, steel, 0.029, -0.223, 0, 0.022, 0.011);
      disc(w, black, 0.035, -0.223, 0, 0.021, 0.004);
      disc(w, glass, 0.037, -0.223, 0, 0.0178, 0.002);
      block(w, cream, 0.0386, -0.22, 0.004, 0.001, 0.012, 0.001, 0.0003).rotation.x = -0.65;
      block(w, ember, 0.0387, -0.228, -0.002, 0.001, 0.009, 0.001, 0.0003).rotation.x = -0.38;
    }
  }

  // Draw the racing kit into the same 1K thread pattern as the weave.
  function fabric(pattern) {
    const m = paint(0xffffff, 0.8, 0),
      bytes = thread.map.image.data.slice();
    for (let j = 0, p = 0; j < 1024; j++)
      for (let i = 0; i < 1024; i++, p += 4) {
        const c = pattern(i / 1024, j / 1024),
          v = bytes[p] / 255;
        bytes[p] = (c >>> 16) * v;
        bytes[p + 1] = ((c >>> 8) & 255) * v;
        bytes[p + 2] = (c & 255) * v;
      }
    m.map = thread.map.clone();
    m.map.source = new T.Source({ data: bytes, width: 1024, height: 1024 });
    m.map.needsUpdate = true;
    return m;
  }

  const shirt = fabric((u, v) => {
    // u=0 at centre front, half way around is the back
    const x = u > 0.5 ? u - 1 : u,
      a = Math.abs(x),
      b = u - 0.5;
    const band = v - 0.033 * Math.sin(tau * x) - 0.055 * Math.sin(6.283 * (u - 0.1));
    if (v < 0.022) return red;
    if (v > 0.96) return light;
    if (v > 0.81 && a > 0.14 && a < 0.36) return shoulderColor;
    if (Math.abs(a - 0.25) < 0.035 * (1.4 - v)) {
      return red;
    }
    const cut = band - 0.65;
    if (Math.abs(cut) < 0.01 || (cut > 0.022 && cut < 0.038)) return light;
    if (!profile.raceKit && v > 0.43 && v < 0.49) return sea;
    if (cut > 0.038 && cut < 0.104) return deep;
    if (v > 0.777 && v < 0.834) {
      const d = x - 0.066 - 0.21 * (v - 0.79);
      if (Math.abs(d) < 0.004 || Math.abs(d - 0.014) < 0.004) return light;
    }
    if (profile.raceKit && v > 0.29 && v < 0.599 && Math.abs(b) < 0.1) {
      // Athletic block numerals "17" in ivory
      const z = b - 0.033 * (v - 0.43);
      if (
        (z > -0.047 && z < -0.017) ||
        (z > -0.075 && z < -0.03 && v > 0.518 + (z + 0.075) * 1.4) ||
        (z > 0.001 && z < 0.079 && v > 0.538) ||
        Math.abs(z - 0.018 - (v - 0.29) * 0.172) < 0.014
      )
        return light;
    }
    if (v < 0.28 && Math.sin(180 * u) + Math.cos(205 * v - 60 * u) > 1.18) return red;
    return cut > 0.104 ? shoulderColor : hot;
  });
  const leftLeg = (sign) =>
    fabric((u, v) => {
      const x = (u - (sign > 0 ? 0.25 : 0.75)) * sign;
      const a = x - 0.09 * (v - 0.3);
      if (v < 0.035) return deep;
      if (v < 0.05) return sea;
      if (a > -0.055 && a < 0.076 && v < 0.735) return sea;
      if (Math.abs(a + 0.058) < 0.006 && v < 0.666) return light;
      if (Math.abs(a + 0.078) < 0.009 && v < 0.49) return hot;
      if (
        v > 0.135 &&
        v < 0.213 &&
        sign > 0 &&
        Math.abs(Math.abs(x + 0.185 - 0.07 * (v - 0.14)) - 0.012) < 0.007
      )
        return light;
      return deep;
    });
  function outfit(b) {
    const hips = b.hips,
      chest = b.chest;
    shape(
      hips,
      navy,
      [
        [-0.133, 0.049, 0.051, -0.01],
        [-0.117, 0.127, 0.083, -0.021],
        [-0.076, 0.158, 0.114, -0.026],
        [-0.016, 0.169, 0.124, -0.017],
        [0.048, 0.156, 0.112, -0.012],
        [0.083, 0.148, 0.106, -0.005],
      ],
      0.87,
    );
    shape(hips, deepBand, [
      [0.03, 0.157, 0.115, -0.011],
      [0.041, 0.16, 0.118, -0.011],
      [0.078, 0.151, 0.109, -0.007],
      [0.083, 0.148, 0.106, -0.006],
    ]);
    for (const [id, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      const thigh = b['thigh' + id],
        shin = b['shin' + id];
      shape(thigh, black, [
        [-0.282, 0.061, 0.067, 0.009],
        [-0.277, 0.072, 0.086, 0.01],
        [-0.196, 0.082, 0.095, 0.008],
        [-0.15, 0.081, 0.094, 0],
      ]);
      const layer = shape(
        thigh,
        leftLeg(s),
        [
          [-0.241, 0.076, 0.081, 0.007],
          [-0.239, 0.086, 0.096, 0.008],
          [-0.23, 0.086, 0.098, 0.009],
          [-0.215, 0.085, 0.099, 0.009],
          [-0.195, 0.088, 0.1, 0.009],
          [-0.16, 0.089, 0.104, 0.007],
          [-0.102, 0.092, 0.113, -0.004],
          [-0.045, 0.09, 0.123, -0.012],
          [-0.008, 0.084, 0.118, -0.007],
          [0.029, 0.077, 0.1, -0.003],
          [0.054, 0.061, 0.078, -0.007],
          [0.068, 0.04, 0.05, -0.01],
          [0.07, 0.001, 0.002, -0.01],
        ],
        0.9,
      );
      const a = layer.geometry.getAttribute('position');
      for (let j = 0; j < a.count; j++) {
        const t = Math.max(0, ((a.getX(j) * s) / build - 0.042) / 0.045);
        a.setY(
          j,
          a.getY(j) + 0.049 * Math.pow(t, 4) * T.MathUtils.smoothstep(-a.getY(j) / legs, 0.142, 0.239),
        );
      }
      layer.geometry.computeVertexNormals();
      shape(shin, cream, [
        [-0.47, 0.022, 0.026, 0.01],
        [-0.442, 0.035, 0.039, 0],
        [-0.414, 0.035, 0.039, 0],
        [-0.38, 0.034, 0.039, -0.002],
        [-0.34, 0.035, 0.041, -0.005],
        [-0.307, 0.038, 0.046, -0.007],
        [-0.289, 0.041, 0.05, -0.009],
        [-0.279, 0.041, 0.05, -0.009],
        [-0.276, 0.036, 0.043, -0.009],
      ]);
      shape(shin, pine, [
        [-0.322, 0.038, 0.045, -0.006],
        [-0.313, 0.039, 0.047, -0.007],
      ]);
      shape(shin, ember, [
        [-0.307, 0.04, 0.047, -0.007],
        [-0.293, 0.042, 0.051, -0.009],
      ]);
      shoe(b['foot' + id], b['toe' + id], s, { paint, shape, ball, block, tube, fit });
    }
  }
  const deepBand = paint(deep, 0.82, 0);

  const sleeve = paint(shoulderColor, 0.81, 0);
  function torso(b, updates) {
    const hips = b.hips;
    // A running jersey with a shaped neckline, loose fabric at waist and
    // fitted chest. Three weights around the spine let the shoulders lead turns.
    const jersey = shape(
      hips,
      shirt,
      [
        [0.026, 0.156, 0.115, -0.004],
        [0.035, 0.17, 0.128, -0.005],
        [0.047, 0.171, 0.128, -0.004],
        [0.058, 0.164, 0.126, -0.003],
        [0.066, 0.164, 0.123, -0.002],
        [0.075, 0.169, 0.127, -0.002],
        [0.088, 0.162, 0.121],
        [0.107, 0.16, 0.115],
        [0.122, 0.164, 0.119],
        [0.146, 0.159, 0.113],
        [0.198, 0.159, 0.114],
        [0.237, 0.165, 0.117],
        [0.261, 0.174, 0.12],
        [0.292, 0.182, 0.125],
        [0.323, 0.189, 0.13, 0.003],
        [0.348, 0.191, 0.132, 0.005],
        [0.368, 0.19, 0.136, 0.005],
        [0.398, 0.184, 0.137, 0.006],
        [0.427, 0.182, 0.126, 0.004],
        [0.449, 0.18, 0.115],
        [0.47, 0.187, 0.109, -0.002],
        [0.493, 0.178, 0.095, -0.005],
        [0.508, 0.163, 0.084, -0.005],
        [0.526, 0.109, 0.072, -0.002],
        [0.532, 0.085, 0.065, 0.005],
        [0.535, 0.07, 0.061, 0.009],
        [0.534, 0.064, 0.057, 0.01],
        [0.528, 0.053, 0.046, 0.008],
      ],
      0.91,
    );
    jersey.userData.keep = true;
    jersey.castShadow = jersey.receiveShadow = true;
    jersey.frustumCulled = false;
    const g = jersey.geometry,
      attr = g.attributes.position,
      rest = [],
      wt = [];
    for (let k = 0; k < attr.count; k++) {
      const p = new T.Vector3().fromBufferAttribute(attr, k),
        y = p.y;
      const a = ((k % 33) / 32) * tau;
      p.y -= 0.055 * Math.max(0, Math.cos(a)) ** 2 * T.MathUtils.smoothstep(y, 0.413, 0.53);
      p.y += 0.007 * Math.cos(2 * a - 0.6) * Math.exp(-((y - 0.084) ** 2) / 0.006);
      const fold =
        0.0045 *
        (0.55 * Math.sin(5.9 * a + 12 * y) +
          0.52 * Math.sin(12 * a - 5 * y) +
          0.4 * Math.sin(a * 8 - y * 30)) *
        Math.exp(-((y - 0.123) ** 2) / 0.022);
      p.x += Math.sin(a) * fold;
      p.z += Math.cos(a) * fold;
      p.z -= 0.009 * Math.exp(-((p.x / 0.028) ** 2) - (y - 0.365) ** 2 / 0.006) * Math.sign(p.z);
      rest.push(p);
      wt.push([T.MathUtils.smoothstep(y, 0.03, 0.192), T.MathUtils.smoothstep(y, 0.179, 0.357)]);
    }
    const p = new T.Vector3(),
      s = new T.Vector3(),
      t = new T.Vector3();
    updates.push(() => {
      for (let i = 0; i < rest.length; i++) {
        const [w1, w2] = wt[i];
        t.copy(rest[i]);
        t.y -= 0.29;
        t.applyMatrix4(b.chest.matrix).applyMatrix4(b.spine.matrix);
        s.copy(rest[i]);
        s.y -= 0.108;
        s.applyMatrix4(b.spine.matrix);
        p.copy(rest[i]).lerp(s, w1).lerp(t, w2);
        attr.setXYZ(i, p.x, p.y, p.z);
      }
      attr.needsUpdate = true;
      g.computeVertexNormals();
      for (let i = 0; i < attr.count; i += 33) {
        const n = g.attributes.normal;
        p.fromBufferAttribute(n, i)
          .add(t.fromBufferAttribute(n, i + 32))
          .normalize();
        n.setXYZ(i, p.x, p.y, p.z);
        n.setXYZ(i + 32, p.x, p.y, p.z);
      }
    });
    shape(b.neck, skin, [
      [-0.09, 0.036, 0.034, 0],
      [-0.058, 0.069, 0.068, 0.001],
      [-0.032, 0.078, 0.072, 0.003],
      [-0.014, 0.071, 0.069, 0.008],
      [0.005, 0.061, 0.061, 0.011],
      [0.033, 0.055, 0.054, 0.012],
      [0.062, 0.056, 0.055, 0.015],
      [0.087, 0.059, 0.056, 0.016],
      [0.117, 0.051, 0.049, 0.019],
    ]);
    for (const id of ['L', 'R']) {
      const s = id === 'L' ? 1 : -1;
      const shoulder = b['upper' + id];
      shape(shoulder, sleeve, [
        [-0.139, 0.054, 0.062, 0.002],
        [-0.136, 0.059, 0.067, 0.002],
        [-0.112, 0.061, 0.069, 0.002],
        [-0.101, 0.062, 0.07, 0.002],
        [-0.069, 0.068, 0.075, 0.001],
        [-0.023, 0.07, 0.078, 0.001, -0.002 * s],
        [0.009, 0.069, 0.076, 0.001, -0.004 * s],
        [0.034, 0.064, 0.07, 0, -0.012 * s],
        [0.049, 0.058, 0.059, -0.001, -0.026 * s],
        [0.061, 0.04, 0.041, 0, -0.044 * s],
        [0.062, 0.001, 0.001, 0, -0.057 * s],
      ]);
      shape(shoulder, cream, [
        [-0.132, 0.06, 0.068, 0.002],
        [-0.125, 0.061, 0.069, 0.002],
      ]);
      shape(shoulder, navy, [
        [-0.123, 0.061, 0.069, 0.002],
        [-0.112, 0.062, 0.07, 0.002],
      ]);
    }
  }
  const updates = [];
  const scaledLeg = legProfile.map(([d, x, z, c = 0, offset = 0]) => {
    const wide = T.MathUtils.lerp(build, 1, T.MathUtils.smoothstep(d, 680, 800));
    return [d * legs, x * wide, z * wide, c * wide, offset * wide];
  });
  const scaledArm = armProfile.map(([d, x, z, c, offset]) => {
    const wide = T.MathUtils.lerp(Math.max(0.95, build), 1, T.MathUtils.smoothstep(d, 180, 450));
    return [d, x * wide, z * wide, c, offset];
  });
  torso(b, updates);
  for (const [id, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    limb(b['thigh' + id], b['shin' + id], scaledLeg, s, true, updates);
    limb(b['upper' + id], b['lower' + id], scaledArm, s, false, updates);
    hands(b, id, s, updates);
  }
  outfit(b);
  makeHead(b.head, skin, paint, updates, profile);
  // Keep the gaze close to level as the runner looks down the track.
  const gaze = new T.Matrix4().makeRotationX(0.079);
  for (const part of b.head.children)
    if (part.isMesh && !part.userData.keep) {
      part.applyMatrix4(gaze);
    } else if (part.userData.keep) part.rotation.x = 0.079;
  for (const bone of Object.values(b)) pack(bone);
  actor.updateForm = () => {
    for (const fn of updates) fn(actor.speed, actor.time);
  };
}
