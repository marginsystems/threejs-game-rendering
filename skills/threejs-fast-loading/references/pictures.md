# Pictures and models

## What a picture costs

| | 1024² | 2048² | 4096² |
| --- | --- | --- | --- |
| On the card, with detail levels | 5 MB | 21 MB | 85 MB |
| Decoded copy in memory until closed | 4 MB | 16 MB | 64 MB |
| As KTX2 in BC7 or ASTC 4x4 on the card | 1.3 MB | 5.3 MB | 21 MB |

The size of the file says nothing about it. A 200 KB WebP can take 85 MB. `check-loading.ts` adds them up, also those inside GLB files.

## Let decoded copies go

`GLTFLoader` and `ImageBitmapLoader` keep the decoded picture after it is on the card. In a game with 194 pictures that was 2.2 GB nobody read again, and a computer with 8 GB began to swap. `sendPictures` closes each one after the last texture that shares its source is sent. The price: after a lost context there is nothing to send again, so call `reloadAfterLoss(canvas)`.

Do not close pictures you read later, for example for a height map or a decal you repaint.

## Small first, full later

1. At build time write a copy of each large picture at half the width and height. Average two by two pixels, colors in linear light. That is exactly the second detail level of the full picture, so the swap can be seamless.
2. Start the game with the copies.
3. After the title, load the full ones two at a time. Make the new texture with empty storage and copy tiles of 512 pixels into it, two a frame, one when frames run late. Make the detail levels at the end.
4. Hold the new texture to its second level with `TEXTURE_MIN_LOD` set to 1. It now looks like the old one. Swap it in and lower the limit to 0 over a second.

Still Fall's [`exchange.ts`](https://github.com/marginsystems/stillfall/blob/729a16245d607e5c4f663422cbfbc323c0b4bae4/src/view/exchange.ts#L110) does all of it. At most 0.31% of the pixels changed visibly from one frame to the next. Start with what the player holds, then what stands close. If a full picture does not arrive, keep the copy.

Shaders that read a fixed detail level have to work it out from `textureSize`. Otherwise they read a blurrier one while the copy is in place.

## Models

- Look for the same picture in several GLB files. Exporters put a full copy into each. Two soldiers with five shared pictures cost 1.8 MB of download and 68 MB on the card for nothing.
- Check what your host compresses before you pack anything by hand. Many send `.glb` with gzip already, and packing it once more gains nothing. Look at `content-encoding` in the network panel.
- Geometry packs better when equal bytes stand together. [Still Fall](https://github.com/marginsystems/stillfall/pull/62) sorts the bytes of its town at build time, and deflate then makes 4.7 MB of it where it made 8.5. `gltf-transform` offers meshopt and Draco for GLB files. Each needs a decoder on the page, so measure the start and not only the file.
- Parse on the page is work too. Anything that builds geometry or reads skeletons for more than 50 ms belongs in a worker, a build step or behind the title.

## Order of downloads

Start everything the first screen needs at once with `Promise.all`. Use `fetch(url, { priority: 'low' })` for the full pictures. Put `<link rel="preload" as="fetch" crossorigin>` in the HTML for the one or two files that hold everything up, such as the level. Serve files with a hash in their name as `immutable`, so that the second visit asks for nothing.
