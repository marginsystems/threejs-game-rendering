import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { corner, parts, limits } from "./rig.js";
import { studio } from "./studio.js";
const $ = (id) => document.getElementById(id);
const pressed = (button, on) => button.setAttribute("aria-pressed", String(on));
const v = (...args) => new T.Vector3(...args);
const mm = (x) => Math.round(x * 1000) + " mm";
const deg = (x) => T.MathUtils.radToDeg(x).toFixed(1) + "°";

async function start() {
  const loader = new GLTFLoader();
  const { wheel: w } = await (await fetch("./assets/cadManifest.json")).json();
  const models = Object.fromEntries(
    await Promise.all(
      parts.map(async (name) => [
        name,
        (await loader.loadAsync("./assets/hero_" + name + ".glb")).scene,
      ]),
    ),
  );
  const rig = corner(w, models);
  const canvas = document.querySelector("canvas");
  const stage = await studio(rig, canvas);
  const { root, legs } = rig;
  // Minimal fixed jig for the hull-side eyes. The rest of the vehicle is omitted.
  const metal = new T.MeshStandardMaterial({
    color: 0x4e5964,
    roughness: 0.44,
    metalness: 0.67,
  });
  function fixed(geometry, p, rot = 0) {
    const mesh = new T.Mesh(geometry, metal);
    mesh.rotation.x = rot;
    mesh.position.copy(p);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  const mount = legs[0].top;
  fixed(new T.BoxGeometry(0.3, 0.16, 1.58), v(mount.x, mount.y + 0.24, 0));
  for (const { top } of legs) {
    for (const sign of [-1, 1])
      fixed(
        new T.BoxGeometry(0.18, 0.32, 0.05),
        top.clone().add(v(0, 0.08, 0.135 * sign)),
      );
    fixed(new T.CylinderGeometry(0.045, 0.045, 0.36, 24), top, Math.PI / 2);
  }
  fixed(new T.CylinderGeometry(0.105, 0.105, 0.58, 32), v(), Math.PI / 2);
  fixed(new T.CylinderGeometry(0.11, 0.11, 0.24, 32), rig.mount.clone(), 0);
  const wire = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      color: 0x5cfff0,
      depthTest: false,
      transparent: true,
    }),
  );
  const lines = new T.BufferAttribute(new Float32Array(36), 3);
  wire.geometry.setAttribute("position", lines);
  wire.renderOrder = 10;
  wire.frustumCulled = false;
  root.add(wire);
  const markers = [...$("markers").children];
  const facts = [
    [
      "Swing axle",
      "The beam pivots at the differential. Follow the wheel centre as it moves along an arc.",
    ],
    [
      "Twin coilovers",
      "The upper eyes stay fixed. Both lower pins swing with the beam, changing the pitch of the eight-turn springs.",
    ],
    [
      "Steering hub",
      "Steer to turn the portal gearbox with the hub. Spin the wheel to see the gearbox stay still.",
    ],
  ];
  function select(i) {
    markers.forEach((m, j) => pressed(m, j === i));
    $("number").textContent = "0" + (i + 1);
    $("part").textContent = facts[i][0];
    $("info").textContent = facts[i][1];
  }
  markers.forEach((m, i) => (m.onclick = () => select(i)));
  const views = [...$("camera").children];
  function active(name) {
    views.forEach((b) => pressed(b, b.id === name));
  }
  views.forEach(
    (b) =>
      (b.onclick = () => {
        active(b.id);
        stage.reset(b.id);
      }),
  );
  stage.controls.addEventListener("start", () => active(null));
  const tyre = [];
  rig.wheel.traverse((o) => {
    if (o.isMesh) tyre.push(o);
  });
  function appearance() {
    const ghost = $("wheel").value === "ghost";
    rig.wheel.visible = $("wheel").value !== "hidden";
    for (const mesh of tyre) {
      mesh.material.transparent = ghost;
      mesh.material.opacity = ghost ? 0.16 : 1;
      mesh.material.depthWrite = !ghost;
      mesh.material.needsUpdate = true;
      mesh.castShadow = !ghost;
    }
  }
  $("wheel").onchange = appearance;
  let cycling = false,
    spinning = false,
    angle = limits.rest,
    spin = 0,
    phase = 0;
  function cycle(on) {
    if (on && !cycling)
      phase = Math.asin(
        T.MathUtils.clamp(
          (2 * angle - limits.droop - limits.bump) /
            (limits.bump - limits.droop),
          -1,
          1,
        ),
      );
    cycling = on;
    pressed($("cycle"), on);
    $("cycle").textContent = on ? "Ⅱ Pause travel" : "▶ Cycle travel";
  }
  function rotate(on) {
    spinning = on;
    pressed($("spin"), on);
    $("spin").textContent = on ? "Stop wheel" : "Spin wheel";
  }
  function setTravel(a) {
    angle = a;
    $("travel").value = Math.round(a * 1000);
  }
  $("cycle").onclick = () => cycle(!cycling);
  $("spin").onclick = () => rotate(!spinning);
  $("travel").oninput = () => {
    cycle(false);
    angle = Number($("travel").value) / 1000;
  };
  for (const b of document.querySelectorAll("[data-stop]"))
    b.onclick = () => {
      cycle(false);
      setTravel(limits[b.dataset.stop]);
    };
  for (const b of document.querySelectorAll("[data-lock]"))
    b.onclick = () => {
      $("steer").value = Number(b.dataset.lock) * w.max_steer_rad * 1000;
    };
  function reset() {
    cycle(false);
    rotate(false);
    spin = 0;
    setTravel(limits.rest);
    $("steer").value = 0;
    $("wheel").value = "solid";
    appearance();
    $("joints").checked = true;
    $("diagram").checked = false;
    select(0);
    active("home");
    stage.reset("home");
  }
  $("reset").onclick = reset;
  $("loading").hidden = true;
  document.querySelector("main").hidden = false;
  reset();
  const project = v(),
    origin = v(),
    up = v(0, 1, 0);
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.06, (now - prev) * 0.001);
    prev = now;
    if (cycling) {
      phase += dt * 1.12;
      setTravel(
        T.MathUtils.lerp(
          limits.droop,
          limits.bump,
          0.5 + 0.5 * Math.sin(phase),
        ),
      );
    }
    if (spinning) spin = (spin + 1.35 * dt) % (Math.PI * 2);
    const pose = rig.update(angle, Number($("steer").value) / 1000, spin);
    $("height").textContent = mm(pose.travel);
    $("angle").textContent = deg(pose.steer);
    $("swing").textContent = deg(angle);
    $("span").textContent = mm(pose.length);
    $("gap").textContent = "≥ " + Math.floor(pose.gap * 1000) + " mm";
    const lower = legs[0].lower.position;
    wire.visible = $("diagram").checked;
    if (wire.visible) {
      const axis = up.clone().applyQuaternion(rig.arm.quaternion);
      const extent = axis.multiplyScalar(1.15);
      const pts = [
        origin,
        pose.center,
        legs[0].top,
        lower,
        legs[1].top,
        legs[1].lower.position,
        rig.mount,
        pose.lug,
        pose.center.clone().sub(extent),
        pose.center.clone().add(extent),
        v(0, 0, -0.7),
        v(0, 0, 0.7),
      ];
      pts.forEach((p, i) => lines.setXYZ(i, p.x, p.y, p.z));
      lines.needsUpdate = true;
    }
    stage.render();
    $("markers").hidden = $("caption").hidden = !$("joints").checked;
    if ($("joints").checked) {
      const points = [origin, lower, pose.center];
      markers.forEach((m, i) => {
        project
          .copy(points[i])
          .applyMatrix4(root.matrixWorld)
          .project(stage.camera);
        m.hidden = Math.abs(project.z) > 1;
        m.style.transform =
          "translate(-50%,-50%) translate(" +
          ((1 + project.x) * canvas.clientWidth) / 2 +
          "px," +
          ((1 - project.y) * canvas.clientHeight) / 2 +
          "px)";
      });
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch((e) => {
  $("loading").textContent = "Could not load the suspension. " + e.message;
  console.error(e);
});
