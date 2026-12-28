import { requestErrorMessage } from './request-error';
import { parseBaseUrl } from '../providers/openai';
import { DEFAULT_CONFIG, type Config, type KeyField } from '../config';
import { testProviderConnection } from '../providers';
import type { Session } from '../session';
import type { Toolbar } from './toolbar';

export function bindSettings(session: Session, toolbar: Toolbar) {
  const { state, storage } = session;
  const { control, btnSettings, shadow, modalBackdrop, uiDocument, showToast } = session.view;
  const { isEditableElement } = session.editors;
  const { hidePill, updatePillPosition } = toolbar;
  const cfgProvider = control<HTMLSelectElement>('cfg-provider');
  const geminiFields = control('gemini-fields');
  const vertexFields = control('vertex-fields');
  const openaiFields = control('openai-fields');
  const cohereFields = control('cohere-fields');
  const testStatusEl = control('test-status');
  const btnTest = control<HTMLButtonElement>('btn-test');
  const settingsFields = control<HTMLFieldSetElement>('settings-fields');
  const keyButtons = settingsFields.querySelectorAll<HTMLButtonElement>('.btn-key');
  let testRevision = 0;

  function invalidateTestStatus() {
    testRevision += 1;
    setTestStatus('', '');
  }

  function setTestStatus(type: string, msg: string) {
    testStatusEl.className = type ? `test-status ${type}` : 'test-status';
    testStatusEl.textContent = msg || '';
  }

  function toggleProviderFields() {
    const provider = cfgProvider.value;
    cohereFields.style.display = provider === 'cohere' ? 'block' : 'none';
    geminiFields.style.display = provider === 'gemini' ? 'block' : 'none';
    vertexFields.style.display = provider === 'vertex' ? 'block' : 'none';
    openaiFields.style.display = provider === 'openai' ? 'block' : 'none';
  }

  cfgProvider.addEventListener('change', toggleProviderFields);
  settingsFields.addEventListener('input', invalidateTestStatus, true);

  const baseUrl = control<HTMLInputElement>('cfg-openai-url');
  let snapshot = state.config;
  let editedKeys: Partial<Pick<Config, KeyField>> = {};
  let keyOrigin: string | undefined;

  function currentOrigin() {
    try { return parseBaseUrl(baseUrl.value).origin; } catch { return undefined; }
  }

  function updateKeyButtons() {
    for (const button of keyButtons) {
      const key = button.dataset.configKey as KeyField;
      button.textContent = (editedKeys[key] ?? snapshot[key]) ? 'Change API key' : 'Enter API key';
    }
  }

  baseUrl.addEventListener('input', () => {
    if (keyOrigin && currentOrigin() !== keyOrigin) {
      editedKeys.openaiApiKey = '';
      keyOrigin = undefined;
      updateKeyButtons();
      setTestStatus('info', 'Server changed. Enter a new key if required.');
    }
  });

  for (const button of keyButtons) {
    button.addEventListener('click', event => {
      if (!event.isTrusted) return;
      const key = button.dataset.configKey as KeyField;
      const destination = key === 'openaiApiKey' ? currentOrigin() : key.replace('ApiKey', '');
      if (!destination) {
        setTestStatus('error', 'Enter a valid HTTPS or local API base URL first.');
        return;
      }
      // Browser chrome keeps paste and keystroke events out of the embedding page.
      const value = uiDocument.defaultView!.prompt(
        `Polytone — API key for ${destination}\nInput is visible. Leave blank to remove the key, or cancel to keep it.`
      );
      if (value === null) return;
      editedKeys[key] = value.trim();
      if (key === 'openaiApiKey') keyOrigin = destination;
      invalidateTestStatus();
      updateKeyButtons();
    });
  }

  btnSettings.addEventListener('click', () => {
    snapshot = state.config;
    editedKeys = {};
    baseUrl.value = snapshot.openaiBaseUrl;
    keyOrigin = currentOrigin();
    if (!keyOrigin) editedKeys.openaiApiKey = '';
    cfgProvider.value = snapshot.provider;
    updateKeyButtons();
    control<HTMLInputElement>('cfg-cohere-model').value = state.config.cohereModel;
    control<HTMLInputElement>('cfg-gemini-model').value = state.config.geminiModel;
    control<HTMLInputElement>('cfg-vertex-model').value = state.config.vertexModel;
    control<HTMLInputElement>('cfg-openai-model').value = state.config.openaiModel;
    control<HTMLTextAreaElement>('cfg-custom-prompt').value = state.config.customTonePrompt;
    control<HTMLInputElement>('cfg-always-expanded').checked = state.config.alwaysExpanded;
    control<HTMLInputElement>('cfg-intercept-enter').checked = state.config.interceptEnter;
    invalidateTestStatus();
    toggleProviderFields();
    toolbar.collapse();
    modalBackdrop.classList.add('open');
    cfgProvider.focus();
  });

  function readModalConfig() {
    if (!keyOrigin || keyOrigin !== currentOrigin()) editedKeys.openaiApiKey = '';
    return {
      ...snapshot,
      ...editedKeys,
      provider: cfgProvider.value as Config['provider'],
      cohereModel: control<HTMLInputElement>('cfg-cohere-model').value.trim() || DEFAULT_CONFIG.cohereModel,
      geminiModel: control<HTMLInputElement>('cfg-gemini-model').value.trim() || DEFAULT_CONFIG.geminiModel,
      vertexModel: control<HTMLInputElement>('cfg-vertex-model').value.trim() || DEFAULT_CONFIG.vertexModel,
      openaiBaseUrl: baseUrl.value.trim() || DEFAULT_CONFIG.openaiBaseUrl,
      openaiModel: control<HTMLInputElement>('cfg-openai-model').value.trim() || DEFAULT_CONFIG.openaiModel,
      customTonePrompt: control<HTMLTextAreaElement>('cfg-custom-prompt').value,
      alwaysExpanded: control<HTMLInputElement>('cfg-always-expanded').checked,
      interceptEnter: control<HTMLInputElement>('cfg-intercept-enter').checked
    };
  }

  function closeSettingsModal() {
    if (settingsFields.disabled) return;
    modalBackdrop.classList.remove('open');
    editedKeys = {};
    snapshot = state.config;
    void session.refreshConfig().then(toolbar.menus.refresh);
    invalidateTestStatus();
    if (state.activeInput?.isConnected && isEditableElement(state.activeInput)) {
      state.activeInput.focus();
      updatePillPosition();
    } else {
      hidePill();
    }
  }

  btnTest.addEventListener('click', async () => {
    const draftCfg = readModalConfig();
    const revision = testRevision;
    btnTest.disabled = true;
    const prevText = btnTest.textContent;
    btnTest.textContent = 'Testing...';
    setTestStatus('info', 'Testing API connection...');
    const startedAt = performance.now();
    try {
      await storage.checkCurrent(snapshot);
      if (revision !== testRevision) return;
      const message = await testProviderConnection(draftCfg);
      if (revision === testRevision) {
        const elapsed = Math.round(performance.now() - startedAt);
        setTestStatus('success', `✓ API check passed (${elapsed} ms). ${message}`);
      }
    } catch (err) {
      if (revision === testRevision) {
        let message = requestErrorMessage(err, draftCfg.provider, 'test');
        for (const key of [draftCfg.cohereApiKey, draftCfg.geminiApiKey, draftCfg.vertexApiKey, draftCfg.openaiApiKey]) {
          if (key.trim()) message = message.replaceAll(key.trim(), '[redacted]');
        }
        setTestStatus('error', `✕ Test failed: ${message}`);
      }
    } finally {
      btnTest.disabled = false;
      btnTest.textContent = prevText;
    }
  });

  control<HTMLButtonElement>('btn-cancel').addEventListener('click', closeSettingsModal);

  control<HTMLButtonElement>('btn-save').addEventListener('click', async () => {
    const draft = readModalConfig();
    invalidateTestStatus();
    settingsFields.disabled = true;
    try {
      if (draft.provider === 'openai') parseBaseUrl(draft.openaiBaseUrl);
      await storage.saveConfig(draft, snapshot);
      state.config = draft;
    } catch (error) {
      setTestStatus('error', error instanceof Error ? error.message : 'Could not save settings. Try again.');
      return;
    } finally {
      settingsFields.disabled = false;
    }
    closeSettingsModal();
    showToast(storage.canPersist ? 'Settings saved globally ✓' : 'Settings applied for this tab only');
  });

  modalBackdrop.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSettingsModal();
    } else if (e.key === 'Tab') {
      const controls = Array.from(settingsFields.querySelectorAll<HTMLElement>('button, input, select, textarea'))
        .filter((control) => !control.matches(':disabled') && control.getClientRects().length);
      const index = controls.findIndex((control) => control === shadow.activeElement);
      if (index === -1 || (e.shiftKey ? index === 0 : index === controls.length - 1)) {
        e.preventDefault();
        const next = e.shiftKey ? controls[controls.length - 1] : controls[0];
        next?.focus();
      }
    }
  });

  return { settingsFields, closeSettingsModal };
}
