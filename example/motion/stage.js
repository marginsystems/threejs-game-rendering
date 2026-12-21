import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { loadProbes, lightActors } from "../../src/index.js";

export async function stage(actor, canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const gl = renderer.getContext();
  const samples = gl.getParameter(gl.SAMPLES);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    studio = new T.Group();
  scene.add(studio, actor);
  scene.background = new T.Color(0x111c28);
  scene.fog = new T.FogExp2(0x111c28, 0.135);
  const room = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room).texture;
  scene.environmentIntensity = 0.38;
  room.dispose();
  pmrem.dispose();
  const grid = await (await fetch("./assets/grid.json")).json();
  const [field, atlas] = await Promise.all([
    loadProbes("./assets/probes.bin", grid),
    new T.TextureLoader().loadAsync("./assets/light.png"),
  ]);
  lightActors(actor, field);
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);
  actor.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    for (const m of [
      o.material.map,
      o.material.normalMap,
      o.material.metalnessMap,
      o.material.roughnessMap,
    ])
      if (m) m.anisotropy = aniso;
  });
  const key = new T.DirectionalLight(0xffdcc2, 2.65);
  key.position.set(-3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -2,
    right: 2,
    top: 2,
    bottom: -2,
    near: 0.2,
    far: 14,
  });
  key.shadow.normalBias = 0.009;
  key.shadow.bias = -0.00025;
  const rim = new T.DirectionalLight(0x90ceff, 3.55);
  rim.position.set(3, 4, -3);
  studio.add(key, key.target, rim, rim.target);
  const mat = new T.MeshStandardMaterial({ color: 0x27394d, roughness: 0.85 });
  const distance = { value: 0 };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      distanceZ: distance,
      bake: { value: atlas },
      exposureScale: { value: grid.range },
    });
    s.vertexShader = "#define USE_UV\n" + s.vertexShader;
    s.fragmentShader =
      `#define USE_UV
 uniform float distanceZ,exposureScale;
 uniform sampler2D bake;
 ` +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
 vec2 p=(vUv-.5)*vec2(20.,-20.);
 vec2 g=(p+vec2(0.,distanceZ))*2.;
 vec2 lines=abs(fract(g+.5)-.5)/max(fwidth(g),vec2(.0001));
 float line=1.-smoothstep(.12,1.,min(lines.x,lines.y));
 float lane=1.-smoothstep(.004,.014,abs(abs(p.x)-.93));
 float tick=(1.-smoothstep(.005,.023,abs(fract(g.y+.5)-.5)))*step(.92,abs(p.x))*step(abs(p.x),1.06);
 diffuseColor.rgb+=vec3(.075,.11,.14)*line;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.39,.13),max(lane,tick)*.7);
 `,
        )
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
 reflectedLight.indirectDiffuse += material.diffuseColor * texture2D(bake,vUv).rgb * exposureScale;
 `,
        );
  };
  const ground = new T.Mesh(new T.PlaneGeometry(20, 20), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  studio.add(ground);
  const feet = ["l", "r"].map((side) => {
    const tip = actor.getObjectByName("ball_" + side);
    const ring = new T.Mesh(
      new T.RingGeometry(0.122, 0.132, 64),
      new T.MeshBasicMaterial({
        color: 0x67ffcb,
        toneMapped: false,
        transparent: true,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    const shadow = new T.Mesh(
      new T.PlaneGeometry(0.44, 0.52),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader:
          "varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader:
          "varying vec2 st; uniform float strength; void main(){gl_FragColor=vec4(.0,.01,.02,strength*(1.-smoothstep(.0,.5,length(st-.5))));}",
        uniforms: { strength: { value: 1 } },
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow, ring);
    return { tip, ring, shadow, point: new T.Vector3() };
  });
  const camera = new T.PerspectiveCamera(37, 1, 0.03, 45);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 0.85;
  controls.maxDistance = 6;
  controls.maxPolarAngle = Math.PI * 0.49;
  let close = false;
  function reset(feetOnly = false) {
    close = feetOnly;
    const h = close ? 0.21 : 0.74;
    controls.target.set(0, h, studio.position.z);
    camera.position
      .copy(controls.target)
      .add(
        close
          ? new T.Vector3(-1.82, 0.48, 0.56)
          : new T.Vector3(-3.36, 0.75, 2.15),
      );
    controls.update();
  }
  function resize() {
    renderer.setPixelRatio(devicePixelRatio * (samples >= 4 ? 1 : 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov =
      camera.aspect < 0.8
        ? 49
        : innerHeight < 560
          ? 51
          : innerHeight < 740
            ? 45
            : 40;
    camera.updateProjectionMatrix();
  }
  resize();
  reset();
  window.addEventListener("resize", resize);
  return {
    reset,
    draw(show) {
      const dz = actor.position.z - studio.position.z;
      camera.position.z += dz;
      controls.target.z += dz;
      controls.update();
      studio.position.z = actor.position.z;
      field.uniforms.gridOrigin.value.z = grid.origin[2] + actor.position.z;
      distance.value = actor.position.z % 1;
      for (const { tip, ring, shadow, point } of feet) {
        tip.getWorldPosition(point);
        ring.visible = show;
        ring.position.set(point.x, 0.005, point.z);
        ring.material.opacity = point.y < 0.07 ? 1 : 0.24;
        ring.material.color.setHex(point.y < 0.07 ? 0x68ffd2 : 0x93b5d1);
        shadow.position.set(point.x, 0.002, point.z - 0.045);
        shadow.material.uniforms.strength.value =
          0.85 * Math.max(0, 1 - point.y / 0.26);
      }
      renderer.render(scene, camera);
    },
  };
}
