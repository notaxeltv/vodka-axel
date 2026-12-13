export type ConsolePreset = 'series-s' | 'series-x'

export type RecommendedPreset = { console: ConsolePreset; texture: string }

export type GpuKind = 'nvidia' | 'amd' | 'intel' | 'unknown'

export type GraphicsStack = {
  upscaler: string
  upscalerMode: string
  frameGeneration: string
  frameGenerator: string
  reflex?: string
}

/** ~10–14 GB desktop cards (e.g. RTX 3080 12 GB): Series X with a tight Quality stack. */
export function isMidVramDesktop(vramGiB: number): boolean {
  return vramGiB >= 10 && vramGiB < 14
}

/** Mirrors `pcsetup::recommended_preset` (Rust): console and texture detail by VRAM. */
export function recommendedPresetFromVram(vramGiB: number): RecommendedPreset | null {
  if (vramGiB <= 0) return null
  if (vramGiB < 7) return { console: 'series-s', texture: '2 levels down' }
  if (vramGiB < 10) return { console: 'series-s', texture: 'default' }
  return { console: 'series-x', texture: 'default' }
}

function resolveGpuKind(kind: GpuKind | boolean): GpuKind {
  if (typeof kind === 'boolean') return kind ? 'nvidia' : 'amd'
  return kind
}

