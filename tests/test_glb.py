"""Run with python -m unittest discover -s tests in an environment with Pillow."""
import io
import json
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

CHECK = Path(__file__).resolve().parents[1] / "skills/threejs-game-rendering/scripts/check_glb.py"


def chunk(tag, raw, pad):
    data = raw + pad * (-len(raw) % 4)
    return struct.pack("<I4s", len(data), tag) + data


def fixture(width=1024, normal=True):
    image = io.BytesIO()
    Image.new("RGB", (width, 1024)).save(image, "PNG")
    raw = image.getvalue()
    slot = {"index": 0}
    mat = {"pbrMetallicRoughness": {"baseColorTexture": slot,
                                   "metallicRoughnessTexture": slot}}
    if normal:
        mat["normalTexture"] = slot
    doc = {"asset": {"version": "2.0"}, "materials": [mat],
           "textures": [{"source": 0}],
           "images": [{"bufferView": 0, "mimeType": "image/png"}],
           "buffers": [{"byteLength": len(raw)}],
           "bufferViews": [{"buffer": 0, "byteLength": len(raw)}]}
    parts = chunk(b"JSON", json.dumps(doc).encode(), b" ") + chunk(b"BIN\0", raw, b"\0")
    return struct.pack("<4sII", b"glTF", 2, len(parts) + 12) + parts


class Audit(unittest.TestCase):
    def check(self, data, code, message, *args):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sample.glb"
            path.write_bytes(data)
            result = subprocess.run([sys.executable, CHECK, path, *args],
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, code, result.stderr)
            self.assertIn(message, result.stdout + result.stderr)

    def test_threshold(self):
        self.check(fixture(), 0, "OK roughness (G) 1024x1024")

    def test_short_axis(self):
        self.check(fixture(512), 1, "REVIEW baseColor 512x1024")

    def test_missing(self):
        self.check(fixture(normal=False), 1, "REVIEW normal missing")

    def test_corrupt(self):
        self.check(fixture()[:-1], 2, "matching file length")

    def test_selection(self):
        self.check(fixture(), 2, "Invalid index", "--material", "-1")
