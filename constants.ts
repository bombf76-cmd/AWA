import { VoicePreset } from './types';

export const PRESETS: VoicePreset[] = [
  {
    id: 'news-anchor',
    name: 'News Anchor',
    category: 'Commercial',
    description: 'Clear, authoritative delivery for news and updates.',
    settings: { pitch: 1.0, rate: 1.1, volume: 1.0 }
  },
  {
    id: 'marketing',
    name: 'Marketing/Sales',
    category: 'Commercial',
    description: 'Energetic and persuasive.',
    settings: { pitch: 1.1, rate: 1.2, volume: 1.0 }
  },
  {
    id: 'audiobook',
    name: 'Audiobook',
    category: 'Narrative',
    description: 'Soothing and expressive for long-form content.',
    settings: { pitch: 0.9, rate: 0.9, volume: 1.0 }
  },
  {
    id: 'asmr',
    name: 'ASMR/Whisper',
    category: 'Character',
    description: 'Soft, slow, and intimate.',
    settings: { pitch: 0.6, rate: 0.7, volume: 0.9 } // Pitch lowering simulates whisper in standard TTS
  },
  {
    id: 'child',
    name: 'Child',
    category: 'Character',
    description: 'High-pitched and playful.',
    settings: { pitch: 1.6, rate: 1.1, volume: 1.0 }
  },
  {
    id: 'elderly',
    name: 'Elderly',
    category: 'Character',
    description: 'Slower, slightly lower pitch.',
    settings: { pitch: 0.8, rate: 0.8, volume: 1.0 }
  },
  {
    id: 'poetry',
    name: 'Poetry/Shayari',
    category: 'Narrative',
    description: 'Rhythmic and emotional pause patterns.',
    settings: { pitch: 0.95, rate: 0.85, volume: 1.0 }
  }
];

export const MAX_CHARS = 5000;

// Language script direction mapping
export const RTL_LANGUAGES = ['ar', 'ur', 'he', 'fa', 'ps', 'sd'];

export const SAMPLE_TEXTS = {
  en: "Welcome to AWA Professional Studio. This is a demonstration of our high-fidelity text-to-speech engine.",
  ur: "آوا پروفیشنل اسٹوڈیو میں خوش آمدید۔ یہ ہماری ٹیکسٹ ٹو اسپیچ ٹیکنالوجی کا مظاہرہ ہے۔",
  hi: "اوا प्रोफेशनल स्टूडियो में आपका स्वागत है। यह हमारे टेक्स्ट-टू-स्पीच इंजन का प्रदर्शन है।",
  es: "Bienvenido a AWA Professional Studio. Esta es una demostración de nuestro motor de texto a voz.",
};
