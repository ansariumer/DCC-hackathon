import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Send, Loader2, X, RefreshCw } from 'lucide-react';

const KisanVoiceDialer = () => {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('नमस्ते! मैं आपका किसान सहायक हूँ। PM-Kisan या अन्य योजनाओं के बारे में पूछें।');
  const [history, setHistory] = useState([]);
  const [language, setLanguage] = useState('hi-IN');
  const recognitionRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis);

  useEffect(() => {
    // Initialize Speech Recognition
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = language;

      recognitionRef.current.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setTranscript(finalTranscript);
          handleVoiceInput(finalTranscript);
        }
      };

      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, [language]);

  const speak = (text, lang = language) => {
    if (!synthRef.current) return;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.9;
    utterance.pitch = 1;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    synthRef.current.speak(utterance);
  };

  const handleVoiceInput = async (text) => {
    // Add user message to history
    const userMsg = { role: 'user', text, time: new Date().toLocaleTimeString() };
    setHistory(prev => [...prev, userMsg]);

    // Simulate AI response (in production, call /api/voice/turn)
    const aiResponse = getMockResponse(text);
    const aiMsg = { role: 'assistant', text: aiResponse, time: new Date().toLocaleTimeString() };
    setHistory(prev => [...prev, aiMsg]);
    setReply(aiResponse);
    speak(aiResponse);
  };

  const getMockResponse = (input) => {
    const lower = input.toLowerCase();
    if (lower.includes('pm kisan') || lower.includes('पीएम किसान')) {
      return 'PM-Kisan के तहत सालाना ₹6000 मिलते हैं। आपका पैसा नहीं आया? आधार-NPCI लिंक चेक करें।';
    }
    if (lower.includes('पैसा') || lower.includes('payment') || lower.includes('नहीं आया')) {
      return 'DBT फेल होने का आम कारण: आधार NPCI से लिंक नहीं। बैंक जाकर seeding करवाएं।';
    }
    if (lower.includes('आधार') || lower.includes('aadhaar')) {
      return 'आधार को बैंक अकाउंट से NPCI mapper पर लिंक करवाना जरूरी है DBT के लिए।';
    }
    if (lower.includes('किसान') || lower.includes('farmer')) {
      return 'किसान भाइयों के लिए PM-Kisan, फसल बीमा, KCC लोन जैसी योजनाएं हैं।';
    }
    return 'मैं समझा नहीं। कृपया PM-Kisan, आधार, या पेमेंट के बारे में पूछें।';
  };

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      setTranscript('');
      recognitionRef.current?.start();
      setIsListening(true);
    }
  };

  const handleSend = () => {
    if (transcript.trim()) {
      handleVoiceInput(transcript);
      setTranscript('');
    }
  };

  const clearHistory = () => {
    setHistory([]);
    setReply('नमस्ते! मैं आपका किसान सहायक हूँ। PM-Kisan या अन्य योजनाओं के बारे में पूछें।');
  };

  return (
    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col h-[600px]">
      {/* Header */}
      <div className="bg-green-600 text-white p-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-white/20 p-2 rounded-lg">
            <Volume2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold">किसान वॉयस हेल्पलाइन</h3>
            <p className="text-xs text-green-100">Offline Demo Mode — Web Speech API</p>
          </div>
        </div>
        <button onClick={clearHistory} className="text-xs text-green-100 hover:text-white px-2 py-1 rounded">
          <RefreshCw className="w-3 h-3 inline mr-1" /> Reset
        </button>
      </div>

      {/* Chat History */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {history.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] px-4 py-2 rounded-2xl ${msg.role === 'user'
              ? 'bg-green-600 text-white rounded-br-none'
              : 'bg-slate-100 text-slate-800 rounded-bl-none'
            }`}>
              <p className="text-sm">{msg.text}</p>
              <p className={`text-xs mt-1 ${msg.role === 'user' ? 'text-green-100' : 'text-slate-400'} text-right`}>
                {msg.time}
              </p>
            </div>
          </div>
        ))}
        {isSpeaking && (
          <div className="flex justify-start animate-pulse">
            <div className="bg-slate-100 px-4 py-2 rounded-2xl rounded-bl-none">
              <div className="flex space-x-1">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce" style={{ animationDelay: '100ms' }} />
                <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce" style={{ animationDelay: '200ms' }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="p-4 border-t border-slate-200 bg-slate-50">
        <div className="flex items-center gap-3 mb-3">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="hi-IN">हिंदी (Hindi)</option>
            <option value="mr-IN">मराठी (Marathi)</option>
            <option value="en-IN">English</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={toggleListening}
            disabled={isSpeaking}
            className={`flex-1 py-3 rounded-xl font-bold transition-all flex items-center justify-center space-x-2 ${isListening
              ? 'bg-red-600 text-white animate-pulse'
              : 'bg-green-600 hover:bg-green-700 text-white'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-5 h-5" />
                <span>सुनना बंद करें</span>
              </>
            ) : (
              <>
                <Mic className="w-5 h-5" />
                <span>बोलें</span>
              </>
            )}
          </button>

          <button
            onClick={handleSend}
            disabled={!transcript.trim()}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition disabled:opacity-50"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>

        {transcript && (
          <p className="mt-2 text-sm text-slate-600 bg-white px-3 py-2 rounded-lg border border-slate-200">
            <strong>सुना गया:</strong> {transcript}
          </p>
        )}
      </div>
    </div>
  );
};

export default KisanVoiceDialer;
