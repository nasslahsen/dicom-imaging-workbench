import type { Category, ChainStep } from '@/api/types'

interface Showcase {
  study: string
  slice: number
  display: { level: number; width: number }
  step: ChainStep
}

const BRAIN = { study: 'mr-brain-7t', slice: 135, display: { level: 1150, width: 1700 } }
const BRAIN_T2 = { study: 'mr-brain-t2', slice: 96, display: { level: 320, width: 640 } }
const SPINE = { study: 'mr-spine', slice: 8, display: { level: 190, width: 360 } }
const CHEST = { study: 'ct-chest', slice: 58, display: { level: 40, width: 400 } }
const ABDOMEN = { study: 'ct-abdomen', slice: 92, display: { level: 45, width: 315 } }
const HIPS = { study: 'mr-hips', slice: 17, display: { level: 500, width: 1000 } }
const HEART = { study: 'ct-heart', slice: 80, display: { level: 150, width: 800 } }

/** One telling result per family, each on another scan, computed live on the home page. */
export const SHOWCASE: Record<Category, Showcase> = {
  noise: { ...HIPS, step: { algorithm: 'salt_pepper', params: {} } },
  filtering: { ...ABDOMEN, step: { algorithm: 'gaussian', params: { sigma: 4 } } },
  frequency: { ...SPINE, step: { algorithm: 'fft_highpass', params: {} } },
  contrast: { ...CHEST, step: { algorithm: 'clahe', params: { clip_limit: 3, grid: 8 } } },
  threshold: { ...HEART, step: { algorithm: 'otsu', params: {} } },
  edges: { ...BRAIN, step: { algorithm: 'canny', params: {} } },
  morphology: { ...BRAIN_T2, step: { algorithm: 'morph_gradient', params: {} } },
  compression: { ...BRAIN, step: { algorithm: 'jpeg_dct', params: { quality: 3 } } },
}
