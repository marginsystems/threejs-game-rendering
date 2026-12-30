#!/usr/bin/env bash
# Stage only the browser files. Keep the relative module paths used by npm run demo.
set -euo pipefail
cd "$(dirname "$0")/.."
site=_site
# Only the generated Pages directory is replaced between builds.
node -e "require('node:fs').rmSync('_site', { recursive: true, force: true })"
mkdir "$site"
for file in \
  LICENSE \
  docs/{game-dev-kits.svg,github.svg,demo-stride.jpg} \
  example/glb-animation-checker/{index.html,style.css,app.js,inspect.js} \
  example/{index.html,main.js,Diffuse.jpg,arm.jpg,nor_gl.jpg,light.jpg,sky.hdr,crossing.bin,grid.json} \
  example/motion/{index.html,style.css,main.js,stage.js,fit.js,LICENSE,README.md} \
  example/motion/assets/{man.glb,ranger.glb,Idle_Loop.glb,Walk_Loop.glb,Jog_Fwd_Loop.glb,Punch_Cross.glb,grid.json,probes.bin,light.png} \
  example/suspension/{index.html,style.css,main.js,studio.js,rig.js,LICENSE,README.md} \
  example/suspension/assets/{cadManifest.json,hero_wheel.glb,hero_portal.glb,hero_swing_axle.glb,hero_coilover_{upper,lower,spring}.glb} \
  src/{index,optics,probes,road}.js \
  skills/threejs-character-animation/assets/motion/{index.js,gait.js,motion-blend.js,stride-sample.js,stride-contact.js,LICENSE} \
  node_modules/three/{LICENSE,build/three.module.js,build/three.core.js} \
  node_modules/three/examples/jsm/{controls/OrbitControls,environments/RoomEnvironment,libs/meshopt_decoder.module,loaders/GLTFLoader,loaders/HDRLoader,utils/BufferGeometryUtils}.js
do
  mkdir -p "$site/$(dirname "$file")"
  cp "$file" "$site/$file"
done
cat > "$site/index.html" <<'HTML'
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=./example/">
<title>Three.js Game Rendering demos</title>
<a href="./example/">After rain</a> · <a href="./example/motion/">Stride</a> · <a href="./example/glb-animation-checker/">GLB animation checker</a> · <a href="./example/suspension/">Suspension lab</a>
</html>
HTML
