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
      export { createEditors, isSensitiveField } from './src/editors';
      export { requestErrorMessage } from './src/ui/request-error';
      export { bindRewrite } from './src/rewrite';
      export { controlsPosition } from './src/ui/viewport';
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

async function harness(settings, response, status = 200, overrides = {}) {
  const requests = [];
  const saved = new Map([['ai_rewriter_cfg', JSON.stringify(settings)]]);
  const GM = {
    async getValue(key) {
      return saved.get(key) ?? null;
    },
    async setValue(key, value) {
      saved.set(key, value);
    },
    async xmlHttpRequest(request) {
      requests.push(request);
      return { status: Array.isArray(status) ? status.shift() : status, responseText: JSON.stringify(response) };
    }
  };
  const delays = [];
  const context = {
    URL,
    setTimeout(fn, delay) { delays.push(delay); fn(); },
    ...overrides, GM: { ...GM, ...overrides.GM }
  };
  runInNewContext(outputFiles[0].text, context);
  const storage = context.modules.createStorage();
  return { ...context.modules, storage, requests, delays, config: await storage.loadConfig() };
}

test('the circle starts collapsed and saves its position independently of settings', async () => {
  const { config, storage } = await harness({});
  assert.equal(config.alwaysExpanded, false);
  assert.equal(await storage.loadPosition(), null);
  const position = { left: 22, top: 105 };
  await storage.savePosition(position);
  await storage.saveConfig({ ...config, alwaysExpanded: true });
  assert.equal((await storage.loadConfig()).alwaysExpanded, true);
  assert.deepEqual({ ...await storage.loadPosition() }, position);
  await storage.savePosition(null);
  assert.equal(await storage.loadPosition(), null);
});

test('toolbar opens into available space without covering the circle', async () => {
  const { controlsPosition } = await harness({});
  for (const [width, height, x, y, direction] of [
    [360, 36, 8, 8, 'right'], [360, 36, 760, 560, 'left'],
    [784, 64, 380, 8, 'below'], [784, 64, 760, 560, 'above']
  ]) {
    const anchor = { left: x, top: y, right: x + 32, bottom: y + 32, width: 32, height: 32 };
    const { left, top } = controlsPosition(anchor, width, height, { left: 8, right: 792, top: 8, bottom: 592 });
    assert.ok(x + left >= 8 && x + left + width <= 792);
    assert.ok(y + top >= 8 && y + top + height <= 592);
    assert.equal(left >= 32 ? 'right' : left + width <= 0 ? 'left' :
      top >= 32 ? 'below' : top + height <= 0 ? 'above' : 'overlap', direction);
  }
});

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

const googleReply = text => ({ candidates: [{ content: { parts: [
  { thought: true, text: 'hidden' }, { text }
] } }] });
const google = googleReply('Edited');
for (const [provider, reply] of Object.entries({
  cohere: text => ({ message: { content: [{ type: 'text', text }] } }),
  gemini: googleReply,
  vertex: googleReply,
  openai: text => ({ choices: [{ message: { content: text } }] })
})) {
  test(provider + ' extracts plain and JSON-wrapped rewrites', async () => {
    const edited = '新年明けましておめでとうございます';
    for (const text of [edited, JSON.stringify({ draft: edited, targetLanguage: '日本語' })]) {
      const { config, callProviderAPI, requests } = await harness({
        provider, [provider + 'ApiKey']: 'test', targetLang: '日本語'
      }, reply(text));
      assert.equal(await callProviderAPI('Polish', 'Draft', config), edited);
      assert.equal(requests[0].timeout, 90_000);
    }
  });
}

test('Cohere fenced JSON preserves escaped characters and rejects blank drafts', async () => {
  const settings = { provider: 'cohere', cohereApiKey: 'test' };
  const draft = 'Line one\n"Line two"';
  const content = '```json\n' + JSON.stringify({ draft }) + '\n```';
  const first = await harness(settings, { message: { content } });
  assert.equal(await first.callProviderAPI('Polish', 'Draft', first.config), draft);
  const blank = await harness(settings, { message: { content: '{"draft":" "}' } });
  await assert.rejects(blank.callProviderAPI('Polish', 'Draft', blank.config), /usable text/);
});

