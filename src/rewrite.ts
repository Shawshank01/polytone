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
    glow?.cancel();
    glow = undefined;
    btnRun.classList.remove('completed');
    btnRun.textContent = readyLabel;
    toolbar.schedulePositionUpdate();
  }

  function showCompletion(input: NonNullable<typeof state.activeInput>, changed: boolean) {
    btnRun.textContent = changed ? '✓ Polished' : '✓ No changes needed';
    btnRun.classList.add('completed');
    completionTimer = session.window.setTimeout(clearCompletion, 2000);
    if (!session.window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Add to the site's focus shadow without changing its inline styles.
      glow = input.animate?.([
        { boxShadow: '0 0 8px 2px rgb(16 185 129 / 55%)' },
        { boxShadow: '0 0 8px 2px rgb(16 185 129 / 0%)' }
      ], { duration: 1200, easing: 'ease-out', composite: 'add' });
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
    const original = getElementText(input);
    if (!original.trim()) {
      showToast('Input is empty. Please enter some text first.');
      return;
    }

    state.processingInput = input;
    btnRun.disabled = true;
    btnRun.textContent = '⏳ Polishing…';
    updatePillPosition();

    try {
      const draft = JSON.stringify({ draft: original });
      const transformed = await callProviderAPI(buildSystemPrompt(state.config), draft, state.config);
      if (!isCurrentEditor(input) || state.composingInput === input || getElementText(input) !== original) {
        showToast('The draft changed or lost focus. Polish it again when ready.');
        return;
      }

      if (original !== transformed && !(await setElementText(input, transformed, original))) {
        showToast('The draft changed while the editor regained focus.');
        return;
      }
      const result = getElementText(input);
      if (original !== transformed && result === original) {
        showToast('The editor did not accept the rewrite.');
        return;
      }
      const rewrite = { input, original, result };
      if (result !== original) state.lastRewrite = rewrite;
      updateUndoButton();
      if (isCurrentEditor(input)) showCompletion(input, result !== original);
    } catch (err) {
      showToast(`Transformation failed: ${err instanceof Error ? err.message : String(err)}`, 4500);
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
        if (await setElementText(input, original, state.lastRewrite.result)) {
          state.lastRewrite = null;
          showToast('Original text restored', 1800);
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
