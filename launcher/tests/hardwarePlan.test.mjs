import assert from 'node:assert/strict'
import test from 'node:test'
import {
  graphicsStackFamilyDrift,
  graphicsStackMatches,
  isMidVramDesktop,
  midVramAsyncComputeRisky,
  midVramInt8FrameGenRisky,
  midVramMfgUnlockerRisky,
  midVramRayReconstructionRisky,
  midVramSeriesX4kRisky,
  presetDriftFromState,
  recommendedGraphicsStack,
  recommendedPresetFromVram,
  seriesXHighFgRisky,
  seriesXNativeRisky,
  ultrawideFrameGenerationRisky,
  ultrawideResolutionConflict,
} from '../src/hardwarePlan.ts'

test('recommendedPresetFromVram follows VRAM bands', () => {
  assert.equal(recommendedPresetFromVram(0), null)
  assert.deepEqual(recommendedPresetFromVram(5.9), { console: 'series-s', texture: '2 levels down' })
  assert.deepEqual(recommendedPresetFromVram(9), { console: 'series-s', texture: 'default' })
  assert.deepEqual(recommendedPresetFromVram(10), { console: 'series-x', texture: 'default' })
  assert.deepEqual(recommendedPresetFromVram(12), { console: 'series-x', texture: 'default' })
  assert.equal(isMidVramDesktop(9.9), false)
  assert.equal(isMidVramDesktop(10), true)
  assert.equal(isMidVramDesktop(12), true)
  assert.equal(isMidVramDesktop(13.9), true)
  assert.equal(isMidVramDesktop(14), false)
})

const midVram = { console: 'series-x', vramGiB: 12 }

test('seriesXNativeRisky on mid-VRAM Series X', () => {
  assert.equal(
    seriesXNativeRisky({ ...midVram, upscaler: 'dlss', upscalerMode: 'quality' }),
    false,
  )
  assert.equal(
    seriesXNativeRisky({ ...midVram, upscaler: 'dlss', upscalerMode: 'native' }),
    true,
  )
  assert.equal(
    seriesXNativeRisky({ ...midVram, upscaler: 'fsr', upscalerMode: 'native' }),
    true,
  )
  assert.equal(
    seriesXNativeRisky({ ...midVram, upscaler: 'xess', upscalerMode: 'native' }),
    true,
  )
  assert.equal(
    seriesXNativeRisky({ ...midVram, upscaler: 'off', upscalerMode: 'native' }),
    false,
  )
  assert.equal(
    seriesXNativeRisky({ console: 'series-x', vramGiB: 16, upscaler: 'dlss', upscalerMode: 'native' }),
    false,
  )
})

test('seriesXHighFgRisky on mid-VRAM Series X', () => {
  assert.equal(seriesXHighFgRisky({ ...midVram, frameGeneration: '2x' }), false)
  assert.equal(seriesXHighFgRisky({ ...midVram, frameGeneration: '3x' }), true)
  assert.equal(seriesXHighFgRisky({ ...midVram, frameGeneration: '4x' }), true)
  assert.equal(seriesXHighFgRisky({ console: 'series-x', vramGiB: 16, frameGeneration: '4x' }), false)
})

test('midVramSeriesX4kRisky on ~10–12 GB Series X', () => {
  assert.equal(midVramSeriesX4kRisky({ ...midVram, resolution: '3840x2160' }), true)
  assert.equal(midVramSeriesX4kRisky({ ...midVram, resolution: '3840x2400' }), true)
  assert.equal(midVramSeriesX4kRisky({ ...midVram, resolution: '2560x1440' }), false)
  assert.equal(midVramSeriesX4kRisky({ ...midVram, resolution: 'default' }), false)
  assert.equal(midVramSeriesX4kRisky({ ...midVram }), false)
  assert.equal(
    midVramSeriesX4kRisky({ console: 'series-s', vramGiB: 12, resolution: '3840x2160' }),
    false,
  )
  assert.equal(
    midVramSeriesX4kRisky({ console: 'series-x', vramGiB: 16, resolution: '3840x2160' }),
    false,
  )
  assert.equal(
    midVramSeriesX4kRisky({ console: 'series-x', vramGiB: 8, resolution: '3840x2160' }),
    false,
  )
})

