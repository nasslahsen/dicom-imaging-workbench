import type { AlgorithmSpec, ParamSpec } from '@/api/types'

export const defaultParams = (spec: AlgorithmSpec): Record<string, number> =>
  Object.fromEntries(spec.params.map((p) => [p.key, p.default]))

/** Value with the precision of its slider and its unit. */
export function formatParam(value: number, p: ParamSpec): string {
  const decimals = Math.max(0, -Math.floor(Math.log10(p.step)))
  return `${value.toFixed(decimals)}${p.unit === '%' ? ' %' : p.unit ? ` ${p.unit}` : ''}`
}
