import { useEffect, useRef, useState } from 'react'
import { Orbit } from 'lucide-react'
import * as THREE from 'three'
import { api } from '@/api/client'
import type { Study } from '@/api/types'
import { useDebounced } from '@/hooks/data'
import { label, useT } from '@/i18n'
import { VOLUME_COLOR } from '@/lib/categories'
import { transferTexture, volumeMesh } from '@/lib/raycaster'
import { Stage, type Side } from '@/lib/stage'
import { renderPresets, transferTable } from '@/lib/transfer'
import { useWorkspace } from '@/state/workspace'

const SIDES: Side[] = ['corner', 'front', 'back', 'left', 'right', 'top']

type Status = { triangles: number | null; error: string | null; ready: boolean }
const LOADING: Status = { triangles: null, error: null, ready: false }

/** Volume rendering of the whole series, computed on the graphics card. */
function useVolume(stage: Stage | null, study: Study, setStatus: (s: Status) => void) {
  const { preset, shift, density, cut } = useWorkspace((s) => s.scene)
  const part = preset === 'brain' ? 'brain' : 'all'
  const [volume, setVolume] = useState<ReturnType<typeof volumeMesh> | null>(null)

  useEffect(() => {
    if (!stage) return
    const controller = new AbortController()
    let made: ReturnType<typeof volumeMesh> | null = null
    setStatus(LOADING)
    api
      .volume(study.id, part, controller.signal)
      .then((data) => {
        made = volumeMesh(data)
        const { mesh, material, size } = made
        stage.world.add(mesh)
        stage.onFrame = (moving) => {
          const { eye, light, shadows } = material.uniforms
          eye.value.copy(stage.camera.position)
          light.value.set(-0.55, 0.75, 1).normalize().applyQuaternion(stage.camera.quaternion)
          shadows.value = !moving
        }
        stage.frameObject(size)
        setVolume(made)
        setStatus({ ...LOADING, ready: true })
      })
      .catch((e: Error) => e.name !== 'AbortError' && setStatus({ ...LOADING, error: e.message }))
    return () => {
      controller.abort()
      stage.onFrame = () => {}
      if (made) stage.world.remove(made.mesh)
      made?.dispose()
      setVolume(null)
    }
  }, [stage, study.id, part, setStatus])

  useEffect(() => {
    if (!stage || !volume) return
    const { stops } = renderPresets(study).find((p) => p.id === preset) ?? renderPresets(study)[0]
    const { uniforms } = volume.material
    uniforms.transfer.value?.dispose()
    uniforms.transfer.value = transferTexture(transferTable(stops, shift))
    uniforms.density.value = density
    // Cuts come from the patient's right, from the front and from the top.
    uniforms.cutLow.value.set(cut[0], 0, 0)
    uniforms.cutHigh.value.set(1, 1 - cut[2], 1 - cut[1])
    stage.refresh()
  }, [stage, volume, study, preset, shift, density, cut])
}

/** Marching-cubes iso-surface computed by the server. */
function useSurface(stage: Stage | null, study: Study, setStatus: (s: Status) => void) {
  const level = useDebounced(
    useWorkspace((s) => s.scene.level),
    350
  )
  useEffect(() => {
    if (!stage) return
    const controller = new AbortController()
    const geometry = new THREE.BufferGeometry()
    const material = new THREE.MeshStandardMaterial({
      color: 0xe9e2cf,
      roughness: 0.55,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geometry, material)
    setStatus(LOADING)
    api
      .surface(study.id, level, controller.signal)
      .then(({ positions, indices }) => {
        // Patient axes (x left, y posterior, z superior) to three.js (y up, z to the viewer).
        const xyz = new Float32Array(positions.length)
        for (let i = 0; i < positions.length; i += 3) {
          xyz[i] = positions[i]
          xyz[i + 1] = positions[i + 2]
          xyz[i + 2] = -positions[i + 1]
        }
        geometry.setAttribute('position', new THREE.BufferAttribute(xyz, 3))
        geometry.setIndex(new THREE.BufferAttribute(indices, 1))
        geometry.computeVertexNormals()
        geometry.computeBoundingBox()
        stage.world.add(mesh)
        stage.frameObject(geometry.boundingBox!.getSize(new THREE.Vector3()))
        setStatus({ triangles: indices.length / 3, error: null, ready: true })
      })
      .catch((e: Error) => e.name !== 'AbortError' && setStatus({ ...LOADING, error: e.message }))
    return () => {
      controller.abort()
      stage.world.remove(mesh)
      geometry.dispose()
      material.dispose()
    }
  }, [stage, study.id, level, setStatus])
}

interface RenderProps {
  study: Study
  stage: Stage | null
  setStatus: (s: Status) => void
}
function VolumeRender({ study, stage, setStatus }: RenderProps) {
  useVolume(stage, study, setStatus)
  return null
}
function SurfaceRender({ study, stage, setStatus }: RenderProps) {
  useSurface(stage, study, setStatus)
  return null
}

/** The series in 3-D: ray casting of the volume, or a surface. */
export default function ThreeDView({ study }: { study: Study }) {
  const t = useT()
  const s = t.workspace.scene
  const mount = useRef<HTMLDivElement>(null)
  const { scene, setScene } = useWorkspace()
  const [stage, setStage] = useState<Stage | null>(null)
  const [status, setStatus] = useState<Status>(LOADING)
  const [turning, setTurning] = useState(false)
  const volume = scene.mode === 'volume'

  useEffect(() => {
    if (!mount.current) return
    const next = new Stage(mount.current, volume, study.modality === 'CT' ? 'front' : 'corner')
    setStage(next)
    return () => {
      next.dispose()
      setStage(null)
    }
  }, [volume, study.modality])
  useEffect(() => {
    if (stage) stage.controls.autoRotate = turning
  }, [stage, turning])

  const Render = volume ? VolumeRender : SurfaceRender
  const chip = (active: boolean) =>
    `chip ${active ? 'border-transparent font-semibold text-black' : 'chip-idle'}`

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-10 flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-edge bg-surface px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1.5">
          {(['volume', 'surface'] as const).map((mode) => (
            <button
              key={mode}
              className={chip(mode === scene.mode)}
              style={mode === scene.mode ? { backgroundColor: VOLUME_COLOR } : {}}
              aria-pressed={mode === scene.mode}
              onClick={() => setScene({ mode })}
            >
              {s.modes[mode]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-ink/60">{s.side}</span>
          {SIDES.map((side) => (
            <button key={side} className="chip chip-idle" onClick={() => stage?.look(side)}>
              {label(s.sides, side)}
            </button>
          ))}
          <button
            className={chip(turning)}
            style={turning ? { backgroundColor: VOLUME_COLOR } : {}}
            aria-pressed={turning}
            onClick={() => setTurning(!turning)}
          >
            <Orbit size={13} />
            {s.turn}
          </button>
        </div>
      </div>
      <div className="viewer relative aspect-square min-h-0 w-full lg:aspect-auto lg:flex-1">
        <div
          ref={mount}
          data-testid="stage"
          data-ready={status.ready}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
        />
        <Render study={study} stage={stage} setStatus={setStatus} />
        {!status.ready && (
          <p className="viewer-label absolute left-3 top-2.5">{status.error ?? t.common.loading}</p>
        )}
      </div>
      <p className="hint flex justify-between gap-4 border-t border-edge bg-surface px-3 py-1">
        {s.hint}
        {status.triangles !== null && (
          <span className="font-mono">
            {status.triangles.toLocaleString()} {s.triangles}
          </span>
        )}
      </p>
    </div>
  )
}
