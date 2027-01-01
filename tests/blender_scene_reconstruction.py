# /// script
# requires-python = ">=3.11,<3.12"
# dependencies = ["bpy==5.0.1", "numpy==1.26.4"]
# ///
"""Run with uv run tests/blender_scene_reconstruction.py. All assets are synthetic."""

import hashlib
import json
from pathlib import Path
import runpy
import struct
import tempfile
import unittest

import bpy

helper = Path(__file__).resolve().parents[1] / "skills/threejs-scene-reconstruction/scripts/prepare_scene.py"
prepare = runpy.run_path(str(helper))["prepare"]


def make_scene(source):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.object
    obj.name = "Front rail"
    obj["sa_semantic_label"] = "fence"
    obj["sa_semantic_name"] = "Rails beside the water"
    obj["sa_semantic_id"] = 0
    obj["private_note"] = "do not export"
    obj.data.uv_layers.remove(obj.data.uv_layers.active)
    mat = bpy.data.materials.new("Weathered wood")
    mat.node_tree.nodes.new("ShaderNodeTexNoise")
    mat.node_tree.nodes.new("ShaderNodeVolumePrincipled")
    mat["notes"] = "do not export"
    obj.data.materials.append(mat)
    obj.keyframe_insert("location", frame=1)
    obj.location = (2, 3, 4)
    obj.keyframe_insert("location", frame=9)
    scene = bpy.context.scene
    copy = obj.copy()
    copy.hide_render = True
    scene.collection.objects.link(copy)
    bpy.ops.object.light_add(type="POINT")
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    scene.frame_set(9)
    bpy.ops.wm.save_as_mainfile(filepath=str(source))


class SceneTransfer(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.source = Path(tmp.name) / "source.blend"
        self.output = Path(tmp.name) / "output"

    def test_transfer(self):
        make_scene(self.source)
        before = self.source.read_bytes()
        report = prepare(self.source, self.output, True)
        self.assertEqual(self.source.read_bytes(), before)
        self.assertEqual(json.loads((self.output / "report.json").read_text()), report)
        self.assertEqual(report["sourceSHA256"], hashlib.sha256(before).hexdigest())
        self.assertEqual(report["frame"], 9)
        self.assertEqual(report["trianglesInUniqueMeshes"], 12)
        self.assertEqual(report["trianglesAcrossObjects"], 24)
        self.assertEqual(len(report["missingUV"]), 2)
        self.assertEqual(report["proceduralCandidates"], ["Weathered wood"])
        self.assertEqual(report["volumeCandidates"], ["Weathered wood"])
        self.assertEqual(report["cameras"][0]["forward"], [0, -1, 0])
        self.assertTrue(any("identity" in message for message in report["warnings"]))
        rail = next(m for m in report["meshes"] if m["name"] == "Front rail")
        self.assertEqual(rail["bounds"], [[1, 3, -4], [3, 5, -2]])
        self.assertEqual(report["labelCounts"], {"fence": 2})
        self.assertEqual(report["glb"]["labelCounts"], {"fence": 1})
        self.assertTrue(any("labels changed" in message for message in report["warnings"]))
        self.assertEqual(report["glb"]["lights"], 1)
        self.assertEqual(report["glb"]["cameras"], 1)
        path = self.output / "scene.glb"
        data = path.read_bytes()
        self.assertEqual(hashlib.sha256(data).hexdigest(), report["glb"]["sha256"])
        self.assertNotIn(b"do not export", data)
        magic, version, size, count = struct.unpack_from("<4sIII", data)
        self.assertEqual((magic, version, size), (b"glTF", 2, len(data)))
        gltf = json.loads(data[20:20 + count])
        self.assertNotIn("animations", gltf)
        node, = [n for n in gltf["nodes"] if "mesh" in n]
        self.assertEqual(node["translation"], [2, 4, -3])
        self.assertEqual(node["extras"], {
            "sa_semantic_label": "fence", "sa_semantic_name": "Rails beside the water", "sa_semantic_id": 0,
        })
        with self.assertRaises(FileExistsError):
            prepare(self.source, self.output, True)
        self.assertEqual(path.read_bytes(), data)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(path))
        mesh, = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
        self.assertEqual(mesh["sa_semantic_label"], "fence")
        self.assertEqual(len(mesh.data.loop_triangles), 12)

    def test_empty_scene(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(self.source))
        report = prepare(self.source, self.output, False)
        self.assertIsNone(report["activeCamera"])
        self.assertEqual(report["meshObjects"], 0)
        self.assertEqual(list(self.output.iterdir()), [self.output / "report.json"])
        failed = self.output.parent / "failed"
        with self.assertRaisesRegex(ValueError, "no meshes"):
            prepare(self.source, failed, True)
        self.assertFalse(failed.exists())


if __name__ == "__main__":
    unittest.main()
