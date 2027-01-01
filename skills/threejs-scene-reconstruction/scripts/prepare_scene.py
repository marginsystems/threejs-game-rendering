# /// script
# requires-python = ">=3.11,<3.12"
# dependencies = ["bpy==5.0.1", "numpy==1.26.4"]
# ///
"""Inspect the active scene of a reconstructed .blend and optionally export a static GLB."""

import argparse
from collections import Counter
import hashlib
import json
import math
from pathlib import Path
import shutil
import struct
import tempfile

SEMANTICS = ("sa_semantic_name", "sa_semantic_id", "sa_semantic_label")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def y_up(vector):
    return [vector.x, vector.z, -vector.y]


def mesh_record(obj):
    from mathutils import Vector

    corners = [y_up(obj.matrix_world @ Vector(corner)) for corner in obj.bound_box]
    return {
        "name": obj.name,
        "label": obj.get("sa_semantic_label") if isinstance(obj.get("sa_semantic_label"), str) else None,
        "bounds": [[op(values) for values in zip(*corners)] for op in (min, max)],
        "materials": [slot.material.name for slot in obj.material_slots if slot.material],
        "modifiers": [modifier.type for modifier in obj.modifiers],
        "hideRender": obj.hide_render,
    }


def camera_pose(camera, scene):
    from mathutils import Vector

    lens = camera.data
    world = camera.matrix_world
    rotation = world.to_quaternion()
    pose = {
        "name": camera.name,
        "type": lens.type,
        "position": y_up(world.translation),
        "forward": y_up(rotation @ Vector((0, 0, -1))),
        "up": y_up(rotation @ Vector((0, 1, 0))),
        "shift": [lens.shift_x, lens.shift_y],
        "clip": [lens.clip_start, lens.clip_end],
    }
    if lens.type == "PERSP":
        frame = lens.view_frame(scene=scene)
        slopes = [point.y / -point.z for point in frame]
        pose["verticalFovDegrees"] = math.degrees(2 * math.atan((max(slopes) - min(slopes)) / 2))
    return pose


def inventory(scene):
    objects = list(scene.objects)
    meshes = [obj for obj in objects if obj.type == "MESH"]
    triangles = {data: len(data.loop_triangles) for data in {obj.data for obj in meshes}}
    materials = {slot.material for obj in meshes for slot in obj.material_slots if slot.material}
    node_types = {
        mat.name: {node.type for node in mat.node_tree.nodes}
        for mat in materials if mat.node_tree
    }
    warnings = []
    if not meshes:
        warnings.append("No source mesh objects in this scene.")
    missing_uv = [obj.name for obj in meshes if not obj.data.uv_layers]
    if missing_uv:
        warnings.append("Check mesh UVs before baking or adding tiled maps.")
    procedural = sorted(
        name for name, types in node_types.items()
        if any(kind.startswith("TEX_") and kind != "TEX_IMAGE" for kind in types)
        or types.intersection({"GROUP", "ATTRIBUTE", "BUMP", "DISPLACEMENT", "MIX_SHADER"})
    )
    volumes = sorted(name for name, types in node_types.items() if any("VOLUME" in kind for kind in types))
    if procedural:
        warnings.append("Inspect procedural materials and groups. Bake or rebuild unsupported nodes.")
    if volumes:
        warnings.append("Isolate volume carriers before they turn into solid boxes.")
    if scene.camera is None:
        warnings.append("No active camera. Choose and record a reference pose.")
    elif scene.camera.matrix_world.is_identity:
        warnings.append("Active camera at identity. Check for a downward view at the origin.")
    if scene.world or any(obj.type == "LIGHT" for obj in objects):
        warnings.append("Recreate the world and compare light power and exposure at a fixed camera.")
    if any(obj.is_instancer or any(mod.type == "NODES" for mod in obj.modifiers) for obj in objects):
        warnings.append("Inspect instances and realize missing geometry on an export copy.")
    render = scene.render
    return {
        "scene": scene.name,
        "frame": scene.frame_current,
        "metresPerUnit": scene.unit_settings.scale_length,
        "aspect": (render.resolution_x * render.pixel_aspect_x) / (render.resolution_y * render.pixel_aspect_y),
        "viewTransform": scene.view_settings.view_transform,
        "exposure": scene.view_settings.exposure,
        "activeCamera": scene.camera.name if scene.camera else None,
        "cameras": [camera_pose(obj, scene) for obj in objects if obj.type == "CAMERA"],
        "lights": Counter(obj.data.type for obj in objects if obj.type == "LIGHT"),
        "meshObjects": len(meshes),
        "meshes": [mesh_record(obj) for obj in meshes],
        "trianglesAcrossObjects": sum(triangles[obj.data] for obj in meshes),
        "trianglesInUniqueMeshes": sum(triangles.values()),
        "missingUV": sorted(missing_uv),
        "proceduralCandidates": procedural,
        "volumeCandidates": volumes,
        "materials": len(materials),
        "labelCounts": Counter(obj["sa_semantic_label"] for obj in meshes
                               if isinstance(obj.get("sa_semantic_label"), str)),
        "warnings": warnings,
    }


