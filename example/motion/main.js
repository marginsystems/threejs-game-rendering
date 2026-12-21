import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import {
  characterMotion,
  strideContact,
  approachSpeed,
} from "../../skills/threejs-character-animation/assets/motion/index.js";
import { stage } from "./stage.js";
import { fitClip } from "./fit.js";

const $ = (id) => document.getElementById(id);
const modes = [...document.querySelectorAll("[data-mode]")];
const pressed = (el, on) => el.setAttribute("aria-pressed", String(on));
async function start() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [{ scene: actor }, { scene: outfit }, ...takes] = await Promise.all(
    [
      "man",
      "ranger",
      "Idle_Loop",
      "Walk_Loop",
      "Jog_Fwd_Loop",
      "Punch_Cross",
    ].map((n) => loader.loadAsync("./assets/" + n + ".glb")),
  );
  const body = actor.getObjectByName("Eyes");
  const pieces = [];
  outfit.traverse((m) => {
    if (m.isSkinnedMesh && m.name.startsWith("Ranger_")) pieces.push(m);
  });
  for (const piece of pieces) {
    if (
      piece.skeleton.bones.some(
        (b, i) => body.skeleton.bones[i]?.name !== b.name,
      )
    )
      throw Error("Unexpected outfit rig");
    piece.bind(body.skeleton, body.bindMatrix);
    body.parent.add(piece);
  }
  const clips = takes.map((t) => fitClip(t.animations[0], t.scene, actor));
  const [idle, walk, jog, punch] = clips;
  const contact = strideContact(actor);
  const player = characterMotion(actor, {
    idle,
    gaits: [
      { clip: walk, groundSpeed: 1.04, shortSpeed: 0.93 },
      { clip: jog, groundSpeed: 6, jog: true, shortSpeed: 4.1 },
    ],
    contact: {
      restore: () => contact.restore(),
      apply: (...a) =>
        $("plant").checked ? contact.apply(...a) : contact.apply(0, 0, 0, 0),
    },
  });
  const view = await stage(actor, document.querySelector("canvas"));
  const meters = clips.map((clip, i) => {
    const row = document.createElement("div");
    row.className = "meter";
    row.innerHTML =
      "<span>" +
      ["Idle", "Walk", "Jog", "Punch"][i] +
      '</span><div class="track"><i></i></div><span></span>';
    $("meters").append(row);
    const action = player.mixer.clipAction(clip);
    return () => (action.isScheduled() ? action.getEffectiveWeight() : 0);
  });
  const bars = [...$("meters").children];
  let mode = 1,
    paused = false,
    auto = false,
    clock = 0,
    busy = 0,
    speed = 0,
    focus = false;
  function pause(value) {
    paused = value;
    $("pause").textContent = value ? "▶" : "Ⅱ";
    $("pause").setAttribute("aria-label", value ? "Play" : "Pause");
  }
  function loop(value) {
    auto = value;
    clock = 0;
    pressed($("auto"), auto);
  }
  function choose(i) {
    mode = i;
    modes.forEach((b, j) => pressed(b, j === i));
  }
  function hit() {
    player.strike(punch, { fade: 0.085 });
    busy = punch.duration * 0.87;
  }
  modes.forEach(
    (b, i) =>
      (b.onclick = () => {
        loop(false);
        choose(i);
        pause(false);
      }),
  );
  $("pause").onclick = () => pause(!paused);
  $("punch").onclick = () => {
    loop(false);
    hit();
    pause(false);
  };
  $("auto").onclick = () => {
    loop(!auto);
    if (auto) {
      choose(0);
      pause(false);
    }
  };
  $("blend").onchange = () => player.setBlending($("blend").checked);
  $("plant").onchange = () => player.resetContact();
  function camera(state) {
    focus = state;
    view.reset(state);
    pressed($("feet"), state);
  }
  $("feet").onclick = () => camera(!focus);
  $("reset").onclick = () => camera(false);
  window.addEventListener("keydown", (e) => {
    if (
      e.repeat ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.target.matches("select,input")
    )
      return;
    if (e.code === "Space") {
      e.preventDefault();
      pause(!paused);
    }
    if (["1", "2", "3", "4"].includes(e.key))
      (modes[Number(e.key) - 1] ?? $("punch")).click();
  });
  const timeline = [
    [1, 1],
    [3.5, 2],
    [6, 0],
    [7.4, 3],
    [7.77, 3],
    [9.6, 1],
    [11.5, 0],
  ];
  const frame = (dt) => {
    if (auto) {
      const prev = clock;
      clock += dt;
      for (const [t, i] of timeline)
        if (prev < t && clock >= t) i === 3 ? hit() : choose(i);
      if (clock >= 13) clock = 0;
    }
    const resume = busy > 0 && busy <= dt;
    busy = Math.max(0, busy - dt);
    const target = busy ? 0 : [0, 1.04, 4.6][mode];
    const v = approachSpeed(speed, target, 4.6, dt);
    actor.position.z += ((speed + v) * dt) / 2;
    speed = v;
    player.update(dt, {
      speed,
      resume,
      stoppingIn: target === 0 ? (speed * 0.34) / 4.6 : Infinity,
    });
  };
  let last = performance.now();
  function draw(now) {
    const elapsed = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (!paused) {
      let t = elapsed * Number($("rate").value);
      do {
        const step = Math.min(1 / 60, t);
        frame(step);
        t -= step;
      } while (t > 1e-7);
    }
    const weights = meters.map((get) => get());
    // A restarted strike also has a held outgoing action.
    weights[3] = Math.max(0, 1 - weights[0] - weights[1] - weights[2]);
    bars.forEach((row, i) => {
      row.querySelector("i").style.transform = "scaleX(" + weights[i] + ")";
      row.lastChild.textContent = Math.round(weights[i] * 100) + "%";
    });
    $("velocity").textContent = speed.toFixed(2);
    $("status").textContent = paused
      ? "Paused"
      : busy
        ? "Punch"
        : mode === 0 && speed
          ? "Braking"
          : ["Idle", "Walking", "Jogging"][mode];
    view.draw($("marks").checked);
    requestAnimationFrame(draw);
  }
  $("load").hidden = true;
  document.querySelector("main").hidden = false;
  draw(last);
}
start().catch((error) => {
  $("load").textContent = "Motion study failed to load. " + error.message;
  console.error(error);
});
