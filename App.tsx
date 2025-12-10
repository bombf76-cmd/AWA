import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, Pause, Square, Download, Mic, Settings, Volume2, 
  Gauge, Activity, Languages, Save, Trash2, Mic2, FileAudio,
  Moon, Sun, ChevronDown, Check, AlertCircle, Share2
} from 'lucide-react';
import { Visualizer } from './components/Visualizer';
import { PRESETS, RTL_LANGUAGES, SAMPLE_TEXTS, MAX_CHARS } from './constants';
import { AppState, VoicePreset, RecordedClip } from './types';

// Utility components defined inline to meet single-file component logical grouping for the output
const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }> = 
  ({ children, variant = 'primary', className = '', ...props }) => {
    const base = "px-4 py-2 rounded-lg font-medium transition-all duration-200 flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed";
    const variants = {
      primary: "bg-primary hover:bg-primary-dark text-white focus:ring-primary",
      secondary: "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white hover:bg-slate-300 dark:hover:bg-slate-600 focus:ring-slate-500",
      ghost: "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800",
      danger: "bg-red-500 hover:bg-red-600 text-white focus:ring-red-500"
    };
    return <button className={`${base} ${variants[variant]} ${className}`} {...props}>{children}</button>;
};

const Slider: React.FC<{ 
  label: string; 
  value: number; 
  min: number; 
  max: number; 
  step: number; 
  onChange: (val: number) => void; 
  unit?: string 
}> = ({ label, value, min, max, step, onChange, unit = '' }) => (
  <div className="mb-4">
    <div className="flex justify-between mb-1">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{label}</span>
      <span className="text-xs font-mono text-primary font-bold">{value.toFixed(1)}{unit}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-primary"
    />
  </div>
);

