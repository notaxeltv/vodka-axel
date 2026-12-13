import assert from 'node:assert/strict'
import test from 'node:test'
import {
  presetDriftFromState,
  recommendedPresetFromVram,
  seriesXHighFgRisky,
  seriesXNativeRisky,
} from '../src/hardwarePlan.ts'

test('recommendedPresetFromVram follows VRAM bands', () => {
  assert.equal(recommendedPresetFromVram(0), null)
  assert.deepEqual(recommendedPresetFromVram(5.9), { console: 'series-s', texture: '2 levels down' })
  assert.deepEqual(recommendedPresetFromVram(9), { console: 'series-s', texture: 'default' })
  assert.deepEqual(recommendedPresetFromVram(10), { console: 'series-x', texture: 'default' })
  assert.deepEqual(recommendedPresetFromVram(12), { console: 'series-x', texture: 'default' })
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
})