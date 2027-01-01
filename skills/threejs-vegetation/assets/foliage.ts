import {
  BufferAttribute,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshDepthMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  ShaderChunk,
  SRGBColorSpace,
  Vector3,
  Vector4,
} from 'three'
import type { BufferGeometry, ColorRepresentation, IUniform, Texture, WebGLProgramParametersWithUniforms } from 'three'

export interface Wind {
  uniforms: { fTime: IUniform<number>; fWind: IUniform<Vector3>; fEye: IUniform<Vector3> }
  update(seconds: number, eye: Vector3): void
  set(strength: number, heading?: number): void
}

export interface FoliageOptions {
  map: Texture
  wind: Wind
  height: number
  toSun: Vector3
  bend?: number
  through?: number
  specular?: number
  gain?: number
  ground?: ColorRepresentation
  root?: number
  fade?: number
  thickness?: number
  coverage?: boolean
}

export interface Foliage {
  material: MeshStandardMaterial
  depth: MeshDepthMaterial
  dispose(): void
}

export function createWind(strength = 1, heading = 0.6): Wind {
  const uniforms = { fTime: { value: 0 }, fWind: { value: new Vector3() }, fEye: { value: new Vector3() } }
  const set = (s: number, h = Math.atan2(uniforms.fWind.value.y, uniforms.fWind.value.x)): void => {
    uniforms.fWind.value.set(Math.cos(h), Math.sin(h), s)
  }
  set(strength, heading)
  return {
    uniforms,
    set,
    update(seconds, eye) {
      uniforms.fTime.value += seconds
      uniforms.fEye.value.copy(eye)
    },
  }
}

const VERTEX_HEAD = `
uniform float fTime;
uniform vec3 fWind;
uniform vec4 fShape;
uniform vec3 fSun;
uniform vec3 fEye;
varying vec3 fInfo;
float fHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float fNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fHash(i),fHash(i+vec2(1,0)),f.x),mix(fHash(i+vec2(0,1)),fHash(i+vec2(1,1)),f.x),f.y);}
`

const VERTEX_BODY = `
#include <begin_vertex>
mat4 fM=modelMatrix;
#ifdef USE_INSTANCING
fM=modelMatrix*instanceMatrix;
#endif
vec3 fBase=fM[3].xyz;
float fSize=length(fM[1].xyz);
float fFar=distance(fBase,fEye);
float fH=clamp(position.y/fShape.x,0.,1.);
float fPhase=fHash(floor(fBase.xz*7.))*6.283;
if(fShape.z>0.)transformed.y*=1.-smoothstep(fShape.z*.6,fShape.z,fFar);
vec2 fDir=fWind.xy;
float fGust=smoothstep(.2,.85,fNoise(fBase.xz/28.-fDir*fTime*.18)*.7+fNoise(fBase.xz/9.-fDir*fTime*.5)*.3);
float fMove=fWind.z*(1.-smoothstep(50.,90.,fFar));
float fAmp=fShape.x*fSize*fShape.y*fMove*fH*fH;
float fBend=fAmp*(.35+fGust*1.1+.25*sin(fTime*1.6+dot(fBase.xz,fDir)*.2+fPhase));
vec3 fOff=vec3(fDir.x*fBend,-fBend*fBend*.5/max(fShape.x*fSize,.2),fDir.y*fBend);
fOff+=vec3(.6,1.,.4)*sin(fTime*9.+dot(position,vec3(3.1,2.3,4.7))+fPhase)*fMove*(.3+fGust)*fH*min(.025,fShape.x*.03);
transformed+=transpose(mat3(fM))*fOff/max(fSize*fSize,1e-6);
fInfo=vec3(fH,fFar,fPhase);
`

const SHADOW_OFFSET = `
fDeep=vec3(0.);
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
worldPosition.xyz+=fSun*fShape.w*.16;
fDeep=(directionalShadowMatrix[0]*vec4(fSun*fShape.w,0.)).xyz;
#endif
#include <shadowmap_vertex>
`

const FRAGMENT_HEAD = `
uniform vec4 fLeaf;
uniform vec4 fRoot;
uniform vec3 fGround;
varying vec3 fInfo;
varying vec3 fDeep;
float fThrough=-1.;
vec3 fLit=vec3(0.);
vec3 fAlbedo;
`

const CUTOUT = `
#ifdef ALPHA_TO_COVERAGE
diffuseColor.a=clamp((diffuseColor.a-.5)/max(fwidth(diffuseColor.a),1e-4)+.5,0.,1.);
if(diffuseColor.a<.02)discard;
#else
if(diffuseColor.a<.5)discard;
#endif
`

