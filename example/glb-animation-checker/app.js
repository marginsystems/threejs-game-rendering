import { inspectGLB } from "./inspect.js";

const $ = selector => document.querySelector(selector);
const samples = document.querySelectorAll("[data-sample]");
const fileInput = $("#file");
const feedback = $("#feedback");
let request = 0;

function explain({ meshCount, skinnedMeshCount, clips }) {
  if (!meshCount && clips.length) {
    return ["Clips without a mesh", "Load a compatible character separately. Give its scene to AnimationMixer and use a clip from this file. Check that the animated node names and rest poses match."];
  }
  if (!meshCount) {
    return ["No meshes or clips", "This file may contain only a scene or a skeleton. Check the selected objects and animation settings in your exporter."];
  }
  if (!skinnedMeshCount && clips.length) {
    return ["Animation without a skinned mesh", "These clips could move objects or drive morph targets. Check their tracks before using them for a skeletal character."];
  }
  if (!skinnedMeshCount) {
    return ["No skinned meshes or clips", "For character movement, bind the mesh to a skeleton and export both together. Include the actions you want to play."];
  }
  if (clips.length) {
    return ["Skinned mesh and animation clips", "Check which nodes the tracks target. Use an AnimationMixer on the loaded scene to test each clip and inspect how the mesh follows the skeleton."];
  }
  return ["Skinned mesh, no clips", "The mesh has a skeleton. Load a matching clip file separately, or include animation when you export the character."];
}

function render(data) {
  const { meshCount, skinCount, jointCount, skinnedMeshCount, clips } = data;
  $("#meshes").textContent = meshCount;
  $("#skins").textContent = skinCount;
  $("#joints").textContent = jointCount;
  $("#clips").textContent = clips.length;
  $("#list").hidden = !clips.length;
  const body = $("tbody");
  body.replaceChildren();
  const visible = clips.slice(0, 100);
  visible.forEach(({ name, channels, duration }, index) => {
    const row = body.insertRow();
    row.insertCell().textContent = name || `Untitled ${index + 1}`;
    row.insertCell().textContent = channels;
    row.insertCell().textContent = duration == null ? "Unknown" : `${duration.toFixed(2)} s`;
  });
  $("#limit").textContent = visible.length < clips.length ? `Showing the first ${visible.length} of ${clips.length} clips.` : "";
  const [title, advice] = explain(data);
  $("#diagnosis").textContent = title;
  $("#advice").textContent = advice;
  $("#preview").hidden = !skinnedMeshCount;
  $("#study").hidden = skinnedMeshCount > 0;
  $("#results").hidden = false;
  return title;
}

async function inspect(file, sample) {
  const id = ++request;
  for (const button of samples) button.setAttribute("aria-pressed", String(button === sample));
  $("#results").hidden = true;
  $("#filename").textContent = sample ? sample.dataset.sample : file.name;
  feedback.classList.remove("error");
  feedback.textContent = "Reading metadata…";
  try {
    if (sample) {
      const response = await fetch("../motion/assets/" + sample.dataset.sample);
      if (!response.ok) throw new Error("Sample unavailable");
      file = await response.blob();
    }
    const data = await inspectGLB(file);
    if (id !== request) return;
    const title = render(data);
    feedback.textContent = (sample ? "Sample" : "Local file") + " · " + Math.ceil(file.size / 1024).toLocaleString() + " KiB";
    const summary = document.createElement("span");
    summary.className = "sr-only";
    summary.textContent = " · " + title;
    feedback.append(summary);
  } catch (error) {
    if (id !== request) return;
    feedback.classList.add("error");
    feedback.textContent = sample ? "Sample unavailable. Choose a local file or retry." : error.message;
  }
}

$("#choose").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  fileInput.value = "";
  if (file) inspect(file);
});
for (const button of samples) button.addEventListener("click", () => inspect(null, button));

const drop = $("#drop");
document.addEventListener("dragover", event => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  drop.classList.add("drag");
});
document.addEventListener("dragleave", event => {
  if (!event.relatedTarget) drop.classList.remove("drag");
});
document.addEventListener("drop", event => {
  event.preventDefault();
  drop.classList.remove("drag");
  const file = event.dataTransfer.files[0];
  if (file) inspect(file);
});
inspect(null, samples[0]);
