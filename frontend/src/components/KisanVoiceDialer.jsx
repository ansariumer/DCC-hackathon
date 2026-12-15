import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Send, Loader2, RefreshCw, AlertCircle } from 'lucide-react';

const API_VOICE_TURN_URL = 'http://127.0.0.1:8000/api/voice/turn';

const LANGUAGE_CONFIG = {
  'hi-IN': {
    shortCode: 'hi',
    greeting:
      'नमस्ते! मैं आपका किसान सहायक हूँ। PM-Kisan, NPCI सीडिंग या किसी भी योजना के बारे में बोलकर या लिखकर पूछें।',
    micLabel: 'बोलें (Mic)',
    stopLabel: 'बंद करें',
    placeholder: 'हिंदी, मराठी या अंग्रेज़ी में अपना प्रश्न लिखें...',
    sendLabel: 'भेजें',
    loadingText: 'किसान सहायक से उत्तर प्राप्त किया जा रहा है...',
    quickPrompts: [
      'Mujhe PM Kisan ka paisa nahi aaya',
      'MahaDBT छात्रवृत्ति DDO स्तर पर 42 दिन से रुकी है',
      'I am a 20 years old OBC student in Maharashtra with 120000 income',
    ],
  },
  'mr-IN': {
    shortCode: 'mr',
    greeting:
      'नमस्कार! मी तुमचा किसान सहाय्यक आहे. PM-Kisan, NPCI सीडिंग किंवा कोणत्याही योजनेबद्दल बोलून किंवा टाइप करून विचारा.',
    micLabel: 'बोला (Mic)',
    stopLabel: 'थांबवा',
    placeholder: 'मराठी, हिंदी किंवा इंग्रजीमध्ये तुमचा प्रश्न टाइप करा...',
    sendLabel: 'पाठवा',
    loadingText: 'किसान सहाय्यकाकडून माहिती आणत आहे...',
    quickPrompts: [
      'माझे PM Kisan चे पैसे आले नाहीत',
      'MahaDBT शिष्यवृत्ती DDO स्तरावर ४२ दिवसांपासून अडकली आहे',
      'मी महाराष्ट्रातील २० वर्षांचा OBC विद्यार्थी आहे, उत्पन्न 120000 आहे',
    ],
  },
  'en-IN': {
    shortCode: 'en',
    greeting:
      'Hello! I am your Kisan Sahayak assistant. Ask by voice or text about PM-Kisan, NPCI seeding, or welfare scheme eligibility.',
    micLabel: 'Speak (Mic)',
    stopLabel: 'Stop',
    placeholder: 'Type your question in Hindi, Marathi, or English...',
    sendLabel: 'Send',
    loadingText: 'Fetching guidance from Kisan Sahayak...',
    quickPrompts: [
      'Mujhe PM Kisan ka paisa nahi aaya',
      'MahaDBT scholarship stuck at DDO stage for 42 days',
      'I am a 20 years old OBC student in Maharashtra with 120000 income',
    ],
  },
};

const SPEECH_ERROR_MESSAGES = {
  network:
    'Browser speech recognition could not connect to the speech server (network error). Please type your question below in Hindi, Marathi, or English, or pick a quick sample prompt.',
  'not-allowed':
    'Microphone permission was blocked. Please allow microphone access or type your question below in Hindi, Marathi, or English.',
  'service-not-allowed':
    'Speech recognition service is unavailable in this browser. Please type your question below or click a quick sample prompt.',
  'no-speech':
    'No speech was detected. Try speaking closer to the mic, or type your question below.',
  aborted:
    'Voice capture stopped. You can press Speak again or type your question below.',
};

