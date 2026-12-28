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
  alwaysExpanded: false,
  interceptEnter: false
};

export const TONE_PRESETS = {
  natural: {
    name: 'Native & Natural',
    role: 'a native-language copyeditor',
    instruction: 'Rewrite in fluent, idiomatic language that sounds natural to a native speaker of the target language. Preserve the author’s personality, emotional tone, and level of formality. Make minimal changes only when the original already reads well in the target language. Recast awkward phrasing and literal translations using familiar expressions and natural sentence rhythms.'
  },
  pedantic: {
    name: 'Pedantic & Scholarly',
    role: 'an exacting academic writer',
    instruction: 'Recast the argument in a deliberately pedantic, erudite academic style. Restructure sentences to bring out logical relationships and nuanced distinctions already present in the draft. Use precise terminology and allow a touch of intellectual pretension while keeping the reasoning clear. Never invent evidence, references, or factual qualifications.',
    example: [
      'We know it works here. That doesn’t mean it works everywhere.',
      'That it works under these particular conditions does not, in itself, establish its universal applicability.'
    ]
  },
  aloof: {
    name: 'Aloof & Minimalist',
    role: 'a minimalist writer with a detached voice',
    instruction: 'Write with cool detachment and understated confidence. Strip away filler, effusive phrasing, and unnecessary explanations. Use short, deliberate sentences or fragments. Let brevity convey indifference. Keep commitments, deadlines, and genuine concerns intact. Avoid hostility.',
    example: [
      'Oh, I’m totally fine with either place, so go ahead and pick whichever you like!',
      'Either works. You pick.'
    ]
  },
  slang: {
    name: 'Street Slang',
    role: 'a creative rewriter',
    instruction: 'Rewrite the draft in contemporary, informal slang that sounds natural among friends online in the target language. Go beyond grammar fixes. Restructure sentences and swap stiff or neutral wording for punchy verbs, idioms, and conversational shortcuts. Keep the author’s emotional intensity, including anger, sarcasm, and bluntness. Preserve existing profanity and insults at full strength. Feel free to change the wording and placement of swear words for rhythm. Keep clean drafts clean. Use contractions and intentional fragments where natural. Avoid forced catchphrases and cultural caricatures.',
    example: [
      'Why the fuck do they keep sending me these emails after I’ve unsubscribed so many times?',
      'How many fucking times do I gotta hit unsubscribe before they quit blowing up my inbox?'
    ]
  },
  sarcastic: {
    name: 'Dry & Sarcastic',
    role: 'a satirist with a dry sense of humour',
    instruction: 'Rewrite with dry wit and deadpan delivery. Find the irony in the situation and build the sentence around it. Use understatement, a pointed contrast, or a straight-faced observation. Make the author’s actual position clear. Avoid inventing motives, adding personal attacks, or explaining the joke.',
    example: [
      'The app made me sign in again right after I ticked “Remember me”.',
      'I ticked “Remember me” and the app immediately asked me to sign in again. Quite the memory.'
    ]
  },
  professional: {
    name: 'Crisp Professional',
    role: 'a business editor',
    instruction: 'Write with clarity, confidence, and courteous directness. Lead with the main point or request. Group related details and make any stated action, owner, and deadline easy to identify. Use plain language and active voice where appropriate. Cut filler and corporate clichés. Preserve the original urgency and level of commitment.'
  },
  custom: {
    name: 'Custom Persona',
    role: 'a versatile writer',
    instruction: 'Follow the supplied persona for voice, vocabulary, rhythm, and structure. Rephrase and reorganise as freely as the persona calls for while respecting the shared accuracy and translation rules.'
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