test('midVramRayReconstructionRisky on ~10–12 GB NVIDIA (#782)', () => {
  assert.equal(
    midVramRayReconstructionRisky({ kind: 'nvidia', vramGiB: 12, rayReconstruction: 'on' }),
    true,
  )
  assert.equal(
    midVramRayReconstructionRisky({ nvidia: true, vramGiB: 10, rayReconstruction: 'on' }),
    true,
  )
  assert.equal(
    midVramRayReconstructionRisky({ kind: 'nvidia', vramGiB: 12, rayReconstruction: 'off' }),
    false,
  )
  assert.equal(
    midVramRayReconstructionRisky({ kind: 'amd', vramGiB: 12, rayReconstruction: 'on' }),
    false,
  )
  assert.equal(
    midVramRayReconstructionRisky({ nvidia: false, vramGiB: 12, rayReconstruction: 'on' }),
    false,
  )
  assert.equal(
    midVramRayReconstructionRisky({ kind: 'nvidia', vramGiB: 16, rayReconstruction: 'on' }),
    false,
  )
  assert.equal(
    midVramRayReconstructionRisky({ kind: 'nvidia', vramGiB: 8, rayReconstruction: 'on' }),
    false,
  )
})

test('midVramInt8FrameGenRisky on ~10–12 GB NVIDIA (#1484)', () => {
  assert.equal(
    midVramInt8FrameGenRisky({
      kind: 'nvidia',
      vramGiB: 12,
      frameGeneration: '2x',
      dlssInt8: 'm-perf',
    }),
    true,
  )
  assert.equal(
    midVramInt8FrameGenRisky({ nvidia: true, vramGiB: 10, frameGeneration: '2x', dlssInt8: 'on' }),
    true,
  )
  assert.equal(
    midVramInt8FrameGenRisky({
      kind: 'nvidia',
      vramGiB: 12,
      frameGeneration: 'off',
      dlssInt8: 'm-perf',
    }),
    false,
  )
  assert.equal(
    midVramInt8FrameGenRisky({
      kind: 'nvidia',
      vramGiB: 12,
      frameGeneration: '2x',
      dlssInt8: 'off',
    }),
    false,
  )
  assert.equal(
    midVramInt8FrameGenRisky({ kind: 'amd', vramGiB: 12, frameGeneration: '2x', dlssInt8: 'm-perf' }),
    false,
  )
  assert.equal(
    midVramInt8FrameGenRisky({ kind: 'nvidia', vramGiB: 16, frameGeneration: '2x', dlssInt8: 'm-perf' }),
    false,
  )
})

test('midVramMfgUnlockerRisky on ~10–12 GB with MFG On (matches Apply)', () => {
  assert.equal(
    midVramMfgUnlockerRisky({
      vramGiB: 12,
      useMfgUnlocker: true,
      frameGeneration: '2x',
      frameGenerator: 'dlss',
    }),
    true,
  )
  assert.equal(
    midVramMfgUnlockerRisky({
      vramGiB: 12,
      useMfgUnlocker: true,
      frameGeneration: '2x',
      frameGenerator: 'default',
    }),
    true,
  )
  // Widened: MFG On is risky on mid-VRAM even with FSR FG / FG Off (Apply turns it off).
  assert.equal(
    midVramMfgUnlockerRisky({
      vramGiB: 12,
      useMfgUnlocker: true,
      frameGeneration: '2x',
      frameGenerator: 'fsr',
    }),
    true,
  )
  assert.equal(
    midVramMfgUnlockerRisky({
      vramGiB: 12,
      useMfgUnlocker: false,
      frameGeneration: '2x',
      frameGenerator: 'dlss',
    }),
    false,
  )
  assert.equal(
    midVramMfgUnlockerRisky({
      vramGiB: 12,
      useMfgUnlocker: true,
      frameGeneration: 'off',
      frameGenerator: 'dlss',
    }),
    true,
  )
  assert.equal(
    midVramMfgUnlockerRisky({
      vramGiB: 16,
      useMfgUnlocker: true,
      frameGeneration: '2x',
      frameGenerator: 'dlss',
    }),
    false,
  )
})

