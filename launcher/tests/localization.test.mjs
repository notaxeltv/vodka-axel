import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import {
  launchFields, dualsenseFields, advancedEngineFields, graphicsTabFields, friendlyDescriptions, allowsNative, renderDimensions, segmentedTitleControls,
  advancedGroups, runtimeHighlights, keybindGroups, sprintModeOptions, promptStyleOptions, autoCenterOptions,
} from '../src/controls.ts'
import { getLanguage, LAUNCHER_LANGUAGES, setLanguage, systemLocale, t } from '../src/i18n.ts'
import { PALETTE_PRESETS } from '../src/palette.ts'
import { ShaderStats } from '../src/shaderStats.ts'

// Resolve the extensionless imports that Vite normally handles.
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith('./locales/') || specifier === './i18n' ? specifier + '.ts' : specifier, context)
  },
})
const { backendText } = await import('../src/backend-text.ts')
const { esc, renderChoices, renderSwitch } = await import('../src/ui.ts')
const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const languages = LAUNCHER_LANGUAGES.map(([code]) => code).filter(code => !['en', 'auto'].includes(code))
globalThis.document = { documentElement: {} }

test('Windows display language, regional aliases and manual overrides', async () => {
  for (const [tag, expected] of [
    ['ar-SA', 'ar'], ['es_MX', 'es'], ['pt-PT', 'pt-BR'], ['zh-SG', 'zh-CN'],
    ['zh-HK', 'zh-TW'], ['zh-Hans-HK', 'zh-CN'], ['zh-Hant', 'zh-TW'], ['xx', 'en'],
  ]) assert.equal(systemLocale([tag]), expected)
  assert.equal(systemLocale(['?', 'ko-KR']), 'ko')
  assert.equal(await setLanguage('auto', 'ar-EG'), 'auto')
  assert.deepEqual(document.documentElement, { lang: 'ar', dir: 'rtl' })
  assert.match(t('Play'), /\p{Script=Arabic}/u)
  assert.match(t('Missing: {0}', 'abc.ini'), /\u2068abc.ini\u2069/)
  await setLanguage('en', 'ar-EG')
  assert.deepEqual(document.documentElement, { lang: 'en', dir: 'ltr' })
  assert.equal(t('Play'), 'Play')
  await Promise.all([setLanguage('fr', null), setLanguage('de', null)])
  assert.equal(getLanguage(), 'de')
  assert.equal(t('toString'), 'toString')
})

test('Game Default labels only the upscaler and preserves the saved off value', () => {
  const button = key => segmentedTitleControls[key].find(option => option.value === 'off')
  assert.equal(button('upscaler').label, 'Game Default (TAAU)')
  assert.equal(button('reflex').label, 'Off')
  assert.equal(renderDimensions('series-s', 'default', 'native', button('upscaler').value, true), '')
})

test('Series S native mode matches supported DLSS output sizes', () => {
  for (const mode of ['dlss', 'default']) {
    for (const size of ['default', '1280x720', '1280x800', '1664x936', '1680x1050', '1920x1080', '1920x1200', '2560x1440']) assert.ok(allowsNative('series-s', size, mode, true))
    for (const size of ['2560x1600', '3440x1440', '3840x2160', '3840x2400', 'unknown']) assert.ok(!allowsNative('series-s', size, mode, true))
  }
  for (const mode of ['fsr', 'xess', 'off']) assert.ok(!allowsNative('series-s', '1280x720', mode, true))
  assert.ok(!allowsNative('series-s', '1280x720', 'default', false))
  assert.ok(allowsNative('series-x', '3840x2160', 'dlss', true))
})

test('DLSS preview follows the output resolution on both profiles', () => {
  for (const profile of ['series-s', 'series-x']) {
    for (const [mode, size] of Object.entries({
      native: '1920×1080', 'ultra quality': '1472×832', quality: '1280×720',
      balanced: '1120×624', performance: '960×544', 'ultra performance': '640×368', default: '960×544',
    })) assert.equal(renderDimensions(profile, '1920x1080', mode, 'dlss', true), size)
  }
  assert.equal(renderDimensions('series-s', '3440x1440', 'balanced', 'dlss', true), '2000×832')
  assert.equal(renderDimensions('series-s', '3440x1440', 'native', 'dlss', true), '2288×960')
  assert.equal(renderDimensions('series-x', '3440x1440', 'native', 'dlss', true), '3440×1440')
  assert.equal(renderDimensions('series-x', '3440x1440', 'performance', 'dlss', true), '1728×720')
  assert.equal(renderDimensions('series-s', '2560x1440', 'balanced', 'dlss', true), '1488×832')
  assert.equal(renderDimensions('series-s', 'default', 'native', 'default', true), '1920×1080')
  assert.equal(renderDimensions('series-s', '2560x1440', 'quality', 'dlss', true), '1712×960')
  assert.equal(renderDimensions('series-s', '3840x2160', 'native', 'dlss', true), '2560×1440')
  assert.equal(renderDimensions('series-x', 'default', 'native', 'dlss', true), '3840×2160')
  assert.equal(renderDimensions('series-s', 'default', 'performance', 'fsr', true), '960×544')
  assert.equal(renderDimensions('series-s', 'default', 'performance', 'off', true), '')
})

test('PlayStation input uses one localized select and preserves effects while SDL is selected', async () => {
  const [input, ...effects] = dualsenseFields
  assert.equal(input, 'dsInput')
  assert.deepEqual(effects, ['dsTriggers', 'dsTriggerStrength', 'dsLightbar', 'dsHaptics'])
  const field = key => launchFields.find(f => f.key === key)
  assert.equal(field(input).control, 'select')
  assert.deepEqual(field(input).choices.map(([id]) => id), ['auto', 'native', 'sdl'])
  const main = ts.createSourceFile('main.ts', read('../src/main.ts'), ts.ScriptTarget.Latest, true)
  const names = ['renderLaunchFieldRow', 'getFieldDimState', 'launchChoiceLabel', 'isLaunchModified',
    'handleLaunchInput', 'setLaunchOptionValue']
  const functions = main.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text))
  const prefs = { dsTriggers: true, dsTriggerStrength: 'weak', dsLightbar: 'amber', dsHaptics: false }
  const config = { launch: { dsInput: 'auto', ...prefs } }
  const sdl = { id: 'sdl', missing: [], mismatched: [] }
  let notice
  const state = {
    config, boot: { defaultLaunch: { ...config.launch } }, launchFields, dualsenseFields,
    getLanguage, t, esc, tx: (...args) => esc(t(...args)), icons: {}, renderSwitch,
    HTMLInputElement: class {}, isNvidiaGpu: () => false, settingValue: () => 'default',
    packages: [sdl], runtimesChecked: true, refreshSettingsViewPreservingFocus() {},
    saveConfig: async text => { notice = text },
  }
  runInNewContext(ts.transpileModule(functions.map(node => node.getText()).join('\n'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText, state)
  const render = key => state.renderLaunchFieldRow(field(key))
  for (const code of ['en', ...languages]) {
    await setLanguage(code, null)
    const labels = [t('Auto'), code === 'en' ? 'Native' : t('Native input'), 'SDL']
    assert.equal(new Set(labels).size, 3, code)
    for (const [value, label] of [['sdl', labels[2]], ['native', labels[1]], ['auto', labels[0]]]) {
      state.handleLaunchInput({ value, reportValidity: () => true }, input)
      assert.equal(notice, t('PlayStation input') + ': ' + label, code)
      assert.deepEqual(config.launch, { dsInput: value, ...prefs })
      const html = render(input)
      assert.match(html, /<select [^>]*data-option="dsInput">/)
      assert.ok(html.includes('<option value="' + value + '" selected>' + esc(label) + '</option>'), code)
      for (const key of effects) {
        const row = render(key)
        assert.equal(/<(?:select|input)\b[^>]* disabled>/.test(row), value === 'sdl' && key !== 'dsHaptics', code + ' ' + key)
        assert.equal(/<button\b[^>]* disabled>/.test(row), value === 'sdl' && key !== 'dsHaptics', code + ' ' + key)
      }
      if (value !== 'sdl') continue
      assert.ok(html.includes('SDL3.dll') && html.includes('USB'), code)
      assert.match(html, /<\/div><button type="button" class="btn sm" data-action="ds-input-auto">/)
      assert.doesNotMatch(html, /data-runtime="sdl"/)
      for (const checked of [true, false]) {
        const target = Object.assign(new state.HTMLInputElement(), { type: 'checkbox', checked, reportValidity: () => true })
        state.handleLaunchInput(target, 'dsHaptics')
        assert.deepEqual(config.launch, { dsInput: 'sdl', ...prefs, dsHaptics: checked })
      }
      const warning = esc(t('Check SDL3.dll in Runtimes or in your custom SDL folder.'))
      assert.ok(!html.includes(warning))
      sdl.missing = ['sdl3-license.txt']
      assert.ok(!render(input).includes(warning))
      for (const property of ['missing', 'mismatched']) {
        sdl[property] = ['SDL3.dll']
        const row = render(input)
        assert.ok(row.includes(warning), code)
        assert.match(row, /<\/div><button type="button" class="btn sm" data-action="ds-input-auto">[\s\S]*<button type="button" class="btn sm" data-runtime="sdl" data-unavailable="true">/)
        sdl[property] = []
      }
    }
  }
})

test('Graphics groups the F9 size with its switch and translates both the label and hint', async () => {
  assert.equal(graphicsTabFields.filter(key => key === 'panel_scale').length, 1)
  assert.equal(graphicsTabFields[graphicsTabFields.indexOf('perfOverlay') + 1], 'panel_scale')
  for (const code of languages) {
    const catalog = (await import('../src/locales/' + code + '.ts')).default
    assert.ok(catalog['Performance overlay size'], code)
    assert.ok(catalog[friendlyDescriptions.panel_scale]?.includes('F9'), code)
  }
})

test('shader preparation modes are available in Advanced and use translated labels', async () => {
  const field = launchFields.find(field => field.key === 'prepareMode')
  assert.equal(field.control, 'select')
  assert.deepEqual(field.choices.map(([value]) => value), ['full', 'balanced', 'fast'])
  assert.equal(advancedEngineFields.filter(key => key === field.key).length, 1)
  for (const code of languages) {
    const catalog = (await import('../src/locales/' + code + '.ts')).default
    const labels = field.choices.map(([, label]) => catalog[label])
    assert.ok(labels.every(label => label?.trim()), code)
    assert.equal(new Set(labels).size, 3, code)
    assert.ok(catalog['Balanced requires a newer vodka.exe. Update or choose Fast or Full.']?.includes('vodka.exe'), code)
  }
})

test('segmented controls translate visible labels without changing stored values', async () => {
  const groups = [
    ...Object.entries(segmentedTitleControls).map(([key, options]) => ['setting', key, options]),
    ...launchFields.filter(f => f.control === 'segmented').map(f =>
      ['option', f.key, f.choices.map(([value, label]) => ({ value, label }))]),
    ['kb-prompts', 'prompts', promptStyleOptions],
    ['kb-autocenter', 'vehicleAutoCenter', autoCenterOptions],
    ['kb-sprint', 'sprintMode', sprintModeOptions],
  ]
  for (const code of languages) {
    await setLanguage(code, null)
    const catalog = (await import('../src/locales/' + code + '.ts')).default
    for (const [kind, key, options] of groups) {
      const html = renderChoices(kind, key, key, options[0].value, options)
      const attr = kind.startsWith('kb-') ? kind : 'seg-value'
      for (const { value, label } of options) {
        assert.ok(html.includes('data-' + attr + '="' + esc(value) + '"'), code + ' ' + key + ' ' + value)
        assert.ok(html.includes('>' + esc(catalog[label] ?? label) + '</button>'), code + ' ' + key + ' ' + label)
      }
    }
  }
})

test('DLSS choices preserve model letters, precision and sparsity in every language', async () => {
  const technical = label => (label.match(/(?<!\p{L})(?:[A-Z]|FP16|INT8|2:4)(?!\p{L})/gu) ?? []).sort()
  for (const code of languages) {
    await setLanguage(code, null)
    for (const key of ['dlssInt8', 'dlssPreset']) {
      const { choices } = launchFields.find(field => field.key === key)
      for (const [, label] of choices) assert.deepEqual(technical(t(label)), technical(label), code + ' ' + label)
    }
  }
})

