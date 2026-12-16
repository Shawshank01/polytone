import { DEFAULT_CONFIG, TARGET_LANGUAGES, TONE_PRESETS, type Config } from './config';

export function createStorage() {
  const CONFIG_KEY = 'ai_rewriter_cfg';
  let canPersistConfig =
    typeof GM !== 'undefined' && typeof GM.getValue === 'function' && typeof GM.setValue === 'function';

  async function loadConfig(): Promise<Config> {
    if (!canPersistConfig) return { ...DEFAULT_CONFIG };
    let raw;
    try {
      raw = await GM.getValue(CONFIG_KEY, null);
    } catch {
      // Preserve existing settings if the extension cannot read them.
      canPersistConfig = false;
      return { ...DEFAULT_CONFIG };
    }
    try {
      const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const loaded = { ...DEFAULT_CONFIG, ...(typeof parsed === 'object' && parsed) } as Config;
      for (const [key, value] of Object.entries(DEFAULT_CONFIG)) {
        if (typeof loaded[key as keyof Config] !== typeof value) Object.assign(loaded, { [key]: value });
      }
      if (!['cohere', 'gemini', 'vertex', 'openai'].includes(loaded.provider)) loaded.provider = DEFAULT_CONFIG.provider;
      if (!TARGET_LANGUAGES.includes(loaded.targetLang)) loaded.targetLang = DEFAULT_CONFIG.targetLang;
      if (!Object.prototype.hasOwnProperty.call(TONE_PRESETS, loaded.activeTone)) {
        loaded.activeTone = DEFAULT_CONFIG.activeTone;
      }
      return loaded;
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  let pendingSave = Promise.resolve();

  function saveConfig(cfg: Config) {
    if (!canPersistConfig) return Promise.resolve();
    const serialized = JSON.stringify(cfg);
    const saved = pendingSave.then(() => GM.setValue(CONFIG_KEY, serialized));
    pendingSave = saved.catch(() => { });
    return saved;
  }

  return { loadConfig, saveConfig, get canPersist() { return canPersistConfig; } };
}
