export interface VoicePreset {
  id: string;
  name: string;
  category: 'Commercial' | 'Narrative' | 'Character' | 'Regional';
  settings: {
    pitch: number; // 0.1 to 2.0
    rate: number;  // 0.1 to 3.0
    volume: number; // 0 to 1
  };
  description: string;
}

export interface AppState {
  text: string;
  isPlaying: boolean;
  isPaused: boolean;
  isRecording: boolean;
  selectedVoice: SpeechSynthesisVoice | null;
  settings: {
    pitch: number;
    rate: number;
    volume: number;
  };
  theme: 'light' | 'dark';
  languageFilter: string;
  currentWord: string;
}

export interface RecordedClip {
  id: string;
  url: string;
  name: string;
  duration: number;
  date: Date;
}

export type ExportFormat = 'wav' | 'webm';