test('midVramAsyncComputeRisky on ~10–12 GB', () => {
  assert.equal(midVramAsyncComputeRisky({ vramGiB: 12, asyncCompute: true }), true)
  assert.equal(midVramAsyncComputeRisky({ vramGiB: 10, asyncCompute: true }), true)
  assert.equal(midVramAsyncComputeRisky({ vramGiB: 12, asyncCompute: false }), false)
  assert.equal(midVramAsyncComputeRisky({ vramGiB: 16, asyncCompute: true }), false)
  assert.equal(midVramAsyncComputeRisky({ vramGiB: 8, asyncCompute: true }), false)
})

test('ultrawideResolutionConflict when Ultrawide meets a fixed Resolution (#428)', () => {
  assert.equal(ultrawideResolutionConflict({ ultrawide: false, resolution: '3440x1440' }), false)
  assert.equal(ultrawideResolutionConflict({ ultrawide: true, resolution: 'default' }), false)
  assert.equal(ultrawideResolutionConflict({ ultrawide: true, resolution: '' }), false)
  assert.equal(ultrawideResolutionConflict({ ultrawide: true, resolution: '3440x1440' }), true)
  assert.equal(ultrawideResolutionConflict({ ultrawide: true, resolution: '2560x1440' }), true)
})

test('ultrawideFrameGenerationRisky when Ultrawide meets FG (#943)', () => {
  assert.equal(ultrawideFrameGenerationRisky({ ultrawide: false, frameGeneration: '2x' }), false)
  assert.equal(ultrawideFrameGenerationRisky({ ultrawide: true, frameGeneration: 'off' }), false)
  assert.equal(ultrawideFrameGenerationRisky({ ultrawide: true, frameGeneration: 'default' }), false)
  assert.equal(ultrawideFrameGenerationRisky({ ultrawide: true, frameGeneration: '0' }), false)
  assert.equal(ultrawideFrameGenerationRisky({ ultrawide: true, frameGeneration: '2x' }), true)
  assert.equal(ultrawideFrameGenerationRisky({ ultrawide: true, frameGeneration: '3x' }), true)
})

test('graphicsStackMatches and family drift', () => {
  assert.deepEqual(recommendedGraphicsStack(true), {
    upscaler: 'dlss',
    upscalerMode: 'quality',
    frameGeneration: '2x',
    frameGenerator: 'dlss',
    reflex: 'on',
  })
  assert.deepEqual(recommendedGraphicsStack(false), {
    upscaler: 'fsr',
    upscalerMode: 'quality',
    frameGeneration: '2x',
    frameGenerator: 'fsr',
  })
  assert.equal(
    graphicsStackMatches({
      nvidia: true,
      upscaler: 'dlss',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      frameGenerator: 'dlss',
      reflex: 'on',
    }),
    true,
  )
  assert.equal(
    graphicsStackMatches({
      nvidia: true,
      upscaler: 'dlss',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      frameGenerator: 'dlss',
      reflex: 'off',
    }),
    false,
  )
  assert.equal(
    graphicsStackMatches({
      nvidia: false,
      upscaler: 'fsr',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      frameGenerator: 'fsr',
    }),
    true,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      nvidia: true,
      upscaler: 'fsr',
      frameGeneration: '2x',
      frameGenerator: 'fsr',
    }),
    true,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      nvidia: true,
      upscaler: 'xess',
      frameGeneration: 'off',
      frameGenerator: 'dlss',
    }),
    true,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      nvidia: true,
      upscaler: 'dlss',
      frameGeneration: '2x',
      frameGenerator: 'fsr',
    }),
    true,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      nvidia: true,
      upscaler: 'dlss',
      frameGeneration: '2x',
      frameGenerator: 'dlss',
    }),
    false,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      nvidia: false,
      upscaler: 'dlss',
      frameGeneration: '2x',
      frameGenerator: 'dlss',
    }),
    true,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      nvidia: false,
      upscaler: 'fsr',
      frameGeneration: '2x',
      frameGenerator: 'fsr',
    }),
    false,
  )
})