test('unrelated JSON, malformed JSON and inline examples stay intact', async () => {
  for (const content of ['{"draft":"example","id":1}', '{"draft":', 'Example {"draft":"text"}']) {
    const { config, callProviderAPI } = await harness(
      { provider: 'cohere', cohereApiKey: 'test' }, { message: { content } }
    );
    assert.equal(await callProviderAPI('Polish', 'Draft', config), content);
  }
});

test('language and custom tone survive a settings round trip', async () => {
  const { storage, config, buildSystemPrompt } = await harness({});
  await storage.saveConfig({
    ...config, targetLang: 'Français', activeTone: 'custom', customTonePrompt: 'Use short sentences.'
  });
  const prompt = buildSystemPrompt(await storage.loadConfig());
  assert.match(prompt, /Français/);
  assert.match(prompt, /Use short sentences\./);
  assert.match(prompt, /Rephrase and reorganise/);
  assert.doesNotMatch(prompt, /minimal changes|copyeditor|only to the wording/);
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
  assert.match(promptFor('slang'), /Restructure sentences/);
  assert.equal(buildSystemPrompt({ ...config, activeTone: 'custom', customTonePrompt: '  ' }), promptFor('natural'));
});

test('English presets select their own role and only their own style example', async () => {
  const { config, buildSystemPrompt } = await harness({ targetLang: 'English', customTonePrompt: 'Use rhyme.' });
  for (const [activeTone, [role, example]] of Object.entries({
    natural: [/copyeditor/],
    professional: [/business editor/],
    pedantic: [/academic writer/, /universal applicability/],
    aloof: [/minimalist writer/, /Either works/],
    sarcastic: [/satirist/, /Quite the memory/],
    slang: [/creative rewriter/, /blowing up my inbox/],
    custom: [/versatile writer/]
  })) {
    const prompt = buildSystemPrompt({ ...config, activeTone });
    assert.match(prompt.split('\n')[0], role);
    assert.match(prompt, /Translate every passage in another language into English/);
    assert.match(prompt, /entire rewrite is in English/);
    assert.doesNotMatch(prompt, /if needed/);
    assert.doesNotMatch(prompt, /only to the wording/);
    assert.equal(prompt.includes('Use rhyme.'), activeTone === 'custom');
    const examples = prompt.match(/^Before: .+\nAfter: .+$/gm) ?? [];
    assert.equal(examples.length, example ? 1 : 0);
    if (example) assert.match(examples[0], example);
  }
});

test('Street Slang sends the raw draft with instructions to preserve profanity and intensity', async () => {
  const { config, buildSystemPrompt, callProviderAPI, requests } = await harness({
    provider: 'gemini', geminiApiKey: 'test', activeTone: 'slang', targetLang: 'English'
  }, google);
  const draft = 'why the fuck X keep pushing me this kind of bullshit even after I clicked so much time on "Not interested in this post"?';
  await callProviderAPI(buildSystemPrompt(config), JSON.stringify({ draft }), config);

  const body = JSON.parse(requests[0].data);
  assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), { draft });
  const prompt = body.systemInstruction.parts[0].text;
  assert.match(prompt, /creative rewriter/);
  assert.match(prompt, /Restructure sentences/);
  assert.match(prompt, /Before: Why the fuck.*\nAfter: How many fucking times do I gotta/);
  assert.match(prompt, /Keep clean drafts clean/);
  assert.match(prompt, /emotional intensity/);
  assert.match(prompt, /Preserve existing profanity and insults at full strength/);
  assert.doesNotMatch(prompt, /unnecessary profanity/);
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

test('missing API keys direct connection tests to the Settings key button', async () => {
  for (const provider of ['cohere', 'gemini', 'vertex', 'openai']) {
    const { config, testProviderConnection } = await harness({ provider });
    await assert.rejects(testProviderConnection(config), /'Enter API key' button in Settings/);
  }
});

test('truncated responses cannot overwrite a draft', async () => {
  const { config, callProviderAPI } = await harness({
    provider: 'openai', openaiApiKey: 'test'
  }, { choices: [{ message: { content: 'partial' }, finish_reason: 'length' }] });
  await assert.rejects(callProviderAPI('Polish', 'Draft', config), /cut off/);
});

