export type Config = Omit<typeof DEFAULT_CONFIG, 'provider' | 'activeTone'> & {
  provider: 'cohere' | 'gemini' | 'vertex' | 'openai';
  activeTone: keyof typeof TONE_PRESETS;
};
export type KeyField = Extract<keyof Config, `${string}ApiKey`>;
export type QuickSetting = 'activeTone' | 'targetLang';

export const DEFAULT_CONFIG = {
  provider: 'cohere' as const, // 'cohere' | 'gemini' | 'vertex' | 'openai'
  cohereApiKey: '',
  cohereModel: 'command-a-plus-05-2026',
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  vertexApiKey: '',
  vertexModel: 'gemini-3.8-flash',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiApiKey: '',
  openaiModel: 'gpt-6-luna',
  targetLang: 'English',
  activeTone: 'natural' as const,
  customTonePrompt: '',
  interceptEnter: false
};

export const TONE_PRESETS = {
  natural: {
    name: 'Native & Natural',
    instruction: 'Fix all grammar/spelling errors and rewrite so it sounds completely natural, idiomatic, and effortless, like an educated native speaker.'
  },
  pedantic: {
    name: 'Pedantic & Scholarly',
    instruction: 'Fix grammar and rewrite in an overly pedantic, hyper-academic, erudite tone. Use precise, formal vocabulary, complex subordinate clauses, and scholarly nuance.'
  },
  aloof: {
    name: 'Aloof & Minimalist',
    instruction: 'Fix grammar and rewrite in an aloof, detached, minimalist, and coolly unbothered tone. Keep it concise, understated, and devoid of excessive enthusiasm or exclamation marks.'
  },
  slang: {
    name: 'Street Slang',
    instruction: 'Fix grammar errors while rewriting with authentic, current native street slang, casual contractions, and colloquialisms used in everyday online chat.'
  },
  sarcastic: {
    name: 'Dry & Sarcastic',
    instruction: 'Fix grammar and rewrite with sharp wit, dry irony, and subtle biting sarcasm while keeping the underlying core message intact.'
  },
  professional: {
    name: 'Crisp Professional',
    instruction: 'Fix grammar and rewrite in a polished, crisp, executive workplace tone that is polite, clear, and assertive without sounding robotic.'
  },
  custom: {
    name: 'Custom Persona',
    instruction: ''
  }
};

// Shared by Command A+ and Gemini text models. Keep both Chinese script options.
export const TARGET_LANGUAGES = [
  'English',
  '日本語',
  '简体中文',
  '繁體中文',
  'Español',
  'Français',
  'Deutsch',
  '한국어',
  'Arabic',
  'Bengali',
  'Bulgarian',
  'Catalan',
  'Croatian',
  'Czech',
  'Danish',
  'Dutch',
  'Estonian',
  'Filipino (Tagalog)',
  'Finnish',
  'Greek',
  'Hebrew',
  'Hindi',
  'Hungarian',
  'Icelandic',
  'Indonesian',
  'Irish',
  'Italian',
  'Latvian',
  'Lithuanian',
  'Malay',
  'Maltese',
  'Norwegian',
  'Persian',
  'Polish',
  'Portuguese',
  'Punjabi',
  'Romanian',
  'Russian',
  'Serbian',
  'Slovak',
  'Slovenian',
  'Swedish',
  'Tamil',
  'Telugu',
  'Thai',
  'Turkish',
  'Ukrainian',
  'Urdu',
  'Vietnamese'
];
