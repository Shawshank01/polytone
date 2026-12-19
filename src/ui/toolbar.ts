import type { Session } from '../session';
import type { Editor } from '../editors';
import { createMenus } from './menus';
import { visibleBounds } from './viewport';

export function createToolbar(session: Session) {
  const { document, state, view, editors } = session;
  const { uiWindow, uiDocument, localFrame, frameChain, host, shadow, pill, dragHandle, dock, modalBackdrop } = view;
  const { isEditableElement, getFocusedEditor } = editors;
  const menus = createMenus(session, updatePillPosition);
  const { closeQuickMenu, positionQuickMenu } = menus;
  let positionFrame: number | null = null;
  let customPillPos: {left: number; top: number} | null = null;
  function hidePill() {
    if (state.composingInput === state.activeInput) state.composingInput = null;
    state.activeInput = null;
    closeQuickMenu();
    pill.classList.remove('visible');
    if (uiDocument !== document) {
      host.remove();
    } else if (host.parentNode && host.parentNode !== uiDocument.documentElement) {
      host.removeAttribute('popover');
      uiDocument.documentElement.appendChild(host);
    }
  }

  function frameIsActive() {
    // WebKit can report hasFocus() as false during a frame focus transition.
    return document.hasFocus() || frameChain.every((frame) => (frame.getRootNode() as Document | ShadowRoot).activeElement === frame);
  }

  function isCurrentEditor(el: Editor | null): el is Editor {
    return !!el && el === state.activeInput && el.isConnected && isEditableElement(el) &&
      !modalBackdrop.classList.contains('open') &&
      (shadow.activeElement !== null ||
        (getFocusedEditor() === el && frameIsActive()));
  }

  function mountToolbar(editor: Element) {
    let container: Element = uiDocument.documentElement;
    // Keep the toolbar inside the editor's dialog for native modality and site focus traps.
    const anchor = uiDocument === document ? editor : frameChain.at(-1);
    for (let el = anchor; el; el = el.assignedSlot || el.parentElement || (el.getRootNode() as Partial<ShadowRoot>).host) {
      if (el.matches('dialog[open], [role="dialog"], [role="alertdialog"]')) {
        container = el;
        break;
      }
    }
    if (host.parentNode === container) return;
    const usePopover = container !== uiDocument.documentElement && typeof host.showPopover === 'function';
    if (usePopover) host.setAttribute('popover', 'manual');
    else host.removeAttribute('popover');
    container.appendChild(host);
    // The top layer preserves viewport positioning inside transformed dialogs.
    if (usePopover) host.showPopover();
  }

  function positionDraggedPill(left: number, top: number) {
    pill.classList.add('custom-position');
    const { width, height } = pill.getBoundingClientRect();
    const maxLeft = Math.max(8, uiWindow.innerWidth - width - 8);
    const bounds = visibleBounds(uiWindow);
    const minTop = bounds.top + 8;
    const maxTop = Math.max(minTop, bounds.bottom - height - 8);
    const nextLeft = Math.min(maxLeft, Math.max(8, left));
    const nextTop = Math.min(maxTop, Math.max(minTop, top));
    pill.style.left = `${nextLeft}px`;
    pill.style.top = `${nextTop}px`;
    return { left: nextLeft, top: nextTop };
  }

  function updatePillPosition() {
    if (!state.activeInput) return;
    if (!state.activeInput.isConnected || !isEditableElement(state.activeInput)) {
      hidePill();
      return;
    }
    const rect = state.activeInput.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      closeQuickMenu();
      pill.classList.remove('visible');
      return;
    }
    mountToolbar(state.activeInput);
    pill.classList.add('visible');
    if (localFrame) {
      // Embedded comment threads can extend far below the visible article.
      // Keep the controls next to the draft even when the parent is inaccessible.
      const offset = frameChain.reduce((y, frame) => y + frame.getBoundingClientRect().top + frame.clientTop, 0);
      const bottom = Math.max(12, uiWindow.innerHeight - offset - rect.bottom - pill.offsetHeight - 8);
      dock.style.bottom = `${bottom}px`;
      const height = Math.min(uiWindow.innerHeight, 560);
      modalBackdrop.style.height = `${height}px`;
      modalBackdrop.style.top = `${Math.max(0, Math.min(offset + rect.top, uiWindow.innerHeight - height))}px`;
    } else if (uiWindow.visualViewport) {
      // Resolve 100% against the fixed containing block, even if innerHeight changes.
      dock.style.bottom = `max(12px, 100% - ${visibleBounds(uiWindow).bottom}px + 12px)`;
    }
    if (customPillPos) {
      positionDraggedPill(customPillPos.left, customPillPos.top);
    }
    positionQuickMenu();
  }

  function schedulePositionUpdate() {
    if (!state.activeInput || positionFrame !== null) return;
    positionFrame = requestAnimationFrame(() => {
      positionFrame = null;
      updatePillPosition();
    });
  }

  pill.addEventListener('mousedown', (e) => e.preventDefault());
  pill.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('.quick-picker')) closeQuickMenu();
  }, true);

  // Dragging support via drag handle or non-control pill area
  pill.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || pill.classList.contains('dragging')) return;
    if ((e.target as Element).closest('button, .quick-options')) return;
    closeQuickMenu();

    const pillRect = pill.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const originLeft = pillRect.left;
    const originTop = pillRect.top;
    let moved = false;

    pill.classList.add('dragging');

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== e.pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;

      customPillPos = positionDraggedPill(originLeft + dx, originTop + dy);
    };

    const stopDragging = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== e.pointerId) return;
      pill.classList.remove('dragging');
      uiWindow.removeEventListener('pointermove', onPointerMove, true);
      uiWindow.removeEventListener('pointerup', stopDragging, true);
      uiWindow.removeEventListener('pointercancel', stopDragging, true);
    };

    uiWindow.addEventListener('pointermove', onPointerMove, true);
    uiWindow.addEventListener('pointerup', stopDragging, true);
    uiWindow.addEventListener('pointercancel', stopDragging, true);
  });

  dragHandle.addEventListener('dblclick', () => {
    customPillPos = null;
    pill.classList.remove('custom-position');
    pill.style.removeProperty('left');
    pill.style.removeProperty('top');
    updatePillPosition();
  });

  return {
    menus, hidePill, frameIsActive, isCurrentEditor, mountToolbar, updatePillPosition, schedulePositionUpdate
  };
}

export type Toolbar = ReturnType<typeof createToolbar>;