test('intel XeSS stack and family drift', () => {
  assert.deepEqual(recommendedGraphicsStack('intel'), {
    upscaler: 'xess',
    upscalerMode: 'quality',
    frameGeneration: '2x',
    frameGenerator: 'xess',
  })
  assert.equal(
    graphicsStackMatches({
      kind: 'intel',
      upscaler: 'xess',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      frameGenerator: 'xess',
    }),
    true,
  )
  assert.equal(
    graphicsStackMatches({
      kind: 'intel',
      upscaler: 'fsr',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      frameGenerator: 'fsr',
    }),
    false,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      kind: 'intel',
      upscaler: 'dlss',
      frameGeneration: '2x',
      frameGenerator: 'dlss',
    }),
    true,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      kind: 'intel',
      upscaler: 'fsr',
      frameGeneration: '2x',
      frameGenerator: 'fsr',
    }),
    true,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      kind: 'intel',
      upscaler: 'xess',
      frameGeneration: '2x',
      frameGenerator: 'fsr',
    }),
    true,
  )
  assert.equal(
    graphicsStackFamilyDrift({
      kind: 'intel',
      upscaler: 'xess',
      frameGeneration: '2x',
      frameGenerator: 'xess',
    }),
    false,
  )
  assert.equal(
    presetDriftFromState({
      console: 'series-x',
      textureDetail: 'default',
      vramGiB: 12,
      upscaler: 'fsr',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      kind: 'intel',
      frameGenerator: 'fsr',
    }),
    true,
  )
  assert.equal(
    presetDriftFromState({
      console: 'series-x',
      textureDetail: 'default',
      vramGiB: 12,
      upscaler: 'xess',
      upscalerMode: 'quality',
      frameGeneration: '2x',
      kind: 'intel',
      frameGenerator: 'xess',
    }),
    false,
  )
})

