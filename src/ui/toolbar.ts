import type { Session } from '../session';
import type { Editor } from '../editors';
import { createMenus } from './menus';
import { controlsPosition, visibleBounds } from './viewport';

export function createToolbar(session: Session) {
  const { document, state, view, editors } = session;
  const { uiWindow, uiDocument, localFrame, frameChain, host, shadow, pill, launcher, controls, dragHandle, dock, modalBackdrop } = view;
  const { isEditableElement, getFocusedEditor } = editors;
  const menus = createMenus(session, updatePillPosition);
  const { closeQuickMenu, positionQuickMenu } = menus;
  let positionFrame: number | null = null;
  let customPillPos = localFrame ? null : session.position;
  let timer: number | undefined;
  let expanded = false;
  let hovering = false;
  let dragged = false;

  function syncExpansion() {
    launcher.setAttribute('aria-expanded', String(expanded || state.config.alwaysExpanded));
  }

  function expand() {
    uiWindow.clearTimeout(timer);
    expanded = true;
    updatePillPosition();
  }

  function collapse() {
    uiWindow.clearTimeout(timer);
    closeQuickMenu();
    expanded = false;
    syncExpansion();
  }

  function scheduleCollapse() {
    uiWindow.clearTimeout(timer);
    timer = uiWindow.setTimeout(() => {
      if (!hovering && !menus.openQuickMenu && !pill.contains(shadow.activeElement) &&
          !pill.classList.contains('dragging')) collapse();
    }, 400);
  }

  pill.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    hovering = true;
    uiWindow.clearTimeout(timer);
    if (!expanded) timer = uiWindow.setTimeout(expand, 100);
  });
  pill.addEventListener('pointerleave', event => {
    if (event.pointerType === 'touch') return;
    hovering = false;
    scheduleCollapse();
  });
  pill.addEventListener('focusin', expand);
  pill.addEventListener('focusout', scheduleCollapse);
  launcher.addEventListener('click', event => {
    if (dragged && event.detail) return;
    expand();
  });
  pill.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || menus.openQuickMenu) return;
    event.preventDefault();
    event.stopPropagation();
    state.activeInput?.focus();
    collapse();
  });

  function savePosition() {
    if (localFrame) return;
    session.storage.savePosition(customPillPos).catch(() => view.showToast('Could not save toolbar position.'));
  }

  function hidePill() {
    if (state.composingInput === state.activeInput) state.composingInput = null;
    state.activeInput = null;
    hovering = false;
    collapse();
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

  function availableSpace() {
    const { top, bottom } = visibleBounds(uiWindow);
    const left = uiWindow.visualViewport?.offsetLeft ?? 0;
    const width = uiWindow.visualViewport?.width ?? uiWindow.innerWidth;
    return { top: top + 8, bottom: bottom - 8, left: left + 8, right: left + width - 8 };
  }

  function positionControls() {
    if (launcher.getAttribute('aria-expanded') !== 'true') return;
    const bounds = availableSpace();
    controls.style.maxWidth = `${Math.max(0, bounds.right - bounds.left)}px`;
    const anchor = launcher.getBoundingClientRect();
    const { left, top } = controlsPosition(anchor, controls.offsetWidth, controls.offsetHeight, bounds);
    controls.style.left = `${left}px`;
    controls.style.top = `${top}px`;
    controls.style.transformOrigin = `${anchor.width / 2 - left}px ${anchor.height / 2 - top}px`;
    positionQuickMenu();
  }

  function positionDraggedPill(left: number, top: number) {
    pill.classList.add('custom-position');
    const { width, height } = pill.getBoundingClientRect();
    const bounds = availableSpace();
    const nextLeft = Math.max(bounds.left, Math.min(left, bounds.right - width));
    const nextTop = Math.max(bounds.top, Math.min(top, bounds.bottom - height));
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
    syncExpansion();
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
      const viewport = uiWindow.visualViewport;
      dock.style.right = `max(clamp(8px, 4vw, 24px), 100% - ${viewport.offsetLeft + viewport.width}px + 8px)`;
      // Resolve 100% against the fixed containing block, even if innerHeight changes.
      dock.style.bottom = `max(12px, 100% - ${visibleBounds(uiWindow).bottom}px + 12px)`;
    }
    if (customPillPos) {
      positionDraggedPill(customPillPos.left, customPillPos.top);
    }
    positionControls();
  }

  function schedulePositionUpdate() {
    if (!state.activeInput || positionFrame !== null) return;
    positionFrame = requestAnimationFrame(() => {
      positionFrame = null;
      updatePillPosition();
    });
  }

  // Labels can change width during retries and completion feedback.
  if (uiWindow.ResizeObserver) {
    new uiWindow.ResizeObserver(positionControls).observe(controls);
  }

  pill.addEventListener('mousedown', (e) => e.preventDefault());
  pill.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('.quick-picker')) closeQuickMenu();
  }, true);

  // Dragging support via drag handle or non-control pill area
  pill.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || pill.classList.contains('dragging')) return;
    if ((e.target as Element).closest('button:not(#launcher), .quick-options')) return;
    dragged = false;
    uiWindow.clearTimeout(timer);
    closeQuickMenu();

    const pillRect = pill.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const originLeft = pillRect.left;
    const originTop = pillRect.top;

    pill.classList.add('dragging');

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== e.pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!dragged && Math.hypot(dx, dy) < 3) return;
      if (!dragged) pill.setPointerCapture?.(e.pointerId);
      dragged = true;

      customPillPos = positionDraggedPill(originLeft + dx, originTop + dy);
      positionControls();
    };

    const stopDragging = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== e.pointerId) return;
      pill.classList.remove('dragging');
      if (dragged) {
        savePosition();
        if (hovering && endEvent.pointerType === 'mouse') expand();
        else scheduleCollapse();
      }
      uiWindow.removeEventListener('pointermove', onPointerMove, true);
      uiWindow.removeEventListener('pointerup', stopDragging, true);
      uiWindow.removeEventListener('pointercancel', stopDragging, true);
    };

    uiWindow.addEventListener('pointermove', onPointerMove, true);
    uiWindow.addEventListener('pointerup', stopDragging, true);
    uiWindow.addEventListener('pointercancel', stopDragging, true);
  });

  function resetPosition() {
    customPillPos = null;
    pill.classList.remove('custom-position');
    pill.style.removeProperty('left');
    pill.style.removeProperty('top');
    savePosition();
    updatePillPosition();
  }
  dragHandle.addEventListener('dblclick', resetPosition);
  launcher.addEventListener('dblclick', resetPosition);

  return {
    menus, collapse, hidePill, frameIsActive, isCurrentEditor, mountToolbar, updatePillPosition, schedulePositionUpdate
  };
}

export type Toolbar = ReturnType<typeof createToolbar>;
