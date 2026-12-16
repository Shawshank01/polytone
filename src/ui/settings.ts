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
  settingsFields.addEventListener('input', invalidateTestStatus);

  for (const button of keyButtons) {
    button.addEventListener('click', () => {
      const input = uiDocument.createElement('input');
      input.id = button.id;
      input.type = 'password';
      input.autocomplete = 'off';
      input.value = state.config[button.dataset.configKey as KeyField];
      button.replaceWith(input);
      input.focus();
      input.select();
    });
  }

  btnSettings.addEventListener('click', () => {
    cfgProvider.value = state.config.provider;
    for (const button of keyButtons) {
      button.textContent = state.config[button.dataset.configKey as KeyField] ? 'Change API key' : 'Enter API key';
    }
    control<HTMLInputElement>('cfg-cohere-model').value = state.config.cohereModel;
    control<HTMLInputElement>('cfg-gemini-model').value = state.config.geminiModel;
    control<HTMLInputElement>('cfg-vertex-model').value = state.config.vertexModel;
    control<HTMLInputElement>('cfg-openai-url').value = state.config.openaiBaseUrl;
    control<HTMLInputElement>('cfg-openai-model').value = state.config.openaiModel;
    control<HTMLTextAreaElement>('cfg-custom-prompt').value = state.config.customTonePrompt;
    control<HTMLInputElement>('cfg-intercept-enter').checked = state.config.interceptEnter;
    invalidateTestStatus();
    toggleProviderFields();
    modalBackdrop.classList.add('open');
    cfgProvider.focus();
  });

  function readModalConfig() {
    const editedKeys: Partial<Pick<Config, KeyField>> = {};
    for (const button of keyButtons) {
      const field = control<HTMLInputElement | HTMLButtonElement>(button.id);
      if (field !== button) editedKeys[button.dataset.configKey as KeyField] = field.value.trim();
    }
    return {
      ...state.config,
      ...editedKeys,
      provider: cfgProvider.value as Config['provider'],
      cohereModel: control<HTMLInputElement>('cfg-cohere-model').value.trim() || DEFAULT_CONFIG.cohereModel,
      geminiModel: control<HTMLInputElement>('cfg-gemini-model').value.trim() || DEFAULT_CONFIG.geminiModel,
      vertexModel: control<HTMLInputElement>('cfg-vertex-model').value.trim() || DEFAULT_CONFIG.vertexModel,
      openaiBaseUrl: control<HTMLInputElement>('cfg-openai-url').value.trim() || DEFAULT_CONFIG.openaiBaseUrl,
      openaiModel: control<HTMLInputElement>('cfg-openai-model').value.trim() || DEFAULT_CONFIG.openaiModel,
      customTonePrompt: control<HTMLTextAreaElement>('cfg-custom-prompt').value,
      interceptEnter: control<HTMLInputElement>('cfg-intercept-enter').checked
    };
  }

  function closeSettingsModal() {
    if (settingsFields.disabled) return;
    modalBackdrop.classList.remove('open');
    for (const button of keyButtons) {
      const field = control<HTMLInputElement | HTMLButtonElement>(button.id);
      if (field !== button) {
        field.value = '';
        field.replaceWith(button);
      }
    }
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
      const message = await testProviderConnection(draftCfg);
      if (revision === testRevision) {
        const elapsed = Math.round(performance.now() - startedAt);
        setTestStatus('success', `✓ API check passed (${elapsed} ms). ${message}`);
      }
    } catch (err) {
      if (revision === testRevision) {
        let message = err instanceof Error ? err.message : String(err);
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
      await storage.saveConfig(draft);
      state.config = draft;
    } catch {
      setTestStatus('error', 'Could not save settings. Try again.');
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