const COLOR = `
#include <color_fragment>
diffuseColor.rgb*=fLeaf.z;
float fSoil=(1.-smoothstep(0.,.35,fInfo.x))*fRoot.x;
if(fRoot.y>0.)fSoil=max(fSoil,smoothstep(fRoot.y*.25,fRoot.y,fInfo.y)*.8);
diffuseColor.rgb=mix(diffuseColor.rgb,fGround,fSoil);
`

const LIGHT = `
void RE_Direct_Foliage(const in IncidentLight l,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 CN,const in PhysicalMaterial m,inout ReflectedLight o){
  RE_Direct_Physical(l,P,N,V,CN,m,o);
  float nl=dot(N,l.direction);
  float wrap=max(saturate((nl+.2)/1.2)-saturate(nl),0.);
  o.directDiffuse+=l.color*wrap*RECIPROCAL_PI*fAlbedo;
  float back=saturate((-nl+.5)/2.25);
  float x=saturate(-dot(V,l.direction));
  float d=1.-.5*x*x;
  float s=.5*RECIPROCAL_PI/(d*d);
  vec3 through=fThrough<0.?l.color:fLit*fThrough;
  o.directDiffuse+=through*(back*s+.1*RECIPROCAL_PI*saturate(.5-nl*.5))*fAlbedo*vec3(1.2,1.4,.3)*1.1*fLeaf.x;
  fThrough=-1.;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Foliage
`

const ARGS =
  'directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius'
const SHADOW_CALL = `directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( ${ARGS}, vDirectionalShadowCoord[ i ] ) : 1.0;`
const DEEP_SHADOW = `if(directLight.visible&&receiveShadow){
float near=getShadow(${ARGS},vDirectionalShadowCoord[i]);
fLit=directLight.color;
fThrough=max(near,.7*getShadow(${ARGS},vDirectionalShadowCoord[i]+vec4(fDeep,0.)));
directLight.color*=near;
}`

function swap(src: string, token: string, text: string): string {
  if (!src.includes(token)) throw Error(`Foliage cannot patch this Three.js shader: ${token} is missing`)
  return src.replace(token, () => text)
}

function move(src: string): string {
  return swap(
    swap(src, '#include <common>', `#include <common>\n${VERTEX_HEAD}`),
    '#include <begin_vertex>',
    VERTEX_BODY,
  )
}

function patchFoliage(p: WebGLProgramParametersWithUniforms): void {
  const v = swap(move(p.vertexShader), '#include <common>', '#include <common>\nvarying vec3 fDeep;')
  p.vertexShader = swap(v, '#include <shadowmap_vertex>', SHADOW_OFFSET)
  const blended = ShaderChunk.lights_physical_fragment.includes('specularColorBlended')
    ? 'material.specularColorBlended*=fLeaf.y;'
    : ''
  const steps: [string, string][] = [
    ['common', `#include <common>\n${FRAGMENT_HEAD}`],
    ['alphatest_fragment', CUTOUT],
    ['color_fragment', COLOR],
    [
      'normal_fragment_begin',
      'float faceDirection=gl_FrontFacing?1.:-1.;\nvec3 normal=normalize(vNormal);\nvec3 nonPerturbedNormal=normal;',
    ],
    ['lights_physical_pars_fragment', `${ShaderChunk.lights_physical_pars_fragment}\n${LIGHT}`],
    [
      'lights_physical_fragment',
      `#include <lights_physical_fragment>\nfAlbedo=diffuseColor.rgb;material.specularColor*=fLeaf.y;material.specularF90*=fLeaf.y;${blended}`,
    ],
    ['lights_fragment_begin', ShaderChunk.lights_fragment_begin.replace(SHADOW_CALL, DEEP_SHADOW)],
  ]
  for (const [name, text] of steps) p.fragmentShader = swap(p.fragmentShader, `#include <${name}>`, text)
}

export function createFoliage(o: FoliageOptions): Foliage {
  const fade = o.fade ?? 0
  const uniforms = {
    ...o.wind.uniforms,
    fShape: { value: new Vector4(o.height, o.bend ?? 0.012, fade, o.thickness ?? 1.5) },
    fSun: { value: o.toSun.clone().normalize() },
    fLeaf: { value: new Vector4(o.through ?? 1, o.specular ?? 0.2, o.gain ?? 1, 0) },
    fRoot: {
      value: new Vector4(o.ground === undefined ? 0 : (o.root ?? 0.6), o.ground === undefined ? 0 : fade, 0, 0),
    },
    fGround: { value: new Color(o.ground ?? 0) },
  }
  const material = new MeshStandardMaterial({
    map: o.map,
    side: DoubleSide,
    roughness: 0.8,
    metalness: 0,
    alphaTest: 0.5,
    alphaToCoverage: o.coverage ?? true,
  })
  material.customProgramCacheKey = () => 'foliage'
  material.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, uniforms)
    patchFoliage(p)
  }
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: o.map, alphaTest: 0.5, side: DoubleSide })
  depth.customProgramCacheKey = () => 'foliage-depth'
  depth.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, uniforms)
    p.vertexShader = move(p.vertexShader)
  }
  return {
    material,
    depth,
    dispose() {
      material.dispose()
      depth.dispose()
    },
  }
}

