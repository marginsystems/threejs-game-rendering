"""Rebuild the travelling studio's diffuse atlas and probe volume in Blender."""

import runpy
from pathlib import Path
import bpy
from mathutils import Vector

here = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
world = bpy.data.worlds.new("Studio")
world.color = (0.09, 0.12, 0.18)
bpy.context.scene.world = world
for position, energy, color in [
    ((-3, 4, 5), 180, (1, 0.84, 0.69)),
    ((3, -3, 4), 95, (0.44, 0.71, 1)),
]:
    bpy.ops.object.light_add(type="AREA", location=position)
    lamp = bpy.context.object
    lamp.rotation_euler = (-Vector(position)).to_track_quat("-Z", "Y").to_euler()
    lamp.data.energy = energy
    lamp.data.color = color
    lamp.data.size = 3
runpy.run_path(str(here.parents[1] / "blender/bake.py"))["bake"](
    here / "studio.json", here / "assets", 512, 48
)
