// ==UserScript==
// @name         AI Input Polisher & Tone Rewriter
// @namespace    https://github.com/Shawshank01/polytone
// @homepageURL  https://github.com/Shawshank01/polytone
// @supportURL   https://github.com/Shawshank01/polytone/issues
// @updateURL    https://raw.githubusercontent.com/Shawshank01/polytone/main/polytone.user.js
// @downloadURL  https://raw.githubusercontent.com/Shawshank01/polytone/main/polytone.user.js
// @version      0.5.0
// @description  A lightweight script for browsers that translates, fixes grammar, and rewrites text in any web input box with customisable tones with AI APIs.
// @match        *://*/*
// @grant        GM.xmlHttpRequest
// @grant        GM.setValue
// @grant        GM.getValue
// @connect      generativelanguage.googleapis.com
// @connect      aiplatform.googleapis.com
// @connect      api.openai.com
// @connect      api.cohere.com
// @connect      *
// @sandbox      DOM
// @inject-into  content
// @run-at       document-end
// ==/UserScript==

import { watchFrames } from './frames';
import { createSession } from './session';
import { createToolbar } from './ui/toolbar';
import { bindSettings } from './ui/settings';
import { bindRewrite } from './rewrite';
import { bindEvents } from './events';
import { bindFinancialTimes } from './integrations/financial-times';

async function initPolytone(window: Window & typeof globalThis, document: Document) {
  // A userscript manager may also inject directly into a frame we discovered.
  const probe = 'polytone:initialized';
  if (!document.dispatchEvent(new Event(probe, { cancelable: true }))) return;
  document.addEventListener(probe, (event) => event.preventDefault());

  watchFrames(window, document, initPolytone);
  const session = await createSession(window, document);
  const toolbar = createToolbar(session);
  const settings = bindSettings(session, toolbar);
  const rewrite = bindRewrite(session, toolbar);
  const events = bindEvents(session, toolbar, settings, rewrite);
  bindFinancialTimes(session, toolbar, events.activateEditor);
  if (toolbar.frameIsActive()) events.syncEditorFocus();
}

void initPolytone(window, document);
