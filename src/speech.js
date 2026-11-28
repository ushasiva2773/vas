// Web Speech API wrapper — speak and listen

const LANG_CODES = { ta: 'ta-IN', hi: 'hi-IN', en: 'en-IN' };

let currentUtterance = null;

export function speak(text, lang) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = LANG_CODES[lang] || 'en-IN';
  utter.rate = 0.9;
  currentUtterance = utter;
  window.speechSynthesis.speak(utter);
  return utter;
}

export function stopSpeaking() {
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}

export function hasVoiceForLang(lang) {
  if (!window.speechSynthesis) return false;
  const voices = window.speechSynthesis.getVoices();
  const code = LANG_CODES[lang] || 'en-IN';
  return voices.some(v => v.lang.startsWith(code.split('-')[0]));
}

export function isSpeechRecognitionSupported() {
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function listen(lang, onResult, onError) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    onError('unsupported');
    return null;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = LANG_CODES[lang] || 'en-IN';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  let timeout = setTimeout(() => {
    recognition.stop();
    onError('timeout');
  }, 6000);

  recognition.onresult = (event) => {
    clearTimeout(timeout);
    const result = event.results[0][0];
    const confidence = result.confidence;
    const transcript = result.transcript.trim();
    if (confidence < 0.5 && confidence > 0) {
      onError('low_confidence');
    } else {
      onResult(transcript, confidence);
    }
  };

  recognition.onerror = (event) => {
    clearTimeout(timeout);
    if (event.error === 'not-allowed') {
      onError('denied');
    } else if (event.error === 'no-speech') {
      onError('timeout');
    } else {
      onError('error');
    }
  };

  recognition.onend = () => {
    clearTimeout(timeout);
  };

  recognition.start();
  return recognition;
}
