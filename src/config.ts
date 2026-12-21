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
    instruction: 'Rewrite in fluent, idiomatic language that sounds natural to a native speaker of the target language. Preserve the author’s personality, emotional tone, and level of formality. Prefer familiar expressions and natural sentence rhythms. Make minimal changes when the original already reads well.'
  },
  pedantic: {
    name: 'Pedantic & Scholarly',
    instruction: 'Adopt a deliberately pedantic, intellectually rigorous, and erudite academic style. Use precise terminology, sophisticated vocabulary, nuanced distinctions, and carefully structured sentences. Allow a touch of intellectual pretension while maintaining logical clarity and readability. Never invent evidence, references, or factual qualifications.'
  },
  aloof: {
    name: 'Aloof & Minimalist',
    instruction: 'Write with cool detachment, understated confidence, and emotional restraint. Use short, deliberate sentences and economical wording. Remove unnecessary enthusiasm, filler, and embellishment. Convey effortless indifference without becoming hostile or dismissive. Preserve essential details.'
  },
  slang: {
    name: 'Street Slang',
    instruction: 'Rewrite the draft in contemporary, informal slang that sounds natural among friends online in the target language. Go beyond grammar fixes. Restructure sentences and swap stiff or neutral wording for punchy verbs, idioms, and conversational shortcuts. Keep the author’s emotional intensity, including anger, sarcasm, and bluntness. Preserve existing profanity and insults at full strength. Feel free to change the wording and placement of swear words for rhythm. Keep clean drafts clean. Use contractions and intentional fragments where natural. Avoid forced catchphrases and cultural caricatures.'
  },
  sarcastic: {
    name: 'Dry & Sarcastic',
    instruction: 'Rewrite with dry wit, deadpan delivery, subtle irony, and restrained sarcasm. Let the humour emerge through understatement, clever phrasing, and implied contrast. Preserve the author’s actual position and communicative intent. Avoid gratuitous insults, exaggerated mockery, and explaining the joke.'
  },
  professional: {
    name: 'Crisp Professional',
    instruction: 'Write in a concise, polished, and confident professional style. Prioritise clarity, precision, and courteous directness. Use straightforward vocabulary and active voice where appropriate. Eliminate filler, corporate clichés, unnecessary jargon, and excessive politeness. Sound like a competent human colleague.'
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
