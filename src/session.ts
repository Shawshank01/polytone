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
  const state: EditorState = {
    config: await storage.loadConfig(),
    activeInput: null,
    composingInput: null,
    processingInput: null,
    lastRewrite: null
  };
  const view = createView(document);
  const editors = createEditors(window, document, view);
  return { window, document, state, storage, view, editors };
}

export type Session = Awaited<ReturnType<typeof createSession>>;