test('a mixed-language draft requests English and a late reply cannot override a language switch', async () => {
  const draft = '明日会えますか？ See you soon!';
  const state = { activeInput: {} };
  const { config, bindRewrite, requests } = await harness({
    provider: 'gemini', geminiApiKey: 'test', targetLang: '日本語'
  }, {
    toJSON() {
      state.config = { ...state.config, targetLang: 'Deutsch' };
      return google;
    }
  });
  state.config = config;
  const messages = [];
  let edits = 0;
  const { executeRewrite } = bindRewrite({
    state,
    async refreshConfig() { state.config = { ...config, targetLang: 'English' }; },
    view: {
      shadow: {}, btnRun: { addEventListener() {} }, btnUndo: { addEventListener() {} },
      showToast: message => messages.push(message)
    },
    editors: {
      canReplace: () => true, getElementText: () => draft, prepareText: (_, text) => text,
      setElementText() { edits++; }
    }
  }, { menus: { refresh() {} }, isCurrentEditor: () => true, updatePillPosition() {} });

  await executeRewrite();
  const body = JSON.parse(requests[0].data);
  assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), { draft, targetLanguage: 'English' });
  assert.match(body.systemInstruction.parts[0].text, /required output language is English/);
  assert.equal(edits, 0);
  assert.match(messages[0], /Target language changed/);
});

const geminiSettings = { provider: 'gemini', geminiApiKey: 'test' };

test('temporary failures back off and recover without changing the request', async () => {
  for (const status of [500, 502, 503, 504]) {
    const { callProviderAPI, config, requests, delays } = await harness(geminiSettings, google, [status, status, 200]);
    assert.equal(await callProviderAPI('Polish', 'Draft', config), 'Edited');
    assert.deepEqual(delays, [1000, 2000]);
    assert.equal(requests.length, 3);
    assert.ok(requests.every(request => request.data === requests[0].data));
  }
});

test('connection tests stay at 30 seconds and never retry, including Vertex POST', async () => {
  for (const provider of ['cohere', 'gemini', 'vertex', 'openai']) {
    const { testProviderConnection, config, requests } = await harness({ provider, [provider + 'ApiKey']: 'test' }, {}, 503);
    await assert.rejects(testProviderConnection(config), /503/);
    assert.deepEqual(requests.map(request => request.timeout), [30_000]);
  }
});

test('rate limits and client errors do not resend drafts', async () => {
  for (const status of [400, 401, 408, 429]) {
    const { callProviderAPI, config, requests } = await harness(geminiSettings, {}, status);
    await assert.rejects(callProviderAPI('Polish', 'Draft', config), { message: 'HTTP ' + status });
    assert.equal(requests.length, 1);
  }
});

test('userscript manager timeouts report the local deadline without retrying', async () => {
  let calls = 0;
  const { config, callProviderAPI } = await harness(geminiSettings, null, 200, {
    GM: { async xmlHttpRequest(request) { calls++; request.ontimeout(); } }
  });
  await assert.rejects(callProviderAPI('Polish', 'Draft', config), /Polytone stopped waiting after 90 seconds/);
  assert.equal(calls, 1);
});

test('fetch timeouts identify the local deadline and do not retry', async () => {
  const { config, callProviderAPI, testProviderConnection, delays } = await harness(geminiSettings, null, 200, {
    GM: { xmlHttpRequest: undefined }, AbortController, clearTimeout() {},
    async fetch(url, { signal }) { signal.throwIfAborted(); }
  });
  await assert.rejects(callProviderAPI('Polish', 'Draft', config), /Polytone stopped waiting after 90 seconds/);
  await assert.rejects(testProviderConnection(config), /Polytone stopped waiting after 30 seconds/);
  assert.deepEqual(delays, [90_000, 30_000]);
});

test('a changed destination or draft stops retries', async () => {
  for (const change of ['destination', 'draft']) {
    const { config, bindRewrite, requests } = await harness(geminiSettings, {}, 503);
    const state = { activeInput: {}, config };
    let draft = 'Draft';
    const messages = [];
    const { executeRewrite } = bindRewrite({
      state,
      async refreshConfig() {
        if (!requests.length) return;
        if (change === 'destination') state.config = { ...config, provider: 'vertex' };
        else draft = 'New draft';
      },
      view: {
        shadow: {}, btnRun: { addEventListener() {} }, btnUndo: { addEventListener() {} },
        showToast: message => messages.push(message)
      },
      editors: { canReplace: () => true, getElementText: () => draft }
    }, { menus: { refresh() {} }, isCurrentEditor: () => true, updatePillPosition() {} });
    await executeRewrite();
    assert.equal(requests.length, 1);
    assert.match(messages[0], change === 'destination' ? /Settings changed/ : /draft changed/);
  }
});

