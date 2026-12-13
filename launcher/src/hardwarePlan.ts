export type ConsolePreset = 'series-s' | 'series-x'

export type RecommendedPreset = { console: ConsolePreset; texture: string }

/** Mirrors `pcsetup::recommended_preset` (Rust): console and texture detail by VRAM. */
export function recommendedPresetFromVram(vramGiB: number): RecommendedPreset | null {
  if (vramGiB <= 0) return null
  if (vramGiB < 7) return { console: 'series-s', texture: '2 levels down' }
  if (vramGiB < 10) return { console: 'series-s', texture: 'default' }
  return { console: 'series-x', texture: 'default' }
}

export function seriesXNativeRisky(params: {
  console: string
  vramGiB: number
  upscaler: string
  upscalerMode: string
}): boolean {
  if (params.console !== 'series-x') return false
  const gb = params.vramGiB
  if (gb <= 0 || gb >= 14) return false
  const up = params.upscaler
  if (up !== 'dlss' && up !== 'default') return false
  const mode = String(params.upscalerMode ?? '').trim().toLowerCase()
  return mode === 'native'
}

export function seriesXHighFgRisky(params: {
  console: string
  vramGiB: number
  frameGeneration: string
}): boolean {
  if (params.console !== 'series-x') return false
  const gb = params.vramGiB
  if (gb <= 0 || gb >= 14) return false
  const fg = String(params.frameGeneration ?? '').trim().toLowerCase()
  return fg === '3x' || fg === '4x'
}

/** True when launch settings still differ from the VRAM-based recommendation (incl. mid-VRAM risks). */
export function presetDriftFromState(params: {
  console: string
  textureDetail: string
  vramGiB: number
  upscaler: string
  upscalerMode: string
  frameGeneration: string
  prepareMode?: string
  lazyPipelines?: boolean
}): boolean {
  if (seriesXNativeRisky(params)) return true
  if (seriesXHighFgRisky(params)) return true
  if (params.prepareMode != null && params.prepareMode !== 'full') return true
  if (params.lazyPipelines === true) return true
  const preset = recommendedPresetFromVram(params.vramGiB)
  if (!preset) return false
  if (params.console !== preset.console) return true
  if (preset.texture !== 'default' && params.textureDetail !== preset.texture) return true
  return false
}