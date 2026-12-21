import hashlib
import importlib.util
import io
import json
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

SKILLS = Path(__file__).resolve().parents[1] / "skills"
CHECK = SKILLS / "threejs-game-rendering/scripts/check_glb.py"
spec = importlib.util.spec_from_file_location(
    "scan", SKILLS / "threejs-photogrammetry/scripts/fetch_scan.py"
)
scan = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scan)


def entry(name, data):
    return {
        "url": name,
        "size": len(data),
        "md5": hashlib.md5(data, usedforsecurity=False).hexdigest(),
    }


class Scan(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name) / "stage"
        buf = io.BytesIO()
        Image.new("RGB", (1024, 1024)).save(buf, "JPEG")
        self.image = buf.getvalue()

    def run_fetch(self, kind, files, blobs):
        with (
            patch.object(
                scan, "metadata", side_effect=[{"type": kind, "name": "Test"}, files]
            ),
            patch.object(
                scan, "request", side_effect=lambda url: io.BytesIO(blobs[url])
            ),
        ):
            return scan.fetch("test", self.out, "1k")

    def test_pack_and_audit(self):
        vertices = struct.pack("<9f", 0, 0, 0, 1, 0, 0, 0, 1, 0)
        binding = {"index": 0}
        doc = {
            "asset": {"version": "2.0"},
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0}],
            "meshes": [
                {
                    "primitives": [
                        {"attributes": {"POSITION": 0, "TEXCOORD_0": 1}, "material": 0}
                    ]
                }
            ],
            "buffers": [{"uri": "a.bin", "byteLength": 60}],
            "bufferViews": [
                {"buffer": 0, "byteLength": 36},
                {"buffer": 0, "byteOffset": 36, "byteLength": 24},
            ],
            "accessors": [
                {
                    "bufferView": 0,
                    "componentType": 5126,
                    "count": 3,
                    "type": "VEC3",
                    "min": [0, 0, 0],
                    "max": [1, 1, 0],
                },
                {"bufferView": 1, "componentType": 5126, "count": 3, "type": "VEC2"},
            ],
            "textures": [{"source": 0}],
            "images": [{"uri": "textures/a.jpg"}],
            "materials": [
                {
                    "pbrMetallicRoughness": {
                        "baseColorTexture": binding,
                        "metallicRoughnessTexture": binding,
                    },
                    "normalTexture": binding,
                }
            ],
        }
        deps = {
            "a.bin": vertices + struct.pack("<6f", 0, 0, 1, 0, 0, 1),
            "textures/a.jpg": self.image,
        }
        root = json.dumps(doc).encode()
        item = entry("model", root)
        item["include"] = {name: entry(name, data) for name, data in deps.items()}
        files = {"gltf": {"1k": {"gltf": item}}}
        result = self.run_fetch(2, files, {"model": root, **deps})
        self.assertEqual(
            sorted(p.name for p in self.out.iterdir()), ["model.glb", "scan.json"]
        )
        path = self.out / "model.glb"
        self.assertEqual(
            result["model"]["sha256"], hashlib.sha256(path.read_bytes()).hexdigest()
        )
        subprocess.run([sys.executable, CHECK, path], check=True, capture_output=True)
        del item["include"]["textures/a.jpg"]
        self.out = self.out.parent / "incomplete"
        with self.assertRaisesRegex(ValueError, "Missing glTF"):
            self.run_fetch(2, files, {"model": root, **deps})
        self.assertFalse(self.out.exists())

    def test_surface(self):
        files = {
            role: {"1k": {"jpg": entry(role, self.image)}}
            for role in ("Diffuse", "nor_gl", "arm")
        }
        blobs = dict.fromkeys(files, self.image)
        result = self.run_fetch(1, files, blobs)
        self.assertEqual(
            [item["pixels"] for item in result["files"]], [[1024, 1024]] * 3
        )
        with self.assertRaises(FileExistsError):
            self.run_fetch(1, files, blobs)
        self.out = self.out.parent / "corrupt"
        blobs["arm"] = bytes(len(self.image))
        with self.assertRaisesRegex(ValueError, "integrity"):
            self.run_fetch(1, files, blobs)
        self.assertFalse(self.out.exists())

    def test_plan_with_height(self):
        item = entry("map", self.image)
        files = {role: {"4k": {"jpg": item}} for role in ("Diffuse", "nor_gl", "arm")}
        files["Displacement"] = {"4k": {"png": item}}
        with (
            patch.object(
                scan, "metadata", side_effect=[{"type": 1, "name": "Soil"}, files]
            ),
            patch.object(scan, "request") as request,
        ):
            plan = scan.fetch("soil", self.out, height=True, plan=True)
            request.assert_not_called()
        self.assertEqual(plan["download_bytes"], 4 * len(self.image))
        self.assertEqual(plan["files"][-1]["path"], "Displacement.png")
        self.assertFalse(self.out.exists())

    def test_strict_inputs(self):
        for uri in [
            "../bad",
            "/bad",
            "https://bad.example/image",
            "bad%2Fname",
            r"a\b",
        ]:
            with self.assertRaises(ValueError):
                scan.local_name(uri)
        with self.assertRaises(ValueError):
            scan.select({}, "surface", "4k", False)
        with self.assertRaises(ValueError):
            scan.select({}, "model", "4k", True)
        with self.assertRaises(ValueError):
            scan.request("https://example.com/asset")
