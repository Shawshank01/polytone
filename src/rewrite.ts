import { requestErrorMessage } from './ui/request-error';
import { buildSystemPrompt } from './prompt';
import { callProviderAPI } from './providers';
import type { Session } from './session';
import type { Toolbar } from './ui/toolbar';

export function bindRewrite(session: Session, toolbar: Toolbar) {
  const { state } = session;
  const { shadow, btnRun, btnUndo, showToast } = session.view;
  const { getFocusedEditor, getElementText, setElementText } = session.editors;
  const { isCurrentEditor, updatePillPosition } = toolbar;
  const readyLabel = btnRun.textContent;
  let completionTimer: number | undefined;
  let glow: Animation | undefined;

  function clearCompletion() {
    if (completionTimer === undefined) return;
    session.window.clearTimeout(completionTimer);
    completionTimer = undefined;
    try { glow?.cancel(); } catch { /* Optional animation. */ }
    glow = undefined;
    btnRun.classList.remove('completed');
    btnRun.textContent = readyLabel;
    toolbar.schedulePositionUpdate();
  }

  function showCompletion(input: NonNullable<typeof state.activeInput>, changed: boolean) {
    btnRun.textContent = changed ? '✓ Polished' : '✓ No changes needed';
    btnRun.classList.add('completed');
    completionTimer = session.window.setTimeout(clearCompletion, 2000);
    try {
      if (session.window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      glow = input.animate?.([
        { boxShadow: '0 0 8px 2px rgb(16 185 129 / 55%)' },
        { boxShadow: '0 0 8px 2px rgb(16 185 129 / 0%)' }
      ], { duration: 1200, easing: 'ease-out', composite: 'add' });
    } catch {
      // Cosmetic feedback must never turn a completed edit into an error.
    }
  }

  function updateUndoButton() {
    const canUndo = state.lastRewrite?.input === state.activeInput && getElementText(state.activeInput) === state.lastRewrite.result;
    btnUndo.style.display = canUndo ? '' : 'none';
  }

  async function executeRewrite() {
    const input = state.activeInput;
    if (state.processingInput || !isCurrentEditor(input) || state.composingInput === input) return;
    if (shadow.activeElement) {
      input.focus();
      if (getFocusedEditor() !== input) return;
    }
    clearCompletion();
    if (!session.editors.canReplace(input)) {
      showToast('This editor contains formatting or embedded content that Polytone cannot safely replace.');
      return;
    }
    const original = getElementText(input);
    if (!original.trim()) {
      showToast('Input is empty. Please enter some text first.');
      return;
    }

    state.processingInput = input;
    btnRun.disabled = true;
    btnRun.textContent = '⏳ Polishing…';
    updatePillPosition();

    const { provider, openaiBaseUrl } = state.config;
    try {
      if (await session.refreshConfig() === false) {
        showToast('Settings changed. Polish again when ready.');
        return;
      }
      toolbar.menus.refresh();
      if (state.config.provider !== provider || (provider === 'openai' && state.config.openaiBaseUrl !== openaiBaseUrl)) {
        showToast('The API destination changed. Check settings before polishing again.');
        return;
      }
      if (!isCurrentEditor(input) || !session.editors.canReplace(input) ||
          state.composingInput === input || getElementText(input) !== original) return;
      const { config } = state;
      const draft = JSON.stringify({ draft: original, targetLanguage: config.targetLang });
      const response = await callProviderAPI(buildSystemPrompt(config), draft, config, async attempt => {
        if (await session.refreshConfig() === false ||
            (Object.keys(config) as (keyof typeof config)[]).some(key => config[key] !== state.config[key])) {
          throw new Error('Settings changed. Polish again when ready.');
        }
        if (!isCurrentEditor(input) || !session.editors.canReplace(input) ||
            state.composingInput === input || getElementText(input) !== original) {
          throw new Error('The draft changed or lost focus. Polish it again when ready.');
        }
        btnRun.textContent = `⏳ Retrying (${attempt}/2)…`;
      });
      if (state.config.targetLang !== config.targetLang) {
        showToast('Target language changed. Polish again to use the new language.');
        return;
      }
      if (!isCurrentEditor(input) || state.composingInput === input || getElementText(input) !== original) {
        showToast('The draft changed or lost focus. Polish it again when ready.');
        return;
      }

      const leading = original.slice(0, original.length - original.trimStart().length);
      const trailing = original.slice(original.trimEnd().length);
      const transformed = session.editors.prepareText(input, leading + response + trailing);
      if (original !== transformed && !(await setElementText(input, transformed, original))) {
        showToast('The draft changed while the editor regained focus.');
        return;
      }
      const result = getElementText(input);
      if (result !== transformed) {
        showToast('The editor did not accept the rewrite.');
        return;
      }
      const rewrite = { input, original, result };
      if (result !== original) state.lastRewrite = rewrite;
      updateUndoButton();
      if (isCurrentEditor(input)) showCompletion(input, result !== original);
    } catch (err) {
      showToast(requestErrorMessage(err, provider, 'polish'), 6500);
    } finally {
      state.processingInput = null;
      btnRun.disabled = false;
      if (completionTimer === undefined) btnRun.textContent = readyLabel;
      updatePillPosition();
    }
  }

  btnRun.addEventListener('click', executeRewrite);

  btnUndo.addEventListener('click', async () => {
    if (state.lastRewrite?.input === state.activeInput && isCurrentEditor(state.activeInput) &&
      state.composingInput !== state.activeInput && getElementText(state.activeInput) === state.lastRewrite.result) {
      const { input, original } = state.lastRewrite;
      clearCompletion();
      btnUndo.disabled = true;
      try {
        if (await setElementText(input, original, state.lastRewrite.result) && getElementText(input) === original) {
          state.lastRewrite = null;
          showToast('Original text restored', 1800);
        } else {
          showToast('The editor could not restore the original text.');
        }
      } catch (err) {
        showToast(`Undo failed: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        btnUndo.disabled = false;
        updateUndoButton();
        updatePillPosition();
      }
    }
  });

  return { executeRewrite, updateUndoButton, clearCompletion };
}
