import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { loadProbes, lightActors } from "../../src/probes.js";

// Fine, deterministic surface grain over the original baked occlusion.
function finish(maxAniso) {
  const n = 1024,
    height = new Float32Array(n * n);
  const data = () => new Uint8Array(n * n * 4);
  const albedo = data(),
    normal = data(),
    rough = data();
  let seed = 7;
  for (let i = 0; i < height.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    height[i] = seed / 4294967296;
  }
  for (let i = 0; i < height.length; i++) {
    const h = height[i],
      c = 230 + 24 * h,
      r = 193 + 61 * h,
      k = 4 * i;
    albedo[k] = albedo[k + 1] = albedo[k + 2] = c;
    rough[k] = rough[k + 1] = rough[k + 2] = r;
    normal[k] = 128 + 27 * (h - height[i % n === n - 1 ? i + 1 - n : i + 1]);
    normal[k + 1] = 128 + 27 * (h - height[(i + n) % height.length]);
    normal[k + 2] = 255;
    albedo[k + 3] = normal[k + 3] = rough[k + 3] = 255;
  }
  const tex = (bytes) => {
    const texture = new T.DataTexture(bytes, n, n);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = Math.min(maxAniso, 16);
    texture.generateMipmaps = true;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  };
  const map = tex(albedo);
  map.colorSpace = T.SRGBColorSpace;
  return { map, normalMap: tex(normal), roughnessMap: tex(rough) };
}
const paint = {
  TireRubber: [0x292c31, 0.96, 0.02],
  TireTreadDust: [0x434346, 0.91, 0.02],
  RimTitanium: [0x939fa9, 0.46, 0.72],
  HubDarkSteel: [0x42484e, 0.43, 0.7],
  AccentRed: [0xf89620, 0.43, 0.3],
  BrakeRotor: [0x69717c, 0.44, 0.72],
  BoltsChrome: [0xd2d7dc, 0.3, 0.9],
  PortalGun: [0x8994a0, 0.48, 0.66],
  PortalDark: [0x363e47, 0.52, 0.64],
  PortalRed: [0xc84722, 0.43, 0.48],
  PortalChrome: [0xc7d0da, 0.3, 0.82],
  StrutDark: [0x444e5a, 0.45, 0.7],
  StrutChrome: [0xd4dfe9, 0.31, 0.88],
  StrutRed: [0xe0661d, 0.42, 0.55],
  SpringSteel: [0xffaa16, 0.36, 0.48],
};
export async function studio(rig, canvas) {
  const scene = new T.Scene(),
    renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  const gl = renderer.getContext(),
    samples = gl.getParameter(gl.SAMPLES);
  renderer.setPixelRatio(devicePixelRatio * (samples >= 4 ? 1 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const camera = new T.PerspectiveCamera(35, 1, 0.02, 40);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 0.48;
  controls.maxDistance = 5;
  controls.maxPolarAngle = Math.PI * 0.56;
  const room = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room).texture;
  scene.environmentIntensity = 0.68;
  room.dispose();
  pmrem.dispose();
  scene.background = new T.Color(0x151c24);
  scene.fog = new T.FogExp2(0x151c24, 0.22);
  // Reuse Stride's empty Cycles studio. This static scale fits the entire
  // mechanism into its 1.8 x 2 x 1.8 metre probe volume.
  const base = "../motion/assets/";
  const grid = await (await fetch(base + "grid.json")).json();
  const [field, atlas] = await Promise.all([
    loadProbes(base + "probes.bin", grid),
    new T.TextureLoader().loadAsync(base + "light.png"),
  ]);
  rig.root.scale.setScalar(0.32);
  rig.root.position.set(-0.64, 0.864, 0);
  scene.add(rig.root);
  const maps = finish(renderer.capabilities.getMaxAnisotropy());
  rig.root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const mat = o.material,
      values = paint[mat.name];
    if (!values) return;
    mat.color.setHex(values[0]);
    mat.roughness = values[1];
    mat.metalness = values[2];
    const g = o.geometry;
    if (!g.attributes.uv) {
      const pos = g.attributes.position,
        uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) + 0.4 * pos.getZ(i)) * 0.001;
        uv[i * 2 + 1] = (pos.getY(i) + 0.25 * pos.getZ(i)) * 0.001;
      }
      g.setAttribute("uv", new T.BufferAttribute(uv, 2));
    }
    Object.assign(mat, maps);
  });
  lightActors(rig.root, field);
  const key = new T.DirectionalLight(0xffe1bc, 2.85),
    rim = new T.DirectionalLight(0xb4d9ff, 3.65);
  key.position.set(-2, 4, 3);
  rim.position.set(2, 3, -3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -1.7,
    right: 1.7,
    bottom: -1.7,
    top: 1.7,
    near: 0.1,
    far: 12,
  });
  key.shadow.normalBias = 0.003;
  key.shadow.bias = -0.00018;
  scene.add(key, rim);
  const surface = new T.MeshStandardMaterial({
    color: 0x1e2730,
    roughness: 0.92,
    lightMap: atlas,
    lightMapIntensity: grid.range,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(20, 20), surface);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const lines = new T.GridHelper(10.24, 64, 0x6c8193, 0x465461);
  lines.material.transparent = true;
  lines.material.opacity = 0.29;
  lines.position.y = 0.001;
  scene.add(lines);
  const target = new T.Vector3(0, 0.78, 0);
  let preset = "home";
  const directions = {
    home: [-0.53, 0.23, 1],
    side: [0, 0, 1],
    top: [0, 1, 0.001],
  };
  function reset(name) {
    preset = name;
    const dir = new T.Vector3(...directions[name]).normalize();
    const distance =
      (name === "top" ? 2.65 : 3.52) * Math.max(1, 0.88 / camera.aspect);
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(dir, distance);
    controls.update();
  }
  new ResizeObserver(() => {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (preset) reset(preset);
  }).observe(canvas);
  controls.addEventListener("start", () => {
    preset = null;
  });
  reset("home");
  return {
    camera,
    controls,
    reset,
    render() {
      renderer.render(scene, camera);
    },
  };
}
