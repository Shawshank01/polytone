import { buildSystemPrompt } from './prompt';
import { callProviderAPI } from './providers';
import type { Session } from './session';
import type { Toolbar } from './ui/toolbar';

export function bindRewrite(session: Session, toolbar: Toolbar) {
  const { state } = session;
  const { shadow, btnRun, btnUndo, showToast } = session.view;
  const { getFocusedEditor, getElementText, setElementText } = session.editors;
  const { isCurrentEditor, updatePillPosition } = toolbar;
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
    const original = getElementText(input);
    if (!original.trim()) {
      showToast('Input is empty. Please enter some text first.');
      return;
    }

    state.processingInput = input;
    btnRun.disabled = true;
    const prevBtnText = btnRun.textContent;
    btnRun.textContent = '⏳ Processing...';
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
    } catch (err) {
      showToast(`Transformation failed: ${err instanceof Error ? err.message : String(err)}`, 4500);
    } finally {
      state.processingInput = null;
      btnRun.disabled = false;
      btnRun.textContent = prevBtnText;
      updatePillPosition();
    }
  }

  btnRun.addEventListener('click', executeRewrite);

  btnUndo.addEventListener('click', async () => {
    if (state.lastRewrite?.input === state.activeInput && isCurrentEditor(state.activeInput) &&
      state.composingInput !== state.activeInput && getElementText(state.activeInput) === state.lastRewrite.result) {
      const { input, original } = state.lastRewrite;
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

  return { executeRewrite, updateUndoButton };
}