def strip_extras(item):
    extras = item.pop("extras", None)
    if isinstance(extras, dict):
        allowed = {key: extras[key] for key in SEMANTICS if type(extras.get(key)) in (str, int)}
        if allowed:
            item["extras"] = allowed
    return item


def inspect_glb(raw, target):
    with raw.open("rb") as stream:
        magic, version, size, length, chunk = struct.unpack("<4sIII4s", stream.read(20))
        if (magic, version, chunk) != (b"glTF", 2, b"JSON") or size != raw.stat().st_size or length > size - 20 or length % 4:
            raise ValueError("Invalid GLB header")
        gltf = json.loads(stream.read(length), object_hook=strip_extras)
        if not gltf.get("meshes"):
            raise ValueError("Export contains no meshes")
        if any("uri" in resource for group in ("buffers", "images") for resource in gltf.get(group, [])):
            raise ValueError("Expected embedded resources")
        binary_size, kind = struct.unpack("<I4s", stream.read(8))
        if kind != b"BIN\x00" or binary_size != size - 28 - length or binary_size % 4:
            raise ValueError("Invalid GLB binary chunk")
        nodes = gltf.get("nodes", [])
        labels = Counter(
            node["extras"]["sa_semantic_label"] for node in nodes
            if "mesh" in node and isinstance(node.get("extras", {}).get("sa_semantic_label"), str)
        )
        encoded = json.dumps(gltf, separators=(",", ":"), allow_nan=False).encode()
        encoded += b" " * (-len(encoded) % 4)
        with target.open("xb") as output:
            output.write(struct.pack("<4sIII4s", magic, version, size - length + len(encoded), len(encoded), chunk))
            output.write(encoded)
            output.write(struct.pack("<I4s", binary_size, kind))
            shutil.copyfileobj(stream, output)
    return {
        "sha256": digest(target),
        "bytes": target.stat().st_size,
        "meshNodes": sum("mesh" in node for node in nodes),
        "primitivesInUniqueMeshes": sum(len(mesh["primitives"]) for mesh in gltf["meshes"]),
        "labelCounts": labels,
        "cameras": len(gltf.get("cameras", [])),
        "lights": sum("KHR_lights_punctual" in node.get("extensions", {}) for node in nodes),
        "materials": len(gltf.get("materials", [])),
        "images": len(gltf.get("images", [])),
        "extensionsUsed": gltf.get("extensionsUsed", []),
    }


def prepare(source, destination, export):
    if source.suffix.lower() != ".blend" or not source.is_file():
        raise ValueError("Expected a local .blend file")
    if destination.exists() or destination.is_symlink():
        raise FileExistsError(f"Choose a new output directory: {destination}")

    import bpy

    bpy.context.preferences.filepaths.use_scripts_auto_execute = False
    result = bpy.ops.wm.open_mainfile(filepath=str(source.resolve()), load_ui=False, use_scripts=False)
    if "FINISHED" not in result:
        raise ValueError("Blender could not open the source")
    report = inventory(bpy.context.scene)
    report.update(source=source.name, sourceSHA256=digest(source), blender=bpy.app.version_string)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as scratch:
        stage = Path(scratch).resolve()
        ready = stage / "ready"
        ready.mkdir()
        if export:
            raw = stage / "raw.glb"
            result = bpy.ops.export_scene.gltf(
                filepath=str(raw), export_format="GLB", use_active_scene=True,
                use_renderable=True, export_yup=True, export_cameras=True, export_lights=True,
                export_extras=True, export_animations=False, export_current_frame=True, export_apply=True,
            )
            if "FINISHED" not in result:
                raise ValueError("Blender export cancelled")
            glb = report["glb"] = inspect_glb(raw, ready / "scene.glb")
            if glb["labelCounts"] != report["labelCounts"]:
                report["warnings"].append("Mesh labels changed. Check hidden objects and instances.")
            if not glb["images"]:
                report["warnings"].append("No image textures in the GLB. Inspect material detail.")
        (ready / "report.json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n", encoding="utf-8")
        ready.rename(destination)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path, help="New directory for report.json and optional scene.glb")
    parser.add_argument("--export", action="store_true", help="Also export renderable objects in the active scene")
    args = parser.parse_args()
    try:
        report = prepare(args.source, args.destination, args.export)
    except (OSError, RuntimeError, ValueError, struct.error) as error:
        parser.exit(1, f"Scene preparation failed: {error}\n")
    print(args.destination / "report.json")
    for message in report["warnings"]:
        print(message)


if __name__ == "__main__":
    main()
