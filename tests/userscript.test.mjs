import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Script, runInNewContext } from 'node:vm';
import { build } from 'esbuild';

const script = readFileSync(new URL('../polytone.user.js', import.meta.url), 'utf8');

test('the installable script starts with the complete source metadata', () => {
  const source = readFileSync(new URL('../src/polytone.user.ts', import.meta.url), 'utf8');
  const header = source.match(/^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==/)[0];
  assert.ok(script.startsWith(header));
  assert.match(header, /@updateURL\s+https:\/\/raw.githubuserContent.com\/Shawshank01\/polytone\/main\/polytone\.user\.js/i);
});

test('the distribution is a classic script with no external module loader', () => {
  new Script(script);
  assert.doesNotMatch(script, /\b(?:require|import)\s*\(/);
  assert.equal(script.match(/==UserScript==/g)?.length, 1);
});

test('Safari Userscripts can compile the bundle with destructured API grants', () => {
  const inject = new Function('{GM,GM_info}', script);
  assert.equal(typeof inject, 'function');
});

// Each test gets isolated userscript storage and network mocks.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export { bindRewrite } from './src/rewrite';
      export { createStorage } from './src/storage';
      export { callProviderAPI, testProviderConnection } from './src/providers';
      export { buildSystemPrompt } from './src/prompt';
    `,
    resolveDir: process.cwd()
  },
  bundle: true,
  format: 'iife',
  globalName: 'modules',
  write: false
});

async function harness(settings, response) {
  const requests = [];
  let saved = JSON.stringify(settings);
  const GM = {
    async getValue(key) {
      assert.equal(key, 'ai_rewriter_cfg');
      return saved;
    },
    async setValue(key, value) {
      assert.equal(key, 'ai_rewriter_cfg');
      saved = value;
    },
    async xmlHttpRequest(request) {
      requests.push(request);
      return { status: 200, responseText: JSON.stringify(response) };
    }
  };
  const context = { GM, URL };
  runInNewContext(outputFiles[0].text, context);
  const storage = context.modules.createStorage();
  return { ...context.modules, storage, requests, config: await storage.loadConfig() };
}

test('existing settings survive migration and invalid fields fall back individually', async () => {
  const { config } = await harness({
    provider: 'vertex', vertexApiKey: 'saved', interceptEnter: true,
    activeTone: 'unknown', targetLang: 42
  });
  assert.equal(config.provider, 'vertex');
  assert.equal(config.vertexApiKey, 'saved');
  assert.equal(config.interceptEnter, true);
  assert.equal(config.activeTone, 'natural');
  assert.equal(config.targetLang, 'English');
});

const google = { candidates: [{ content: { parts: [
  { thought: true, text: 'hidden' }, { text: 'Edited' }
] } }] };
for (const [provider, response] of Object.entries({
  cohere: { message: { content: [{ type: 'text', text: 'Edited' }] } },
  gemini: google,
  vertex: google,
  openai: { choices: [{ message: { content: 'Edited' } }] }
})) {
  test(provider + ' extracts the rewritten draft', async () => {
    const { config, callProviderAPI } = await harness({ provider, [provider + 'ApiKey']: 'test' }, response);
    assert.equal(await callProviderAPI('Polish', 'Draft', config), 'Edited');
  });
}

test('language and custom tone survive a settings round trip', async () => {
  const { storage, config, buildSystemPrompt } = await harness({});
  await storage.saveConfig({
    ...config, targetLang: 'Français', activeTone: 'custom', customTonePrompt: 'Use short sentences.'
  });
  const prompt = buildSystemPrompt(await storage.loadConfig());
  assert.match(prompt, /Français/);
  assert.match(prompt, /Use short sentences\./);
});

test('each preset applies its own style alongside shared translation and accuracy rules', async () => {
  const { config, buildSystemPrompt } = await harness({ targetLang: '日本語' });
  const promptFor = activeTone => buildSystemPrompt({ ...config, activeTone });
  for (const [tone, style] of Object.entries({
    natural: /minimal changes/,
    pedantic: /academic style/,
    aloof: /cool detachment/,
    slang: /informal slang/,
    sarcastic: /deadpan delivery/,
    professional: /courteous directness/
  })) {
    const prompt = promptFor(tone);
    assert.match(prompt, style);
    assert.match(prompt, /日本語/);
    assert.match(prompt, /degrees of certainty/);
    assert.match(prompt, /cultural conventions/);
    assert.doesNotMatch(prompt, /Example in English/);
  }
  assert.equal(promptFor('custom'), promptFor('natural'));
});

test('Gemini and Vertex share response handling but use separate endpoints', async () => {
  for (const [provider, hostname] of [
    ['gemini', 'generativelanguage.googleapis.com'],
    ['vertex', 'aiplatform.googleapis.com']
  ]) {
    const { config, callProviderAPI, requests } = await harness({
      provider, [provider + 'ApiKey']: 'test'
    }, google);
    await callProviderAPI('Polish', 'Draft', config);
    assert.equal(new URL(requests[0].url).hostname, hostname);
    assert.equal(requests[0].headers['x-goog-api-key'], 'test');
  }
});

test('truncated responses cannot overwrite a draft', async () => {
  const { config, callProviderAPI } = await harness({
    provider: 'openai', openaiApiKey: 'test'
  }, { choices: [{ message: { content: 'partial' }, finish_reason: 'length' }] });
  await assert.rejects(callProviderAPI('Polish', 'Draft', config), /cut off/);
});

test('completion feedback follows the latest rewrite and respects reduced motion', async () => {
  const { config, bindRewrite } = await harness({ provider: 'gemini', geminiApiKey: 'test' }, google);
  let draft = 'Draft';
  let reduced = false;
  let animations = 0;
  let cancelled = false;
  const input = {
    animate(_, options) {
      animations++;
      assert.equal(options.duration, 1200);
      return { cancel() { cancelled = true; } };
    }
  };
  const timers = new Map();
  const btnRun = {
    textContent: '✨ Polish', addEventListener() {},
    classList: { add() {}, remove() {} }
  };
  const btnUndo = { style: {}, addEventListener() {} };
  const { executeRewrite, clearCompletion } = bindRewrite({
    state: { activeInput: input, config },
    window: {
      matchMedia: () => ({ matches: reduced }),
      setTimeout(fn, delay) { timers.set(fn, delay); return fn; },
      clearTimeout(fn) { timers.delete(fn); }
    },
    view: { shadow: {}, btnRun, btnUndo, showToast: assert.fail },
    editors: {
      getElementText: () => draft,
      async setElementText(_, value) { draft = value; return true; }
    }
  }, { isCurrentEditor: () => true, updatePillPosition() {}, schedulePositionUpdate() {} });

  await executeRewrite();
  assert.equal(btnRun.textContent, '✓ Polished');
  assert.equal(btnRun.disabled, false);
  assert.equal(btnUndo.style.display, '');
  assert.equal(animations, 1);
  reduced = true;
  const repeat = executeRewrite();
  assert.equal(cancelled, true);
  assert.equal(timers.size, 0);
  assert.equal(btnRun.textContent, '⏳ Polishing…');
  await repeat;
  assert.equal(btnRun.textContent, '✓ No changes needed');
  assert.equal(animations, 1);
  assert.equal(timers.get(clearCompletion), 2000);
  clearCompletion();
  assert.equal(btnRun.textContent, '✨ Polish');
});