const App: React.FC = () => {
  // --- State ---
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [text, setText] = useState<string>(SAMPLE_TEXTS.en);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [filteredVoices, setFilteredVoices] = useState<SpeechSynthesisVoice[]>([]);
  
  const [state, setState] = useState<AppState>({
    text: '',
    isPlaying: false,
    isPaused: false,
    isRecording: false,
    selectedVoice: null,
    settings: { pitch: 1.0, rate: 1.0, volume: 1.0 },
    theme: 'dark',
    languageFilter: 'all',
    currentWord: '',
  });

  const [clips, setClips] = useState<RecordedClip[]>([]);
  const [showExportModal, setShowExportModal] = useState(false);
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);

  // Refs
  const synth = useRef<SpeechSynthesis>(window.speechSynthesis);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const textInputRef = useRef<HTMLTextAreaElement>(null);

  // --- Initialization ---
  useEffect(() => {
    // Theme initialization
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark');
    }

    // Voice loading
    const loadVoices = () => {
      const available = synth.current.getVoices();
      setVoices(available);
      
      // Default selection (prefer Google/Microsoft premium voices if available)
      const defaultVoice = available.find(v => v.default) || available[0];
      if (defaultVoice) {
        setState(s => ({ ...s, selectedVoice: defaultVoice }));
      }
    };

    loadVoices();
    if (synth.current.onvoiceschanged !== undefined) {
      synth.current.onvoiceschanged = loadVoices;
    }

    return () => {
      synth.current.cancel();
    };
  }, []);

  useEffect(() => {
    document.documentElement.className = theme;
  }, [theme]);

  // Filtering Voices
  useEffect(() => {
    if (state.languageFilter === 'all') {
      setFilteredVoices(voices);
    } else {
      setFilteredVoices(voices.filter(v => v.lang.startsWith(state.languageFilter)));
    }
  }, [state.languageFilter, voices]);

  // --- Logic ---

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setState(prev => ({ ...prev, isRecording: false }));
  }, []);

  const handleSpeak = () => {
    if (state.isPaused) {
      synth.current.resume();
      setState(prev => ({ ...prev, isPlaying: true, isPaused: false }));
      return;
    }

    if (synth.current.speaking) {
      synth.current.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(text);
    
    if (state.selectedVoice) {
      utterance.voice = state.selectedVoice;
    }
    
    utterance.pitch = state.settings.pitch;
    utterance.rate = state.settings.rate;
    utterance.volume = state.settings.volume;

    utterance.onstart = () => {
      setState(prev => ({ ...prev, isPlaying: true, isPaused: false }));
    };

    utterance.onend = () => {
      setState(prev => ({ ...prev, isPlaying: false, isPaused: false, currentWord: '' }));
      // Important: Check current state ref or simple global flag if state is stale, 
      // but here we check state directly which might be stale in closure. 
      // However, since recording logic is tied to this specific flow, we call stop if it was intended to record.
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        stopRecording();
      }
    };

    utterance.onboundary = (event) => {
      if (event.name === 'word') {
        const charIndex = event.charIndex;
        const charLength = event.charLength || text.substring(charIndex).indexOf(' ');
        const word = text.substring(charIndex, charIndex + (charLength > 0 ? charLength : 5));
        setState(prev => ({ ...prev, currentWord: word }));
      }
    };

    utterance.onerror = (e) => {
      console.error(e);
      setState(prev => ({ ...prev, isPlaying: false, isPaused: false }));
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        stopRecording();
      }
    };

    utteranceRef.current = utterance;
    synth.current.speak(utterance);
  };

  const handlePause = () => {
    if (synth.current.speaking) {
      synth.current.pause();
      setState(prev => ({ ...prev, isPlaying: false, isPaused: true }));
    }
  };

  const handleStop = () => {
    synth.current.cancel();
    setState(prev => ({ ...prev, isPlaying: false, isPaused: false, currentWord: '' }));
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      stopRecording();
    }
  };

  const applyPreset = (preset: VoicePreset) => {
    setState(prev => ({
      ...prev,
      settings: preset.settings
    }));
  };

  const handleLanguageChange = (langCode: string) => {
    setState(prev => ({ ...prev, languageFilter: langCode }));
    // Auto-select first voice of that language
    const firstVoice = voices.find(v => v.lang.startsWith(langCode));
    if (firstVoice) {
      setState(prev => ({ ...prev, selectedVoice: firstVoice }));
    }
    // Set sample text
    const sample = SAMPLE_TEXTS[langCode as keyof typeof SAMPLE_TEXTS];
    if (sample) setText(sample);
  };

  // --- Recording Logic (The "Professional" Workaround for Export) ---
  const startRecording = async () => {
    if (!text.trim()) {
      alert("Please enter text to export.");
      return;
    }

    try {
      // Get supported mime type
      let mimeType = '';
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4';
      }

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser" }, 
        audio: { 
          echoCancellation: false, 
          noiseSuppression: false, 
          autoGainControl: false,
          sampleRate: 44100
        }
      });
      
      setAudioStream(stream);

      // Check if user shared audio
      if (stream.getAudioTracks().length === 0) {
        alert("Please ensure you check 'Share tab audio' in the browser dialog. Without it, silence will be recorded.");
        stream.getTracks().forEach(t => t.stop());
        setAudioStream(null);
        return;
      }

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blobType = mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: blobType });
        const url = URL.createObjectURL(audioBlob);
        
        // Sanitize timestamp for filename
        const now = new Date();
        const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
        
        const newClip: RecordedClip = {
          id: Date.now().toString(),
          url,
          name: `AWA-Recording-${timestamp}`,
          duration: 0,
          date: now
        };
        setClips(prev => [newClip, ...prev]);
        
        // Stop stream tracks
        stream.getTracks().forEach(track => track.stop());
        setAudioStream(null);
        setState(s => ({ ...s, isRecording: false }));
      };

      recorder.start();
      setState(s => ({ ...s, isRecording: true }));
      
      // Auto-start speaking after a brief delay to ensure recorder is active
      setTimeout(() => handleSpeak(), 1000);

    } catch (err) {
      console.error("Error starting recording:", err);
      // Don't alert if user cancelled selection
      if (err instanceof DOMException && err.name !== 'NotAllowedError') {
         alert("Could not start recording. Please try again.");
      }
    }
  };

  // --- UI Helpers ---
  const isRTL = RTL_LANGUAGES.some(lang => state.selectedVoice?.lang.startsWith(lang));
  
  return (
    <div className={`min-h-screen flex flex-col font-sans ${theme === 'dark' ? 'bg-dark-bg text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
      
      {/* Header */}
      <header className="h-16 border-b border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface flex items-center justify-between px-6 sticky top-0 z-20 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-bold font-heading text-lg">
            A
          </div>
          <h1 className="font-heading font-bold text-xl tracking-tight">AWA <span className="text-primary font-normal">Studio</span></h1>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-dark-bg px-3 py-1.5 rounded-full border border-slate-200 dark:border-dark-border">
            <Activity size={14} className={state.isPlaying ? "text-green-500 animate-pulse" : ""} />
            {state.isPlaying ? "Processing Audio" : "Ready"}
          </div>
          <button 
            onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden h-[calc(100vh-64px)]">
        
        {/* Left Sidebar: Controls */}
        <aside className="w-full lg:w-80 border-r border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface flex flex-col overflow-y-auto z-10 custom-scrollbar">
          <div className="p-6 space-y-8">
            
            {/* Voice Selection */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                  <Mic2 size={14} /> Voice Engine
                </h2>
                <div className="flex gap-1">
                   {/* Language Filter Shortcut */}
                   <select 
                     className="text-xs bg-slate-100 dark:bg-slate-800 border-none rounded px-2 py-1 outline-none"
                     value={state.languageFilter}
                     onChange={(e) => handleLanguageChange(e.target.value)}
                   >
                     <option value="all">All Langs</option>
                     <option value="en">English</option>
                     <option value="ur">Urdu (PK)</option>
                     <option value="hi">Hindi (IN)</option>
                     <option value="ar">Arabic</option>
                     <option value="es">Spanish</option>
                   </select>
                </div>
              </div>
              
              <div className="relative">
                <select 
                  className="w-full bg-slate-50 dark:bg-dark-bg border border-slate-200 dark:border-dark-border rounded-lg p-3 text-sm appearance-none outline-none focus:ring-2 focus:ring-primary truncate pr-8"
                  value={state.selectedVoice?.name || ''}
                  onChange={(e) => {
                    const voice = voices.find(v => v.name === e.target.value);
                    if(voice) setState(s => ({...s, selectedVoice: voice}));
                  }}
                >
                  {filteredVoices.map(v => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} className="absolute right-3 top-3.5 text-slate-400 pointer-events-none" />
              </div>
            </section>

            {/* Presets */}
            <section>
              <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Settings size={14} /> Style Presets
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {PRESETS.map(preset => (
                  <button
                    key={preset.id}
                    onClick={() => applyPreset(preset)}
                    className="text-xs text-left px-3 py-2 rounded-md bg-slate-50 dark:bg-dark-bg border border-slate-200 dark:border-dark-border hover:border-primary dark:hover:border-primary transition-all group"
                  >
                    <div className="font-medium group-hover:text-primary">{preset.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{preset.category}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* Fine Tuning */}
            <section>
              <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Gauge size={14} /> Fine Tuning
              </h2>
              <Slider 
                label="Speaking Rate" 
                value={state.settings.rate} 
                min={0.25} max={3.0} step={0.05} 
                onChange={(v) => setState(s => ({ ...s, settings: { ...s.settings, rate: v }}))}
                unit="x"
              />
              <Slider 
                label="Pitch" 
                value={state.settings.pitch} 
                min={0.1} max={2.0} step={0.1} 
                onChange={(v) => setState(s => ({ ...s, settings: { ...s.settings, pitch: v }}))}
              />
              <Slider 
                label="Volume" 
                value={state.settings.volume} 
                min={0} max={1} step={0.1} 
                onChange={(v) => setState(s => ({ ...s, settings: { ...s.settings, volume: v }}))}
                unit="%"
              />
            </section>
          </div>
        </aside>

        {/* Center: Editor & Visualization */}
        <section className="flex-1 flex flex-col bg-slate-50 dark:bg-dark-bg relative overflow-hidden">
          
          {/* Visualizer Area */}
          <div className="h-32 bg-white dark:bg-dark-surface border-b border-slate-200 dark:border-dark-border p-4 flex items-center justify-center relative">
             <Visualizer isActive={state.isPlaying || state.isRecording} stream={audioStream} color="#2563eb" />
             {/* Overlay Info */}
             {state.currentWord && (
               <div className="absolute top-2 right-4 bg-primary/10 text-primary px-3 py-1 rounded-full text-xs font-mono">
                 {state.currentWord}
               </div>
             )}
          </div>

          {/* Text Editor */}
          <div className="flex-1 p-6 relative">
             <div className="h-full bg-white dark:bg-dark-surface rounded-xl shadow-sm border border-slate-200 dark:border-dark-border flex flex-col relative overflow-hidden">
                <div className="px-4 py-2 border-b border-slate-200 dark:border-dark-border bg-slate-50 dark:bg-dark-bg/50 flex justify-between items-center text-xs text-slate-500">
                  <span className="font-mono">EDITOR</span>
                  <span className={`${text.length > MAX_CHARS ? 'text-red-500' : ''}`}>
                    {text.length} / {MAX_CHARS} chars
                  </span>
                </div>
                <textarea
                  ref={textInputRef}
                  className={`flex-1 w-full p-6 bg-transparent border-none resize-none focus:ring-0 text-lg leading-relaxed outline-none ${isRTL ? 'font-urdu rtl-text text-xl' : 'font-sans'}`}
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
                  placeholder="Enter your text here..."
                  dir={isRTL ? 'rtl' : 'ltr'}
                  spellCheck={false}
                />
                
                {/* Floating Action Bar */}
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-white dark:bg-slate-800 p-2 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700">
                  {state.isPlaying ? (
                     <Button variant="secondary" onClick={handlePause} className="rounded-xl w-12 h-12">
                       <Pause size={24} fill="currentColor" />
                     </Button>
                  ) : (
                    <Button variant="primary" onClick={handleSpeak} className="rounded-xl w-12 h-12 shadow-lg shadow-primary/30">
                      <Play size={24} fill="currentColor" className="ml-1" />
                    </Button>
                  )}
                  
                  <Button variant="ghost" onClick={handleStop} className="rounded-xl w-12 h-12">
                    <Square size={20} fill="currentColor" />
                  </Button>

                  <div className="w-px h-8 bg-slate-200 dark:bg-slate-600 mx-1"></div>

                  <Button 
                    variant={state.isRecording ? "danger" : "secondary"} 
                    onClick={state.isRecording ? stopRecording : startRecording}
                    className={`rounded-xl h-12 px-4 relative overflow-hidden ${state.isRecording ? 'animate-pulse' : ''}`}
                    title="Record System Audio (Export)"
                  >
                    {state.isRecording ? (
                      <>
                        <Square size={16} className="mr-2" /> Stop Rec
                      </>
                    ) : (
                       <>
                        <Mic size={18} className="mr-2" /> Export
                       </>
                    )}
                  </Button>
                </div>
             </div>
          </div>
        </section>

        {/* Right Sidebar: Library & Exports */}
        <aside className="w-full lg:w-72 border-l border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface flex flex-col z-10">
           <div className="p-4 border-b border-slate-200 dark:border-dark-border">
             <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
               <FileAudio size={16} className="text-primary" /> Audio Library
             </h2>
             <p className="text-xs text-slate-500 mt-1">Recorded clips ready for download.</p>
           </div>
           
           <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
             {clips.length === 0 ? (
               <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center space-y-3 opacity-60">
                 <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                   <Download size={20} />
                 </div>
                 <p className="text-sm">No recordings yet.<br/>Use "Export" to record system audio.</p>
               </div>
             ) : (
               <div className="space-y-3">
                 {clips.map(clip => (
                   <div key={clip.id} className="bg-slate-50 dark:bg-dark-bg border border-slate-200 dark:border-dark-border rounded-lg p-3 hover:border-primary transition-colors group">
                     <div className="flex justify-between items-start mb-2">
                       <h3 className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate pr-2">{clip.name}</h3>
                       <button 
                         onClick={() => setClips(c => c.filter(x => x.id !== clip.id))}
                         className="text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                       >
                         <Trash2 size={14} />
                       </button>
                     </div>
                     <div className="flex items-center justify-between mt-2">
                        <span className="text-xs text-slate-500 font-mono">
                           {clip.url.includes('mp4') ? 'MP4' : 'WEBM'}
                        </span>
                        <a 
                          href={clip.url} 
                          download={`${clip.name}.${clip.url.includes('mp4') ? 'mp4' : 'webm'}`}
                          className="flex items-center gap-1 text-xs bg-primary/10 text-primary hover:bg-primary hover:text-white px-2 py-1 rounded transition-colors"
                        >
                          <Download size={12} /> Save
                        </a>
                     </div>
                   </div>
                 ))}
               </div>
             )}
           </div>

           {/* Info Footer */}
           <div className="p-4 bg-slate-50 dark:bg-dark-bg border-t border-slate-200 dark:border-dark-border text-[10px] text-slate-400 text-center">
             AWA Studio Pro v1.0.0 <br/>
             Offline Capable • Browser Engine
           </div>
        </aside>

      </main>

      {/* Recording Instructions Modal (Conditional) */}
      {!state.isPlaying && !state.isRecording && !audioStream && (
        <div className="hidden">
          {/* This is just a logical placeholder, we show alerts via native UI for simplicity in this demo */}
        </div>
      )}

    </div>
  );
};

export default App;