const KisanVoiceDialer = () => {
  const [language, setLanguage] = useState('hi-IN');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inputText, setInputText] = useState('');
  const [speechNotice, setSpeechNotice] = useState('');
  const [history, setHistory] = useState([]);

  const recognitionRef = useRef(null);
  const sessionIdRef = useRef(`kisan-${Math.random().toString(36).slice(2, 10)}`);
  const isComposingRef = useRef(false);
  const languageRef = useRef(language);
  languageRef.current = language;

  const activeConfig = LANGUAGE_CONFIG[language] || LANGUAGE_CONFIG['hi-IN'];

  useEffect(() => {
    const SpeechRecognition =
      typeof window !== 'undefined'
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRecognition) {
      recognitionRef.current = null;
      return undefined;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = language;

    recognition.onresult = (event) => {
      let interim = '';
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalTranscript += chunk;
        } else {
          interim += chunk;
        }
      }
      if (interim) {
        setInputText(interim);
      }
      if (finalTranscript.trim()) {
        setSpeechNotice('');
        setInputText('');
        submitVoiceMessage(finalTranscript.trim(), language);
      }
    };

    recognition.onerror = (event) => {
      const code = event?.error || 'unknown';
      console.warn('Speech recognition error:', code);
      setIsListening(false);
      setIsSubmitting(false);
      setSpeechNotice(
        SPEECH_ERROR_MESSAGES[code] ||
          `Voice input unavailable (${code}). Please type your question in Hindi, Marathi, or English below.`
      );
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    return () => {
      setIsListening(false);
      try {
        recognition.abort?.();
      } catch {
        // Ignore cleanup errors on already-stopped instances.
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // Ignore TTS cleanup errors.
      }
    };
  }, [language]);

  const stopSpeaking = () => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore environments without speechSynthesis.
    }
    setIsSpeaking(false);
  };

  const speak = (text, lang = languageRef.current) => {
    if (!text) return;
    try {
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        return;
      }

      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.95;
      utterance.pitch = 1;

      const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
      if (Array.isArray(voices) && voices.length > 0) {
        const matched = voices.find((v) =>
          v.lang?.toLowerCase().startsWith(lang.split('-')[0].toLowerCase())
        );
        if (matched) utterance.voice = matched;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      synth.speak(utterance);
    } catch (err) {
      console.warn('Speech synthesis unavailable:', err);
      setIsSpeaking(false);
    }
  };

  const submitVoiceMessage = async (rawText, overrideLang = null) => {
    const cleanText = String(rawText || '').trim();
    if (!cleanText || isSubmitting) return;

    const activeLang = overrideLang || languageRef.current;
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setHistory((prev) => [...prev, { role: 'user', text: cleanText, time: timestamp }]);
    setIsSubmitting(true);
    setSpeechNotice('');

    try {
      const response = await fetch(API_VOICE_TURN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: cleanText,
          language: activeLang,
          session_id: sessionIdRef.current,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Voice API ${response.status}: ${errBody}`);
      }

      const data = await response.json();
      const assistantText =
        data.reply_text ||
        (LANGUAGE_CONFIG[activeLang] || LANGUAGE_CONFIG['hi-IN']).greeting;

      setHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: assistantText,
          intent: data.detected_intent,
          suggestedAction: data.suggested_action,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      speak(assistantText, activeLang);
    } catch (err) {
      console.error('Voice API request failed:', err);
      const fallbackReply =
        activeLang === 'mr-IN'
          ? 'हेल्पलाइन सर्व्हरशी संपर्क होऊ शकला नाही. कृपया http://127.0.0.1:8000 वर बॅकएंड सुरू असल्याची खात्री करा.'
          : activeLang === 'en-IN'
          ? 'Could not reach the helpline backend at http://127.0.0.1:8000. Please ensure FastAPI is running and retry.'
          : 'हेल्पलाइन सर्वर से संपर्क नहीं हो सका। कृपया सुनिश्चित करें कि बैकएंड http://127.0.0.1:8000 पर चल रहा है।';
      setSpeechNotice(
        'Could not reach http://127.0.0.1:8000/api/voice/turn. Start the FastAPI backend and retry.'
      );
      setHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: fallbackReply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLanguageChange = (e) => {
    const nextLang = e.target.value;
    if (isListening) {
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // Ignore stop errors during language switch.
      }
      setIsListening(false);
    }
    stopSpeaking();
    setSpeechNotice('');
    setLanguage(nextLang);
  };

  const toggleListening = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors.
      }
      setIsListening(false);
      return;
    }

    if (!recognitionRef.current) {
      setSpeechNotice(
        'Browser SpeechRecognition is not supported here. Please type your question in Hindi, Marathi, or English below.'
      );
      return;
    }

    try {
      setSpeechNotice('');
      recognitionRef.current.lang = language;
      recognitionRef.current.start();
      setIsListening(true);
    } catch (err) {
      console.warn('Could not start SpeechRecognition:', err);
      setIsListening(false);
      setSpeechNotice(
        'Could not start microphone capture. Please type your question below or click a quick sample prompt.'
      );
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (isComposingRef.current) return;
    const textToSend = inputText.trim();
    if (!textToSend || isSubmitting) return;
    setInputText('');
    submitVoiceMessage(textToSend, language);
  };

  const clearHistory = () => {
    stopSpeaking();
    setHistory([]);
    setSpeechNotice('');
    setInputText('');
    sessionIdRef.current = `kisan-${Math.random().toString(36).slice(2, 10)}`;
  };

  return (
    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col min-h-[600px]">
      {/* Header */}
      <div className="bg-green-600 text-white p-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-white/20 p-2 rounded-lg">
            <Volume2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold">किसान वॉयस हेल्पलाइन (Kisan Sahayak)</h3>
            <p className="text-xs text-green-100">
              Web Speech API ({language}) + Live FastAPI Voice Engine
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="text-xs bg-white/20 hover:bg-white/30 text-white px-2.5 py-1 rounded-lg flex items-center gap-1"
            >
              <VolumeX className="w-3.5 h-3.5" /> Mute
            </button>
          )}
          <button
            type="button"
            onClick={clearHistory}
            className="text-xs text-green-100 hover:text-white px-2 py-1 rounded"
          >
            <RefreshCw className="w-3 h-3 inline mr-1" /> Reset
          </button>
        </div>
      </div>

      {/* Chat History */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {history.length === 0 && (
          <div className="space-y-3">
            <div className="bg-slate-100 text-slate-800 px-4 py-3 rounded-2xl rounded-bl-none max-w-[85%] text-sm">
              {activeConfig.greeting}
            </div>
            <div className="pt-1">
              <p className="text-xs font-medium text-slate-500 mb-2">Quick sample prompts:</p>
              <div className="flex flex-wrap gap-2">
                {activeConfig.quickPrompts.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => submitVoiceMessage(sample, language)}
                    className="text-xs text-left bg-green-50 hover:bg-green-100 text-green-800 border border-green-200 px-3 py-1.5 rounded-full transition"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {history.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] px-4 py-2.5 rounded-2xl ${
                msg.role === 'user'
                  ? 'bg-green-600 text-white rounded-br-none'
                  : 'bg-slate-100 text-slate-800 rounded-bl-none'
              }`}
            >
              {msg.intent && (
                <span className="inline-block text-[10px] font-bold uppercase tracking-wide bg-green-200 text-green-900 px-2 py-0.5 rounded-full mb-1">
                  {msg.intent.replace('_', ' ')}
                </span>
              )}
              <p className="text-sm whitespace-pre-wrap">{msg.text}</p>
              {msg.suggestedAction && (
                <p className="text-xs text-blue-700 font-medium mt-1.5">
                  Next step: {msg.suggestedAction}
                </p>
              )}
              <p
                className={`text-[11px] mt-1 ${
                  msg.role === 'user' ? 'text-green-100' : 'text-slate-400'
                } text-right`}
              >
                {msg.time}
              </p>
            </div>
          </div>
        ))}

        {isSubmitting && (
          <div className="flex justify-start">
            <div className="bg-slate-100 text-slate-600 px-4 py-2 rounded-2xl rounded-bl-none text-xs flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-green-600" />
              <span>{activeConfig.loadingText}</span>
            </div>
          </div>
        )}
      </div>

      {/* Non-blocking speech/network notice */}
      {speechNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mx-4 mb-2 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900"
        >
          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <span>{speechNotice}</span>
          <button
            onClick={() => setSpeechNotice('')}
            className="ml-2 text-amber-600 text-xs hover:opacity-80"
            aria-label="Dismiss notice"
          >
            ×
          </button>
        </div>
      )}

      {/* Input Area */}
      <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-3">
        <div className="flex items-center gap-3">
          <label htmlFor="voice-lang" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Language:
          </label>
          <select
            id="voice-lang"
            value={language}
            onChange={handleLanguageChange}
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="hi-IN">हिंदी (Hindi)</option>
            <option value="mr-IN">मराठी (Marathi)</option>
            <option value="en-IN">English (India)</option>
          </select>

          <button
            type="button"
            onClick={toggleListening}
            disabled={isSubmitting}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center justify-center space-x-2 ${
              isListening
                ? 'bg-red-600 text-white animate-pulse'
                : 'bg-green-600 hover:bg-green-700 text-white disabled:opacity-50'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-4 h-4" />
                <span>{activeConfig.stopLabel}</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>{activeConfig.micLabel}</span>
              </>
            )}
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
          <label htmlFor="voice-text-input" className="sr-only">
            {activeConfig.placeholder}
          </label>
          <input
            id="voice-text-input"
            type="text"
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              if (speechNotice) setSpeechNotice('');
            }}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
            }}
            placeholder={activeConfig.placeholder}
            className="flex-1 px-4 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:ring-2 focus:ring-green-500 outline-none"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || isSubmitting}
            aria-label={activeConfig.sendLabel}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition disabled:opacity-50 flex items-center gap-1.5"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="text-sm">{activeConfig.sendLabel}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

export default KisanVoiceDialer;
