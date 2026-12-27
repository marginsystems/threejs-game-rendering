const base = {
  name: 'Miles',
  skin: 0xc17b55,
  hairStyle: 'wave',
  hairColor: 0x24191a,
  beard: true,
  faceWidth: 1,
  jawWidth: 1,
  noseScale: 1,
  build: 1,
  legs: 1,
  jersey: 0xff542d,
  trim: 0x105662,
  raceKit: true,
  seed: 12,
  // The speeds this character likes, in m/s, for the game to steer it with. The
  // movement itself follows whatever speed it is given.
  walk: 1.32,
  run: 3.62,
  gait: {},
};
export const profiles = Object.freeze({
  miles: Object.freeze(base),
  sam: Object.freeze({
    ...base,
    name: 'Sam',
    skin: 0x854936,
    hairStyle: 'bun',
    hairColor: 0x20191b,
    beard: false,
    faceWidth: 0.93,
    jawWidth: 0.86,
    noseScale: 0.92,
    build: 0.9,
    legs: 0.89,
    jersey: 0x079699,
    trim: 0xffbe46,
    raceKit: false,
    seed: 48,
    walk: 1.21,
    run: 3.36,
  }),
  kit: Object.freeze({
    ...base,
    name: 'Kit',
    skin: 0xe6a474,
    hairStyle: 'crop',
    hairColor: 0x6b3120,
    beard: false,
    faceWidth: 1.06,
    jawWidth: 1.08,
    noseScale: 1.07,
    build: 1.095,
    legs: 1.1,
    jersey: 0x6349cb,
    trim: 0x46adb8,
    seed: 95,
    walk: 1.45,
    run: 3.92,
  }),
  ada: Object.freeze({
    ...base,
    name: 'Ada',
    skin: 0xeab58f,
    hairStyle: 'bun',
    hairColor: 0x9a4a22,
    beard: false,
    faceWidth: 0.94,
    jawWidth: 0.85,
    noseScale: 0.88,
    build: 0.92,
    legs: 1.03,
    jersey: 0xe9b22f,
    trim: 0x1d3a63,
    seed: 31,
    walk: 1.4,
    run: 3.75,
  }),
  noor: Object.freeze({
    ...base,
    name: 'Noor',
    skin: 0x9c6240,
    hairStyle: 'crop',
    hairColor: 0x17120f,
    faceWidth: 1.05,
    jawWidth: 1.1,
    noseScale: 1.1,
    build: 1.12,
    legs: 0.94,
    jersey: 0x2f9d63,
    trim: 0xe6e1d2,
    raceKit: false,
    seed: 73,
    walk: 1.25,
    run: 3.4,
  }),
});

export function resolveProfile(options) {
  const p = { ...base, ...options };
  for (const key of Object.keys(p))
    if (!Object.hasOwn(base, key)) throw new Error('Unknown character property ' + key);
  for (const [key, min, max] of [
    ['build', 0.88, 1.12],
    ['legs', 0.88, 1.12],
    ['faceWidth', 0.9, 1.1],
    ['jawWidth', 0.83, 1.17],
    ['noseScale', 0.8, 1.2],
    ['walk', 0.8, 1.65],
    ['run', 2.8, 4.2],
  ]) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max)
      throw new RangeError(key + ' must be in [' + min + ', ' + max + ']');
  }
  for (const key of ['skin', 'hairColor', 'jersey', 'trim', 'seed']) {
    if (!Number.isInteger(p[key]) || p[key] < 0 || p[key] > 0xffffff)
      throw new RangeError('Invalid ' + key);
  }
  if (
    typeof p.beard !== 'boolean' ||
    typeof p.raceKit !== 'boolean' ||
    typeof p.name !== 'string' ||
    !p.name.trim()
  )
    throw new TypeError('Invalid character name or kit flags');
  if (!p.gait || typeof p.gait !== 'object') throw new TypeError('gait must be a style object');
  if (!['wave', 'crop', 'bun'].includes(p.hairStyle)) throw new RangeError('Invalid hairStyle');
  return Object.freeze(p);
}