export function bendNormals(geometry: BufferGeometry, amount = 0.8, up = 0): void {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  const pos = geometry.getAttribute('position')
  const nor = geometry.getAttribute('normal')
  const c = box.getCenter(new Vector3())
  const r = box
    .getSize(new Vector3())
    .multiplyScalar(0.5)
    .max(new Vector3(0.01, 0.01, 0.01))
  c.y -= r.y * 0.25
  const out = new Float32Array(pos.count * 3)
  const n = new Vector3()
  const d = new Vector3()
  const sky = new Vector3(0, 1, 0)
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(nor, i)
    d.fromBufferAttribute(pos, i).sub(c).divide(r).normalize().lerp(sky, up).normalize()
    if (n.dot(d) < 0) n.negate()
    n.lerp(d, amount)
      .normalize()
      .toArray(out, i * 3)
  }
  geometry.setAttribute('normal', new BufferAttribute(out, 3))
}

export interface LeafStats {
  coverage: number
  luminance: number
  color: [number, number, number]
  gain: number
}

const linear = (v: number): number => {
  const s = v / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function measureLeaves(rgba: ArrayLike<number>, target = 0.08): LeafStats {
  const sum = [0, 0, 0]
  let count = 0
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue
    count++
    for (let k = 0; k < 3; k++) sum[k] += linear(rgba[i + k])
  }
  const color: [number, number, number] = [sum[0] / (count || 1), sum[1] / (count || 1), sum[2] / (count || 1)]
  const luminance = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2]
  return { coverage: count / (rgba.length / 4 || 1), luminance, color, gain: luminance > 0 ? target / luminance : 1 }
}

export function coverageAt(rgba: ArrayLike<number>, scale = 1): number {
  let count = 0
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] * scale >= 127.5) count++
  return count / (rgba.length / 4 || 1)
}

export interface Mip {
  data: Uint8Array
  width: number
  height: number
}

function keepCoverage(alpha: Float32Array, target: number, out: Uint8Array): void {
  let low = 0
  let high = 512
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2
    let count = 0
    for (const a of alpha) if (a * mid >= 127.5) count++
    if (count / alpha.length < target) low = mid
    else high = mid
  }
  for (let i = 0; i < alpha.length; i++) out[i * 4 + 3] = Math.min(255, Math.round(alpha[i] * high))
}

const encoded = (v: number): number => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))

export function leafMips(rgba: ArrayLike<number>, width: number, height: number): Mip[] {
  const target = coverageAt(rgba)
  const mean = measureLeaves(rgba).color
  let w = width
  let h = height
  let px = new Float32Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const a = rgba[i * 4 + 3] / 255
    for (let k = 0; k < 3; k++) px[i * 4 + k] = linear(rgba[i * 4 + k]) * a
    px[i * 4 + 3] = a
  }
  const mips: Mip[] = []
  for (;;) {
    const data = new Uint8Array(w * h * 4)
    const alpha = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) {
      const a = px[i * 4 + 3]
      for (let k = 0; k < 3; k++) data[i * 4 + k] = encoded(a > 0.004 ? Math.min(1, px[i * 4 + k] / a) : mean[k])
      alpha[i] = a * 255
      data[i * 4 + 3] = Math.round(alpha[i])
    }
    if (mips.length) keepCoverage(alpha, target, data)
    mips.push({ data, width: w, height: h })
    if (w === 1 && h === 1) return mips
    const nw = Math.max(1, w >> 1)
    const nh = Math.max(1, h >> 1)
    const next = new Float32Array(nw * nh * 4)
    for (let y = 0; y < nh; y++)
      for (let x = 0; x < nw; x++)
        for (let q = 0; q < 4; q++) {
          const from = (Math.min(h - 1, y * 2 + (q >> 1)) * w + Math.min(w - 1, x * 2 + (q & 1))) * 4
          for (let k = 0; k < 4; k++) next[(y * nw + x) * 4 + k] += px[from + k] / 4
        }
    px = next
    w = nw
    h = nh
  }
}

export function leafTexture(rgba: ArrayLike<number>, width: number, height: number): DataTexture {
  const mips = leafMips(rgba, width, height)
  const t = new DataTexture(mips[0].data, width, height)
  t.mipmaps = mips
  t.colorSpace = SRGBColorSpace
  t.generateMipmaps = false
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
