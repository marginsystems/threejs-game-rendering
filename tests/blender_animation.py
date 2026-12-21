"""Run with blender -b --factory-startup -t 1 --python-exit-code 1 -P tests/blender_animation.py."""

import runpy
import tempfile
from pathlib import Path
from unittest.mock import patch

import bpy

helper = (
    Path(__file__).resolve().parents[1]
    / "skills/threejs-character-animation/scripts/assemble_fbx.py"
)
module = runpy.run_path(str(helper))
assemble = module["assemble"]


def synthetic(path):
    bpy.context.scene.render.fps = 30
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.object.armature_add(enter_editmode=True)
    rig = bpy.context.object
    bones = rig.data.edit_bones
    root = bones[0]
    root.name = "Hips"
    root.head = (0, 0, 1)
    root.tail = (0, 0, 1.2)
    arm = bones.new("Hand" if path != "wrong" else "Other")
    arm.head = (0, 0, 1.2)
    arm.tail = (0.25, 0, 1.2)
    arm.parent = root
    bpy.ops.object.mode_set(mode="OBJECT")
    if path == "body":
        bpy.ops.mesh.primitive_cube_add(size=0.3, location=(0, 0, 1.2))
        cube = bpy.context.object
        cube.modifiers.new("Skin", "ARMATURE").object = rig
        cube.vertex_groups.new(name="Hand").add(list(range(8)), 1, "REPLACE")
        return rig, {rig, cube}
    joint = rig.pose.bones[1]
    for frame in (1, 16, 31):
        joint.rotation_quaternion = (
            1,
            0,
            (0.5 if path == "A" else -0.5) if frame == 16 else 0,
            0,
        )
        joint.keyframe_insert("rotation_quaternion", frame=frame)
    return rig, {rig}


with (
    tempfile.TemporaryDirectory() as tmp,
    patch.dict(assemble.__globals__, load=synthetic),
):
    dest = Path(tmp) / "test.glb"
    bpy.context.scene.render.fps = 30
    try:
        assemble("body", [("Bad", "wrong")], dest)
    except ValueError as exc:
        assert "reparented" in str(exc), exc
    else:
        raise AssertionError("Mismatched skeleton accepted")
    assert not dest.exists()
    assemble("body", [("Wave", "A"), ("Reach", "B")], dest)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(dest))
    rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    assert len(rig.animation_data.nla_tracks) == 2
    samples = []
    data = rig.animation_data
    data.action = None
    for track in data.nla_tracks:
        track.mute = True
    for track in data.nla_tracks:
        track.mute = False
        strip = track.strips[0]
        bpy.context.scene.frame_set(round((strip.frame_start + strip.frame_end) / 2))
        samples.append(rig.pose.bones["Hand"].matrix_basis.to_quaternion())
        track.mute = True
    assert samples[0].rotation_difference(samples[1]).angle > 1
    print(
        "PASS: generated rig, rejected mismatched joints and round-tripped two actions"
    )