/** DLSS on NVIDIA, XeSS on Intel, FSR otherwise. Boolean true→nvidia / false→amd for back-compat. */
export function recommendedGraphicsStack(kind: GpuKind | boolean): GraphicsStack {
  const resolved = resolveGpuKind(kind)
  if (resolved === 'nvidia') {
    return {
      upscaler: 'dlss',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      frameGenerator: 'dlss',
      reflex: 'on',
    }
  }
  if (resolved === 'intel') {
    return {
      upscaler: 'xess',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      frameGenerator: 'xess',
    }
  }
  return {
    upscaler: 'fsr',
    upscalerMode: 'quality',
    frameGeneration: '2x',
    frameGenerator: 'fsr',
  }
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
  const up = String(params.upscaler ?? '').trim().toLowerCase()
  if (up === 'off') return false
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

/** Mid-VRAM Series X at 4K (3840×2160/2400) — prefer 1440p (e.g. RTX 3080 12 GB). */
export function midVramSeriesX4kRisky(params: {
  console: string
  vramGiB: number
  resolution?: string
}): boolean {
  if (params.console !== 'series-x') return false
  if (!isMidVramDesktop(params.vramGiB)) return false
  const res = String(params.resolution ?? '')
  return res === '3840x2160' || res === '3840x2400'
}

/** Mid-VRAM NVIDIA + Ray Reconstruction On often device-removes (#782). */
export function midVramRayReconstructionRisky(params: {
  kind?: GpuKind
  nvidia?: boolean
  vramGiB: number
  rayReconstruction: string
}): boolean {
  const kind = params.kind ?? (params.nvidia == null ? undefined : params.nvidia ? 'nvidia' : 'amd')
  if (kind !== 'nvidia') return false
  if (!isMidVramDesktop(params.vramGiB)) return false
  return String(params.rayReconstruction ?? '').trim().toLowerCase() === 'on'
}

export function midVramInt8FrameGenRisky(params: {
  kind?: GpuKind
  nvidia?: boolean
  vramGiB: number
  frameGeneration: string
  dlssInt8: string
}): boolean {
  const kind = params.kind ?? (params.nvidia == null ? undefined : params.nvidia ? 'nvidia' : 'amd')
  if (kind !== 'nvidia') return false
  if (!isMidVramDesktop(params.vramGiB)) return false
  const fg = String(params.frameGeneration ?? '').trim().toLowerCase()
  if (fg === '' || fg === 'off' || fg === 'default' || fg === '0') return false
  const int8 = String(params.dlssInt8 ?? '').trim().toLowerCase()
  return int8 !== '' && int8 !== 'off'
}

/** Mid-VRAM + MFG-Unlocker On + DLSS FG — Prefer MFG Off (mirrors Play banner). */
export function midVramMfgUnlockerRisky(params: {
  vramGiB: number
  useMfgUnlocker: boolean
  frameGeneration: string
  frameGenerator?: string
}): boolean {
  if (!isMidVramDesktop(params.vramGiB)) return false
  if (!params.useMfgUnlocker) return false
  const fg = String(params.frameGeneration ?? '').trim().toLowerCase()
  if (fg === '' || fg === 'off' || fg === 'default' || fg === '0') return false
  const gen = String(params.frameGenerator ?? '').trim().toLowerCase()
  return gen !== 'fsr' && gen !== 'xess'
}

/** Mid-VRAM + Async Compute On — Prefer Off (driver resets on ~10–12 GB). */
export function midVramAsyncComputeRisky(params: {
  vramGiB: number
  asyncCompute: boolean
}): boolean {
  return isMidVramDesktop(params.vramGiB) && params.asyncCompute === true
}

/** Ultrawide + a fixed Resolution undersizes the back-buffer and asserts (#428). */
export function ultrawideResolutionConflict(params: {
  ultrawide: boolean
  resolution: string
}): boolean {
  if (!params.ultrawide) return false
  const res = String(params.resolution ?? '').trim().toLowerCase()
  return res !== '' && res !== 'default'
}

/** Ultrawide + DLSS FG often presents no generated frames and burns VRAM (#943). */
export function ultrawideFrameGenerationRisky(params: {
  ultrawide: boolean
  frameGeneration: string
}): boolean {
  if (!params.ultrawide) return false
  const fg = String(params.frameGeneration ?? '').trim().toLowerCase()
  return fg !== '' && fg !== 'off' && fg !== 'default' && fg !== '0'
}

function stackKindFromParams(params: { kind?: GpuKind; nvidia?: boolean }): GpuKind | undefined {
  if (params.kind != null) return params.kind
  if (params.nvidia != null) return params.nvidia ? 'nvidia' : 'amd'
  return undefined
}

/** Exact Quality + 2× + matching generator (+ Reflex on NVIDIA). */
export function graphicsStackMatches(params: {
  kind?: GpuKind
  nvidia?: boolean
  upscaler: string
  upscalerMode: string
  frameGeneration: string
  frameGenerator: string
  reflex?: string
}): boolean {
  const kind = stackKindFromParams(params)
  if (kind == null) return false
  const want = recommendedGraphicsStack(kind)
  if (params.upscaler !== want.upscaler) return false
  if (params.upscalerMode !== want.upscalerMode) return false
  if (params.frameGeneration !== want.frameGeneration) return false
  if (params.frameGenerator !== want.frameGenerator) return false
  if (want.reflex != null && params.reflex !== want.reflex) return false
  return true
}

/** NVIDIA on FSR/XeSS, Intel on DLSS/FSR, AMD/unknown on DLSS; wrong FG generator while FG is on. */
export function graphicsStackFamilyDrift(params: {
  kind?: GpuKind
  nvidia?: boolean
  upscaler: string
  frameGeneration: string
  frameGenerator: string
}): boolean {
  const kind = stackKindFromParams(params) ?? 'amd'
  const up = String(params.upscaler ?? '').trim().toLowerCase()
  const gen = String(params.frameGenerator ?? '').trim().toLowerCase()
  const fg = String(params.frameGeneration ?? '').trim().toLowerCase()
  const fgOn = fg !== '' && fg !== 'off' && fg !== 'default'

  if (kind === 'nvidia') {
    if (up === 'fsr' || up === 'xess') return true
    if (fgOn && gen !== 'dlss' && gen !== 'default') return true
  } else if (kind === 'intel') {
    if (up === 'dlss' || up === 'fsr') return true
    if (fgOn && gen !== 'xess' && gen !== 'default') return true
  } else {
    if (up === 'dlss') return true
    if (fgOn && gen === 'dlss') return true
  }
  return false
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
  kind?: GpuKind
  nvidia?: boolean
  frameGenerator?: string
  reflex?: string
  subrenderWorkers?: number
  logicalCores?: number
  useMfgUnlocker?: boolean
  mfgRequired?: boolean
  resolution?: string
  rayReconstruction?: string
  dlssInt8?: string
  asyncCompute?: boolean
}): boolean {
  if (seriesXNativeRisky(params)) return true
  if (seriesXHighFgRisky(params)) return true
  if (midVramSeriesX4kRisky(params)) return true
  if (
    params.useMfgUnlocker != null &&
    midVramMfgUnlockerRisky({
      vramGiB: params.vramGiB,
      useMfgUnlocker: params.useMfgUnlocker,
      frameGeneration: params.frameGeneration,
      frameGenerator: params.frameGenerator,
    })
  ) {
    return true
  }
  if (
    params.rayReconstruction != null &&
    midVramRayReconstructionRisky({
      kind: params.kind,
      nvidia: params.nvidia,
      vramGiB: params.vramGiB,
      rayReconstruction: params.rayReconstruction,
    })
  ) {
    return true
  }
  if (
    params.dlssInt8 != null &&
    midVramInt8FrameGenRisky({
      kind: params.kind,
      nvidia: params.nvidia,
      vramGiB: params.vramGiB,
      frameGeneration: params.frameGeneration,
      dlssInt8: params.dlssInt8,
    })
  ) {
    return true
  }
  if (
    params.asyncCompute != null &&
    midVramAsyncComputeRisky({
      vramGiB: params.vramGiB,
      asyncCompute: params.asyncCompute,
    })
  ) {
    return true
  }
  if (params.prepareMode != null && params.prepareMode !== 'full') return true
  if (params.lazyPipelines === true) return true
  if (
    params.logicalCores != null &&
    params.subrenderWorkers != null &&
    params.logicalCores >= 16 &&
    params.subrenderWorkers < 8
  ) {
    return true
  }
  if (params.mfgRequired != null && params.useMfgUnlocker != null) {
    // Mid-VRAM prefers MFG Off — do not treat Off as drift when unlocker would otherwise be required.
    if (isMidVramDesktop(params.vramGiB)) {
      if (params.useMfgUnlocker) return true
    } else if (params.mfgRequired !== params.useMfgUnlocker) {
      return true
    }
  }
  const kind = stackKindFromParams(params)
  if (kind != null && params.frameGenerator != null) {
    if (kind === 'nvidia' && isMidVramDesktop(params.vramGiB)) {
      if (
        !graphicsStackMatches({
          kind,
          upscaler: params.upscaler,
          upscalerMode: params.upscalerMode,
          frameGeneration: params.frameGeneration,
          frameGenerator: params.frameGenerator,
          reflex: params.reflex,
        })
      ) {
        return true
      }
    } else if (
      graphicsStackFamilyDrift({
        kind,
        upscaler: params.upscaler,
        frameGeneration: params.frameGeneration,
        frameGenerator: params.frameGenerator,
      })
    ) {
      return true
    }
  }
  const preset = recommendedPresetFromVram(params.vramGiB)
  if (!preset) return false
  if (params.console !== preset.console) return true
  if (preset.texture !== 'default' && params.textureDetail !== preset.texture) return true
  return false
}
