import * as THREE from 'three'

/**
 * Direct volume rendering by ray casting (Levoy, 1988).
 *
 * The box of the volume is drawn, and each fragment walks its ray front to back:
 * the transfer function gives colour and opacity, the gradient gives the shading, and a
 * short walk towards the light darkens what lies behind other tissue.
 */

const VERTEX = /* glsl */ `
out vec3 vPosition;
void main() {
  vPosition = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec3 vPosition;
out vec4 color;
uniform sampler3D volume;
uniform sampler2D transfer;
uniform vec3 size;       // mm, in three.js axes
uniform vec3 voxel;      // mm, in three.js axes
uniform vec3 cutLow;     // visible part of the box, 0…1
uniform vec3 cutHigh;
uniform vec3 eye;        // camera, in mm
uniform vec3 light;      // direction towards the light
uniform float stride;    // step length in mm
uniform float unit;      // length over which the opacities are defined, in mm
uniform float density;
uniform bool shadows;

// three.js x, y, z are left, superior, anterior; the texture is left, posterior, superior.
float value(vec3 p) {
  vec3 q = p / size + 0.5;
  return texture(volume, vec3(q.x, 1.0 - q.z, q.y)).r;
}
vec4 tissue(vec3 p) { return texture(transfer, vec2(value(p), 0.5)); }

float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  vec3 low = (cutLow - 0.5) * size;
  vec3 high = (cutHigh - 0.5) * size;
  vec3 ray = normalize(vPosition - eye);
  vec3 a = (low - eye) / ray;
  vec3 b = (high - eye) / ray;
  vec3 near = min(a, b);
  vec3 far = max(a, b);
  float t0 = max(max(near.x, near.y), max(near.z, 0.0));
  float t1 = min(far.x, min(far.y, far.z));
  if (t0 >= t1) discard;

  vec3 sum = vec3(0.0);
  float alpha = 0.0;
  float start = t0;
  float t = t0 + stride * noise(gl_FragCoord.xy);
  for (int i = 0; i < 2400 && t < t1 && alpha < 0.985; i++, t += stride) {
    vec3 p = eye + ray * t;
    vec4 s = tissue(p);
    if (s.a < 0.002) continue;
    float opacity = 1.0 - pow(1.0 - min(s.a, 0.999) , density * stride / unit);

    vec3 g = vec3(
      value(p + vec3(voxel.x, 0, 0)) - value(p - vec3(voxel.x, 0, 0)),
      value(p + vec3(0, voxel.y, 0)) - value(p - vec3(0, voxel.y, 0)),
      value(p + vec3(0, 0, voxel.z)) - value(p - vec3(0, 0, voxel.z))) / voxel;
    float slope = length(g);
    vec3 n = slope > 1e-6 ? -g / slope : -ray;
    if (dot(n, ray) > 0.0) n = -n;
    float diffuse = max(dot(n, light), 0.0);
    float shine = pow(max(dot(n, normalize(light - ray)), 0.0), 28.0);
    float shade = 1.0;
    if (shadows && opacity > 0.01) {
      float blocked = 0.0;
      float hop = unit * 1.5;
      for (int k = 1; k <= 7; k++) {
        blocked += tissue(p + n * voxel + light * hop * float(k)).a * float(8 - k) / 7.0;
      }
      shade = exp(-0.45 * blocked);
    }
    vec3 lit = s.rgb * (0.24 + 0.92 * diffuse * shade) * mix(0.75, 1.0, shade) + 0.16 * shine * shade;
    // On the face of a cut the tissue is shown as on a slice, without shading.
    float depth = smoothstep(0.0, 1.0, (t - start) / (3.0 * max(voxel.x, max(voxel.y, voxel.z))));
    lit = mix(s.rgb, lit, depth);

    sum += (1.0 - alpha) * opacity * lit;
    alpha += (1.0 - alpha) * opacity;
  }
  if (alpha < 0.004) discard;
  color = vec4(pow(sum / max(alpha, 1e-3), vec3(0.92)) * alpha, alpha);
}`

export interface VolumeData {
  /** Superior, posterior, left. */
  shape: [number, number, number]
  spacing: [number, number, number]
  voxels: Uint16Array<ArrayBuffer>
}

/** Mesh that draws the volume, and its size in mm along the axes of three.js. */
export function volumeMesh({ shape, spacing, voxels }: VolumeData) {
  const [nz, ny, nx] = shape
  const [dz, dy, dx] = spacing
  const texture = new THREE.Data3DTexture(voxels, nx, ny, nz)
  texture.format = THREE.RedFormat
  texture.type = THREE.HalfFloatType
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.unpackAlignment = 2
  texture.needsUpdate = true
  const size = new THREE.Vector3(nx * dx, nz * dz, ny * dy)
  const finest = Math.min(dx, dy, dz)
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.BackSide,
    transparent: true,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthTest: false,
    uniforms: {
      volume: { value: texture },
      transfer: { value: null },
      size: { value: size },
      voxel: { value: new THREE.Vector3(dx, dz, dy) },
      cutLow: { value: new THREE.Vector3(0, 0, 0) },
      cutHigh: { value: new THREE.Vector3(1, 1, 1) },
      eye: { value: new THREE.Vector3() },
      light: { value: new THREE.Vector3(0, 0, 1) },
      stride: { value: Math.max(finest * 0.8, size.length() / 1600) },
      unit: { value: size.length() / 450 },
      density: { value: 1 },
      shadows: { value: true },
    },
  })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), material)
  const dispose = () => {
    texture.dispose()
    material.uniforms.transfer.value?.dispose()
    material.dispose()
    mesh.geometry.dispose()
  }
  return { mesh, material, size, dispose }
}

export function transferTexture(table: Uint8Array<ArrayBuffer>): THREE.DataTexture {
  const texture = new THREE.DataTexture(table, table.length / 4, 1, THREE.RGBAFormat)
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}
