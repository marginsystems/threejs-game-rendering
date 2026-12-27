import * as T from 'three';

// Coordinates below are in mm in the head joint's local frame. The same surface
// describes the face, sockets, hairline and beard so details follow the cheeks.
export function makeHead(head, skin, paint, updates, profile = {}) {
  const {
    hairStyle = 'wave',
    hairColor = 0x24191a,
    beard = true,
    faceWidth = 1,
    jawWidth = 1,
    noseScale = 1,
  } = profile;
  const { sin, cos, abs, PI, exp } = Math;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const mix = (a, b, t) => a + (b - a) * t;
  const bell = (x, y = 0) => exp(-x * x - y * y);
  // Keep the original swatches for Miles. On other faces derive the fade,
  // brow and lip shades in linear light from the supplied base colours.
  const hair = paint(hairColor, 0.72);
  const tint = (m, amount) => m.color.clone().multiplyScalar(amount).getHex();
  const tone = (original, gain) => (hairColor === 0x24191a ? original : tint(hair, gain));
  const skinTone = (original, r, g, b) =>
    skin.color.getHex() === 0xc17b55
      ? original
      : skin.color
          .clone()
          .multiply(new T.Color(r, g, b))
          .getHex();
  const shade = paint(tone(0x382323, 0.68), 0.68);
  const wave = paint(tone(0x342220, 1.32), 0.69),
    light = paint(tone(0x482b24, 1.68), 0.64);
  const umber = paint(skinTone(0x512c25, 0.16, 0.1, 0.12), 0.63);
  const warm = paint(skinTone(0xa55840, 0.72, 0.47, 0.51), 0.58);
  const lash = paint(0x241515, 0.54),
    lip = paint(skinTone(0x9f4d41, 0.72, 0.34, 0.54), 0.54);
  const white = paint(0xefe4d7, 0.37),
    amber = paint(0x764531, 0.28),
    iris = paint(0x1c1314, 0.3);
  function place(g, m) {
    const o = new T.Mesh(g, m);
    // Use the same transformation for the face and moving eyelids, even
    // after the static parts have been baked into a shared draw call.
    o.scale.x = faceWidth;
    head.add(o);
    return o;
  }
  function oval(m, x, y, z, w, h, d, tilt = 0) {
    const g = new T.SphereGeometry(1, 20, 14);
    g.scale(w * 0.001, h * 0.001, d * 0.001);
    const o = place(g, m);
    o.position.set(x * faceWidth * 0.001, y * 0.001, z * 0.001);
    o.rotation.z = tilt;
  }
  function sheet(m, cols, rows, fn, reverse = false, closed = false) {
    const p = [],
      uv = [],
      index = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = j / rows;
        const [x, y, z] = fn(u, v);
        p.push(x * 0.001, y * 0.001, z * 0.001);
        uv.push(u, v);
        if (i && j) {
          const c = j * (cols + 1) + i,
            a = c - cols - 2;
          if (reverse) index.push(a, c, a + 1, a, c - 1, c);
          else index.push(a, a + 1, c, a, c, c - 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    if (closed) {
      const normal = g.attributes.normal;
      for (let j = 0; j <= rows; j++) {
        const i = j * (cols + 1);
        const n = new T.Vector3().fromBufferAttribute(normal, i);
        n.add(new T.Vector3().fromBufferAttribute(normal, i + cols)).normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
        normal.setXYZ(i + cols, n.x, n.y, n.z);
      }
    }
    return place(g, m);
  }

  // Horizontal sections [height, half breadth, forward limit, rear limit].
  const skull = [
    [-52, 0.1, 81, 80],
    [-50, 16, 94, 63],
    [-44, 29, 103, 40],
    [-37, 41, 107, 19],
    [-29, 54, 106, 0],
    [-18, 63, 103, -18],
    [-6, 66, 105, -30],
    [7, 68, 107, -43],
    [18, 70, 108, -55],
    [33, 73, 107, -64],
    [52, 78, 105, -72],
    [65, 78, 103, -77],
    [73, 77, 102, -79],
    [87, 78, 105, -82],
    [98, 80, 106, -82],
    [116, 81, 103, -79],
    [131, 80, 98, -75],
    [147, 75, 90, -69],
    [160, 65, 79, -59],
    [170, 50, 65, -44],
    [178, 30, 45, -25],
    [182, 0.2, 11, 10],
  ];
  function section(y) {
    let i = 1;
    while (i < skull.length - 1 && skull[i][0] < y) i++;
    const a = skull[i - 1],
      b = skull[i],
      t = clamp((y - a[0]) / (b[0] - a[0]));
    const taper = mix(jawWidth, 1, smooth((y + 14) / 55));
    return [taper * mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)];
  }
  // A continuous nose bridge, alar wings, recessed orbits and raised malars.
  function relief(x, y) {
    x = abs(x);
    const nx = x / noseScale;
    return (
      3 * bell((x - 33) / 26, (y - 92) / 8) -
      6.5 * bell((x - 33) / 21, (y - 73) / 11) +
      4.7 * bell((x - 42) / 22, (y - 52) / 15) -
      3.1 * bell((x - 46) / 17, (y - 23) / 21) +
      2 * bell(x / 28, (y - 10) / 16) +
      noseScale *
        (15 * bell(nx / 9, (y - 59) / 29) +
          21 * bell(nx / 10.6, (y - 42) / 11.7) +
          10.4 * bell((nx - 12) / 6.6, (y - 37) / 6)) -
      2 * bell(x / 4, (y - 24) / 7)
    );
  }
  function face(x, y) {
    const [w, f, b] = section(y);
    return (f + b) / 2 + ((f - b) / 2) * Math.max(0, 1 - (x / w) ** 2) ** 0.37 + relief(x, y);
  }
  function surface(a, y, r = 0) {
    const [w, f, b] = section(y),
      x = w * sin(a),
      c = cos(a);
    const z = c > 0 ? face(x, y) : (f + b) / 2 + ((f - b) / 2) * c;
    return [x + r * sin(a), y, z + r * c];
  }
  sheet(skin, 120, 92, (u, v) => surface((2 * u - 1) * PI, mix(-52, 182, v)), false, true);

  // Fade from nape to a higher hairline at the temples.
  function edge(a) {
    const v = abs(a);
    return (
      139 +
      3 * sin(5 * a) -
      12 * smooth((v - 0.32) / 0.44) -
      43 * smooth((v - 0.78) / 0.38) -
      80 * smooth((v - 1.59) / 1.22)
    );
  }
  const fade =
    hairColor === 0x24191a ? umber : paint(hair.color.clone().lerp(skin.color, 0.22).getHex(), 0.7);
  for (const [mat, lift, radius] of [
    [fade, 0, 1],
    [shade, 6, 2.2],
    [hair, hairStyle === 'bun' ? 10 : 22, 4.7],
  ]) {
    sheet(
      mat,
      72,
      18,
      (u, v) => {
        const a = PI * (2 * u - 1),
          start = edge(a) + lift;
        const [x, y, z] = surface(a, mix(start, 182, v), radius * (1 - v ** 8));
        return [x, y + radius * v, z];
      },
      false,
      true,
    );
  }

  // Swept locks with tapered tips and an elliptical cross section.
  function lock(mat, points, width, depth) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const frames = curve.computeFrenetFrames(22, false);
    const first = frames.normals[0],
      second = frames.binormals[0];
    const axis = Math.atan2(second.x, first.x);
    sheet(
      mat,
      12,
      22,
      (u, v) => {
        const a = 2 * PI * u + axis,
          i = Math.round(v * 22);
        const r = 0.006 + Math.pow(sin(PI * v), 0.61) * (1.25 - 0.5 * v);
        return curve
          .getPointAt(v)
          .addScaledVector(frames.normals[i], r * width * cos(a))
          .addScaledVector(frames.binormals[i], r * depth * sin(a))
          .toArray();
      },
      false,
      true,
    );
  }
  function sweptWaves() {
    for (let j = -4; j <= 4; j++) {
      const fall = 1 - (j * j) / 22,
        x = 15 * j;
      lock(
        j === 1 || j === -3 ? wave : hair,
        [
          [x, 123 + fall * 8, 81 - 1.8 * j * j],
          [x - 7, 138 + fall * 23, 92 - 1.86 * j * j],
          [x + 2, 147 + fall * 39, 67 - 1.3 * j * j],
          [x + 14, 156 + fall * 29, 18 - j * j],
          [x + 9, 149 + fall * 14, -42 + j * j],
          [x * 0.91, 103, -78 + 1.8 * j * j],
        ],
        19,
        14,
      );
    }
    lock(
      wave,
      [
        [-57, 130, 71],
        [-34, 153, 101],
        [1, 180, 92],
        [34, 192, 61],
        [69, 156, 11],
      ],
      16,
      13,
    );
    lock(
      hair,
      [
        [-39, 129, 84],
        [-7, 155, 105],
        [27, 176, 93],
        [57, 168, 60],
        [79, 131, 27],
      ],
      17,
      11,
    );
    lock(
      hair,
      [
        [4, 151, 82],
        [37, 144, 107],
        [62, 154, 83],
        [73, 149, 47],
        [80, 93, 21],
      ],
      13,
      10,
    );
    lock(
      wave,
      [
        [-75, 92, 35],
        [-72, 131, 50],
        [-62, 155, 72],
        [-31, 170, 90],
        [2, 170, 88],
      ],
      13,
      10,
    );
    lock(
      light,
      [
        [-46, 140, 89],
        [-22, 158, 110],
        [10, 181, 98],
        [33, 193, 68],
      ],
      4.1,
      3.2,
    );
  }

  function curlyCrop() {
    // Stagger rows of tight, lobed curls over the cap. Place each clump
    // on the skull, nudging it upward as the scalp turns toward the crown.
    const rings = [26, 24, 21, 16, 10, 5, 1];
    rings.forEach((count, row) => {
      for (let k = 0; k < count; k++) {
        const a = 2 * PI * ((k + 0.46 * (row % 2)) / count) - PI;
        const t = row / (rings.length - 1);
        const start = Math.max(edge(a) + 10, 98 + 12 * cos(a));
        const seed = 9.82 * k + 1.67 * row;
        const [x, y, z] = surface(a, mix(start, 182, sin((t * PI) / 2)), 5 * (1 - t));
        const r = 12 + 3 * t + 1.7 * sin(seed);
        sheet(
          cos(seed) > 0.63 ? wave : hair,
          12,
          8,
          (u, v) => {
            const angle = 2 * PI * u,
              lat = PI * (v - 0.5);
            const w = r * cos(lat) * (1 + 0.117 * cos(3 * angle + seed + 4 * v) * cos(lat));
            return [x + w * sin(angle), y + 5 * t + r * sin(lat), z + w * cos(angle)];
          },
          false,
          true,
        );
      }
    });
  }

  function tiedHair() {
    // Comb long strands over the crown, then draw the sides back above
    // the ears. The gathered ends meet a fabric tie behind the skull.
    for (let j = -4; j <= 4; j++) {
      const x = j * 15,
        q = (j * j) / 16;
      lock(
        j % 3 ? hair : wave,
        [
          [x, 136 - 13 * q, 85 - 28 * q],
          [x, 160 - 22 * q, 80 - 12 * q],
          [x * 0.9, 185 - 24 * q, 31],
          [x * 0.78, 183 - 16 * q, -25],
          [x * 0.55, 161, -65],
          [x * 0.3, 149, -83],
        ],
        15,
        9,
      );
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        lock(
          i % 2 ? hair : wave,
          [
            [s * 68, 85 + i * 13, 42],
            [s * (82 - i * 3), 96 + 15 * i, 16],
            [s * (81 - i * 5), 104 + 14 * i, -26],
            [s * (64 - i * 6), 123 + 9 * i, -58],
            [s * 28, 148, -83],
          ],
          11,
          8,
        );
      }
    }
    const tie = paint(0x253246, 0.8);
    // A tilted local frame keeps the knot and its tie perpendicular
    // to the direction the hair leaves the back of the head.
    const axis = (x, y, z) => [x, 155 + 0.8 * y + 0.6 * z, -71 - 0.6 * y + 0.8 * z];
    sheet(
      tie,
      48,
      4,
      (u, v) => {
        const a = 2 * PI * u,
          r = 40 + 2 * sin(PI * v);
        return axis(r * sin(a), v * 16 - 8, r * cos(a));
      },
      false,
      true,
    );
    sheet(
      hair,
      96,
      32,
      (u, v) => {
        const a = 2 * PI * u,
          lat = PI * (v - 0.5);
        const r = cos(lat) * (54 + 3 * sin(13 * a + 6 * v) + 1.5 * cos(23 * a - 2 * v));
        return axis(r * sin(a), 38 + 47 * sin(lat), r * 0.94 * cos(a));
      },
      false,
      true,
    );
    for (let i = 0; i < 6; i++) {
      const points = [];
      for (let j = 0; j <= 6; j++) {
        const a = (i * PI) / 3 + j * 0.19,
          lat = (j * PI) / 6;
        const r = 54 * sin(lat);
        points.push(axis(r * sin(a), 38 - 47 * cos(lat), 0.94 * r * cos(a)));
      }
      lock(i % 2 ? hair : wave, points, 7, 5);
    }
  }
  if (hairStyle === 'crop') curlyCrop();
  else if (hairStyle === 'bun') tiedHair();
  else sweptWaves();

  // Beard follows the jaw, tapering into the sideburn at each ear.
  if (beard)
    sheet(shade, 88, 24, (u, v) => {
      const a = 1.68 * (2 * u - 1),
        d = abs(a);
      const top =
        -18 +
        21 * smooth((d - 0.13) / 0.44) +
        28 * smooth((d - 0.55) / 0.62) +
        59 * smooth((d - 1.12) / 0.21);
      const bottom = -52 + 18 * smooth((d - 0.6) / 0.9);
      const [x, y, z] = surface(a, mix(bottom, top, v), 1.1 + 3.7 * (1 - v));
      return [x, y - 2 * (1 - v), z];
    });
  const strip = (mat, x0, x1, path, width, offset, bulge = 0.7) => {
    sheet(mat, 28, 6, (u, v) => {
      const x = mix(x0, x1, u),
        y = path(u) + (v - 0.5) * width(u);
      return [x, y, face(x, y) + offset + bulge * sin(PI * v)];
    });
  };
  // Lips and relaxed corners.
  strip(
    lip,
    -24,
    24,
    (u) => 4 + 5.4 * (2 * u - 1) ** 2,
    (u) => 12 * sin(PI * u),
    0.65,
    2.8,
  );
  strip(
    umber,
    -24,
    24,
    (u) => 5 + 5.2 * (2 * u - 1) ** 2 + 0.54 * cos(4 * PI * u),
    (u) => 2.8 * sin(PI * u) ** 0.45,
    3.6,
    0.3,
  );
  if (beard) {
    strip(
      shade,
      -25,
      25,
      (u) => 13 - 5.2 * (2 * u - 1) ** 2 + 2 * sin(PI * 2 * u) ** 2,
      (u) => 9.5 * sin(PI * u) ** 0.35,
      1.2,
      2,
    );
    strip(
      shade,
      -10,
      10,
      () => -12,
      (u) => 9 * sin(PI * u),
      0.8,
    );
  }

  for (const s of [-1, 1]) {
    oval(skin, 79 * s, 53, 7, 12.5, 22.5, 14.1, -s * 0.23);
    oval(warm, 88 * s, 55, 9, 4.2, 14, 9.5, -s * 0.24);
    oval(skin, 90 * s, 52, 5, 2.8, 7, 4.4, -s * 0.23);
    oval(skin, 84 * s, 49, 16, 5.1, 7, 6);
    const nostril = 10.5 * noseScale;
    oval(umber, s * nostril, 34.5, face(nostril, 34.5), 4 * noseScale, 1.65, 1.65, s * 0.21);

    // Lid and iris patches share a curved support so the outer corner of
    // each eye turns back towards the temple.
    const eyeY = (q) => 72.3 + q * 1.3;
    const eyeZ = (x, y) => {
      const dx = (x * s - 33) / 17.8,
        dy = (y - eyeY(dx)) / 8.4;
      return face(x, y) + 0.8 + 5.1 * Math.max(0, 1 - dx * dx - dy * dy);
    };
    function lid(mat, outer, h, offset) {
      sheet(
        mat,
        32,
        10,
        (u, v) => {
          const q = 2 * u - 1,
            x = s * (33 + q * 17.8),
            curve = (1 - q * q) ** 0.72;
          const y = eyeY(q) + curve * (outer + v * h);
          return [x, y, eyeZ(x, y) + offset];
        },
        s < 0,
      );
    }
    lid(white, -5.1, 12.7, 0);
    lid(warm, -7.8, 2.8, 0.12);
    // Blink over the curved cornea without modifying eyeball placement.
    for (const upper of [true, false]) {
      const cols = 26,
        rows = upper ? 7 : 1;
      const piece = sheet(upper ? skin : lash, cols, rows, () => [0, 0, 0], s < 0);
      piece.userData.keep = true;
      piece.frustumCulled = false;
      const g = piece.geometry,
        p = g.getAttribute('position');
      let last = -1;
      updates.push((speed, time) => {
        const at = time % 15.8;
        const close = Math.max(
          ...[2.39, 5.71, 10.61, 14.47].map(
            (t) => smooth((at - t + 0.076) / 0.065) * smooth((t + 0.119 - at) / 0.105),
          ),
        );
        if (close === last) return;
        last = close;
        for (let j = 0; j <= rows; j++)
          for (let i = 0; i <= cols; i++) {
            const q = (2 * i) / cols - 1,
              curve = (1 - q * q) ** 0.72,
              x = s * (33 + q * 17.8);
            const base = 6.65 - 12.35 * close;
            const y = eyeY(q) + curve * (upper ? mix(base, 10.1, j / rows) : base - 2.25 + 2.45 * j);
            const d = upper ? 1.42 * (1 - (j / rows) ** 4) : 1.85;
            p.setXYZ(j * (cols + 1) + i, x * 0.001, y * 0.001, (eyeZ(x, y) + d) * 0.001);
          }
        p.needsUpdate = true;
        g.computeVertexNormals();
      });
    }
    function disc(mat, x0, y0, rx, ry, offset) {
      sheet(
        mat,
        24,
        5,
        (u, v) => {
          const x = x0 + rx * v * cos(u * 2 * PI),
            y = y0 + ry * v * sin(u * 2 * PI);
          return [x, y, eyeZ(x, y) + offset];
        },
        true,
        true,
      );
    }
    const X = s * 31.9;
    disc(iris, X, 73.25, 6.1, 5.95, 0.32);
    disc(amber, X, 73.25, 5.1, 4.98, 0.52);
    disc(iris, X, 73.4, 3.68, 3.78, 0.71);
    disc(white, X - 1.9, 75.4, 1.26, 1.26, 0.89);
    sheet(
      hair,
      28,
      7,
      (u, v) => {
        const x = s * (12 + 46 * u);
        const y = 85 + 5.8 * sin(u * PI * 0.95) + u * 1.1 + (v - 0.5) * 9.7 * (1 - u ** 3) * smooth(10 * u);
        return [x, y, face(x, y) + 0.68 + 2.4 * sin(PI * v)];
      },
      s < 0,
    );
  }
}
