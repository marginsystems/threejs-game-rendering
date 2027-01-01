# Plant assets

## What a good game plant contains

- A trunk and main limbs as tapered tubes with root flare, continuing below the origin.
- Foliage as bent, folded cards. Each card shows a whole twig cluster of 50 to 500 photographed leaves.
- An atlas of about 2048 px with four or more clusters: base color with alpha, tangent normal, and packed occlusion, roughness and translucency.
- Per vertex: outward-bent normals, occlusion, a slight tint, and wind weights (trunk sway, branch bend, phase, flutter).
- Three mesh levels from one skeleton and an impostor for trees and bushes.

## Baking clusters

1. Cut single leaves out of a photo atlas and turn each so its stem is at the bottom.
2. Rescale color so the mean matches a measured leaf, keeping about 60 percent of the original hue variation.
3. Grow a twig with side twigs in 3D and attach leaves in the species' real arrangement: alternate, opposite or tufted at the tips. Tilt leaves up to about 40 degrees out of plane.
4. Size leaves for the card they will sit on. A 1.4 m card with 10 cm leaves puts each leaf at 7 percent of the card. Oversized leaves are the most common giveaway.
5. Render orthographically at twice the size: unlit color, view-space normal, depth. Derive occlusion from depth. Leave gaps inside the cluster. 30 to 45 percent coverage is typical.
6. Fit the frame to the covered pixels with a margin, stem at bottom center.
7. Fill color, normal and data under transparent texels from nearby covered ones.

## Growing the skeleton

Use two or three branch levels. Vary length by height on the trunk (cone, dome, oval) and make one side 10 to 25 percent longer.

- Let limbs sag under their weight and turn up again at the tip. Add an occasional sharp kink. Steer the trunk back toward upright so drift does not tip the tree over.
- Thin each limb after every child leaves it, following the pipe model where cross sections add up. Swell the base of a limb where it joins.
- Cut off the unused end of a limb and drop twigs that carry no leaves.
- Ripple the cross section of thick limbs and keep bark texels the same size on thin and thick wood.
- Attach 800 to 1,200 cards to the outer half of the last two levels, in tufts of three to five around shared points. Turn about a quarter of them across the others so the crown holds up from below and from the side.
- Give each limb and tuft its own slight tint. Leave 10 to 20 percent of twigs bare and vary vigor per limb so the crown has masses and holes. About three leaf layers over the crown is enough.

For lower levels keep 65 and 35 percent of the cards and scale survivors by roughly `1 / sqrt(keep)`.

Compute occlusion by splatting card area into a coarse voxel grid and marching 16 to 20 rays per vertex. Use the same grid for every level so brightness matches.

## Small plants

- Grass: 150 to 220 photographed blades per card, 20 cards in a 1 m patch facing outward and leaning. Include a few dry blades and herbs.
- Ferns: one frond per card, 12 to 20 fronds in a spiral, arched along 6 to 8 segments.
- Flowers: a few crossed and scattered cards. Keep petals below about 0.7 linear and smaller than instinct suggests.

## Rocks and deadwood

Reduce scanned meshes with an attribute-aware simplifier such as meshoptimizer. Keep the ground line the author chose, because the buried part is often untextured. Fill empty texels around UV islands and grade the average color to sit with the soil. Lay long pieces along one axis so placement can test their whole length.

## Compression

- Write your own mip chain and encode it with KTX-Software 4.4: `ktx create --raw --width W --height H --levels N --format R8G8B8A8_SRGB`. In each level and each atlas tile, remap alpha so the share above 0.5 matches level 0.
- UASTC with rate distortion keeps thin twigs and blades in leaf color. ETC1S at quality 255 is enough for normals, packed data, impostors and ground at a third of the size.
- Store ground layers as one KTX2 array texture.
- Compress meshes with `EXT_meshopt_compression`.

## Sources and licenses

| Source | Use |
| --- | --- |
| [ambientCG](https://ambientcg.com/list?type=atlas) CC0 | Oak `LeafSet016`, beech-like `LeafSet014`, hazel `LeafSet024`, birch-like `LeafSet004`, maple `LeafSet010`, needles `LeafSet019`, grass `Foliage001`, `Foliage006`, `Foliage008`, seed heads `Foliage002`, `Foliage003`, litter `LeafSet012`, `LeafSet030` |
| [Poly Haven](https://polyhaven.com/models/nature) CC0 | Small plants, bark, ground, rocks, logs and stumps. No oak, beech, maple or birch |
| [cgbookcase](https://www.cgbookcase.com/textures) CC0 | Single leaves and birch bark. Normals are DirectX |
| [EZ-Tree](https://github.com/dgreenheck/ez-tree) MIT | Usable skeletons. Replace its leaf material and check scale |

Megascans, SpeedTree, The Grove, Maxtree and most marketplace packs have their own terms. They generally forbid redistributing the assets, and some restrict which engines or tools may use them. Record source, author and license for every input.