// Run just the launcher's formatter with an identity translator. This gives us
// the exact catalog keys used in save notices and search, including numeric
// prefixes such as "1 level down", without booting the launcher.
function titleChoiceLabels(main, settings) {
  const declarations = main.statements.filter(node =>
    (ts.isVariableStatement(node) && node.declarationList.declarations.some(d => d.name.getText() === 'TITLE_CASE')) ||
    (ts.isFunctionDeclaration(node) && node.name?.text === 'formatChoiceLabel'))
  const source = declarations.map(node => node.getText()).join('\n') + '\nformatChoiceLabel'
  const format = runInNewContext(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText, { t: text => text })
  return [...settings.matchAll(/\bc\(\s*"([^"]+)",/g)].map(([, value]) => format(value))
}

function requiredMessages() {
  const required = new Set([...advancedGroups, ...Object.values(runtimeHighlights)])
  const stats = new ShaderStats()
  required.add(stats.label)
  stats.compatibility = true
  required.add(stats.label)
  for (const { actions } of keybindGroups) for (const { pad } of actions) required.add(pad)
  for (const { name } of PALETTE_PRESETS) required.add(name)
  for (const { key, choices } of launchFields) {
    for (const [value, label] of choices ?? []) {
      // Language names are autonyms. Only the system default is localized.
      if (key !== 'gameLanguage' || value === 'auto') required.add(label)
    }
  }
  const settings = read('../../crates/larp-game/src/settings.rs')
  for (const file of ['main', 'controls', 'ui', 'palette', 'backend-text', 'mods', 'shaderStats']) {
    const root = ts.createSourceFile(file + '.ts', read('../src/' + file + '.ts'), ts.ScriptTarget.Latest, true)
    if (file === 'main') for (const label of titleChoiceLabels(root, settings)) required.add(label)
    function scan(node) {
      if (ts.isStringLiteralLike(node)) {
        const p = node.parent
        const call = ts.isCallExpression(p) && (
          (['t', 'tx', 'backendText'].includes(p.expression.getText()) && p.arguments[0] === node) ||
          (['renderSwitch', 'renderChoices'].includes(p.expression.getText()) && p.arguments[2] === node) ||
          (p.expression.getText() === 'renderBindingSwitch' && p.arguments.indexOf(node) > 0)
        )
        // Status fields reach backendText later, including conditional path details.
        const expr = ts.isConditionalExpression(p) && p.condition !== node ? p : node
        const prop = expr.parent
        const field = ts.isPropertyAssignment(prop) && prop.initializer === expr &&
          (/^(label|shortLabel|help|description|placeholder|title|offHint|tagline|message|detail)$/.test(prop.name.getText()) ||
            ['TITLE_CASE', 'friendlyDescriptions'].includes(prop.parent.parent.name?.getText()))
        const pathError = ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
          p.right === node && ts.isPropertyAccessExpression(p.left) && p.left.name.text === 'reason'
        if (call || field || pathError || (file === 'backend-text' && ts.isArrayLiteralExpression(p))) required.add(node.text)
      }
      ts.forEachChild(node, scan)
    }
    scan(root)
  }
  for (const match of settings.matchAll(/(?:label: |untested\("[^"]+", )"([^"]+)"/g)) required.add(match[1])
  for (const match of read('../src-tauri/src/runtimes.rs').matchAll(/detail: "([^"]+)"/g)) required.add(match[1])
  // Native diagnostics and status messages that reach the UI without a frontend literal.
  const nativeSources = ['main', 'process', 'runtimes', 'pcsetup', 'save_import']
    .map(name => read('../src-tauri/src/' + name + '.rs')).join('\n')
  for (const message of [
    "The NVIDIA shader-heap profile bit is set for vodka.exe (fewer 0x887A0005 device resets).",
    "The NVIDIA shader-heap profile bit is not set for vodka.exe: 8–12 GB cards can hit 0x887A0005 device resets.",
    "Missing shader-replace folder next to vodka.exe. Extract the full vodka-win64.zip archive (including shader-replace) into one folder.",
    "Downloading official archive",
    "Verifying archive files",
    "Installing verified files",
    "Another launcher operation is in progress",
    "Stop the current operation before importing saves.",
    "Choose a save folder separate from the current VODKA saves.",
    "Backup already exists. Please retry the import.",
    "AMD shader compiler crashed (0xC0000005). Update your Radeon driver. If it happens again, share launcher.log.",
    "Crash (0xC0000005 in AMD shader compiler): Update your AMD Radeon driver, try Series S, and share launcher.log if the crash repeats.",
  ]) {
    assert.ok(nativeSources.includes(JSON.stringify(message)), 'Native message changed: ' + message)
    required.add(message)
  }
  const processSource = read('../src-tauri/src/process.rs')
  for (const [, message] of processSource.matchAll(/output\.message\("([^"]+)"\)/g)) required.add(message)
  // Completion notices also arrive over IPC, assembled from the process kind.
  const completion = processSource.match(/let message = if active\.cancelled\b(.*?)output\.note\(&message\)/s)[1]
  for (const [, message] of completion.matchAll(/"([^"]+)"\.into\(\)/g)) required.add(message)
  const finished = completion.match(/format!\("([^"]+)", kind\.label\(\)\)/)[1]
  const kindLabels = processSource.match(/fn label\(self\).*?match self \{([^}]+)}/s)[1]
  for (const [, label] of kindLabels.matchAll(/Self::\w+ => "([^"]+)"/g)) required.add(finished.replace('{}', label))
  const brands = /^(?:Xbox|PlayStation|DLSS|XeSS|FSR|RCAS|CAS|NVIDIA Reflex|VODKA|HDR10|Series [XS]|USB|LS\+RS|[LR][SBT]|[A-Z]|MB|GB|MiB|GiB|vodka\.exe)$/
  return [...required].filter(key => /[a-z]/i.test(key) && !brands.test(key))
}

test('startup recovery renders localized notices and opens only the relevant destination', async () => {
  const main = ts.createSourceFile('main.ts', read('../src/main.ts'), ts.ScriptTarget.Latest, true)
  const names = ['refineFailureNotice', 'setNotice', 'renderNotice', 'runAction', 'selectTab', 'refreshRuntimes', 'pickPath', 'wireEvents']
  const functions = main.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text))
  const calls = []
  const canvas = { scrollTop: 800 }
  let reveals = 0
  const host = {
    classList: { toggle() {} },
    scrollIntoView({ block }) { assert.equal(block, 'nearest'); reveals++; canvas.scrollTop = 0 },
  }
  const handlers = {}, capture = {}
  class Element {
    closest(selector) {
      if (selector === 'button' || selector.includes('#notice button')) return this.button
      return null
    }
  }
  const state = {
    Element, capturedButton: null, drawSettingsTabContent() {}, settingsTab: "keybinds", refreshSetup() {},
    app: { addEventListener(type, handler) { handlers[type] = handler } },
    document: { addEventListener(type, handler) { capture[type] = handler } },
    window: { addEventListener() {}, setInterval() {} },
    mouseButtonToToken: () => 'Mouse1', domKeyToToken: event => event.key,
    commitCapturedKey: token => calls.push(['binding', token]),
    t, esc, backendText, tx: (...args) => esc(t(...args)), icons: {}, notice: undefined,
    setupChecks: [{ fix: true }], isBulkSetupFix: () => true,
    isMidVramDesktop: () => false, vramGiB: () => 12,
    seriesXHighFgIsRisky: () => false, midVramInt8FgIsRisky: () => false,
    midVramSeriesX4kIsRisky: () => false,
    seriesXNativeIsRisky: () => false, familyDriftIsActive: () => false,
    fgWithVsyncIsRisky: () => false, ultrawideResolutionIsRisky: () => false,
    ultrawideFgIsRisky: () => false,
    nativeQualityCta: () => 'Switch to DLSS Quality', familyDriftCta: () => 'Apply RTX preset',
    config: { paths: { gameDir: 'F:/old', larpExe: 'F:/vodka.exe' }, launch: { dlssInt8: 'm-perf' } },
    pathFields: [{ key: 'gameDir', label: 'Game Folder' }], updateInstalling: false, updateRevision: 0,
    tab: 'Play', capturingBind: {}, runtimeBusy: false, runtimeRequest: 0, renderPane() {},
    el(id) {
      if (id === 'notice') return host
      if (id === 'canvas') return canvas
      if (id === 'package-agility') return { scrollIntoView: () => calls.push(id) }
      if (id.startsWith('tab-')) return { focus: () => calls.push(id) }
    },
    async invoke(command) { calls.push(command); return [] },
    async open(options) {
      assert.equal(options.directory, true)
      assert.equal(options.defaultPath, 'F:/old')
      calls.push('picker')
      return state.selection
    },
    async changePath(key, path) { calls.push([key, path]) },
  }
  runInNewContext(ts.transpileModule(functions.map(node => node.getText()).join('\n'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText, state)
  const show = startupError => {
    const { text, actions } = state.refineFailureNotice({ startupError, message: 'original diagnostic' })
    state.setNotice(text, true, actions)
    assert.equal(actions.length, 2)
    assert.equal(actions[0].primary, true)
    assert.equal(actions[1].action, 'open-logs')
    assert.notEqual(backendText(text), text)
    assert.ok(host.innerHTML.includes(esc(backendText(text))))
    for (const { label } of actions) assert.ok(host.innerHTML.includes(esc(t(label))))
    return host.innerHTML.match(/class="btn sm primary" data-action="([^"]+)"/)[1]
  }
  for (const code of languages) {
    await setLanguage(code, null)
    assert.equal(show('agility'), 'notice-open-runtimes')
    assert.match(host.innerHTML, /0x887E0003/)
    assert.notEqual(t('Open Runtimes'), 'Open Runtimes')
    assert.equal(show('gameBuild'), 'notice-pick-game')
    assert.match(host.innerHTML, /game_scarlett_master\.exe/)
  }
  assert.deepEqual(calls, [])
  state.wireEvents()
  for (const key of [null, 'Enter', ' ']) {
    for (const failure of ['agility', 'gameBuild']) {
      state.tab = 'Settings'
      state.capturingBind = { action: 'jump', index: 0 }
      canvas.scrollTop = 800
      const previous = reveals
      const action = show(failure)
      assert.equal(canvas.scrollTop, 0)
      const before = state.notice
      canvas.scrollTop = 120
      show(failure)
      state.renderNotice()
      assert.equal(reveals, previous + 1)
      assert.equal(canvas.scrollTop, 120)
      assert.deepEqual(calls, [])
      const button = Object.assign(new Element(), { dataset: { action } })
      button.button = button
      const target = key ? button : Object.assign(new Element(), { button }) // nested label
      const event = {
        target, button: 0, detail: key ? 0 : 1, key,
        preventDefault: () => assert.fail('blocked notice action'),
        stopPropagation: () => assert.fail('swallowed notice action'),
      }
      capture[key ? 'keydown' : 'mousedown'](event)
      capture.click(event)
      await handlers.click(event)
      assert.equal(state.capturingBind, null)
      assert.equal(state.notice, before)
      if (failure === 'agility') {
        assert.equal(state.tab, 'Runtimes')
        assert.deepEqual(calls.splice(0), ['runtime_status', 'tab-Runtimes', 'package-agility'])
      } else {
        assert.deepEqual(calls.splice(0), ['picker'])
      }
    }
  }
  for (const action of ['notice-open-setup', 'notice-open-graphics']) {
    state.tab = 'Settings'
    state.settingsTab = 'keybinds'
    state.capturingBind = { action: 'jump', index: 0 }
    const button = Object.assign(new Element(), { dataset: { action } })
    button.button = button
    const event = { target: button, button: 0, detail: 1 }
    capture.mousedown(event)
    capture.click(event)
    await handlers.click(event)
    capture.mousedown({ target: new Element(), button: 0, preventDefault: () => assert.fail('hidden capture') })
    assert.equal(state.capturingBind, null)
    assert.deepEqual(calls.splice(0), action === 'notice-open-setup' ? ['tab-Setup'] : [])
  }
  state.selection = 'F:/supported'
  await state.runAction(show('gameBuild'))
  await state.runAction(state.notice.actions[1].action)
  assert.deepEqual(calls, ['picker', ['gameDir', 'F:/supported'], 'open_logs'])
  for (const message of ['Play ended with exit code 1', 'internal VODKA error: 0x887E0003']) {
    const result = state.refineFailureNotice({ message, startupError: null })
    assert.equal(result.text, message)
    assert.ok(result.actions.every(a => !['notice-open-runtimes', 'notice-pick-game'].includes(a.action)))
  }
  const xdxrMessage =
    'Play stopped on an error the game or a graphics component did not handle (0xE06D7363): the game said "D3D12 XDXR Error:". D3D12 / Agility SDK initialization failed: open Runtimes'
  const xdxr = state.refineFailureNotice({ message: xdxrMessage, startupError: null })
  assert.equal(xdxr.actions[0].action, 'notice-open-runtimes')
  assert.equal(xdxr.actions[0].primary, true)
  assert.ok(!xdxr.actions.some(a => a.action === 'setup-gpupref'))
  state.setupChecks = [{ id: 'gpupref', fix: true, detail: 'This PC has more than one GPU.' }]
  const xdxrGpupref = state.refineFailureNotice({ message: xdxrMessage, startupError: null })
  assert.equal(xdxrGpupref.actions[0].action, 'notice-open-runtimes')
  assert.equal(xdxrGpupref.actions[0].primary, true)
  assert.ok(xdxrGpupref.actions.some(a => a.action === 'setup-gpupref'))
  state.setupChecks = [
    { id: 'gpupref', fix: true, detail: 'This PC has more than one GPU.' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const xdxrOverlays = state.refineFailureNotice({ message: xdxrMessage, startupError: null })
  assert.ok(xdxrOverlays.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(xdxrOverlays.actions.some(a => a.action === 'setup-gpupref'))
  state.setupChecks = []
  state.config.launch.console = 'series-s'
  state.settingValue = key => (key === 'frame_generation' ? '2x' : 'off')
  state.config.launch.useMfgUnlocker = true
  const cppGeneric = state.refineFailureNotice({
    message: 'Play stopped on an error the game or a graphics component did not handle (0xE06D7363).',
    startupError: null,
  })
  assert.equal(cppGeneric.actions[0].action, 'disable-frame-generation')
  assert.equal(cppGeneric.actions[0].primary, true)
  assert.ok(cppGeneric.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(cppGeneric.actions.some(a => a.action === 'play-anyway'))
  await setLanguage('en', null)
  state.setupChecks = [{ id: 'driver', fix: true, title: 'Driver' }]
  const cppGenericDriver = state.refineFailureNotice({
    message: 'Play stopped on an error the game or a graphics component did not handle (0xE06D7363).',
    startupError: null,
  })
  assert.ok(cppGenericDriver.actions.some(a => a.action === 'setup-driver'))
  assert.ok(
    cppGenericDriver.actions.findIndex(a => a.action === 'setup-driver') <
      cppGenericDriver.actions.findIndex(a => a.action === 'play-anyway'),
  )
  assert.equal(
    cppGenericDriver.actions.find(a => a.action === 'setup-driver')?.label,
    'Get the latest driver',
  )
  state.setupChecks = []
  state.settingValue = () => 'off'
  state.config.launch.useMfgUnlocker = false
  state.config.launch.gpuCrashDiagnostics = true
  const cppPlayAgain = state.refineFailureNotice({
    message: 'Unhandled C++ exception (0xE06D7363) with no further detail.',
    startupError: null,
  })
  assert.equal(cppPlayAgain.actions[0].action, 'play-anyway')
  assert.equal(cppPlayAgain.actions[0].primary, true)
  assert.ok(!cppPlayAgain.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  state.config.launch.gpuCrashDiagnostics = false
  state.config.launch.console = 'series-x'
  state.config.launch.asyncCompute = true
  state.config.launch.resolution = '3840x2160'
  state.isMidVramDesktop = () => true
  state.midVramSeriesX4kIsRisky = () => true
  state.seriesXHighFgIsRisky = () => true
  state.fgWithVsyncIsRisky = () => true
  state.midVramInt8FgIsRisky = () => true
  state.settingValue = key => {
    if (key === 'frame_generation') return '4x'
    if (key === 'ray_reconstruction') return 'on'
    return 'off'
  }
  state.config.launch.useMfgUnlocker = true
  state.setupChecks = [
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const cppGenericParity = state.refineFailureNotice({
    message: 'Unhandled C++ exception (0xE06D7363) with no further detail.',
    startupError: null,
  })
  assert.equal(cppGenericParity.actions[0].action, 'switch-series-s')
  assert.equal(cppGenericParity.actions[0].primary, true)
  assert.ok(cppGenericParity.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(cppGenericParity.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(cppGenericParity.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'setup-hags'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'setup-driver'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(cppGenericParity.actions.some(a => a.action === 'play-anyway'))
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'switch-series-s') <
      cppGenericParity.actions.findIndex(a => a.action === 'set-resolution-1440'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'apply-best-preset') <
      cppGenericParity.actions.findIndex(a => a.action === 'disable-frame-generation'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'disable-frame-generation') <
      cppGenericParity.actions.findIndex(a => a.action === 'disable-vsync'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'disable-vsync') <
      cppGenericParity.actions.findIndex(a => a.action === 'disable-mfg-unlocker'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'disable-mfg-unlocker') <
      cppGenericParity.actions.findIndex(a => a.action === 'disable-dlss-int8'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'disable-dlss-int8') <
      cppGenericParity.actions.findIndex(a => a.action === 'disable-ray-reconstruction'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'disable-ray-reconstruction') <
      cppGenericParity.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics') <
      cppGenericParity.actions.findIndex(a => a.action === 'setup-nvprofile'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'setup-nvprofile') <
      cppGenericParity.actions.findIndex(a => a.action === 'setup-hags'),
  )
  assert.ok(
    cppGenericParity.actions.findIndex(a => a.action === 'setup-hags') <
      cppGenericParity.actions.findIndex(a => a.action === 'setup-driver'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.seriesXNativeIsRisky = () => true
  const cppGenericNative = state.refineFailureNotice({
    message: 'Unhandled C++ exception (0xE06D7363) with no further detail.',
    startupError: null,
  })
  assert.equal(cppGenericNative.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to DLSS Quality')
  state.seriesXNativeIsRisky = () => false
  state.familyDriftIsActive = () => true
  const cppGenericFamily = state.refineFailureNotice({
    message: 'Unhandled C++ exception (0xE06D7363) with no further detail.',
    startupError: null,
  })
  assert.equal(cppGenericFamily.actions.find(a => a.action === 'apply-best-preset')?.label, 'Apply RTX preset')
  state.familyDriftIsActive = () => false
  state.fgWithVsyncIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  state.midVramSeriesX4kIsRisky = () => false
  const cppNo1440 = state.refineFailureNotice({
    message: 'Unhandled C++ exception (0xE06D7363) with no further detail.',
    startupError: null,
  })
  assert.ok(!cppNo1440.actions.some(a => a.action === 'set-resolution-1440'))
  state.isMidVramDesktop = () => false
  state.config.launch.resolution = undefined
  state.config.launch.asyncCompute = false
  state.config.launch.useMfgUnlocker = false
  state.config.launch.console = 'series-s'
  state.setupChecks = []
  state.settingValue = () => 'off'
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const cppOom = state.refineFailureNotice({
    message:
      'Play stopped on an error the game or a graphics component did not handle (0xE06D7363): the game said "bad_alloc". Windows ran out of memory: set your pagefile to System Managed.',
    startupError: null,
  })
  assert.equal(cppOom.actions[0].action, 'setup-pagefile')
  assert.equal(cppOom.actions[0].primary, true)
  state.setupChecks = []
  const cppOomNoFix = state.refineFailureNotice({
    message: 'Unhandled C++ exception (0xE06D7363) out of memory / pagefile exhausted.',
    startupError: null,
  })
  assert.equal(cppOomNoFix.actions[0].action, 'notice-open-setup')
  assert.equal(cppOomNoFix.actions[0].primary, true)
  state.config.launch.console = 'series-x'
  state.config.launch.asyncCompute = true
  state.settingValue = key => (key === 'frame_generation' ? '2x' : 'off')
  state.setupChecks = [
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
  ]
  const cppGpuReset = state.refineFailureNotice({
    message:
      'Play stopped on an error the game or a graphics component did not handle (0xE06D7363). The GPU driver reset (0x887A0005): update your graphics driver.',
    startupError: null,
  })
  assert.equal(cppGpuReset.actions[0].action, 'switch-series-s')
  assert.equal(cppGpuReset.actions[0].primary, true)
  assert.ok(cppGpuReset.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(cppGpuReset.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(cppGpuReset.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(cppGpuReset.actions.some(a => a.action === 'setup-hags'))
  assert.ok(cppGpuReset.actions.some(a => a.action === 'setup-driver'))
  assert.ok(
    cppGpuReset.actions.findIndex(a => a.action === 'setup-nvprofile') <
      cppGpuReset.actions.findIndex(a => a.action === 'setup-hags'),
  )
  assert.ok(
    cppGpuReset.actions.findIndex(a => a.action === 'setup-hags') <
      cppGpuReset.actions.findIndex(a => a.action === 'setup-driver'),
  )
  assert.ok(cppGpuReset.actions.some(a => a.action === 'play-anyway'))
  state.config.launch.resolution = '3840x2160'
  state.isMidVramDesktop = () => true
  state.midVramSeriesX4kIsRisky = () => true
  state.seriesXHighFgIsRisky = () => true
  state.fgWithVsyncIsRisky = () => true
  state.midVramInt8FgIsRisky = () => true
  state.config.launch.useMfgUnlocker = true
  state.config.launch.gpuCrashDiagnostics = false
  state.settingValue = key => {
    if (key === 'frame_generation') return '2x'
    if (key === 'ray_reconstruction') return 'on'
    if (key === 'upscaler_mode') return 'quality'
    if (key === 'texture_detail') return 'default'
    return 'off'
  }
  const cppGpuResetMid = state.refineFailureNotice({
    message:
      'Play stopped on an error the game or a graphics component did not handle (0xE06D7363). The GPU driver reset (0x887A0005): update your graphics driver.',
    startupError: null,
  })
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'switch-series-s') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'set-resolution-1440'),
  )
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(cppGpuResetMid.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'apply-best-preset') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'disable-frame-generation'),
  )
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'disable-frame-generation') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'disable-vsync'),
  )
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'set-upscaler-balanced'))
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'set-texture-2-levels-down'))
  assert.ok(cppGpuResetMid.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'disable-vsync') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'disable-mfg-unlocker'),
  )
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'disable-mfg-unlocker') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'disable-dlss-int8'),
  )
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'disable-dlss-int8') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'disable-ray-reconstruction'),
  )
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'disable-ray-reconstruction') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'set-upscaler-balanced'),
  )
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'set-upscaler-balanced') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'set-texture-2-levels-down'),
  )
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'set-texture-2-levels-down') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'disable-async-compute'),
  )
  assert.ok(
    cppGpuResetMid.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics') <
      cppGpuResetMid.actions.findIndex(a => a.action === 'setup-nvprofile'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.seriesXNativeIsRisky = () => true
  const cppGpuResetNative = state.refineFailureNotice({
    message:
      'Play stopped on an error the game or a graphics component did not handle (0xE06D7363). The GPU driver reset (0x887A0005): update your graphics driver.',
    startupError: null,
  })
  assert.equal(cppGpuResetNative.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to DLSS Quality')
  state.seriesXNativeIsRisky = () => false
  state.familyDriftIsActive = () => true
  const cppGpuResetFamily = state.refineFailureNotice({
    message:
      'Play stopped on an error the game or a graphics component did not handle (0xE06D7363). The GPU driver reset (0x887A0005): update your graphics driver.',
    startupError: null,
  })
  assert.equal(cppGpuResetFamily.actions.find(a => a.action === 'apply-best-preset')?.label, 'Apply RTX preset')
  state.familyDriftIsActive = () => false
  state.isMidVramDesktop = () => false
  state.midVramSeriesX4kIsRisky = () => false
  state.fgWithVsyncIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  state.config.launch.useMfgUnlocker = false
  state.config.launch.resolution = undefined
  state.settingValue = key => (key === 'frame_generation' ? '2x' : 'off')
  state.setupChecks = [
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const cppGpuResetOverlays = state.refineFailureNotice({
    message:
      'Play stopped on an error the game or a graphics component did not handle (0xE06D7363). The GPU driver reset (0x887A0005): update your graphics driver.',
    startupError: null,
  })
  assert.ok(cppGpuResetOverlays.actions.some(a => a.action === 'setup-driver'))
  assert.ok(cppGpuResetOverlays.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(
    cppGpuResetOverlays.actions.findIndex(a => a.action === 'setup-driver') <
      cppGpuResetOverlays.actions.findIndex(a => a.action === 'notice-open-setup'),
  )
  state.setupChecks = [
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  state.config.launch.console = 'series-s'
  state.settingValue = key => (key === 'frame_generation' ? '2x' : 'off')
  const cppGenericOverlays = state.refineFailureNotice({
    message: 'Unhandled C++ exception (0xE06D7363) with no further detail.',
    startupError: null,
  })
  assert.equal(cppGenericOverlays.actions[0].action, 'disable-frame-generation')
  assert.ok(cppGenericOverlays.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(
    cppGenericOverlays.actions.findIndex(a => a.action === 'disable-frame-generation') <
      cppGenericOverlays.actions.findIndex(a => a.action === 'notice-open-setup'),
  )
  state.settingValue = () => 'off'
  state.config.launch.asyncCompute = false
  state.setupChecks = []
  const avMessage =
    'Play hit LoadLibraryExW os error 998 (0x00000001). Clear cache\\images, close overlays/antivirus, and try Play again.'
  const av = state.refineFailureNotice({ message: avMessage, startupError: null })
  assert.equal(av.actions[0].action, 'open-images-cache')
  assert.equal(av.actions[0].primary, true)
  assert.equal(av.actions[1].action, 'open-windows-security')
  await setLanguage('en', null)
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const llvmMessage =
    'Play stopped because LLVM ran out of memory (0xC0000409). Close heavy apps and check the Windows pagefile.'
  const llvm = state.refineFailureNotice({ message: llvmMessage, startupError: null })
  assert.equal(llvm.actions[0].action, 'setup-pagefile')
  assert.equal(llvm.actions[0].primary, true)
  assert.match(llvm.text, /Pipeline compile needs a large System Managed pagefile/)
  const illegalMessage =
    'Play stopped on an illegal instruction (0xC000001D). VODKA needs an x86-64-v3 CPU (AVX2 or newer). Include your CPU model and launcher.log in the report (Console → Open Logs Folder).'
  const illegal = state.refineFailureNotice({ message: illegalMessage, startupError: null })
  assert.equal(illegal.actions[0].action, 'open-logs')
  assert.equal(illegal.actions[0].primary, true)
  const unimplementedMessage =
    'Play stopped on an unimplemented import (0xC0000409): libhttpclient.gdk.dll!hcinitialize. This VODKA build does not implement that GDK API yet. Check for a VODKA update and see launcher.log.'
  const unimplemented = state.refineFailureNotice({ message: unimplementedMessage, startupError: null })
  assert.equal(unimplemented.text, unimplementedMessage)
  assert.equal(unimplemented.actions[0].action, 'open-logs')
  assert.equal(unimplemented.actions[0].primary, true)
  assert.ok(unimplemented.actions.some(a => a.action === 'play-anyway' && a.label === t('Play again')))
  assert.ok(!unimplemented.actions.some(a => a.action === 'notice-pick-game'))
  assert.match(unimplemented.text, /does not implement that GDK API yet/i)
  assert.doesNotMatch(unimplemented.text, /beside the title|Choose Folder/i)
  const shaderCrashMessage =
    'Shader preparation crashed (0xC0000005). Click Prepare Shaders again: finished shaders are kept, so it continues where it stopped. If it keeps crashing, update your GPU driver, set your Windows pagefile to System Managed, and close other heavy apps.'
  state.setupChecks = [
    { id: 'pagefile', fix: true, detail: 'Pagefile is custom.' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'shaders', fix: true, title: 'Foreign shaders' },
  ]
  const shaderCrash = state.refineFailureNotice({ message: shaderCrashMessage, startupError: null })
  assert.equal(shaderCrash.actions[0].action, 'setup-pagefile')
  assert.equal(shaderCrash.actions[0].primary, true)
  assert.ok(shaderCrash.actions.some(a => a.action === 'setup-shaders'))
  assert.ok(shaderCrash.actions.some(a => a.action === 'prepare-again'))
  assert.ok(shaderCrash.actions.some(a => a.action === 'setup-driver'))
  assert.ok(
    shaderCrash.actions.findIndex(a => a.action === 'setup-shaders') <
      shaderCrash.actions.findIndex(a => a.action === 'prepare-again'),
  )
  assert.ok(
    shaderCrash.actions.findIndex(a => a.action === 'prepare-again') <
      shaderCrash.actions.findIndex(a => a.action === 'setup-driver'),
  )
  assert.ok(
    shaderCrash.actions.findIndex(a => a.action === 'setup-driver') <
      shaderCrash.actions.findIndex(a => a.action === 'notice-open-setup'),
  )
  state.setupChecks = [{ id: 'shaders', fix: true, title: 'Foreign shaders' }]
  const shaderCrashForeign = state.refineFailureNotice({ message: shaderCrashMessage, startupError: null })
  assert.equal(shaderCrashForeign.actions[0].action, 'setup-shaders')
  assert.equal(shaderCrashForeign.actions[0].primary, true)
  assert.ok(shaderCrashForeign.actions.some(a => a.action === 'prepare-again'))
  state.setupChecks = []
  const shaderCrashNoPagefile = state.refineFailureNotice({ message: shaderCrashMessage, startupError: null })
  assert.equal(shaderCrashNoPagefile.actions[0].action, 'prepare-again')
  assert.equal(shaderCrashNoPagefile.actions[0].primary, true)
  assert.ok(shaderCrashNoPagefile.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(shaderCrashNoPagefile.actions.some(a => a.action === 'open-logs'))
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const unsupportedGpuMessage =
    'Unsupported GPU (exit 78): Your GPU does not support DirectX 12 Hardware Ray Tracing (DXR), which the game requires (RTX 20-series / RX 6000-series or newer).'
  const unsupportedGpu = state.refineFailureNotice({ message: unsupportedGpuMessage, startupError: null })
  assert.equal(unsupportedGpu.actions[0].action, 'notice-open-setup')
  assert.equal(unsupportedGpu.actions[0].primary, true)
  const amdCrashMessage =
    'Crash (0xC0000005 in AMD shader compiler): Update your AMD Radeon driver, try Series S, and share launcher.log if the crash repeats.'
  state.config.launch.console = 'series-x'
  state.setupChecks = []
  state.settingValue = () => 'off'
  const amdCrash = state.refineFailureNotice({ message: amdCrashMessage, startupError: null })
  assert.equal(amdCrash.actions[0].action, 'switch-series-s')
  assert.equal(amdCrash.actions[0].primary, true)
  assert.equal(amdCrash.actions[1].action, 'open-amd-driver')
  assert.ok(amdCrash.actions.some(a => a.action === 'open-logs'))
  state.settingValue = key => (key === 'frame_generation' ? '2x' : 'off')
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const amdCrashFgPagefile = state.refineFailureNotice({ message: amdCrashMessage, startupError: null })
  assert.equal(amdCrashFgPagefile.actions[0].action, 'switch-series-s')
  assert.ok(amdCrashFgPagefile.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(amdCrashFgPagefile.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(
    amdCrashFgPagefile.actions.findIndex(a => a.action === 'switch-series-s') <
      amdCrashFgPagefile.actions.findIndex(a => a.action === 'disable-frame-generation'),
  )
  assert.ok(
    amdCrashFgPagefile.actions.findIndex(a => a.action === 'disable-frame-generation') <
      amdCrashFgPagefile.actions.findIndex(a => a.action === 'setup-pagefile'),
  )
  assert.ok(
    amdCrashFgPagefile.actions.findIndex(a => a.action === 'setup-pagefile') <
      amdCrashFgPagefile.actions.findIndex(a => a.action === 'open-amd-driver'),
  )
  state.settingValue = key => (key === 'frame_generation' ? '2x' : 'off')
  state.config.launch.useMfgUnlocker = true
  state.config.launch.console = 'series-s'
  state.config.launch.gpuCrashDiagnostics = true
  state.setupChecks = [{ id: 'driver', fix: true, title: 'Driver' }]
  const nvidiaFgDriver = state.refineFailureNotice({
    message:
      'Crash (0xC0000005 in NVIDIA / Frame Gen driver): Try turning off Built-in MFG-Unlocker or Frame Generation, and update your NVIDIA driver.',
    startupError: null,
  })
  assert.equal(nvidiaFgDriver.actions[0].action, 'disable-mfg-unlocker')
  assert.equal(nvidiaFgDriver.actions[0].primary, true)
  assert.ok(nvidiaFgDriver.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(nvidiaFgDriver.actions.some(a => a.action === 'setup-driver'))
  assert.equal(
    nvidiaFgDriver.actions.find(a => a.action === 'setup-driver')?.label,
    'Get the latest driver',
  )
  state.setupChecks = [
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
  ]
  const nvidiaFgHags = state.refineFailureNotice({
    message:
      'Crash (0xC0000005 in NVIDIA / Frame Gen driver): Try turning off Built-in MFG-Unlocker or Frame Generation, and update your NVIDIA driver.',
    startupError: null,
  })
  assert.equal(nvidiaFgHags.actions[0].action, 'setup-hags')
  assert.equal(nvidiaFgHags.actions[0].primary, true)
  assert.ok(nvidiaFgHags.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(!nvidiaFgHags.actions.find(a => a.action === 'disable-mfg-unlocker')?.primary)
  state.setupChecks = [
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const nvidiaFgOverlays = state.refineFailureNotice({
    message:
      'Crash (0xC0000005 in NVIDIA / Frame Gen driver): Try turning off Built-in MFG-Unlocker or Frame Generation, and update your NVIDIA driver.',
    startupError: null,
  })
  assert.ok(nvidiaFgOverlays.actions.some(a => a.action === 'notice-open-setup'))
  assert.equal(nvidiaFgOverlays.actions[0].action, 'setup-hags')
  state.config.launch.console = 'series-x'
  state.config.launch.gpuCrashDiagnostics = false
  state.config.launch.asyncCompute = true
  state.seriesXHighFgIsRisky = () => true
  state.midVramInt8FgIsRisky = () => true
  state.midVramSeriesX4kIsRisky = () => true
  state.fgWithVsyncIsRisky = () => true
  state.settingValue = key => {
    if (key === 'frame_generation') return '4x'
    if (key === 'ray_reconstruction') return 'on'
    return 'off'
  }
  state.setupChecks = [
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const nvidiaFgMidVram = state.refineFailureNotice({
    message: 'Crash (0xC0000005 in NVIDIA / Frame Gen driver)',
    startupError: null,
  })
  assert.equal(nvidiaFgMidVram.actions[0].action, 'setup-hags')
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'switch-series-s'))
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'setup-hags') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'switch-series-s'),
  )
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'switch-series-s') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'set-resolution-1440'),
  )
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(nvidiaFgMidVram.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'set-resolution-1440') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'disable-mfg-unlocker'),
  )
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'disable-mfg-unlocker') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'apply-best-preset'),
  )
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'setup-driver'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(nvidiaFgMidVram.actions.some(a => a.action === 'play-anyway'))
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'disable-dlss-int8') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'disable-ray-reconstruction'),
  )
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'disable-ray-reconstruction') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'disable-vsync'),
  )
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'setup-nvprofile') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'setup-driver'),
  )
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'notice-open-setup') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'play-anyway'),
  )
  assert.ok(
    nvidiaFgMidVram.actions.findIndex(a => a.action === 'play-anyway') <
      nvidiaFgMidVram.actions.findIndex(a => a.action === 'open-logs'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  state.midVramSeriesX4kIsRisky = () => false
  state.fgWithVsyncIsRisky = () => false
  state.config.launch.asyncCompute = false
  state.config.launch.useMfgUnlocker = true
  state.config.launch.console = 'series-s'
  state.settingValue = () => 'off'
  state.setupChecks = [{ id: 'driver', fix: true, title: 'Driver' }]
  const nvidiaFgOff = state.refineFailureNotice({
    message:
      'Crash (0xC0000005 in NVIDIA / Frame Gen driver): Try turning off Built-in MFG-Unlocker or Frame Generation, and update your NVIDIA driver.',
    startupError: null,
  })
  assert.ok(!nvidiaFgOff.actions.some(a => a.action === 'disable-frame-generation'))
  assert.equal(nvidiaFgOff.actions.filter(a => a.primary).length, 1)
  assert.equal(nvidiaFgOff.actions[0].action, 'disable-mfg-unlocker')
  assert.equal(nvidiaFgOff.actions[0].primary, true)
  state.settingValue = key => (key === 'frame_generation' ? '2x' : 'off')
  state.config.launch.console = 'series-x'
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const heapPagefile = state.refineFailureNotice({
    message: 'Heap corruption (0xC0000374): overlays or Frame Generation can corrupt the process heap.',
    startupError: null,
  })
  assert.equal(heapPagefile.actions[0].action, 'switch-series-s')
  assert.equal(heapPagefile.actions[0].primary, true)
  assert.ok(heapPagefile.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(
    heapPagefile.actions.findIndex(a => a.action === 'switch-series-s') <
      heapPagefile.actions.findIndex(a => a.action === 'disable-frame-generation'),
  )
  assert.ok(!heapPagefile.actions.find(a => a.action === 'disable-frame-generation')?.primary)
  assert.ok(heapPagefile.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(heapPagefile.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(heapPagefile.actions.some(a => a.action === 'play-anyway'))
  assert.ok(heapPagefile.actions.some(a => a.action === 'open-logs'))
  assert.ok(
    heapPagefile.actions.findIndex(a => a.action === 'play-anyway') <
      heapPagefile.actions.findIndex(a => a.action === 'open-logs'),
  )
  state.config.launch.console = 'series-s'
  const heapSeriesS = state.refineFailureNotice({
    message: 'Heap corruption (0xC0000374): overlays or Frame Generation can corrupt the process heap.',
    startupError: null,
  })
  assert.equal(heapSeriesS.actions[0].action, 'disable-frame-generation')
  assert.equal(heapSeriesS.actions[0].primary, true)
  assert.ok(!heapSeriesS.actions.some(a => a.action === 'switch-series-s'))
  state.config.launch.console = 'series-x'
  state.config.launch.useMfgUnlocker = false
  const heapNoMfg = state.refineFailureNotice({
    message: 'Heap corruption (0xC0000374): overlays or Frame Generation can corrupt the process heap.',
    startupError: null,
  })
  assert.ok(!heapNoMfg.actions.some(a => a.action === 'disable-mfg-unlocker'))
  state.config.launch.useMfgUnlocker = true
  state.config.launch.console = 'series-s'
  state.settingValue = () => 'off'
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const heapFgOff = state.refineFailureNotice({
    message: 'Heap corruption (0xC0000374): overlays or Frame Generation can corrupt the process heap.',
    startupError: null,
  })
  assert.ok(!heapFgOff.actions.some(a => a.action === 'disable-frame-generation'))
  assert.equal(heapFgOff.actions.filter(a => a.primary).length, 1)
  assert.equal(heapFgOff.actions[0].action, 'disable-mfg-unlocker')
  assert.equal(heapFgOff.actions[0].primary, true)
  assert.ok(heapFgOff.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(!heapFgOff.actions.find(a => a.action === 'setup-pagefile')?.primary)
  state.config.launch.console = 'series-x'
  state.config.launch.asyncCompute = true
  state.config.launch.gpuCrashDiagnostics = false
  state.fgWithVsyncIsRisky = () => true
  state.midVramInt8FgIsRisky = () => true
  state.midVramSeriesX4kIsRisky = () => true
  state.seriesXHighFgIsRisky = () => true
  state.settingValue = key => {
    if (key === 'frame_generation') return '2x'
    if (key === 'ray_reconstruction') return 'on'
    return 'off'
  }
  state.setupChecks = [
    { id: 'pagefile', fix: true, detail: 'Pagefile is custom.' },
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const heapOverlays = state.refineFailureNotice({
    message: 'Heap corruption (0xC0000374): overlays or Frame Generation can corrupt the process heap.',
    startupError: null,
  })
  assert.equal(heapOverlays.actions[0].action, 'switch-series-s')
  assert.equal(heapOverlays.actions[0].primary, true)
  assert.ok(heapOverlays.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(heapOverlays.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(heapOverlays.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'setup-hags'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'setup-driver'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'open-logs'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(heapOverlays.actions.some(a => a.action === 'play-anyway'))
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'notice-open-setup') <
      heapOverlays.actions.findIndex(a => a.action === 'play-anyway'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'play-anyway') <
      heapOverlays.actions.findIndex(a => a.action === 'open-logs'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'switch-series-s') <
      heapOverlays.actions.findIndex(a => a.action === 'set-resolution-1440'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'set-resolution-1440') <
      heapOverlays.actions.findIndex(a => a.action === 'apply-best-preset'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'apply-best-preset') <
      heapOverlays.actions.findIndex(a => a.action === 'disable-frame-generation'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'disable-vsync') <
      heapOverlays.actions.findIndex(a => a.action === 'disable-dlss-int8'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'disable-dlss-int8') <
      heapOverlays.actions.findIndex(a => a.action === 'disable-ray-reconstruction'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'disable-ray-reconstruction') <
      heapOverlays.actions.findIndex(a => a.action === 'disable-async-compute'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'setup-pagefile') <
      heapOverlays.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics') <
      heapOverlays.actions.findIndex(a => a.action === 'setup-nvprofile'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'setup-nvprofile') <
      heapOverlays.actions.findIndex(a => a.action === 'setup-hags'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'setup-hags') <
      heapOverlays.actions.findIndex(a => a.action === 'setup-driver'),
  )
  assert.ok(
    heapOverlays.actions.findIndex(a => a.action === 'setup-driver') <
      heapOverlays.actions.findIndex(a => a.action === 'notice-open-setup'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.seriesXNativeIsRisky = () => true
  const heapNative = state.refineFailureNotice({
    message: 'Heap corruption (0xC0000374): overlays or Frame Generation can corrupt the process heap.',
    startupError: null,
  })
  assert.equal(heapNative.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to DLSS Quality')
  state.seriesXNativeIsRisky = () => false
  state.familyDriftIsActive = () => true
  const heapFamily = state.refineFailureNotice({
    message: 'Heap corruption (0xC0000374): overlays or Frame Generation can corrupt the process heap.',
    startupError: null,
  })
  assert.equal(heapFamily.actions.find(a => a.action === 'apply-best-preset')?.label, 'Apply RTX preset')
  state.familyDriftIsActive = () => false
  state.fgWithVsyncIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  state.midVramSeriesX4kIsRisky = () => false
  state.config.launch.asyncCompute = false
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  state.config.paths.gameDir = 'F:/Game'
  state.config.launch.console = 'series-x'
  state.config.launch.asyncCompute = true
  state.config.launch.gpuCrashDiagnostics = false
  state.config.launch.useMfgUnlocker = true
  state.midVramSeriesX4kIsRisky = () => true
  state.seriesXHighFgIsRisky = () => true
  state.midVramInt8FgIsRisky = () => true
  state.fgWithVsyncIsRisky = () => true
  state.settingValue = key => {
    if (key === 'frame_generation') return '2x'
    if (key === 'ray_reconstruction') return 'on'
    return 'off'
  }
  state.setupChecks = [
    { id: 'pagefile', fix: true, detail: 'Pagefile is custom.' },
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const gameCodePagefile = state.refineFailureNotice({
    message: 'Crash (0xC0000005 inside game code): restore unmodified .rpf files.',
    startupError: null,
  })
  assert.equal(gameCodePagefile.actions[0].action, 'switch-series-s')
  assert.equal(gameCodePagefile.actions[0].primary, true)
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(gameCodePagefile.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'disable-native-mods'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'notice-open-game'))
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'notice-open-mods'))
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'switch-series-s') <
      gameCodePagefile.actions.findIndex(a => a.action === 'set-resolution-1440'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'set-resolution-1440') <
      gameCodePagefile.actions.findIndex(a => a.action === 'apply-best-preset'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'disable-frame-generation') <
      gameCodePagefile.actions.findIndex(a => a.action === 'disable-mfg-unlocker'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'disable-mfg-unlocker') <
      gameCodePagefile.actions.findIndex(a => a.action === 'disable-dlss-int8'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'disable-native-mods') <
      gameCodePagefile.actions.findIndex(a => a.action === 'disable-vsync'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'disable-vsync') <
      gameCodePagefile.actions.findIndex(a => a.action === 'disable-ray-reconstruction'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'disable-ray-reconstruction') <
      gameCodePagefile.actions.findIndex(a => a.action === 'disable-async-compute'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'disable-async-compute') <
      gameCodePagefile.actions.findIndex(a => a.action === 'setup-pagefile'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'setup-pagefile') <
      gameCodePagefile.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics') <
      gameCodePagefile.actions.findIndex(a => a.action === 'setup-nvprofile'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'setup-pagefile') <
      gameCodePagefile.actions.findIndex(a => a.action === 'notice-open-game'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'notice-open-game') <
      gameCodePagefile.actions.findIndex(a => a.action === 'notice-open-mods'),
  )
  assert.ok(gameCodePagefile.actions.some(a => a.action === 'play-anyway'))
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'notice-open-mods') <
      gameCodePagefile.actions.findIndex(a => a.action === 'play-anyway'),
  )
  assert.ok(
    gameCodePagefile.actions.findIndex(a => a.action === 'play-anyway') <
      gameCodePagefile.actions.findIndex(a => a.action === 'open-logs'),
  )
  const gameCodeOverlays = state.refineFailureNotice({
    message: 'Crash (0xC0000005 inside game code): restore unmodified .rpf files.',
    startupError: null,
  })
  assert.ok(gameCodeOverlays.actions.some(a => a.action === 'setup-hags'))
  assert.ok(gameCodeOverlays.actions.some(a => a.action === 'setup-driver'))
  assert.ok(gameCodeOverlays.actions.some(a => a.action === 'notice-open-mods'))
  assert.ok(gameCodeOverlays.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(gameCodeOverlays.actions.some(a => a.action === 'play-anyway'))
  assert.ok(
    gameCodeOverlays.actions.findIndex(a => a.action === 'notice-open-setup') <
      gameCodeOverlays.actions.findIndex(a => a.action === 'play-anyway'),
  )
  assert.ok(
    gameCodeOverlays.actions.findIndex(a => a.action === 'play-anyway') <
      gameCodeOverlays.actions.findIndex(a => a.action === 'open-logs'),
  )
  assert.ok(
    gameCodeOverlays.actions.findIndex(a => a.action === 'setup-pagefile') <
      gameCodeOverlays.actions.findIndex(a => a.action === 'setup-hags'),
  )
  assert.ok(
    gameCodeOverlays.actions.findIndex(a => a.action === 'setup-nvprofile') <
      gameCodeOverlays.actions.findIndex(a => a.action === 'setup-hags'),
  )
  assert.ok(
    gameCodeOverlays.actions.findIndex(a => a.action === 'setup-hags') <
      gameCodeOverlays.actions.findIndex(a => a.action === 'setup-driver'),
  )
  assert.ok(
    gameCodeOverlays.actions.findIndex(a => a.action === 'setup-driver') <
      gameCodeOverlays.actions.findIndex(a => a.action === 'notice-open-game'),
  )
  assert.ok(
    gameCodeOverlays.actions.findIndex(a => a.action === 'notice-open-mods') <
      gameCodeOverlays.actions.findIndex(a => a.action === 'notice-open-setup'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.seriesXNativeIsRisky = () => true
  const gameCodeNative = state.refineFailureNotice({
    message: 'Crash (0xC0000005 inside game code): restore unmodified .rpf files.',
    startupError: null,
  })
  assert.equal(gameCodeNative.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to DLSS Quality')
  state.seriesXNativeIsRisky = () => false
  state.familyDriftIsActive = () => true
  const gameCodeFamily = state.refineFailureNotice({
    message: 'Crash (0xC0000005 inside game code): restore unmodified .rpf files.',
    startupError: null,
  })
  assert.equal(gameCodeFamily.actions.find(a => a.action === 'apply-best-preset')?.label, 'Apply RTX preset')
  state.familyDriftIsActive = () => false
  state.midVramSeriesX4kIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  state.fgWithVsyncIsRisky = () => false
  state.config.launch.asyncCompute = false
  state.config.launch.console = 'series-s'
  state.config.launch.useMfgUnlocker = true
  state.config.launch.disableNativeMods = false
  state.settingValue = () => 'off'
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const gameCodeFgOff = state.refineFailureNotice({
    message: 'Crash (0xC0000005 inside game code): restore unmodified .rpf files.',
    startupError: null,
  })
  assert.ok(!gameCodeFgOff.actions.some(a => a.action === 'disable-frame-generation'))
  assert.equal(gameCodeFgOff.actions.filter(a => a.primary).length, 1)
  assert.equal(gameCodeFgOff.actions[0].action, 'disable-mfg-unlocker')
  assert.equal(gameCodeFgOff.actions[0].primary, true)
  assert.ok(gameCodeFgOff.actions.some(a => a.action === 'disable-native-mods'))
  assert.ok(!gameCodeFgOff.actions.find(a => a.action === 'disable-native-mods')?.primary)
  assert.ok(gameCodeFgOff.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(!gameCodeFgOff.actions.find(a => a.action === 'setup-pagefile')?.primary)
  state.config.launch.useMfgUnlocker = false
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  state.config.paths.gameDir = ''
  const gameCodePick = state.refineFailureNotice({
    message: 'Crash (0xC0000005 inside game code): restore unmodified .rpf files.',
    startupError: null,
  })
  assert.ok(gameCodePick.actions.some(a => a.action === 'notice-pick-game'))
  assert.ok(!gameCodePick.actions.some(a => a.action === 'notice-open-game'))
  assert.ok(
    gameCodePick.actions.findIndex(a => a.action === 'notice-pick-game') <
      gameCodePick.actions.findIndex(a => a.action === 'notice-open-mods'),
  )
  state.config.paths.gameDir = 'F:/Game'
  state.config.launch.disableNativeMods = true
  const rpfRestore = state.refineFailureNotice({
    message: 'Check that your Windows pagefile is System Managed and restore unmodified .rpf files.',
    startupError: null,
  })
  assert.ok(rpfRestore.actions.some(a => a.action === 'notice-open-mods'))
  assert.ok(rpfRestore.actions.some(a => a.action === 'notice-open-game'))
  assert.ok(rpfRestore.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(!rpfRestore.actions.some(a => a.action === 'disable-native-mods'))
  state.config.launch.disableNativeMods = false
  state.setupChecks = []
  state.setupChecks = [{ id: 'mmcss', fix: true, detail: 'Stopped. Start it so the mixer can use Pro Audio priority.' }]
  const mmcss = state.refineFailureNotice({
    message: 'Play: audio crackle on the mixer.',
    startupError: null,
  })
  assert.equal(mmcss.actions[0].action, 'setup-mmcss')
  assert.equal(mmcss.actions[0].primary, true)
  state.setupChecks = []
  const mmcssUnchecked = state.refineFailureNotice({
    message: 'audio crackle after 10 minutes',
    startupError: null,
  })
  assert.equal(mmcssUnchecked.actions[0].action, 'notice-open-setup')
  assert.equal(mmcssUnchecked.actions[0].primary, true)
  state.setupChecks = []
  state.config.launch.console = 'series-x'
  state.config.launch.gpuCrashDiagnostics = false
  state.settingValue = () => 'off'
  state.gpuKind = () => 'nvidia'
  const vramOom = state.refineFailureNotice({ message: 'Out of VRAM (0xC0000409)', startupError: null })
  assert.equal(vramOom.actions[0].action, 'switch-series-s')
  assert.equal(vramOom.actions[0].primary, true)
  assert.equal(vramOom.actions[1].action, 'notice-open-graphics')
  assert.equal(vramOom.actions[2].action, 'enable-gpu-crash-diagnostics')
  state.config.launch.resolution = '3840x2160'
  state.isMidVramDesktop = () => true
  state.midVramSeriesX4kIsRisky = () => true
  const vramOom1440 = state.refineFailureNotice({ message: 'Out of VRAM (0xC0000409)', startupError: null })
  assert.equal(vramOom1440.actions[0].action, 'switch-series-s')
  assert.ok(vramOom1440.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(
    vramOom1440.actions.findIndex(a => a.action === 'switch-series-s') <
      vramOom1440.actions.findIndex(a => a.action === 'set-resolution-1440'),
  )
  state.midVramSeriesX4kIsRisky = () => false
  const vramNo1440 = state.refineFailureNotice({ message: 'Out of VRAM (0xC0000409)', startupError: null })
  assert.ok(!vramNo1440.actions.some(a => a.action === 'set-resolution-1440'))
  state.isMidVramDesktop = () => false
  state.config.launch.resolution = undefined
  state.config.launch.asyncCompute = true
  state.seriesXHighFgIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  const gpuHang = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(gpuHang.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(gpuHang.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(!gpuHang.actions.some(a => a.action === 'apply-best-preset'))
  assert.ok(!gpuHang.actions.some(a => a.action === 'disable-dlss-int8'))
  state.config.launch.gpuCrashDiagnostics = true
  const gpuHangLogged = state.refineFailureNotice({ message: 'GPU failure (0x887A0006)', startupError: null })
  assert.ok(!gpuHangLogged.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(gpuHangLogged.actions.some(a => a.action === 'disable-async-compute'))
  state.config.launch.gpuCrashDiagnostics = false
  state.config.launch.asyncCompute = false
  const gpuHangNoAsync = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(!gpuHangNoAsync.actions.some(a => a.action === 'disable-async-compute'))
  state.config.launch.asyncCompute = true
  state.config.launch.useMfgUnlocker = true
  state.settingValue = key => {
    if (key === 'frame_generation') return '2x'
    if (key === 'ray_reconstruction') return 'on'
    if (key === 'upscaler_mode') return 'quality'
    if (key === 'texture_detail') return 'default'
    return 'off'
  }
  const gpuHangMitigations = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(gpuHangMitigations.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(gpuHangMitigations.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(gpuHangMitigations.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(gpuHangMitigations.actions.some(a => a.action === 'set-upscaler-balanced'))
  assert.ok(gpuHangMitigations.actions.some(a => a.action === 'set-texture-2-levels-down'))
  assert.ok(!gpuHangMitigations.actions.some(a => a.action === 'apply-best-preset'))
  assert.ok(!gpuHangMitigations.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(
    gpuHangMitigations.actions.findIndex(a => a.action === 'disable-frame-generation') <
      gpuHangMitigations.actions.findIndex(a => a.action === 'disable-mfg-unlocker'),
  )
  assert.ok(
    gpuHangMitigations.actions.findIndex(a => a.action === 'disable-mfg-unlocker') <
      gpuHangMitigations.actions.findIndex(a => a.action === 'disable-ray-reconstruction'),
  )
  state.config.launch.useMfgUnlocker = false
  state.settingValue = key => {
    if (key === 'frame_generation') return '4x'
    return 'off'
  }
  state.seriesXHighFgIsRisky = () => true
  const gpuHangFg34 = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(gpuHangFg34.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(gpuHangFg34.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(gpuHangFg34.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(
    gpuHangFg34.actions.findIndex(a => a.action === 'apply-best-preset') <
      gpuHangFg34.actions.findIndex(a => a.action === 'disable-frame-generation'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.midVramInt8FgIsRisky = () => true
  const gpuHangInt8 = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(gpuHangInt8.actions.some(a => a.action === 'disable-dlss-int8'))
  state.midVramInt8FgIsRisky = () => false
  state.seriesXNativeIsRisky = () => true
  const gpuHangNative = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(gpuHangNative.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(gpuHangNative.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to DLSS Quality')
  state.seriesXNativeIsRisky = () => false
  state.familyDriftIsActive = () => true
  const gpuHangFamily = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(gpuHangFamily.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(gpuHangFamily.actions.find(a => a.action === 'apply-best-preset')?.label, 'Apply RTX preset')
  state.familyDriftIsActive = () => false
  state.fgWithVsyncIsRisky = () => true
  state.settingValue = key => {
    if (key === 'frame_generation') return '2x'
    return 'off'
  }
  const gpuHangVsync = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(gpuHangVsync.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(
    gpuHangVsync.actions.findIndex(a => a.action === 'disable-frame-generation') <
      gpuHangVsync.actions.findIndex(a => a.action === 'disable-vsync'),
  )
  state.fgWithVsyncIsRisky = () => false
  state.settingValue = key => {
    if (key === 'frame_generation') return '2x'
    if (key === 'ray_reconstruction') return 'on'
    if (key === 'upscaler_mode') return 'quality'
    if (key === 'texture_detail') return 'default'
    return 'off'
  }
  state.setupChecks = [
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'hags', fix: true, title: 'HAGS' },
  ]
  const hangNv = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(hangNv.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(hangNv.actions.some(a => a.action === 'setup-driver'))
  assert.ok(hangNv.actions.some(a => a.action === 'setup-hags'))
  assert.equal(hangNv.actions.find(a => a.action === 'setup-hags')?.label, 'Turn on HAGS')
  const hangReported = state.refineFailureNotice({
    message: 'Play stopped after a reported GPU failure (exit 0xC0000409). Check launcher.log for the device error.',
    startupError: null,
  })
  assert.ok(hangReported.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(hangReported.actions.some(a => a.action === 'setup-hags'))
  state.isBulkSetupFix = c => Boolean(c.fix)
  state.setupChecks = [{ id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' }]
  const hangOverlays = state.refineFailureNotice({ message: 'GPU failure (0x887A0005)', startupError: null })
  assert.ok(hangOverlays.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(!hangOverlays.actions.some(a => a.action === 'setup-apply-all'))
  state.isBulkSetupFix = () => true
  state.setupChecks = []
  state.settingValue = () => 'off'
  state.config.launch.console = 'series-s'
  state.config.launch.asyncCompute = false
  state.config.launch.rt = 'hardware'
  state.gpuKind = () => 'amd'
  const amdLarpRt = state.refineFailureNotice({ message: 'GPU failure (0x887A0006)', startupError: null })
  assert.ok(amdLarpRt.actions.some(a => a.action === 'disable-larp-rt'))
  assert.match(amdLarpRt.text, /LARP_RT=off/)
  state.config.launch.rt = 'off'
  const amdLarpRtOff = state.refineFailureNotice({ message: 'GPU failure (0x887A0006)', startupError: null })
  assert.ok(!amdLarpRtOff.actions.some(a => a.action === 'disable-larp-rt'))
  assert.ok(!/For diagnosis.*LARP_RT=off/i.test(amdLarpRtOff.text))
  state.config.launch.rt = 'hardware'
  state.gpuKind = () => 'nvidia'
  const nvidiaNoLarpRt = state.refineFailureNotice({ message: 'GPU failure (0x887A0006)', startupError: null })
  assert.ok(!nvidiaNoLarpRt.actions.some(a => a.action === 'disable-larp-rt'))
  state.config.launch.useMfgUnlocker = true
  state.config.launch.dlssInt8 = 'm-perf'
  state.config.launch.console = 'series-s'
  state.config.launch.asyncCompute = false
  state.fgWithVsyncIsRisky = () => false
  state.settingValue = key => (key === 'frame_generation' ? '2x' : 'off')
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const accessViolation = state.refineFailureNotice({
    message:
      'Crash (0xC0000005 access violation): Try Frame Generation Off or DLSS INT8 Off, ensure Windows pagefile is System Managed, and check crashes.log in Open Logs Folder.',
    startupError: null,
  })
  assert.equal(accessViolation.actions[0].action, 'disable-frame-generation')
  assert.equal(accessViolation.actions[0].primary, true)
  assert.ok(!accessViolation.actions.some(a => a.action === 'switch-series-s'))
  assert.ok(accessViolation.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(accessViolation.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(accessViolation.actions.some(a => a.action === 'disable-native-mods'))
  assert.ok(accessViolation.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(accessViolation.actions.some(a => a.action === 'play-anyway'))
  assert.ok(
    accessViolation.actions.findIndex(a => a.action === 'play-anyway') <
      accessViolation.actions.findIndex(a => a.action === 'open-logs'),
  )
  state.config.launch.disableNativeMods = true
  const accessViolationNoMods = state.refineFailureNotice({
    message:
      'Crash (0xC0000005 access violation): Try Frame Generation Off or DLSS INT8 Off, ensure Windows pagefile is System Managed, and check crashes.log in Open Logs Folder.',
    startupError: null,
  })
  assert.ok(!accessViolationNoMods.actions.some(a => a.action === 'disable-native-mods'))
  state.config.launch.disableNativeMods = false
  state.config.launch.dlssInt8 = 'off'
  const accessViolationInt8Msg = state.refineFailureNotice({
    message: 'Crash (0xC0000005 access violation): dlss int8 provides frame generation',
    startupError: null,
  })
  assert.ok(accessViolationInt8Msg.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(accessViolationInt8Msg.actions.some(a => a.action === 'setup-pagefile'))
  state.config.launch.console = 'series-x'
  state.config.launch.asyncCompute = true
  state.config.launch.gpuCrashDiagnostics = false
  state.config.launch.useMfgUnlocker = true
  state.fgWithVsyncIsRisky = () => true
  state.midVramSeriesX4kIsRisky = () => true
  state.seriesXHighFgIsRisky = () => true
  state.midVramInt8FgIsRisky = () => true
  state.config.launch.dlssInt8 = 'off'
  state.settingValue = key => {
    if (key === 'frame_generation') return '2x'
    if (key === 'ray_reconstruction') return 'on'
    return 'off'
  }
  state.setupChecks = [
    { id: 'pagefile', fix: true, detail: 'Pagefile is custom.' },
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const accessViolationOverlays = state.refineFailureNotice({
    message: 'Crash (0xC0000005 access violation): Try Frame Generation Off.',
    startupError: null,
  })
  assert.equal(accessViolationOverlays.actions[0].action, 'switch-series-s')
  assert.equal(accessViolationOverlays.actions[0].primary, true)
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(accessViolationOverlays.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(!accessViolationOverlays.actions.find(a => a.action === 'disable-frame-generation')?.primary)
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'setup-hags'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'setup-driver'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(accessViolationOverlays.actions.some(a => a.action === 'play-anyway'))
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'notice-open-setup') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'play-anyway'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'play-anyway') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'open-logs'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'switch-series-s') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'set-resolution-1440'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'set-resolution-1440') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'apply-best-preset'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'apply-best-preset') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'disable-frame-generation'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'disable-vsync') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'disable-ray-reconstruction'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'disable-ray-reconstruction') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'disable-async-compute'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'disable-async-compute') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'setup-pagefile'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'setup-pagefile') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'setup-nvprofile'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'setup-nvprofile') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'setup-hags'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'setup-hags') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'setup-driver'),
  )
  assert.ok(
    accessViolationOverlays.actions.findIndex(a => a.action === 'setup-driver') <
      accessViolationOverlays.actions.findIndex(a => a.action === 'notice-open-setup'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.seriesXNativeIsRisky = () => true
  const accessViolationNative = state.refineFailureNotice({
    message: 'Crash (0xC0000005 access violation): Try Frame Generation Off.',
    startupError: null,
  })
  assert.equal(accessViolationNative.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to DLSS Quality')
  state.seriesXNativeIsRisky = () => false
  state.familyDriftIsActive = () => true
  const accessViolationFamily = state.refineFailureNotice({
    message: 'Crash (0xC0000005 access violation): Try Frame Generation Off.',
    startupError: null,
  })
  assert.equal(accessViolationFamily.actions.find(a => a.action === 'apply-best-preset')?.label, 'Apply RTX preset')
  state.familyDriftIsActive = () => false
  state.fgWithVsyncIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  state.midVramSeriesX4kIsRisky = () => false
  state.config.launch.asyncCompute = false
  state.config.launch.console = 'series-s'
  state.config.launch.useMfgUnlocker = true
  state.config.launch.disableNativeMods = false
  state.config.launch.dlssInt8 = 'off'
  state.settingValue = () => 'off'
  state.setupChecks = [{ id: 'pagefile', fix: true, detail: 'Pagefile is custom.' }]
  const accessViolationFgOff = state.refineFailureNotice({
    message:
      'Crash (0xC0000005 access violation): Try Frame Generation Off or DLSS INT8 Off, ensure Windows pagefile is System Managed, and check crashes.log in Open Logs Folder.',
    startupError: null,
  })
  assert.ok(!accessViolationFgOff.actions.some(a => a.action === 'disable-frame-generation'))
  assert.equal(accessViolationFgOff.actions.filter(a => a.primary).length, 1)
  assert.equal(accessViolationFgOff.actions[0].action, 'disable-mfg-unlocker')
  assert.equal(accessViolationFgOff.actions[0].primary, true)
  assert.ok(accessViolationFgOff.actions.some(a => a.action === 'disable-native-mods'))
  assert.ok(!accessViolationFgOff.actions.find(a => a.action === 'disable-native-mods')?.primary)
  assert.ok(accessViolationFgOff.actions.some(a => a.action === 'setup-pagefile'))
  assert.ok(!accessViolationFgOff.actions.find(a => a.action === 'setup-pagefile')?.primary)
  state.config.launch.useMfgUnlocker = false
  state.setupChecks = []
  state.config.launch.gpuCrashDiagnostics = false
  state.config.launch.console = 'series-s'
  state.config.launch.asyncCompute = false
  const hangWatchdog = state.refineFailureNotice({
    message: '30-Second Hang Watchdog (0xC0000005): A game frame stalled. Click Play again.',
    startupError: null,
  })
  assert.equal(hangWatchdog.actions[0].action, 'play-anyway')
  assert.equal(hangWatchdog.actions[0].primary, true)
  assert.ok(hangWatchdog.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  state.settingValue = key => (key === 'frame_generation' ? '3x' : 'off')
  state.setupChecks = [{ id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' }]
  const hangWatchdogFgOverlays = state.refineFailureNotice({
    message: '30-Second Hang Watchdog (0xC0000005): A game frame stalled. Click Play again.',
    startupError: null,
  })
  assert.equal(hangWatchdogFgOverlays.actions[0].action, 'disable-frame-generation')
  assert.equal(hangWatchdogFgOverlays.actions[0].primary, true)
  assert.ok(hangWatchdogFgOverlays.actions.some(a => a.action === 'play-anyway'))
  assert.ok(hangWatchdogFgOverlays.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(hangWatchdogFgOverlays.actions.some(a => a.action === 'notice-open-setup'))
  state.config.launch.gpuCrashDiagnostics = true
  const hangWatchdogDredOn = state.refineFailureNotice({
    message: '30-Second Hang Watchdog (0xC0000005): A game frame stalled. Click Play again.',
    startupError: null,
  })
  assert.ok(!hangWatchdogDredOn.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  state.config.launch.gpuCrashDiagnostics = false
  state.config.launch.console = 'series-x'
  state.config.launch.asyncCompute = true
  state.config.launch.useMfgUnlocker = true
  state.seriesXHighFgIsRisky = () => true
  state.fgWithVsyncIsRisky = () => true
  state.midVramInt8FgIsRisky = () => true
  state.midVramSeriesX4kIsRisky = () => true
  state.settingValue = key => {
    if (key === 'frame_generation') return '4x'
    if (key === 'ray_reconstruction') return 'on'
    if (key === 'upscaler_mode') return 'quality'
    if (key === 'texture_detail') return 'default'
    return 'off'
  }
  state.setupChecks = [
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const hangWatchdogSuite = state.refineFailureNotice({
    message: '30-Second Hang Watchdog (0xC0000005): A game frame stalled. Click Play again.',
    startupError: null,
  })
  assert.equal(hangWatchdogSuite.actions[0].action, 'switch-series-s')
  assert.equal(hangWatchdogSuite.actions[0].primary, true)
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(hangWatchdogSuite.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'set-upscaler-balanced'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'set-texture-2-levels-down'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'play-anyway'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'setup-hags'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'setup-driver'))
  assert.ok(hangWatchdogSuite.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'switch-series-s') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'set-resolution-1440'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'set-resolution-1440') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'apply-best-preset'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'apply-best-preset') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-frame-generation'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-frame-generation') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-mfg-unlocker'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-mfg-unlocker') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-vsync'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-vsync') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-dlss-int8'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-dlss-int8') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-ray-reconstruction'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-ray-reconstruction') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'set-upscaler-balanced'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'set-upscaler-balanced') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'set-texture-2-levels-down'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'set-texture-2-levels-down') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'disable-async-compute'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'play-anyway') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'setup-nvprofile') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'setup-hags'),
  )
  assert.ok(
    hangWatchdogSuite.actions.findIndex(a => a.action === 'setup-hags') <
      hangWatchdogSuite.actions.findIndex(a => a.action === 'setup-driver'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.seriesXNativeIsRisky = () => true
  const hangWatchdogNative = state.refineFailureNotice({
    message: '30-Second Hang Watchdog (0xC0000005): A game frame stalled. Click Play again.',
    startupError: null,
  })
  assert.equal(hangWatchdogNative.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to DLSS Quality')
  state.seriesXNativeIsRisky = () => false
  state.familyDriftIsActive = () => true
  const hangWatchdogFamily = state.refineFailureNotice({
    message: '30-Second Hang Watchdog (0xC0000005): A game frame stalled. Click Play again.',
    startupError: null,
  })
  assert.equal(hangWatchdogFamily.actions.find(a => a.action === 'apply-best-preset')?.label, 'Apply RTX preset')
  state.familyDriftIsActive = () => false
  state.fgWithVsyncIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  state.midVramSeriesX4kIsRisky = () => false
  state.config.launch.asyncCompute = false
  state.config.launch.useMfgUnlocker = false
  state.config.launch.console = 'series-s'
  state.settingValue = key => (key === 'frame_generation' ? '3x' : 'off')
  state.setupChecks = [{ id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' }]
  const titleScreen = state.refineFailureNotice({
    message: 'Known engine fault at the title screen (0xC0000005 at +0x56edab). Click Play again.',
    startupError: null,
  })
  assert.equal(titleScreen.actions[0].action, 'disable-frame-generation')
  assert.equal(titleScreen.actions[0].primary, true)
  assert.ok(titleScreen.actions.some(a => a.action === 'play-anyway'))
  assert.ok(titleScreen.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(titleScreen.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(
    titleScreen.actions.findIndex(a => a.action === 'disable-frame-generation') <
      titleScreen.actions.findIndex(a => a.action === 'play-anyway'),
  )
  assert.ok(
    titleScreen.actions.findIndex(a => a.action === 'play-anyway') <
      titleScreen.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics'),
  )
  assert.ok(
    titleScreen.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics') <
      titleScreen.actions.findIndex(a => a.action === 'notice-open-setup'),
  )
  state.config.launch.console = 'series-x'
  state.config.launch.asyncCompute = true
  state.config.launch.useMfgUnlocker = true
  state.seriesXHighFgIsRisky = () => true
  state.fgWithVsyncIsRisky = () => true
  state.midVramInt8FgIsRisky = () => true
  state.midVramSeriesX4kIsRisky = () => true
  state.settingValue = key => {
    if (key === 'frame_generation') return '4x'
    if (key === 'ray_reconstruction') return 'on'
    return 'off'
  }
  state.setupChecks = [
    { id: 'nvprofile', fix: true, title: 'NVIDIA profile' },
    { id: 'hags', fix: true, title: 'HAGS' },
    { id: 'driver', fix: true, title: 'Driver' },
    { id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' },
  ]
  const titleScreenSuite = state.refineFailureNotice({
    message: 'Known engine fault at the title screen (0xC0000005 at +0x56edab). Click Play again.',
    startupError: null,
  })
  assert.equal(titleScreenSuite.actions[0].action, 'switch-series-s')
  assert.equal(titleScreenSuite.actions[0].primary, true)
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'set-resolution-1440'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(titleScreenSuite.actions.find(a => a.action === 'apply-best-preset')?.label, 'Switch to FG 2×')
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'disable-frame-generation'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'disable-mfg-unlocker'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'disable-dlss-int8'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'disable-ray-reconstruction'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'disable-async-compute'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'play-anyway'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'setup-nvprofile'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'setup-hags'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'setup-driver'))
  assert.ok(titleScreenSuite.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(
    titleScreenSuite.actions.findIndex(a => a.action === 'disable-frame-generation') <
      titleScreenSuite.actions.findIndex(a => a.action === 'disable-mfg-unlocker'),
  )
  assert.ok(
    titleScreenSuite.actions.findIndex(a => a.action === 'play-anyway') <
      titleScreenSuite.actions.findIndex(a => a.action === 'enable-gpu-crash-diagnostics'),
  )
  state.seriesXHighFgIsRisky = () => false
  state.fgWithVsyncIsRisky = () => false
  state.midVramInt8FgIsRisky = () => false
  state.midVramSeriesX4kIsRisky = () => false
  state.config.launch.asyncCompute = false
  state.config.launch.useMfgUnlocker = false
  state.config.launch.console = 'series-s'
  state.settingValue = () => 'off'
  state.setupChecks = [{ id: 'overlays', status: 'warn', detail: 'Discord overlay is running.' }]
  const titleScreenPlayAgain = state.refineFailureNotice({
    message: 'Known engine fault at the title screen (0xC0000005 at +0x56edab). Click Play again.',
    startupError: null,
  })
  assert.equal(titleScreenPlayAgain.actions[0].action, 'play-anyway')
  assert.equal(titleScreenPlayAgain.actions[0].primary, true)
  assert.ok(titleScreenPlayAgain.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(titleScreenPlayAgain.actions.some(a => a.action === 'notice-open-setup'))
  assert.ok(!titleScreenPlayAgain.actions.some(a => a.action === 'disable-frame-generation'))
  state.setupChecks = []
  const titleScreenBare = state.refineFailureNotice({
    message: 'Known engine fault at the title screen (0xC0000005 at +0x56edab). Click Play again.',
    startupError: null,
  })
  assert.equal(titleScreenBare.actions[0].action, 'play-anyway')
  assert.ok(titleScreenBare.actions.some(a => a.action === 'enable-gpu-crash-diagnostics'))
  assert.ok(!titleScreenBare.actions.some(a => a.action === 'notice-open-setup'))
  state.config.paths.gameDir = 'F:/Game'
  const gameAssert = state.refineFailureNotice({
    message: 'Game Assertion (0x80000003): Missing or corrupted appdata0.rpf / ttdb files.',
    startupError: null,
  })
  assert.equal(gameAssert.actions[0].action, 'notice-open-game')
  assert.equal(gameAssert.actions[0].primary, true)
  state.config.paths.gameDir = ''
  const gameAssertPick = state.refineFailureNotice({
    message: 'Game Assertion (0x80000003): Missing packs.rpf.',
    startupError: null,
  })
  assert.equal(gameAssertPick.actions[0].action, 'notice-pick-game')
  state.config.paths.gameDir = 'F:/Game'
  const packsRead = state.refineFailureNotice({
    message: 'The game could not read packs.rpf. Verify your game files and try again.',
    startupError: null,
  })
  assert.equal(packsRead.actions[0].action, 'notice-open-game')
  assert.equal(packsRead.actions[0].primary, true)
  state.config.paths.gameDir = ''
  const packsReadPick = state.refineFailureNotice({
    message: 'The game could not read packs.rpf. Verify your game files and try again.',
    startupError: null,
  })
  assert.equal(packsReadPick.actions[0].action, 'notice-pick-game')
  const seriesSAssert = state.refineFailureNotice({
    message:
      'Game assertion at +0x2219650 (0x80000003). If you use Native/DLAA on Series S, try Quality or Performance. Otherwise check crashes.log for details.',
    startupError: null,
  })
  assert.equal(seriesSAssert.actions[0].action, 'set-upscaler-quality')
  assert.equal(seriesSAssert.actions[0].primary, true)
  const seriesSAssertCodes = state.refineFailureNotice({
    message: 'Unhandled breakpoint 0x80000003 near 0x2219650 in game code.',
    startupError: null,
  })
  assert.equal(seriesSAssertCodes.actions[0].action, 'set-upscaler-quality')
  const displayAssert = state.refineFailureNotice({
    message: 'Game assertion at +0x19f4f58 (0x80000003). Check display / graphics settings.',
    startupError: null,
  })
  assert.equal(displayAssert.actions[0].action, 'notice-open-graphics')
  assert.equal(displayAssert.actions[0].primary, true)
  state.ultrawideResolutionIsRisky = () => true
  const displayUltrawide = state.refineFailureNotice({
    message: 'Game assertion at +0x19f4f58 (0x80000003). Check display / graphics settings.',
    startupError: null,
  })
  assert.equal(displayUltrawide.actions[0].action, 'ultrawide-resolution-default')
  assert.equal(displayUltrawide.actions[0].primary, true)
  assert.equal(displayUltrawide.actions[1].action, 'notice-open-graphics')
  state.ultrawideFgIsRisky = () => true
  const displayUltrawideFg = state.refineFailureNotice({
    message: 'Game assertion at +0x19f4f58 (0x80000003). Check display / graphics settings.',
    startupError: null,
  })
  assert.equal(displayUltrawideFg.actions[0].action, 'ultrawide-resolution-default')
  assert.equal(displayUltrawideFg.actions[0].primary, true)
  assert.equal(displayUltrawideFg.actions[1].action, 'disable-frame-generation')
  assert.equal(displayUltrawideFg.actions[2].action, 'notice-open-graphics')
  state.ultrawideResolutionIsRisky = () => false
  const displayUltrawideFgOnly = state.refineFailureNotice({
    message: 'Game assertion at +0x19f4f58 (0x80000003). Check display / graphics settings.',
    startupError: null,
  })
  assert.equal(displayUltrawideFgOnly.actions[0].action, 'disable-frame-generation')
  assert.equal(displayUltrawideFgOnly.actions[0].primary, true)
  assert.equal(displayUltrawideFgOnly.actions[1].action, 'notice-open-graphics')
  state.ultrawideFgIsRisky = () => false
  state.familyDriftIsActive = () => true
  state.fgWithVsyncIsRisky = () => true
  state.config.launch.useMfgUnlocker = false
  state.config.launch.console = 'series-s'
  state.config.launch.gpuCrashDiagnostics = true
  state.setupChecks = []
  const nvidiaFgDriftVsync = state.refineFailureNotice({
    message: 'Crash (0xC0000005 in NVIDIA / Frame Gen driver)',
    startupError: null,
  })
  assert.ok(nvidiaFgDriftVsync.actions.some(a => a.action === 'apply-best-preset'))
  assert.equal(nvidiaFgDriftVsync.actions.find(a => a.action === 'apply-best-preset')?.label, 'Apply RTX preset')
  assert.ok(nvidiaFgDriftVsync.actions.some(a => a.action === 'disable-vsync'))
  assert.ok(
    nvidiaFgDriftVsync.actions.findIndex(a => a.action === 'apply-best-preset') <
      nvidiaFgDriftVsync.actions.findIndex(a => a.action === 'disable-vsync'),
  )
  state.familyDriftIsActive = () => false
  state.fgWithVsyncIsRisky = () => false
  state.config.launch.gpuCrashDiagnostics = false
  state.config.paths.gameDir = 'F:/Game'
  const genericAssert = state.refineFailureNotice({
    message:
      'Game Assertion / Breakpoint (0x80000003): Check data\\7952987A\\crashes.log for the +0x offset, or verify your game files.',
    startupError: null,
  })
  assert.equal(genericAssert.actions[0].action, 'notice-open-game')
  assert.equal(genericAssert.actions[0].primary, true)
  state.config.paths.gameDir = ''
  const genericAssertPick = state.refineFailureNotice({
    message: 'Game Assertion / Breakpoint (0x80000003): unknown offset.',
    startupError: null,
  })
  assert.equal(genericAssertPick.actions[0].action, 'notice-pick-game')
  state.config.paths.gameDir = 'F:/Game'
  state.setupChecks = [{ id: 'gpupref', fix: true, detail: 'This PC has more than one GPU.' }]
  const bare409 = state.refineFailureNotice({ message: 'internal VODKA error: 0xc0000409', startupError: null })
  assert.equal(bare409.actions[0].action, 'setup-gpupref')
  assert.equal(bare409.actions[0].primary, true)
})

test('save import results and option changes render localized, escaped labels', async () => {
  const main = ts.createSourceFile('main.ts', read('../src/main.ts'), ts.ScriptTarget.Latest, true)
  const functions = main.statements.filter(node => ts.isFunctionDeclaration(node) &&
    ['renderSaves', 'setLaunchOptionValue', 'launchChoiceLabel'].includes(node.name?.text))
  const source = functions.map(node => node.getText()).join('\n') + '\n;({ renderSaves, setLaunchOptionValue })'
  const path = 'F:/Old & new'
  const setupResults = {}
  const config = { paths: { dataDir: 'F:/Current' }, launch: {} }
  let notice
  const { renderSaves, setLaunchOptionValue } = runInNewContext(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText, {
    config, launchFields, getLanguage, t, esc, backendText, tx: (...args) => esc(t(...args)),
    icons: {}, saveSources: [{ label: 'Backup', dataDir: path, slots: 1 }], setupResults, setupBusy: false,
    saveConfig: async text => { notice = text }, refreshSettingsViewPreservingFocus() {},
  })
  const field = launchFields.find(f => f.key === 'dlssInt8')
  const preset = field.choices.find(([id]) => id === 'm-perf')[1]
  for (const code of languages) {
    await setLanguage(code, null)
    setLaunchOptionValue('dlssInt8', 'm-perf')
    assert.equal(config.launch.dlssInt8, 'm-perf')
    assert.equal(notice, t(field.label) + ': ' + t(preset), code)
    const imported = t('Imported {0} save files.', '3')
    for (const [raw, expected] of [
      ['Imported 3 save files.', imported],
      ['Imported 3 save files. Your previous VODKA saves were kept in ' + path + '.',
        imported + t(' Your previous VODKA saves were kept in {0}.', path)],
      ['No story saves in ' + path, t('No story saves in {0}', path)],
      ['Unusable save containers: Player, SARC0000. Choose another backup.',
        t('Unusable save containers: {0}. Choose another backup.', 'Player, SARC0000')],
    ]) {
      setupResults['saves:' + JSON.stringify([config.paths.dataDir, path])] = raw
      assert.ok(renderSaves().includes('<p class="runtime-files-note">' + esc(expected) + '</p>'), code + ' ' + raw)
    }
  }
})

test('trigger hints keep the correct pressure shortcuts in every language', async () => {
  const actions = keybindGroups.flatMap(group => group.actions)
  for (const code of ['en', ...languages]) {
    await setLanguage(code, null)
    for (const [key, hold, digits] of [['LT', 'U', '7/8'], ['RT', 'O', '9/0']]) {
      const { description } = actions.find(action => action.key === key)
      const hint = t(description)
      if (code !== 'en') assert.notEqual(hint, description, code + ' ' + key)
      assert.match(hint, /50\s*%|%50/, code + ' ' + key)
      const shortcuts = hint.match(/\b[UO]\b|\d\/\d|RightStickMouse|Alt/g)
      assert.deepEqual(new Set(shortcuts), new Set([hold, digits, 'RightStickMouse', 'Alt']), code + ' ' + key)
    }
  }
})

test('aircraft bindings match F10 defaults and have translated controls', async () => {
  const runtime = read('../../crates/larp-hle/src/modules/gameinput/mnk.rs').replaceAll('\r\n', '\n')
  const aircraft = keybindGroups.find(group => group.title === 'Vehicles & Aircraft').actions
  for (const [key, pad, binding] of [
    ['AircraftPitchForward', 'LS Up', 'Shift'],
    ['AircraftPitchBack', 'LS Down', 'Ctrl'],
    ['AircraftGear', 'LS', 'G'],
  ]) {
    const rows = aircraft.filter(action => action.key === key)
    assert.equal(rows.length, 1, key)
    const [row] = rows
    assert.equal(row.pad, pad)
    const control = runtime.split('\n').find(line => line.includes('ControlMeta { key: "' + key + '"'))
    assert.ok(control?.includes('default_text: "' + binding + '"'), key)
    assert.ok(control.includes(row.description), key)
    assert.ok(runtime.includes('\n' + key + ' = ' + binding + '\n'), key)
    for (const code of languages) {
      const catalog = (await import('../src/locales/' + code + '.ts')).default
      for (const text of [row.label, row.description]) {
        assert.ok(catalog[text]?.trim() && catalog[text] !== text, code + ' ' + key)
      }
    }
  }
})

test('catalogs cover launcher controls, messages and runtime descriptions', async () => {
  const required = requiredMessages()
  const tokens = text => (text.match(/\{\d+\}|<\/?[a-z]+>/gi) ?? []).sort()
  for (const code of languages) {
    const catalog = (await import('../src/locales/' + code + '.ts')).default
    assert.deepEqual(required.filter(key => !Object.hasOwn(catalog, key) || !catalog[key].trim()), [], code)
    for (const [source, text] of Object.entries(catalog)) {
      assert.deepEqual(tokens(text), tokens(source), code + ' ' + source)
    }
    await setLanguage(code, null)
    assert.equal(t('Play'), catalog.Play)
    assert.equal(backendText('containers   scanning for shaders (files scanned: 9, unique shaders: 7, processed: 4)'),
      t('{0} files scanned · {1} shaders found · {2} processed', '9', '7', '4'))
    assert.equal(backendText('Headlights accepts only one key. Remove extra bindings before saving.'),
      t('{0}: {1}', 'Headlights', t('Keep only one key for this action.')), code)
    assert.ok(backendText('Custom, up to 42 GB.').includes('42'))
    assert.notEqual(backendText('Custom, up to 42 GB.'), 'Custom, up to 42 GB.')
    assert.notEqual(backendText('The cache folder does not exist yet. Prepare shaders first.'), 'The cache folder does not exist yet. Prepare shaders first.')
    assert.notEqual(backendText('The game could not read packs.rpf. Verify your game files and try again.'), 'The game could not read packs.rpf. Verify your game files and try again.')
    assert.equal(backendText('untouched diagnostic 0x1234'), 'untouched diagnostic 0x1234')
    for (const reason of ['Certificate verification failed.', 'DNS lookup failed.', 'Connection timed out.',
      'Network request failed.', 'Connection failed.', 'HTTP error 503.']) {
      const message = backendText('Could not download SDL3 3.4.20. ' + reason)
      assert.ok(message.includes('SDL3 3.4.20') && !message.includes(reason), code + ' ' + message)
      if (reason.startsWith('HTTP')) assert.ok(message.includes('503'))
    }
  }
})

test('key capture distinguishes numpad digits and respects layout letters', () => {
  const file = ts.createSourceFile('main.ts', read('../src/main.ts'), ts.ScriptTarget.Latest, true)
  const capture = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'domKeyToToken')
  const token = runInNewContext(ts.transpileModule(capture.getText(file) + '\ndomKeyToToken', {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText)
  for (const [code, key, expected] of [
    ['Numpad8', '8', 'Num8'], ['Numpad2', '2', 'Num2'], ['Numpad8', 'ArrowUp', 'Num8'],
    ['Digit8', '8', '8'], ['Digit2', 'é', '2'], ['KeyQ', 'a', 'A'], ['KeyA', 'Q', 'Q'],
    ['KeyW', 'ц', 'W'], ['NumpadEnter', 'Enter', 'Enter'],
  ]) assert.equal(token({ code, key }), expected, code)
})
