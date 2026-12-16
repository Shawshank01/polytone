export type ObserveRoot = (root: ShadowRoot) => void;

export function focusedElement(document: Document, observeRoot?: ObserveRoot) {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) {
    const root = el.shadowRoot;
    observeRoot?.(root);
    el = root.activeElement;
  }
  return el;
}
