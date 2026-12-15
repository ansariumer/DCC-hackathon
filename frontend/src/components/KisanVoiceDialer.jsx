import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";

const greeting = {
  en: "Namaste. Tell me about your scheme, application, or payment status.",
  hi: "Namaste. Scheme, application ya payment ki status bataiye.",
  mr: "Namaskar. Yojana, application kinva payment statusachi mahiti sangaa.",
};

const fallbackReply = (transcript) => {
  const lower = transcript.toLowerCase();
  if (lower.includes("paisa") || lower.includes("payment") || lower.includes("nahi")) {
    return {
      reply_text: "Payment stuck ho sakti hai. Aadhaar seed, bank account aur PFMS status check karein.",
      detected_intent: "delay_check",
      suggested_action: "Open Root Probe and enter the application ID.",
    };
  }
  return {
    reply_text: "I can help check eligibility or diagnose a delayed application. Please share the scheme name and your question.",
    detected_intent: "eligibility",
    suggested_action: "Open the eligibility wizard.",
  };
};

export default function KisanVoiceDialer({
  language = "hi-IN",
  apiBaseUrl = "http://localhost:8000",
  onSuggestedAction,
}) {
  const [active, setActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState(greeting[language.startsWith("hi") ? "hi" : language.startsWith("mr") ? "mr" : "en"]);
  const [intent, setIntent] = useState("");
  const [suggestedAction, setSuggestedAction] = useState("");
  const recognitionRef = useRef(null);
  const sessionIdRef = useRef(`voice-${globalThis.crypto?.randomUUID?.() || Date.now()}`);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return undefined;
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = language;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onresult = (event) => {
      let finalTranscript = "";
      let interimTranscript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        if (event.results[index].isFinal) finalTranscript += event.results[index][0].transcript;
        else interimTranscript += event.results[index][0].transcript;
      }
      setTranscript(finalTranscript || interimTranscript);
      if (finalTranscript) sendTranscript(finalTranscript);
    };
    recognitionRef.current = recognition;
    return () => recognition.abort();
  }, [language]);

  const speak = (text) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  };

  const sendTranscript = async (text) => {
    const safeText = text.trim();
    if (!safeText) return;
    setTranscript(safeText);
    try {
      const response = await fetch(`${apiBaseUrl}/api/voice/turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionIdRef.current,
          transcript: safeText,
          language,
        }),
      });
      if (!response.ok) throw new Error("Voice service unavailable");
      const data = await response.json();
      setReply(data.reply_text);
      setIntent(data.detected_intent);
      setSuggestedAction(data.suggested_action);
      speak(data.reply_text);
    } catch {
      const data = fallbackReply(safeText);
      setReply(data.reply_text);
      setIntent(data.detected_intent);
      setSuggestedAction(data.suggested_action);
      speak(data.reply_text);
    }
  };

  const toggleCall = () => {
    if (!active) {
      setActive(true);
      speak(reply);
      return;
    }
    setActive(false);
    setListening(false);
    recognitionRef.current?.abort();
  };

  const toggleListening = () => {
    if (!recognitionRef.current) {
      const typed = window.prompt("Speech recognition is unavailable. Type your question:");
      if (typed) sendTranscript(typed);
      return;
    }
    if (listening) recognitionRef.current.stop();
    else recognitionRef.current.start();
  };

  return (
    <section className={`dialer-card ${active ? "active" : ""}`} aria-label="Kisan voice helpline">
      <div className="dialer-top">
        <div className="helpline-avatar"><Volume2 size={22} /></div>
        <div>
          <p className="eyebrow">Kisan helpline</p>
          <h2>Yojana Sahayak</h2>
        </div>
        <span className={`call-state ${active ? "on" : ""}`}>{active ? "Live" : "Offline"}</span>
      </div>

      {active ? (
        <>
          <div className="conversation" aria-live="polite">
            {transcript && <div className="bubble user"><span>You</span><p>{transcript}</p></div>}
            <div className="bubble assistant"><span>Sahayak</span><p>{reply}</p></div>
          </div>
          {intent && <p className="intent"><strong>Intent:</strong> {intent}</p>}
          {suggestedAction && onSuggestedAction && (
            <button className="suggested-action" type="button" onClick={() => onSuggestedAction(suggestedAction)}>
              {suggestedAction}
            </button>
          )}
          <div className="dialer-controls">
            <button
              className={`mic-button ${listening ? "listening" : ""}`}
              type="button"
              onClick={toggleListening}
              aria-label={listening ? "Stop listening" : "Start listening"}
            >
              {listening ? <MicOff size={24} /> : <Mic size={24} />}
            </button>
            <button className="hangup-button" type="button" onClick={toggleCall} aria-label="End call">
              <PhoneOff size={22} />
            </button>
          </div>
          <p className="listen-label">{listening ? "Listening…" : "Tap the microphone"}</p>
        </>
      ) : (
        <div className="dialer-welcome">
          <p>{reply}</p>
          <button className="call-button" type="button" onClick={toggleCall}>
            <Mic size={19} /> Start voice call
          </button>
        </div>
      )}
    </section>
  );
}
