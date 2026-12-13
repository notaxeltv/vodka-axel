import assert from 'node:assert/strict'
import test from 'node:test'
import { needsMfgUnlocker, runtimePlan } from '../src/runtimePlan.ts'

const packages = ['agility', 'sdl', 'dlss', 'dlss-int8', 'dlss-rr', 'streamline', 'mfg', 'fsr', 'xess']
  .map(id => ({ id, status: 'Verified' }))

const dlssFg = {
  upscaler: 'dlss',
  generator: 'dlss',
  generation: '2x',
  int8: false,
  rr: 'off',
  unlocker: true,
}

test('needsMfgUnlocker skips RTX 50 series GPUs', () => {
  assert.equal(needsMfgUnlocker({ vendorId: 0x10de, gpu: 'NVIDIA GeForce RTX 5070 Ti' }), false)
  assert.equal(needsMfgUnlocker({ vendorId: 0x10de, gpu: 'GeForce RTX 5090' }), false)
  assert.equal(needsMfgUnlocker({ vendorId: 0x10de, gpu: 'GeForce RTX 50' }), false)
  assert.equal(needsMfgUnlocker({ vendorId: 0x10de, gpu: 'GeForce RTX50' }), false)
  assert.equal(needsMfgUnlocker({ vendorId: 0x10de, gpu: 'NVIDIA GeForce RTX 50 Laptop GPU' }), false)
  assert.equal(needsMfgUnlocker({ vendorId: 0x10de, gpu: 'GeForce RTX 4090' }), true)
  assert.equal(needsMfgUnlocker({ vendorId: 0x10de, gpu: 'GeForce GTX 1080' }), true)
  assert.equal(needsMfgUnlocker({ vendorId: 0x1002, gpu: 'Radeon RX 7900 XTX' }), false)
  assert.equal(needsMfgUnlocker(), false)
})

test('runtimePlan omits mfg from recommended on RTX 50', () => {
  const rtx50 = runtimePlan(packages, { vendorId: 0x10de, gpu: 'NVIDIA GeForce RTX 5070 Ti' }, dlssFg)
  assert.deepEqual(rtx50.recommended.map(p => p.id), ['agility', 'sdl', 'dlss', 'streamline'])
  assert.ok(!rtx50.recommended.some(p => p.id === 'mfg'))

  const rtx40 = runtimePlan(packages, { vendorId: 0x10de, gpu: 'GeForce RTX 4090' }, dlssFg)
  assert.deepEqual(rtx40.recommended.map(p => p.id), ['agility', 'sdl', 'dlss', 'streamline', 'mfg'])
})
