const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const MAX_JSON = 8 * 1024 * 1024;

function check(condition, message = "The GLB has incomplete or invalid metadata.") {
  if (!condition) throw new Error(message);
}

async function read(file, offset, size) {
  check(offset + size <= file.size, "The GLB ends before its declared data.");
  try {
    const bytes = await file.slice(offset, offset + size).arrayBuffer();
    if (bytes.byteLength === size) return new DataView(bytes);
  } catch {
    // File system errors may contain a private path.
  }
  throw new Error("Could not read the file. Choose it again or try another copy.");
}

async function metadata(file) {
  const header = await read(file, 0, 20);
  check(header.getUint32(0, true) === 0x46546c67 && header.getUint32(4, true) === 2,
    "Choose a binary glTF 2.0 file (.glb or .vrm).");
  check(header.getUint32(8, true) === file.size, "The file size does not match its GLB header.");
  const size = header.getUint32(12, true);
  check(header.getUint32(16, true) === JSON_CHUNK && size > 0 && size % 4 === 0,
    "The first GLB chunk must contain aligned JSON metadata.");
  check(size <= MAX_JSON, "This file exceeds the 8 MiB limit for JSON metadata.");

  // Skip binary payloads, including any extension chunks. Bound header reads too.
  let offset = 20 + size;
  for (let i = 0; offset < file.size; i++) {
    check(i < 64, "This file has too many chunks to inspect.");
    const chunk = await read(file, offset, 8);
    const length = chunk.getUint32(0, true);
    const type = chunk.getUint32(4, true);
    offset += 8 + length;
    check(type !== JSON_CHUNK && (type !== BIN_CHUNK || i === 0) &&
      length % 4 === 0 && offset <= file.size, "The GLB has an invalid chunk or chunk length.");
  }

  const json = await read(file, 20, size);
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    throw new Error("The GLB metadata is not valid UTF-8 JSON.");
  }
}

function records(value = []) {
  check(Array.isArray(value) && value.every(item =>
    item !== null && typeof item === "object" && !Array.isArray(item)));
  return value;
}

function at(list, index) {
  check(Number.isInteger(index) && index >= 0 && index < list.length);
  return list[index];
}

function summarizeClip(clip, accessors, nodes) {
  const channels = records(clip.channels);
  const samplers = records(clip.samplers);
  check(channels.length && samplers.length);
  let end = 0, known = true;
  for (const channel of channels) {
    const sampler = at(samplers, channel.sampler);
    const { min, max, type } = at(accessors, sampler.input);
    at(accessors, sampler.output);
    check(typeof channel.target?.path === "string");
    if (channel.target.node !== undefined) at(nodes, channel.target.node);
    if (type !== "SCALAR" || !Array.isArray(min) || !Array.isArray(max) ||
        min.length !== 1 || max.length !== 1 || !Number.isFinite(min[0]) ||
        !Number.isFinite(max[0]) || min[0] < 0 || max[0] < min[0]) {
      known = false;
    } else {
      end = Math.max(end, max[0]);
    }
  }
  return {
    name: typeof clip.name === "string" ? clip.name : "",
    channels: channels.length,
    // Matches three.js AnimationClip.duration, which runs from time 0 to the latest keyframe.
    duration: known ? end : null,
  };
}

/** Inspect the declared rig and clips without loading geometry, textures or keyframes. */
export async function inspectGLB(file) {
  const doc = await metadata(file);
  check(doc?.asset?.version === "2.0", "The file must contain glTF 2.0 metadata.");
  const meshes = records(doc.meshes);
  const skins = records(doc.skins);
  const nodes = records(doc.nodes);
  const accessors = records(doc.accessors);
  const joints = new Set();
  for (const skin of skins) {
    check(Array.isArray(skin.joints) && skin.joints.length);
    for (const index of skin.joints) {
      at(nodes, index);
      joints.add(index);
    }
  }
  let skinnedMeshCount = 0;
  for (const node of nodes) {
    if (node.mesh !== undefined) at(meshes, node.mesh);
    if (node.skin !== undefined) {
      at(skins, node.skin);
      check(node.mesh !== undefined);
      skinnedMeshCount++;
    }
  }
  const clips = records(doc.animations).map(clip => summarizeClip(clip, accessors, nodes));
  return { meshCount: meshes.length, skinCount: skins.length, jointCount: joints.size, skinnedMeshCount, clips };
}
