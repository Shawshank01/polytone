import { DEFAULT_CONFIG, TARGET_LANGUAGES, TONE_PRESETS, type Config, type QuickSetting } from './config';

export function createStorage() {
  const CONFIG_KEY = 'ai_rewriter_cfg';
  let canPersistConfig =
    typeof GM !== 'undefined' && typeof GM.getValue === 'function' && typeof GM.setValue === 'function';

  async function loadConfig(): Promise<Config> {
    if (!canPersistConfig) return { ...DEFAULT_CONFIG };
    let raw;
    try {
      const [settings, tone, language] = await Promise.all([
        GM.getValue(CONFIG_KEY, null),
        GM.getValue('polytone.activeTone', null),
        GM.getValue('polytone.targetLang', null)
      ]);
      raw = { settings, tone, language };
    } catch {
      // Preserve existing settings if the extension cannot read them.
      canPersistConfig = false;
      return { ...DEFAULT_CONFIG };
    }
    try {
      const parsed: unknown = typeof raw.settings === 'string' ? JSON.parse(raw.settings) : raw.settings;
      const loaded = { ...DEFAULT_CONFIG, ...(typeof parsed === 'object' && parsed) } as Config;
      if (typeof raw.tone === 'string' && Object.hasOwn(TONE_PRESETS, raw.tone)) loaded.activeTone = raw.tone as Config['activeTone'];
      if (typeof raw.language === 'string' && TARGET_LANGUAGES.includes(raw.language)) loaded.targetLang = raw.language;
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

  // Keep quick preferences separate so even simultaneous writes cannot restore credentials.
  function saveQuickSetting(key: QuickSetting, value: string) {
    if (!canPersistConfig) return Promise.resolve();
    const saved = pendingSave.then(() => GM.setValue(`polytone.${key}`, value));
    pendingSave = saved.catch(() => {});
    return saved;
  }

  async function loadPosition() {
    if (!canPersistConfig) return null;
    try {
      const raw = await GM.getValue('polytone.position', null);
      const pos = typeof raw === 'string' ? JSON.parse(raw) : null;
      if (Number.isFinite(pos?.left) && Number.isFinite(pos?.top)) {
        return { left: Number(pos.left), top: Number(pos.top) };
      }
    } catch { /* A missing position should never prevent editing. */ }
    return null;
  }

  function savePosition(position: { left: number; top: number } | null) {
    if (!canPersistConfig) return Promise.resolve();
    const saved = pendingSave.then(() => GM.setValue('polytone.position', JSON.stringify(position)));
    pendingSave = saved.catch(() => {});
    return saved;
  }

  async function checkCurrent(snapshot: Config) {
    if (!canPersistConfig) return;
    await pendingSave;
    const latest = await loadConfig();
    if (!canPersistConfig || Object.keys(DEFAULT_CONFIG).some(key =>
      key !== 'activeTone' && key !== 'targetLang' && latest[key as keyof Config] !== snapshot[key as keyof Config])) {
      throw new Error('Settings changed or are unavailable. Reopen settings and try again.');
    }
  }

  async function saveConfig(cfg: Config, snapshot?: Config) {
    if (snapshot) await checkCurrent(snapshot);
    if (!canPersistConfig) return Promise.resolve();
    const serialized = JSON.stringify(cfg);
    const saved = pendingSave.then(() => GM.setValue(CONFIG_KEY, serialized));
    pendingSave = saved.catch(() => { });
    return saved;
  }

  return { loadPosition, savePosition, loadConfig, saveConfig, saveQuickSetting, checkCurrent, flush: () => pendingSave, get canPersist() { return canPersistConfig; } };
}
