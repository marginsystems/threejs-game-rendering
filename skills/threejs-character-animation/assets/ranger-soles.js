// Fitting example for the Quaternius Ranger_Feet export in the motion study.
// Only for a rigid work boot. A barefoot character needs toe articulation.
// Return a private copy so the original skin still works with authored takes.
export function rangerWorkBoots(boots) {
  const joints = boots.skeleton.bones;
  const left = joints.findIndex(b => b.name === "foot_l");
  const right = joints.findIndex(b => b.name === "foot_r");
  if (boots.name !== "Ranger_Feet" || left < 0 || right < 0)
    throw new Error("Expected the Ranger boots and both ankle joints");
  const geometry = boots.geometry.clone();
  const { position, skinIndex, skinWeight } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    // Mesh-local metres. Leave the upper and cuff on the original weights.
    if (position.getY(i) > 0.045) continue;
    skinIndex.setXYZW(i, position.getX(i) > 0 ? left : right, 0, 0, 0);
    skinWeight.setXYZW(i, 1, 0, 0, 0);
  }
  return geometry;
}
