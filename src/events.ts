import type { Session } from './session';
import type { Editor } from './editors';
import type { Toolbar } from './ui/toolbar';
import type { bindSettings } from './ui/settings';
import type { bindRewrite } from './rewrite';

export function bindEvents(session: Session, toolbar: Toolbar,
  settings: ReturnType<typeof bindSettings>, rewrite: ReturnType<typeof bindRewrite>) {
  const { document, window, state } = session;
  const { host, shadow, pill, modalBackdrop, localFrame, uiWindow, uiDocument, showToast } = session.view;
  const { getEditor, getFocusedEditor, getElementText } = session.editors;
  const { menus, updatePillPosition, hidePill, isCurrentEditor, schedulePositionUpdate } = toolbar;
  const { closeQuickMenu } = menus;
  const { settingsFields, closeSettingsModal } = settings;
  const { executeRewrite, updateUndoButton } = rewrite;
  let focusCheckTimer: number | undefined;
  function scheduleFocusCheck() {
    clearTimeout(focusCheckTimer);
    focusCheckTimer = setTimeout(() => {
      if (modalBackdrop.classList.contains('open')) return;
      if (!isCurrentEditor(state.activeInput)) {
        hidePill();
      }
    }, 0);
  }

  document.addEventListener(
    'pointerdown',
    (e) => {
      const path = e.composedPath();
      if (path.includes(host)) return;
      toolbar.collapse();
      if (state.activeInput && !path.includes(state.activeInput)) scheduleFocusCheck();
    },
    true
  );

  function activateEditor(editor: Editor) {
    if (editor !== state.activeInput) state.composingInput = null;
    rewrite.clearCompletion();
    state.activeInput = editor;
    updateUndoButton();
    updatePillPosition();
  }

  window.addEventListener('click', (e) => {
    const editor = getEditor(e.composedPath()[0]);
    if (editor && (editor !== state.activeInput || !host.isConnected || !pill.classList.contains('visible')) &&
      editor === getFocusedEditor()) {
      activateEditor(editor);
    }
  }, true);

  function syncEditorFocus() {
    clearTimeout(focusCheckTimer);
    if (shadow.activeElement) return;
    if (modalBackdrop.classList.contains('open')) {
      if (host.isConnected || settingsFields.disabled) return;
      closeSettingsModal();
    }
    const editor = getFocusedEditor((root) => {
      // Focus changes within a shadow root may never reach document.
      root.addEventListener('focusin', syncEditorFocus, true);
      root.addEventListener('focusout', scheduleFocusCheck, true);
    });
    if (!editor) {
      hidePill();
      return;
    }
    closeQuickMenu();
    if (editor !== state.activeInput || !pill.classList.contains('visible')) {
      activateEditor(editor);
    }
  }

  document.addEventListener('focusin', syncEditorFocus, true);
  document.addEventListener('focusout', scheduleFocusCheck, true);

  document.addEventListener('input', (e) => {
    const editor = getEditor(e.composedPath()[0]);
    if (editor && editor !== state.activeInput && editor === getFocusedEditor()) activateEditor(editor);
    if (editor && editor === state.activeInput) rewrite.clearCompletion();
    if (localFrame) schedulePositionUpdate();
    if (state.lastRewrite && getEditor(e.composedPath()[0]) === state.lastRewrite.input &&
      getElementText(state.lastRewrite.input) !== state.lastRewrite.result) {
      state.lastRewrite = null;
      updateUndoButton();
      schedulePositionUpdate();
    }
  }, true);

  document.addEventListener('compositionstart', (e) => {
    state.composingInput = getEditor(e.composedPath()[0]);
  }, true);
  document.addEventListener('compositionend', () => {
    state.composingInput = null;
  }, true);

  async function refreshSettings() {
    if (document.hidden || modalBackdrop.classList.contains('open')) return;
    await session.refreshConfig();
    menus.refresh();
    schedulePositionUpdate();
  }
  window.addEventListener('focus', refreshSettings);
  document.addEventListener('visibilitychange', refreshSettings);
  window.addEventListener('pageshow', refreshSettings);

  window.addEventListener('scroll', schedulePositionUpdate, true);
  window.addEventListener('resize', schedulePositionUpdate);
  const viewport = uiWindow.visualViewport;
  viewport?.addEventListener('resize', schedulePositionUpdate);
  viewport?.addEventListener('scroll', schedulePositionUpdate);

  document.addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || e.defaultPrevented || e.isComposing) return;
      if (menus.openQuickMenu && (e.key === 'Escape' || e.key === 'Tab')) {
        closeQuickMenu(menus.openQuickMenu.menu.contains(shadow.activeElement));
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        return;
      }
      if (!isCurrentEditor(state.activeInput) || state.composingInput === state.activeInput) return;

      // Shortcut Option + J (Mac) / Alt + J (Win/Linux) to transform in place
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === 'KeyJ') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) executeRewrite();
        return;
      }

      // Optionally use Enter to polish the draft in place.
      if (
        state.config.interceptEnter &&
        e.key === 'Enter' &&
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        getEditor(e.composedPath()[0]) === state.activeInput &&
        session.editors.canReplace(state.activeInput) &&
        getElementText(state.activeInput).trim()
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        if (state.processingInput && state.processingInput !== state.activeInput) {
          showToast('Wait for the current rewrite to finish.');
          return;
        }
        executeRewrite();
      }
    },
    true
  );

  if (uiDocument !== document) {
    // WebKit can retain the frame's activeElement after focus returns to the page.
    window.addEventListener('blur', scheduleFocusCheck);
    window.addEventListener('focus', syncEditorFocus);
    uiWindow.addEventListener('resize', schedulePositionUpdate);
    window.addEventListener('pagehide', () => {
      uiWindow.removeEventListener('resize', schedulePositionUpdate);
      viewport?.removeEventListener('resize', schedulePositionUpdate);
      viewport?.removeEventListener('scroll', schedulePositionUpdate);
      host.remove();
    });
  }

  return { activateEditor, syncEditorFocus };
}
