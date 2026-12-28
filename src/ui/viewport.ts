// Safari can pan the visible area as well as shrink it when the keyboard opens.
export function visibleBounds(window: Window) {
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  return { top, bottom: top + (viewport?.height ?? window.innerHeight) };
}

// Keep the launcher stationary. Stack the controls vertically on narrow screens.
export function controlsPosition(anchor: DOMRect, width: number, height: number,
  bounds: { left: number; right: number; top: number; bottom: number }) {
  const gap = 4;
  const leftSpace = anchor.left - bounds.left;
  const rightSpace = bounds.right - anchor.right;
  const beside = Math.max(leftSpace, rightSpace) >= width + gap;
  let left = anchor.left + (anchor.width - width) / 2;
  let top = anchor.top + (anchor.height - height) / 2;
  if (beside) {
    left = leftSpace >= rightSpace ? anchor.left - width - gap : anchor.right + gap;
  } else {
    top = anchor.top - bounds.top >= bounds.bottom - anchor.bottom
      ? anchor.top - height - gap : anchor.bottom + gap;
  }
  return {
    left: Math.max(bounds.left, Math.min(left, bounds.right - width)) - anchor.left,
    top: Math.max(bounds.top, Math.min(top, bounds.bottom - height)) - anchor.top
  };
}
