import { DEFAULT_CONFIG, type KeyField } from '../config';
import SHADOW_CSS from './styles.css';

export function createView(document: Document) {
  // Keep editing in the source frame, but render in the page viewport when accessible.
  let uiDocument = document;
  const frameChain: Element[] = [];
  while (uiDocument.defaultView!.frameElement) {
    const frame = uiDocument.defaultView!.frameElement;
    frameChain.push(frame);
    uiDocument = frame.ownerDocument;
  }
  const uiWindow = uiDocument.defaultView!;
  const localFrame = uiWindow !== uiWindow.top;
  const host = uiDocument.createElement('div');
  host.id = 'ai-tone-rewriter-host';
  const shadow = host.attachShadow({ mode: 'closed' });

  function uiElement<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string>, ...children: (Node | string)[]) {
    const element = uiDocument.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    element.append(...children);
    return element;
  }

  function quickPicker(id: string, label: string) {
    const menuId = `${id}-menu`;
    return uiElement('div', { class: 'quick-picker' },
      uiElement('button', {
        class: 'quick-trigger', id, type: 'button', 'aria-haspopup': 'menu',
        'aria-expanded': 'false', 'aria-controls': menuId
      }),
      uiElement('div', { class: 'quick-options', id: menuId, role: 'menu', 'aria-label': label, hidden: '' })
    );
  }

  function settingsField(label: string, control: HTMLElement) {
    return uiElement('div', { class: 'field' }, uiElement('label', { for: control.id }, label), control);
  }

  function textField(id: string, label: string, placeholder: string) {
    return settingsField(label, uiElement('input', { id, type: 'text', placeholder }));
  }

  function keyField(id: string, label: string, configKey: KeyField) {
    return settingsField(label,
      uiElement('button', { class: 'btn-key', type: 'button', id, 'data-config-key': configKey }, 'Enter API key')
    );
  }

  shadow.append(
    uiElement('div', { class: 'dock' },
      uiElement('div', { class: 'toast', id: 'toast', role: 'status' }),
      uiElement('div', { class: 'pill', id: 'pill' },
        uiElement('button', {
          id: 'launcher', type: 'button', 'aria-label': 'Polytone toolbar',
          'aria-controls': 'controls', 'aria-expanded': 'false', title: 'Polytone · Drag to move'
        }, uiElement('span', { 'aria-hidden': 'true' }, '✨')),
        uiElement('div', { class: 'controls', id: 'controls' },
          uiElement('span', { class: 'drag-handle', id: 'drag-handle', title: 'Drag to move (double-click to reset)' }, '⠿'),
          quickPicker('quick-lang', 'Target language'),
          uiElement('div', { class: 'divider' }),
          quickPicker('quick-tone', 'Preset tone'),
          uiElement('button', { class: 'btn-run', id: 'btn-run', 'aria-live': 'polite', type: 'button', title: 'Transform & Polish (Option+J / Alt+J)' }, '✨ Polish'),
          uiElement('button', { id: 'btn-undo', type: 'button', title: 'Undo & Restore Original', 'aria-label': 'Undo & Restore Original' },
            uiElement('span', { class: 'undo-icon', 'aria-hidden': 'true' }, '↩︎')
          ),
          uiElement('button', { id: 'btn-settings', type: 'button', title: 'API & Advanced Settings' }, '⚙️')
        )
      )
    ),
    uiElement('div', { class: 'modal-backdrop', id: 'modal-backdrop' },
      uiElement('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'settings-title' },
        uiElement('h3', { id: 'settings-title' }, 'AI Translation & Tone Settings'),
        uiElement('fieldset', { id: 'settings-fields' },
          settingsField('API Provider', uiElement('select', { id: 'cfg-provider' },
            uiElement('option', { value: 'cohere' }, 'Cohere API (Native v2)'),
            uiElement('option', { value: 'gemini' }, 'Google Gemini API (Native)'),
            uiElement('option', { value: 'vertex' }, 'Vertex AI / Cloud Agent Platform (Gemini)'),
            uiElement('option', { value: 'openai' }, 'OpenAI-Compatible API (OpenAI / DeepSeek / Ollama)')
          )),
          uiElement('div', { id: 'cohere-fields' },
            keyField('cfg-cohere-key', 'Cohere API Key', 'cohereApiKey'),
            textField('cfg-cohere-model', 'Cohere Model', DEFAULT_CONFIG.cohereModel)
          ),
          uiElement('div', { id: 'gemini-fields' },
            keyField('cfg-gemini-key', 'Gemini API Key', 'geminiApiKey'),
            textField('cfg-gemini-model', 'Gemini Model', DEFAULT_CONFIG.geminiModel)
          ),
          uiElement('div', { id: 'vertex-fields' },
            keyField('cfg-vertex-key', 'Vertex AI / Cloud Agent Platform API Key', 'vertexApiKey'),
            textField('cfg-vertex-model', 'Gemini Model', DEFAULT_CONFIG.vertexModel)
          ),
          uiElement('div', { id: 'openai-fields' },
            textField('cfg-openai-url', 'OpenAI-Compatible Base URL', DEFAULT_CONFIG.openaiBaseUrl),
            keyField('cfg-openai-key', 'API Key (if required by your server)', 'openaiApiKey'),
            textField('cfg-openai-model', 'Model Name', DEFAULT_CONFIG.openaiModel)
          ),
          settingsField('Custom Persona Prompt (active when "Custom Persona" is selected)', uiElement('textarea', {
            id: 'cfg-custom-prompt', rows: '2',
            placeholder: 'e.g., Reply in the voice of a Victorian aristocrat with a touch of refined arrogance.'
          })),
          uiElement('label', { class: 'checkbox-row' },
            uiElement('input', { type: 'checkbox', id: 'cfg-intercept-enter' }),
            uiElement('span', {}, 'Polish with Enter')
          ),
          uiElement('label', { class: 'checkbox-row' },
            uiElement('input', { type: 'checkbox', id: 'cfg-always-expanded' }),
            uiElement('span', {}, 'Always expanded')
          ),
          uiElement('div', { class: 'test-status', id: 'test-status', role: 'status' }),
          uiElement('div', { class: 'modal-actions' },
            uiElement('button', { class: 'btn-test', id: 'btn-test', type: 'button' }, 'Test API'),
            uiElement('button', { class: 'btn-cancel', id: 'btn-cancel', type: 'button' }, 'Cancel'),
            uiElement('button', { class: 'btn-save', id: 'btn-save', type: 'button' }, 'Save Settings')
          )
        )
      )
    )
  );

  try {
    const sheet = new uiWindow.CSSStyleSheet();
    sheet.replaceSync(SHADOW_CSS);
    shadow.adoptedStyleSheets = [sheet];
  } catch {
    const styleEl = uiDocument.createElement('style');
    styleEl.textContent = SHADOW_CSS;
    shadow.appendChild(styleEl);
  }
  function control<T extends HTMLElement = HTMLElement>(id: string): T {
    const element = shadow.getElementById(id);
    if (!element) throw new Error(`Missing toolbar control: ${id}`);
    return element as T;
  }

  const pill = control('pill');
  const dragHandle = control('drag-handle');
  const btnRun = control<HTMLButtonElement>('btn-run');
  const btnUndo = control<HTMLButtonElement>('btn-undo');
  const btnSettings = control<HTMLButtonElement>('btn-settings');
  const dock = shadow.querySelector<HTMLElement>('.dock')!;
  const toastEl = control('toast');
  const modalBackdrop = control('modal-backdrop');

  btnUndo.style.display = 'none';

  let toastTimer: number;
  function showToast(msg: string, duration = 3200) {
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.display = 'none';
    }, duration);
  }

  return {
    uiDocument, uiWindow, localFrame, frameChain, host, shadow, uiElement, control,
    launcher: control<HTMLButtonElement>('launcher'), controls: control('controls'),
    pill, dragHandle, btnRun, btnUndo, btnSettings, dock, modalBackdrop, showToast
  };
}

export type View = ReturnType<typeof createView>;