test('presetDriftFromState', () => {
  const base = {
    console: 'series-x',
    textureDetail: 'default',
    vramGiB: 12,
    upscaler: 'dlss',
    upscalerMode: 'quality',
    frameGeneration: '2x',
  }
  assert.equal(presetDriftFromState(base), false)
  assert.equal(presetDriftFromState({ ...base, upscalerMode: 'native' }), true)
  assert.equal(presetDriftFromState({ ...base, upscaler: 'fsr', upscalerMode: 'native' }), true)
  assert.equal(presetDriftFromState({ ...base, frameGeneration: '3x' }), true)
  assert.equal(
    presetDriftFromState({
      ...base,
      console: 'series-x',
      vramGiB: 8,
    }),
    true,
  )
  assert.equal(
    presetDriftFromState({
      console: 'series-s',
      textureDetail: 'default',
      vramGiB: 5.9,
      upscaler: 'fsr',
      upscalerMode: 'quality',
      frameGeneration: 'off',
    }),
    true,
  )
  assert.equal(
    presetDriftFromState({
      console: 'series-s',
      textureDetail: '2 levels down',
      vramGiB: 5.9,
      upscaler: 'fsr',
      upscalerMode: 'quality',
      frameGeneration: 'off',
    }),
    false,
  )
  assert.equal(presetDriftFromState({ ...base, vramGiB: 0 }), false)
  assert.equal(presetDriftFromState({ ...base, prepareMode: 'fast' }), true)
  assert.equal(presetDriftFromState({ ...base, lazyPipelines: true }), true)
  assert.equal(presetDriftFromState({ ...base, prepareMode: 'full', lazyPipelines: false }), false)
  assert.equal(
    presetDriftFromState({ ...base, logicalCores: 16, subrenderWorkers: 4 }),
    true,
  )
  assert.equal(
    presetDriftFromState({ ...base, logicalCores: 16, subrenderWorkers: 8 }),
    false,
  )
  assert.equal(
    presetDriftFromState({
      ...base,
      vramGiB: 16,
      mfgRequired: true,
      useMfgUnlocker: false,
    }),
    true,
  )
  assert.equal(
    presetDriftFromState({
      ...base,
      vramGiB: 16,
      mfgRequired: true,
      useMfgUnlocker: true,
    }),
    false,
  )
  // Mid-VRAM: MFG Off is OK even when unlocker would otherwise be required; On drifts.
  assert.equal(
    presetDriftFromState({ ...base, mfgRequired: true, useMfgUnlocker: false }),
    false,
  )
  assert.equal(
    presetDriftFromState({ ...base, mfgRequired: true, useMfgUnlocker: true }),
    true,
  )
  assert.equal(
    presetDriftFromState({
      ...base,
      nvidia: true,
      frameGenerator: 'fsr',
    }),
    true,
  )
  assert.equal(
    presetDriftFromState({
      ...base,
      nvidia: true,
      frameGenerator: 'dlss',
      reflex: 'on',
    }),
    false,
  )
  assert.equal(
    presetDriftFromState({
      ...base,
      nvidia: true,
      frameGenerator: 'dlss',
      reflex: 'off',
    }),
    true,
  )
  assert.equal(
    presetDriftFromState({
      ...base,
      vramGiB: 16,
      nvidia: true,
      frameGenerator: 'dlss',
      reflex: 'off',
    }),
    false,
  )
  // Mid-VRAM NVIDIA requires the exact Quality + 2× + Reflex stack.
  const mid = {
    ...base,
    kind: 'nvidia',
    frameGenerator: 'dlss',
    reflex: 'on',
  }
  assert.equal(presetDriftFromState(mid), false)
  assert.equal(presetDriftFromState({ ...mid, upscalerMode: 'balanced' }), true)
  assert.equal(presetDriftFromState({ ...mid, frameGeneration: 'off' }), true)
  assert.equal(presetDriftFromState({ ...mid, reflex: 'off' }), true)
  assert.equal(presetDriftFromState({ ...mid, upscaler: 'fsr', frameGenerator: 'fsr' }), true)
  assert.equal(presetDriftFromState({ ...mid, resolution: '3840x2160' }), true)
  assert.equal(presetDriftFromState({ ...mid, resolution: '3840x2400' }), true)
  assert.equal(presetDriftFromState({ ...mid, resolution: '2560x1440' }), false)
  assert.equal(
    presetDriftFromState({
      ...mid,
      useMfgUnlocker: true,
      frameGenerator: 'dlss',
    }),
    true,
  )
  assert.equal(
    presetDriftFromState({ ...mid, rayReconstruction: 'on' }),
    true,
  )
  assert.equal(
    presetDriftFromState({ ...mid, rayReconstruction: 'off' }),
    false,
  )
  assert.equal(
    presetDriftFromState({ ...mid, dlssInt8: 'm-perf' }),
    true,
  )
  assert.equal(
    presetDriftFromState({ ...mid, dlssInt8: 'off' }),
    false,
  )
  assert.equal(presetDriftFromState({ ...mid, asyncCompute: true }), true)
  assert.equal(presetDriftFromState({ ...mid, asyncCompute: false }), false)
})
