// Safari can pan the visible area as well as shrink it when the keyboard opens.
export function visibleBounds(window: Window) {
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  return { top, bottom: top + (viewport?.height ?? window.innerHeight) };
}
