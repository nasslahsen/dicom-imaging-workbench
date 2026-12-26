import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { VIEWER } from '@/lib/theme'

export type Side = 'corner' | 'front' | 'back' | 'left' | 'right' | 'top'

const DIRECTIONS: Record<Side, [number, number, number]> = {
  corner: [0.75, 0.6, 0.85],
  front: [0, 0.08, 1],
  back: [0, 0.08, -1],
  left: [1, 0.08, 0],
  right: [-1, 0.08, 0],
  top: [0, 1, 0.001],
}

/** Most pixels drawn for a still image, and while the view moves. */
const [STILL, MOVING] = [1.6e6, 0.25e6]

/**
 * Camera, controls and render loop of the 3-D views. A frame is drawn only when something
 * changed; with `adaptive`, the view moves at a lower resolution and sharpens when it stops.
 */
export class Stage {
  readonly world = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(28, 1, 1, 20000)
  readonly controls: OrbitControls
  /** Called before each frame; `moving` asks for a quicker one. */
  onFrame: (moving: boolean) => void = () => {}
  private readonly renderer: THREE.WebGLRenderer
  private readonly observer: ResizeObserver
  private frame = 0
  private dirty = true
  private movedAt = 0
  private sharp = false
  private extent = new THREE.Vector3(1, 1, 1)
  private touched = false

  constructor(
    private readonly host: HTMLElement,
    private readonly adaptive: boolean,
    private side: Side = 'front'
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !adaptive, preserveDrawingBuffer: true })
    this.renderer.setClearColor(VIEWER)
    this.renderer.domElement.style.display = 'block'
    host.appendChild(this.renderer.domElement)
    this.world.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.4), this.camera)
    const key = new THREE.DirectionalLight(0xffffff, 1.6)
    key.position.set(1, 1, 2)
    this.camera.add(key)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.autoRotateSpeed = 1.6
    this.controls.addEventListener('change', () => this.moved())
    this.controls.addEventListener('start', () => (this.touched = true))
    this.observer = new ResizeObserver(() => {
      if (!this.touched) this.look(this.side)
      this.sharp = false
      this.refresh()
    })
    this.observer.observe(host)
    this.loop()
  }

  private moved() {
    this.movedAt = performance.now()
    this.dirty = true
  }

  /** Draws the next frame. */
  refresh() {
    this.dirty = true
  }

  private resize(moving: boolean) {
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    const most = Math.min(window.devicePixelRatio, 2)
    const ratio = this.adaptive
      ? Math.min(most, Math.sqrt((moving ? MOVING : STILL) / (w * h)))
      : most
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    this.controls.update()
    const moving = this.adaptive && performance.now() - this.movedAt < 180
    // One sharp frame once the view has stopped.
    if (!moving && !this.sharp) this.dirty = true
    if (!this.dirty) return
    if (moving === this.sharp || !this.renderer.domElement.width) this.resize(moving)
    this.dirty = false
    this.sharp = !moving
    this.onFrame(moving)
    this.renderer.render(this.world, this.camera)
    this.host.dataset.sharp = String(this.sharp)
  }

  /** Sets the size of the object, in mm, that the views have to fit. */
  frameObject(size: THREE.Vector3) {
    this.extent = size.clone()
    if (!this.touched) this.look(this.side)
    this.refresh()
  }

  /** Turns the camera to a side of the patient, far enough back to see everything. */
  look(side: Side) {
    this.side = side
    const { clientWidth: w, clientHeight: h } = this.host
    const aspect = w / Math.max(h, 1)
    const direction = new THREE.Vector3(...DIRECTIONS[side]).normalize()
    const { x, y, z } = this.extent
    const diagonal = Math.hypot(x, z) * 0.9
    const [across, up, deep] =
      side === 'corner'
        ? [diagonal, y * 0.85 + diagonal * 0.5, diagonal * 0.5]
        : side === 'top'
          ? [x, z, y]
          : side === 'left' || side === 'right'
            ? [z, y, x]
            : [x, y, z]
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const distance = (Math.max(up, across / aspect) / 2 / half) * 1.08 + deep / 2
    this.controls.target.set(0, 0, 0)
    this.camera.position.copy(direction.multiplyScalar(distance))
    this.camera.near = distance / 100
    this.camera.far = distance * 10
    this.camera.updateProjectionMatrix()
    this.controls.update()
    this.moved()
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.controls.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
