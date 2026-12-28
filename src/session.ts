import { createStorage } from './storage';
import { createView } from './ui/view';
import { createEditors, type Editor } from './editors';
import type { Config } from './config';

interface EditorState {
  config: Config;
  activeInput: Editor | null;
  composingInput: Editor | null;
  processingInput: Editor | null;
  lastRewrite: { input: Editor; original: string; result: string } | null;
}

// Mutable state belongs to the source document, even when the toolbar lives in a parent.
export async function createSession(window: Window & typeof globalThis, document: Document) {
  const storage = createStorage();
  const [config, position] = await Promise.all([storage.loadConfig(), storage.loadPosition()]);
  const state: EditorState = {
    config,
    activeInput: null,
    composingInput: null,
    processingInput: null,
    lastRewrite: null
  };
  const view = createView(document);
  const editors = createEditors(window, document, view);
  async function refreshConfig() {
    if (!storage.canPersist) return true;
    const previous = state.config;
    await storage.flush();
    const latest = await storage.loadConfig();
    if (state.config !== previous) return false;
    if (!storage.canPersist) {
      view.showToast('Settings unavailable. Reload before using saved credentials.');
    }
    state.config = latest;
    return storage.canPersist;
  }
  return { window, document, position, state, storage, view, editors, refreshConfig };
}

export type Session = Awaited<ReturnType<typeof createSession>>;
