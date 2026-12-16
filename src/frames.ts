import { focusedElement } from './editors/focus';

type FrameWindow = Window & typeof globalThis;

export function watchFrames(window: FrameWindow, document: Document,
  initPolytone: (window: FrameWindow, document: Document) => void) {
  // Inline and about:blank editors often receive no userscript injection.
  // Wait for focus before building a toolbar in an accessible child document.
  const watched = new WeakSet();
  function watchFrame(frame: HTMLIFrameElement) {
    const child = frame?.contentDocument;
    if (!child?.defaultView) return;
    // Focus can jump directly to a nested frame without focusing its parent.
    if ((frame.getRootNode() as Document | ShadowRoot).activeElement === frame) {
      initPolytone(child.defaultView, child);
      return;
    }
    if (watched.has(child)) return;
    watched.add(child);
    const start = () => {
      if (frame.contentDocument === child && child.defaultView) {
        initPolytone(child.defaultView, child);
      }
    };
    if (child.hasFocus()) start();
    else {
      child.addEventListener('focusin', start, { capture: true, once: true });
      child.defaultView.addEventListener('blur', start, { once: true });
    }
  }
  document.addEventListener('load', (event) => {
    if (event.target instanceof window.HTMLIFrameElement) watchFrame(event.target);
  }, true);
  window.addEventListener('blur', () => setTimeout(() => {
    const frame = focusedElement(document);
    if (frame instanceof window.HTMLIFrameElement) watchFrame(frame);
  }, 0));
  document.querySelectorAll('iframe').forEach(watchFrame);
}
