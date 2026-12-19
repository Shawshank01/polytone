import { TARGET_LANGUAGES, TONE_PRESETS, type QuickSetting } from '../config';
import type { Session } from '../session';
import { visibleBounds } from './viewport';

export function createMenus(session: Session, updatePillPosition: () => void) {
  const { state, storage, editors } = session;
  const { control, uiDocument, uiWindow, shadow, showToast } = session.view;
  const { isEditableElement } = editors;
  const refreshers: (() => void)[] = [];
  let openQuickMenu: {trigger: HTMLButtonElement; menu: HTMLElement} | null = null;

  function closeQuickMenu(restoreFocus = false) {
    if (!openQuickMenu) return;
    const { trigger, menu } = openQuickMenu;
    openQuickMenu = null;
    trigger.setAttribute('aria-expanded', 'false');
    menu.hidden = true;
    if (restoreFocus) trigger.focus();
  }

  function positionQuickMenu() {
    if (!openQuickMenu) return;
    const { trigger, menu } = openQuickMenu;
    const rect = trigger.getBoundingClientRect();
    const bounds = visibleBounds(uiWindow);
    const below = bounds.bottom - rect.bottom - 14;
    const above = rect.top - bounds.top - 14;
    const placeBelow = menu.scrollHeight <= below || below >= above;
    menu.style.top = placeBelow ? 'calc(100% + 6px)' : 'auto';
    menu.style.bottom = placeBelow ? 'auto' : 'calc(100% + 6px)';
    menu.style.maxHeight = `${Math.max(24, placeBelow ? below : above)}px`;
    const left = Math.min(rect.left, Math.max(8, uiWindow.innerWidth - menu.offsetWidth - 8));
    menu.style.left = `${left - rect.left}px`;
  }

  function saveQuickSetting(key: QuickSetting, value: string) {
    state.config = { ...state.config, [key]: value };
    if (state.activeInput?.isConnected && isEditableElement(state.activeInput)) state.activeInput.focus();
    updatePillPosition();
    storage.saveQuickSetting(key, value).catch(() => showToast('Could not save settings. This change applies to this tab.'));
  }

  function initialiseQuickMenu(id: string, key: QuickSetting, label: string, entries: [string, string][]) {
    const trigger = control<HTMLButtonElement>(id);
    const menu = control(`${id}-menu`);
    const picker = { trigger, menu };

    function updateSelection(value: string, text: string) {
      trigger.textContent = text;
      trigger.setAttribute('aria-label', `${label}: ${text}`);
      for (const choice of menu.querySelectorAll('button')) {
        choice.setAttribute('aria-checked', String(choice.value === value));
      }
    }

    for (const [value, text] of entries) {
      const choice = uiDocument.createElement('button');
      choice.type = 'button';
      choice.value = value;
      choice.textContent = text;
      choice.tabIndex = -1;
      choice.setAttribute('role', 'menuitemradio');
      choice.addEventListener('click', () => {
        updateSelection(value, text);
        closeQuickMenu();
        saveQuickSetting(key, value);
      });
      menu.appendChild(choice);
    }
    const refresh = () => updateSelection(state.config[key], entries.find(([value]) => value === state.config[key])?.[1] ?? state.config[key]);
    refreshers.push(refresh);
    refresh();

    function openMenu() {
      if (openQuickMenu === picker) return;
      closeQuickMenu();
      openQuickMenu = picker;
      trigger.setAttribute('aria-expanded', 'true');
      menu.hidden = false;
      positionQuickMenu();
    }

    trigger.addEventListener('click', (e) => {
      if (openQuickMenu === picker) {
        closeQuickMenu();
        return;
      }
      openMenu();
      if (e.detail === 0 && shadow.activeElement === trigger) {
        menu.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
      }
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.isComposing || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      e.preventDefault();
      e.stopPropagation();
      openMenu();
      const edge = e.key === 'ArrowDown' ? menu.firstElementChild : menu.lastElementChild;
      if (edge instanceof uiWindow.HTMLElement) edge.focus();
    });

    menu.addEventListener('keydown', (e) => {
      if (e.isComposing || !(e.target instanceof uiWindow.Element)) return;
      let next;
      if (e.key === 'ArrowDown') next = e.target.nextElementSibling || menu.firstElementChild;
      if (e.key === 'ArrowUp') next = e.target.previousElementSibling || menu.lastElementChild;
      if (e.key === 'Home') next = menu.firstElementChild;
      if (e.key === 'End') next = menu.lastElementChild;
      if (!(next instanceof uiWindow.HTMLElement)) return;
      e.preventDefault();
      e.stopPropagation();
      next.focus();
    });
  }

  initialiseQuickMenu('quick-lang', 'targetLang', 'Target language', TARGET_LANGUAGES.map((lang) => [lang, lang]));
  initialiseQuickMenu('quick-tone', 'activeTone', 'Preset tone', Object.entries(TONE_PRESETS).map(([key, tone]) => [key, tone.name]));

  return { refresh: () => refreshers.forEach(refresh => refresh()), closeQuickMenu, positionQuickMenu, get openQuickMenu() { return openQuickMenu; } };
}