test('a Gemini outage leaves the draft intact and invites a manual retry', async () => {
  const { config, bindRewrite, requests } = await harness(
    { provider: 'gemini', geminiApiKey: 'test' }, { error: 'private details' }, 503
  );
  const input = {};
  const state = { activeInput: input, config };
  const btnRun = { textContent: '✨ Polish', addEventListener() {} };
  const messages = [];
  let edits = 0;
  const { executeRewrite } = bindRewrite({
    async refreshConfig() {},
    state,
    view: { shadow: {}, btnRun, btnUndo: { addEventListener() {} }, showToast: message => messages.push(message) },
    editors: {
      canReplace: () => true, getElementText: () => 'Draft',
      setElementText() { edits++; }
    }
  }, { menus: { refresh() {} }, isCurrentEditor: () => true, updatePillPosition() {} });

  await executeRewrite();
  assert.deepEqual(messages, ['Gemini is temporarily unavailable (503). Your draft is unchanged. Try Polish again in a minute.']);
  assert.equal(edits, 0);
  assert.equal(requests.length, 3);
  assert.equal(state.processingInput, null);
  assert.equal(btnRun.disabled, false);
  assert.equal(btnRun.textContent, '✨ Polish');
});

test('completion feedback follows the latest rewrite and respects reduced motion', async () => {
  const { config, bindRewrite } = await harness({ provider: 'gemini', geminiApiKey: 'test' }, google);
  let draft = '  Draft\n';
  let undo;
  let rejectEdit = false;
  const messages = [];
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
  const btnUndo = { style: {}, addEventListener(_, handler) { undo = handler; } };
  const { executeRewrite, clearCompletion } = bindRewrite({
    async refreshConfig() {},
    state: { activeInput: input, config },
    window: {
      matchMedia: () => ({ matches: reduced }),
      setTimeout(fn, delay) { timers.set(fn, delay); return fn; },
      clearTimeout(fn) { timers.delete(fn); }
    },
    view: { shadow: {}, btnRun, btnUndo, showToast: message => messages.push(message) },
    editors: {
      canReplace: () => true, prepareText: (_, text) => text,
      getElementText: () => draft,
      async setElementText(_, value) { if (!rejectEdit) draft = value; return true; }
    }
  }, { menus: { refresh() {} }, isCurrentEditor: () => true, updatePillPosition() {}, schedulePositionUpdate() {} });

  await executeRewrite();
  assert.equal(btnRun.textContent, '✓ Polished');
  assert.equal(btnRun.disabled, false);
  assert.equal(btnUndo.style.display, '');
  assert.equal(animations, 1);
  assert.equal(draft, '  Edited\n');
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
  reduced = false;
  input.animate = () => { throw new Error('unsupported'); };
  await executeRewrite();
  assert.equal(btnRun.textContent, '✓ No changes needed');
  assert.deepEqual(messages, []);
  rejectEdit = true;
  await undo();
  assert.match(messages.pop(), /could not restore/);
  rejectEdit = false;
  await undo();
  assert.equal(messages.pop(), 'Original text restored');
  assert.equal(draft, '  Draft\n');
});

test('quick preferences cannot restore deleted keys and outdated settings cannot be saved', async () => {
  const { config, createStorage, storage } = await harness({ openaiApiKey: 'old' });
  const other = createStorage();
  const stale = await other.loadConfig();
  await storage.saveConfig({ ...config, openaiApiKey: '' }, config);
  await other.saveQuickSetting('activeTone', 'slang');
  await other.saveQuickSetting('targetLang', 'Deutsch');
  await assert.rejects(other.saveConfig(stale, stale), /Settings changed/);
  const updated = await storage.loadConfig();
  assert.equal(updated.openaiApiKey, '');
  assert.equal(updated.activeTone, 'slang');
  assert.equal(updated.targetLang, 'Deutsch');
});

