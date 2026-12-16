import type { Session } from '../session';
import type { Toolbar } from '../ui/toolbar';
import { focusedElement } from '../editors/focus';

export function bindFinancialTimes(session: Session, toolbar: Toolbar, activateEditor: (editor: HTMLElement) => void) {
  const { window, document, state } = session;
  const { uiElement, dock, modalBackdrop, host, showToast } = session.view;
  const { getFocusedEditor } = session.editors;
  const { mountToolbar, hidePill } = toolbar;
  // The article cannot access a cross-origin comment document when the
  // userscript manager skips it. Keep a manual draft in our closed shadow root.
  if (window === window.top && window.location.hostname === 'www.ft.com' &&
      window.location.pathname.startsWith('/content/')) {
    const launch = uiElement('button', { type: 'button' }, '✨ Polish a comment');
    const draft = uiElement('textarea', {
      class: 'comment-text', 'aria-label': 'Comment draft', placeholder: 'Type or paste a draft, then copy it back to the comment box.'
    });
    const copy = uiElement('button', { type: 'button' }, 'Copy draft');
    const close = uiElement('button', { type: 'button' }, 'Close');
    const panel = uiElement('div', { hidden: '' }, draft, copy, close);
    const box = uiElement('div', { class: 'comment-draft', hidden: '' }, launch, panel);
    dock.prepend(box);

    // A cross-origin frame may get focus without a parent blur event in WebKit.
    const visible = new Set<Element>();
    function refreshLauncher() {
      if (!panel.hidden) return;
      const frame = Array.from(visible).find((item) => item.isConnected);
      box.hidden = !frame || !!state.activeInput;
      if (frame && !box.hidden) mountToolbar(frame);
    }
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) visible.add(target);
        else visible.delete(target);
      }
      refreshLauncher();
    });
    function observeComments(frame: EventTarget | null) {
      if (!(frame instanceof window.HTMLIFrameElement) || frame.contentDocument) return;
      const hint = [frame.title, frame.id, frame.name, frame.src.split('?')[0]].join(' ');
      if (/comment|coral|conversation|discussion/i.test(hint) ||
          frame.closest('[id*="comment" i], [class*="comment" i]')) observer.observe(frame);
    }
    document.addEventListener('load', (event) => observeComments(event.target), true);
    document.querySelectorAll('iframe').forEach(observeComments);
    document.addEventListener('focusin', (event) => {
      if (event.target !== host && !modalBackdrop.classList.contains('open')) {
        panel.hidden = true;
        launch.hidden = false;
        refreshLauncher();
      }
    }, true);
    window.addEventListener('blur', () => setTimeout(refreshLauncher, 0));
    document.addEventListener('keydown', (event) => {
      if (!event.isTrusted || event.defaultPrevented || event.repeat || event.isComposing ||
          !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.code !== 'KeyJ' ||
          state.activeInput || getFocusedEditor() || modalBackdrop.classList.contains('open')) return;
      event.preventDefault();
      mountToolbar(focusedElement(document) || document.body);
      box.hidden = false;
      launch.click();
    }, true);
    launch.addEventListener('click', () => {
      launch.hidden = true;
      panel.hidden = false;
      draft.focus();
    });
    draft.addEventListener('focus', () => activateEditor(draft));
    close.addEventListener('click', () => {
      panel.hidden = true;
      launch.hidden = false;
      hidePill();
      refreshLauncher();
      launch.focus();
    });
    copy.addEventListener('click', async () => {
      draft.focus();
      draft.select();
      try {
        await window.navigator.clipboard.writeText(draft.value);
        showToast('Copied. Paste into the comment box.');
      } catch {
        showToast('Draft selected. Press Command+C or Ctrl+C to copy.');
      }
    });
  }
}
