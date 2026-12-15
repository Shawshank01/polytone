# polytone

**AI Input Polisher & Tone Rewriter** (`polytone.user.js`) is a lightweight browser userscript that attaches a floating Shadow DOM toolbar to web input fields (`<input>`, `<textarea>`, and rich-text `contenteditable` editors such as X/Twitter, Facebook, and Mastodon). With one click or shortcut, it detects your input language, translates or fixes grammar, and rewrites the text in your chosen tone using your preferred AI API.

## Features

- **Multiple AI Providers**
  - **Cohere** (Native v2 API, default: `command-a-plus-05-2026`)
  - **Google Gemini** (Developer API, default: `gemini-3.5-flash-lite`)
  - **Vertex AI / Cloud Agent Platform** (Gemini API-key endpoint, default: `gemini-3.8-flash`)
  - **OpenAI-Compatible** (OpenAI, DeepSeek, Ollama, etc., default: `gpt-6-luna`)
- **Tone Presets & Custom Persona**: Choose from *Native & Natural*, *Pedantic & Scholarly*, *Aloof & Minimalist*, *Street Slang*, *Dry & Sarcastic*, *Crisp Professional*, or define your own *Custom Persona* prompt.
- **Target Languages** — Choose from the 48 languages shared by Cohere Command A+ and Gemini text models. [Cohere Command A+ languages](https://docs.cohere.com/v2/changelog/command-a-plus-05-2026) · [Gemini language support](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/google-models#language-support)
- **Keyboard Workflow**: Press `Option+J` (macOS) or `Alt+J` (Windows/Linux) to rewrite in place. Enable **Polish with Enter** if you also want `Enter` to send the draft to your AI provider for polishing. With the option off, `Enter` works as usual on the site.

## Installation

### Tampermonkey (Chrome, Edge, Firefox, Safari)

1. Install the [**Tampermonkey**](https://www.tampermonkey.net/) browser extension.
2. Click the direct install link: [https://raw.githubusercontent.com/Shawshank01/polytone/main/polytone.user.js](https://raw.githubusercontent.com/Shawshank01/polytone/main/polytone.user.js).
   Tampermonkey will detect the `.user.js` metadata and prompt you to click **Install** (and keep it updated via `@updateURL` / `@downloadURL`).

### Userscripts (Safari on macOS / iOS)

1. Install the [**Userscripts**](https://apps.apple.com/us/app/userscripts/id1463298887) app/extension for Safari and enable it in **Safari → Settings → Extensions** (granting access to websites).
2. Open [https://raw.githubusercontent.com/Shawshank01/polytone/main/polytone.user.js](https://raw.githubusercontent.com/Shawshank01/polytone/main/polytone.user.js) in Safari and click the Userscripts extension toolbar icon to install it.

## Usage

1. Click into a supported text field or rich-text editor. The toolbar appears at the bottom center of the page. Drag the handle to move it, or double-click the handle to reset its position.
2. Click **⚙️** to open **AI Translation & Tone Settings**. Choose a provider. Use **Enter API key** or **Change API key** if you need to add or update a key, then click **Save Settings**. When your userscript manager provides private storage, settings are saved across sites. Otherwise they last until you reload or close the page.
3. Pick your target language and tone from the floating toolbar, type your text, and click **✨ Polish** (or press `Option+J` / `Alt+J`).
4. Review the polished text and use the site's Send or Submit control when ready. Click Polytone's **Undo & Restore Original** button to restore the original text before making any further edits. The browser's native undo history may omit rich-text rewrites.

For an OpenAI-compatible server, enter the full HTTP or HTTPS base URL and select a model served at that endpoint. Leave the API key blank if the server accepts unauthenticated requests.

For Vertex AI, see the [API key setup guide for personal and organization accounts](VERTEX_AI_API_KEY.md).
