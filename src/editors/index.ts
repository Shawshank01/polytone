import type { View } from '../ui/view';
import { focusedElement, type ObserveRoot } from './focus';

export type Editor = HTMLElement;

const TEXT_INPUT_TYPES = ['text', 'search', 'email', 'url'];
const LEXICAL_EDITOR_SELECTOR = '[data-lexical-editor="true"]';
const DRAFT_EDITOR_SELECTOR = '.public-DraftEditor-content, [data-testid^="tweetTextarea_"]';
const QUILL_EDITOR_SELECTOR = '.ql-editor';

export function createEditors(window: Window & typeof globalThis, document: Document, view: View) {
  const { shadow, uiWindow } = view;
  function isEditableElement(el: EventTarget | null): el is Editor {
    if (!(el instanceof window.HTMLElement)) return false;
    if (el instanceof window.HTMLTextAreaElement) return !el.matches(':disabled') && !el.readOnly;
    if (el instanceof window.HTMLInputElement) {
      return TEXT_INPUT_TYPES.includes(el.type) && !el.matches(':disabled') && !el.readOnly;
    }
    if (el.isContentEditable) return true;
    return false;
  }

  function getEditor(target: EventTarget | null): Editor | null {
    if (!isEditableElement(target)) return null;
    let el = target;
    if (el instanceof window.HTMLInputElement || el instanceof window.HTMLTextAreaElement) return el;
    while (el.isContentEditable && el.parentElement?.isContentEditable) el = el.parentElement;
    return el;
  }

  function getFocusedEditor(observeRoot?: ObserveRoot) {
    if (shadow.activeElement instanceof uiWindow.HTMLTextAreaElement && shadow.activeElement.classList.contains('comment-text')) return shadow.activeElement;
    return getEditor(focusedElement(document, observeRoot));
  }

  function getElementText(el: Editor | null) {
    if (!el) return '';
    if (el instanceof window.HTMLTextAreaElement || el instanceof window.HTMLInputElement) {
      return el.value || '';
    }
    if (el.matches(`${LEXICAL_EDITOR_SELECTOR}, ${QUILL_EDITOR_SELECTOR}`) && el.children.length) {
      // Read each block so browser-generated paragraph separators do not become draft text.
      return Array.from(el.children, (block) => {
        if (block.childNodes.length === 1 && block.firstChild?.nodeName === 'BR') return '';
        return (block as HTMLElement).innerText ?? block.textContent ?? '';
      }).join('\n');
    }
    if (el.closest(DRAFT_EDITOR_SELECTOR)) {
      const blocks = el.querySelectorAll(':scope > [data-contents="true"] [data-block="true"]');
      if (blocks.length) {
        // Read Draft.js blocks directly to exclude line breaks added for rendering.
        return Array.from(blocks, (block) => {
          const text = block.textContent;
          return text === '\n' ? '' : text.replace(/\n\n$/, '\n');
        }).join('\n');
      }
    }
    return el.innerText ?? el.textContent ?? '';
  }

  async function replaceManagedEditorText(el: Editor, newText: string, expectedText: string, usePaste: boolean) {
    const selection = window.getSelection();
    if (!selection) return false;
    const previousRange = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/plain', newText);

    const eventOptions = { bubbles: true, cancelable: true, composed: true };
    const replacement = usePaste
      ? new ClipboardEvent('paste', { ...eventOptions, clipboardData: dataTransfer })
      : new InputEvent('beforeinput', {
        ...eventOptions,
        inputType: 'insertReplacementText',
        data: newText, // WebKit may omit dataTransfer on a synthetic InputEvent.
        dataTransfer
      });

    selection.selectAllChildren(el);
    if (usePaste) {
      // Draft.js applies a paste to its cached selection, so sync it before dispatching.
      el.ownerDocument.dispatchEvent(new Event('selectionchange'));
      if (getFocusedEditor() !== el || getElementText(el) !== expectedText) return false;
    }
    el.dispatchEvent(replacement);
    await Promise.resolve(); // The editor can commit the edit in a microtask.

    if (getElementText(el) !== expectedText) return true;
    if (getFocusedEditor() === el) {
      selection.removeAllRanges();
      if (previousRange) selection.addRange(previousRange);
    }
    throw new Error('The editor did not accept the replacement');
  }

  async function setElementText(el: Editor, newText: string, expectedText: string) {
    if (getFocusedEditor() !== el) {
      el.focus();
      if (getFocusedEditor() !== el) return false;
    }
    // Focus handlers can change the draft synchronously.
    if (getElementText(el) !== expectedText) return false;

    if (el instanceof window.HTMLTextAreaElement || el instanceof window.HTMLInputElement) {
      const proto =
        el instanceof window.HTMLTextAreaElement
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (nativeSetter) {
        nativeSetter.call(el, newText);
      } else {
        el.value = newText;
      }
      el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    const isLexical = el.matches(LEXICAL_EDITOR_SELECTOR);
    if (isLexical || el.closest(DRAFT_EDITOR_SELECTOR)) {
      return replaceManagedEditorText(el, newText, expectedText, !isLexical);
    }

    if (el.matches(QUILL_EDITOR_SELECTOR)) {
      // A native edit lets Quill reconcile the DOM with its draft model.
      const selection = (el.getRootNode() as Node & { getSelection?(): Selection | null }).getSelection?.() ?? window.getSelection();
      if (!selection) return false;
      const previousRange = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
      selection.selectAllChildren(el);
      if (getFocusedEditor() !== el || getElementText(el) !== expectedText) return false;
      el.ownerDocument.execCommand('insertText', false, newText);
      await Promise.resolve();
      if (getElementText(el) !== expectedText) return true;
      if (getFocusedEditor() === el) {
        selection.removeAllRanges();
        if (previousRange) selection.addRange(previousRange);
      }
      throw new Error('The editor did not accept the replacement');
    }

    el.innerText = newText;
    window.getSelection()?.collapse(el, el.childNodes.length);
    el.dispatchEvent(new InputEvent('input', {
      bubbles: true,
      composed: true,
      inputType: 'insertText',
      data: newText
    }));
    return true;
  }

  return { isEditableElement, getEditor, getFocusedEditor, getElementText, setElementText };
}
