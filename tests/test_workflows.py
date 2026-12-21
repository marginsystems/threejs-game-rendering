import hashlib
import importlib.util
import io
import json
import math
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SKILLS = Path(__file__).resolve().parents[1] / "skills"


def helper(skill, name):
    file = SKILLS / skill / "scripts" / (name + ".py")
    spec = importlib.util.spec_from_file_location(name, file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sky = helper("threejs-polyhaven-sky", "fetch_sky")
link = helper("threejs-cad-machinery", "check_linkage")


class Mechanics(unittest.TestCase):
    def test_sample(self):
        spec = json.loads((SKILLS / "threejs-cad-machinery/bogie.json").read_text())
        result = link.check(spec)
        self.assertEqual(result["samples"], 65)
        self.assertGreater(result["minimum_gap"], spec["min_gap"])
        for knee, target in zip(result["target_knees"], spec["targets"]):
            self.assertAlmostEqual(math.dist(spec["start"], knee), 2.1)
            self.assertAlmostEqual(math.dist(target, knee), 2.1)

    def test_intermediate_collision(self):
        spec = {
            "start": [0, 0],
            "lengths": [1, 1],
            "targets": [[1, -0.5], [1, 0.5]],
            "branch": 1,
            "link_radius": 0.01,
            "obstacles": [[1, 0, 0.05]],
            "steps": 1,
        }
        link.check(spec)
        with self.assertRaisesRegex(ValueError, "Sample 1"):
            link.check(dict(spec, steps=2))

    def test_impossible(self):
        for y in (0, 2, 3):
            with self.assertRaises(ValueError):
                link.knee([0, 0], [y, 0], [1, 1], 1)


class Sky(unittest.TestCase):
    def test_resolution(self):
        for header in (b"#?RGBE\n-Y 1024 +X 2048\n", b"not a panorama"):
            with self.assertRaises(ValueError):
                sky.dimensions(header)

    def test_download_integrity(self):
        blob = b"#?RADIANCE\n\n-Y 2048 +X 4096\n"
        meta = {
            "size": len(blob),
            "url": "https://dl.polyhaven.org/sky.hdr",
            "md5": hashlib.md5(blob, usedforsecurity=False).hexdigest(),
        }
        files = json.dumps({"hdri": {"4k": {"hdr": meta}}}).encode()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sky"
            with (
                patch.object(
                    sky,
                    "request",
                    side_effect=[io.BytesIO(files), io.BytesIO(blob[:-1])],
                ),
                self.assertRaises(ValueError),
            ):
                sky.fetch("test", path)
            self.assertFalse(path.exists())
            with patch.object(
                sky, "request", side_effect=[io.BytesIO(files), io.BytesIO(blob)]
            ):
                result = sky.fetch("test", path)
            self.assertEqual(json.loads((path / "sky.json").read_text()), result)
            with self.assertRaises(FileExistsError):
                sky.fetch("test", path)