test('reject unsafe base URLs before sending a key or draft, allow loopback', async () => {
  const { config, requests, callProviderAPI, testProviderConnection } = await harness(
    { provider: 'openai', openaiApiKey: 'dummy' }, { choices: [{ message: { content: 'ok' } }] }
  );
  for (const openaiBaseUrl of ['http://example.org', 'http://127.0.0.1.example.org', 'https://user:pass@example.org', 'https://example.org?token=x']) {
    const cfg = { ...config, openaiBaseUrl };
    await assert.rejects(testProviderConnection(cfg));
    await assert.rejects(callProviderAPI('test', 'draft', cfg));
  }
  assert.equal(requests.length, 0);
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    await callProviderAPI('test', 'draft', { ...config, openaiBaseUrl: 'http://' + host + ':8080/v1' });
    assert.equal(requests.at(-1).redirect, 'error');
    assert.equal(requests.at(-1).anonymous, true);
  }
});

test('reject incomplete responses even when they contain partial text', async () => {
  for (const [provider, response] of Object.entries({
    openai: { choices: [{ message: { content: 'partial' }, finish_reason: 'content_filter' }] },
    cohere: { message: { content: 'partial' }, finish_reason: 'ERROR' },
    gemini: { candidates: [{ ...google.candidates[0], finishReason: 'SAFETY' }] },
    vertex: { candidates: [{ ...google.candidates[0], finishReason: 'RECITATION' }] }
  })) {
    const { config, callProviderAPI } = await harness({ provider, [provider + 'ApiKey']: 'dummy' }, response);
    await assert.rejects(callProviderAPI('test', 'draft', config), /did not complete/);
  }
});

test('exclude sensitive fields and protect formatted drafts and input limits', async () => {
  const { createEditors, isSensitiveField } = await harness({});
  class HTMLElement {
    getAttribute() { return null; }
    matches() { return false; }
  }
  class HTMLInputElement extends HTMLElement { type = 'text'; maxLength = 6; }
  class HTMLTextAreaElement extends HTMLElement {}
  const editors = createEditors({ HTMLElement, HTMLInputElement, HTMLTextAreaElement }, {}, {});
  for (const hint of ['one-time-code', 'cc-number', 'new-password', 'authToken', 'recovery_code', 'API key', 'verificationCode', 'CVV']) {
    assert.equal(isSensitiveField({ getAttribute: name => name === 'name' ? hint : null }), true, hint);
  }
  const input = new HTMLInputElement();
  assert.equal(editors.canReplace(input), true);
  assert.equal(editors.prepareText(input, 'hi\r\nok'), 'hi ok');
  assert.throws(() => editors.prepareText(input, 'too long'), /limit/);
  const el = Object.assign(new HTMLElement(), { isContentEditable: true, querySelector: () => ({}) });
  assert.equal(editors.canReplace(el), false);
});

test('HTTP errors never echo provider response bodies into the UI', async () => {
  const { config, callProviderAPI } = await harness(
    { provider: 'openai', openaiApiKey: 'dummy' }, { error: 'dummy and private draft' }, 401
  );
  await assert.rejects(callProviderAPI('test', 'draft', config), { message: 'HTTP 401' });
});

test('request errors give practical guidance without exposing response details', async () => {
  for (const [status, guidance] of [
    [0, /connection/], [400, /model name/], [401, /API key/], [402, /billing/],
    [403, /access/], [404, /model name/], [408, /request timeout/], [413, /too large/],
    [429, /usage|account limits/], [500, /internal error/], [502, /bad gateway/],
    [503, /temporarily unavailable/], [504, /gateway timeout/], [599, /Try again later/]
  ]) {
    const { config, testProviderConnection, requestErrorMessage } = await harness(
      { provider: 'gemini', geminiApiKey: 'secret' }, { error: 'private details' }, status
    );
    await assert.rejects(testProviderConnection(config), error => {
      const message = requestErrorMessage(error, config.provider, 'test');
      assert.match(message, guidance);
      assert.doesNotMatch(message, /HTTP|private|secret|draft|polish/i);
      if (status === 413) assert.match(requestErrorMessage(error, config.provider, 'polish'), /shorter draft/);
      return true;
    });
  }
});

test('OpenAI-compatible servers can omit the model list', async () => {
  const { config, testProviderConnection } = await harness(
    { provider: 'openai', openaiBaseUrl: 'http://localhost:11434/v1' }, {}, 404
  );
  assert.match(await testProviderConnection(config), /Server reachable/);
});

test('unreadable replies give recovery advice without mentioning JSON', async () => {
  const { config, callProviderAPI } = await harness({ provider: 'gemini', geminiApiKey: 'test' });
  await assert.rejects(callProviderAPI('test', 'draft', config), /couldn’t read the reply. Try again/);
});
