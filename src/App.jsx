import React, { useState, useEffect, useRef } from 'react';
import { speak, stopSpeaking, isSpeechRecognitionSupported, listen } from './speech.js';
import { parseInput, parseYesNo } from './parser.js';
import { getResults } from './eligibility.js';
import schemes from './schemes.js';

// ─── constants ───────────────────────────────────────────────────────────────

const QUESTIONS = ['age', 'occupation', 'income', 'land', 'disability', 'gender'];

const STEPS = ['greeting', 'consent', 'mode', ...QUESTIONS, 'done'];

const AGE_BANDS = [
  { label: 'Under 18', value: 10 },
  { label: '18 – 25',  value: 22 },
  { label: '26 – 40',  value: 33 },
  { label: '41 – 59',  value: 50 },
  { label: '60+',      value: 65 },
];

const INCOME_BANDS = [
  { label: 'Under ₹1 Lakh',   value: 100000 },
  { label: '₹1 – 2.5 Lakh',   value: 250000 },
  { label: '₹2.5 – 5 Lakh',   value: 500000 },
  { label: 'Above ₹5 Lakh',   value: 600000 },
];

const OCCS = [
  { label: 'Farmer',         labelTa: 'விவசாயி',       labelHi: 'किसान',          value: 'farmer'    },
  { label: 'Student',        labelTa: 'மாணவர்',         labelHi: 'छात्र/छात्रा',   value: 'student'   },
  { label: 'Worker',         labelTa: 'தொழிலாளி',      labelHi: 'मजदूर',          value: 'worker'    },
  { label: 'Homemaker',      labelTa: 'இல்லத்தரசி',    labelHi: 'गृहिणी',         value: 'homemaker' },
  { label: 'Senior Citizen', labelTa: 'முதியவர்',       labelHi: 'वरिष्ठ नागरिक',  value: 'senior'    },
  { label: 'Other',          labelTa: 'மற்றவை',         labelHi: 'अन्य',           value: 'other'     },
];

// ─── i18n helpers ─────────────────────────────────────────────────────────────

const SCRIPT = {
  en: {
    greeting: "Hello! I'm Sarkari Saathi. I'll help you find government schemes you may qualify for. Ready to start?",
    consent:  "Just so you know — your voice stays on your device. Please don't share Aadhaar or bank numbers. All good?",
    consentYes: "Yes, let's start!",
    consentNo:  "Delete my data",
    mode:     "Is this for yourself, or are you helping someone else?",
    modeSelf: "For myself",
    modeHelper: "Helping someone",
    age:      "How old are you?",
    occupation: "What do you do for work?",
    income:   "What is your family's total yearly income?",
    land:     "Do you own any land?",
    disability: "Do you have any disability?",
    gender:   "What is your gender?",
    yes:      "Yes",
    no:       "No",
    female:   "Female 👩",
    male:     "Male 👨",
    skip:     "Don't know / Skip",
    dontKnow: "Don't know",
    done:     (n) => `Perfect! I found ${n} scheme${n !== 1 ? 's' : ''} for you. Let me show you.`,
    noSchemes: "I checked all our schemes but none matched your profile right now. You can try again with different details.",
    seeSchemes: "📋 See my schemes",
    cantHear: "I didn't catch that. Please try again or tap an option below.",
    micDenied: "Mic access was denied. Please tap the options to answer.",
    wrongAnswer: "No problem! Let me ask again. ",
    replay:   "▶ Replay",
  },
  ta: {
    greeting: "வணக்கம்! நான் சர்க்கார் சாத்தி. உங்களுக்கு பொருந்தும் அரசு திட்டங்களை கண்டுபிடிக்க உதவுவேன். தொடரலாமா?",
    consent:  "உங்கள் குரல் உங்கள் சாதனத்தில் மட்டுமே பயன்படுத்தப்படும். ஆதார் அல்லது வங்கி எண்களை சொல்லாதீர்கள். சரியா?",
    consentYes: "ஆம், தொடரலாம்!",
    consentNo:  "தகவல்களை நீக்கு",
    mode:     "இது உங்களுக்காகவா அல்லது வேறொருவருக்கு உதவுகிறீர்களா?",
    modeSelf: "என்னுடையது",
    modeHelper: "வேறொருவருக்கு",
    age:      "உங்கள் வயது என்ன?",
    occupation: "உங்கள் தொழில் என்ன?",
    income:   "உங்கள் குடும்பத்தின் வருட வருமானம் என்ன?",
    land:     "நீங்கள் நிலம் வைத்திருக்கிறீர்களா?",
    disability: "உங்களுக்கு ஏதேனும் உடல் குறைபாடு உள்ளதா?",
    gender:   "நீங்கள் பெண்ணா அல்லது ஆணா?",
    yes:      "ஆம்",
    no:       "இல்லை",
    female:   "பெண் 👩",
    male:     "ஆண் 👨",
    skip:     "தெரியவில்லை",
    dontKnow: "தெரியவில்லை",
    done:     (n) => `மிகவும் நல்லது! உங்களுக்கு ${n} திட்டங்கள் கண்டுபிடிக்கப்பட்டன.`,
    noSchemes: "உங்கள் விவரங்களுக்கு பொருந்தும் திட்டங்கள் இல்லை.",
    seeSchemes: "📋 திட்டங்களை காண்க",
    cantHear: "தெளிவாக கேட்கவில்லை. மீண்டும் முயற்சிக்கவும் அல்லது கீழே தட்டவும்.",
    micDenied: "மைக் அனுமதி மறுக்கப்பட்டது. கீழே தட்டவும்.",
    wrongAnswer: "மன்னிக்கவும்! மீண்டும் கேட்கிறேன். ",
    replay:   "▶ மீண்டும்",
  },
  hi: {
    greeting: "नमस्ते! मैं सरकारी साथी हूँ। मैं आपके लिए सरकारी योजनाएं खोजने में मदद करूँगा। शुरू करें?",
    consent:  "बस जानकारी के लिए — आपकी आवाज़ केवल आपके डिवाइस पर रहती है। कृपया आधार या बैंक नंबर न बोलें। ठीक है?",
    consentYes: "हाँ, शुरू करें!",
    consentNo:  "डेटा हटाएं",
    mode:     "क्या यह आपके लिए है या किसी और की मदद कर रहे हैं?",
    modeSelf: "मेरे लिए",
    modeHelper: "किसी और के लिए",
    age:      "आपकी उम्र क्या है?",
    occupation: "आप क्या काम करते हैं?",
    income:   "आपके परिवार की सालाना आय कितनी है?",
    land:     "क्या आपके पास जमीन है?",
    disability: "क्या आपको कोई विकलांगता है?",
    gender:   "आप महिला हैं या पुरुष?",
    yes:      "हाँ",
    no:       "नहीं",
    female:   "महिला 👩",
    male:     "पुरुष 👨",
    skip:     "पता नहीं",
    dontKnow: "पता नहीं",
    done:     (n) => `बहुत अच्छा! मुझे आपके लिए ${n} योजनाएं मिलीं।`,
    noSchemes: "अभी कोई मेल खाती योजना नहीं मिली।",
    seeSchemes: "📋 योजनाएं देखें",
    cantHear: "स्पष्ट नहीं सुना। फिर कोशिश करें या नीचे टैप करें।",
    micDenied: "माइक की अनुमति नहीं मिली। नीचे टैप करें।",
    wrongAnswer: "कोई बात नहीं! फिर से पूछता हूँ। ",
    replay:   "▶ फिर सुनें",
  },
};

function s(lang, key, ...args) {
  const val = (SCRIPT[lang] || SCRIPT.en)[key];
  return typeof val === 'function' ? val(...args) : (val || (SCRIPT.en[key] ?? key));
}

function occLabel(lang, value) {
  const o = OCCS.find(x => x.value === value);
  if (!o) return value;
  return lang === 'ta' ? o.labelTa : lang === 'hi' ? o.labelHi : o.label;
}

function formatAnswer(lang, question, value) {
  if (question === 'age') return `${value} ${lang === 'ta' ? 'வயது' : lang === 'hi' ? 'साल' : 'years old'}`;
  if (question === 'occupation') return occLabel(lang, value);
  if (question === 'income') {
    const b = INCOME_BANDS.find(x => x.value === value);
    return b ? b.label : `₹${value}`;
  }
  if (question === 'land') return value ? (lang === 'ta' ? '✓ நிலம் உள்ளது' : lang === 'hi' ? '✓ जमीन है' : '✓ Yes, I own land') : (lang === 'ta' ? '✗ நிலம் இல்லை' : lang === 'hi' ? '✗ जमीन नहीं' : '✗ No land');
  if (question === 'disability') return value ? (lang === 'ta' ? '✓ குறைபாடு உள்ளது' : lang === 'hi' ? '✓ विकलांगता है' : '✓ Yes') : (lang === 'ta' ? '✗ குறைபாடு இல்லை' : lang === 'hi' ? '✗ विकलांगता नहीं' : '✗ No');
  if (question === 'gender') return value === 'female' ? s(lang, 'female') : s(lang, 'male');
  return String(value);
}

// ─── storage ──────────────────────────────────────────────────────────────────

function loadStorage() {
  try { return JSON.parse(localStorage.getItem('ss_data') || '{}'); } catch { return {}; }
}
function saveStorage(data) {
  try { localStorage.setItem('ss_data', JSON.stringify(data)); } catch {}
}

// ─── App root ─────────────────────────────────────────────────────────────────

export default function App() {
  const stored = loadStorage();
  const [screen, setScreen]           = useState(stored.screen || 'lang');
  const [lang, setLang]               = useState(stored.lang || 'en');
  const [mode, setMode]               = useState(stored.mode || 'self');
  const [profile, setProfile]         = useState(stored.profile || {});
  const [applications, setApps]       = useState(stored.applications || []);
  const [selectedResult, setResult]   = useState(null);
  const [applyScheme, setApplyScheme] = useState(null);
  const [helpline, setHelpline]       = useState(false);
  const [reminder, setReminder]       = useState(null);

  useEffect(() => {
    saveStorage({ screen, lang, mode, profile, applications });
  }, [screen, lang, mode, profile, applications]);

  function goTo(s) { setScreen(s); }

  function handleDelete() {
    localStorage.removeItem('ss_data');
    setScreen('lang'); setLang('en'); setMode('self');
    setProfile({}); setApps([]);
  }

  if (screen === 'lang') return <LangScreen onSelect={l => { setLang(l); goTo('chat'); }} />;

  if (screen === 'chat') {
    return (
      <ChatScreen lang={lang} mode={mode} setMode={setMode}
        profile={profile} setProfile={setProfile}
        onResults={() => goTo('results')}
        onDelete={handleDelete}
        onHelpline={() => setHelpline(true)}
        helpline={helpline} setHelpline={setHelpline}
      />
    );
  }

  if (screen === 'results') {
    return (
      <ResultsScreen lang={lang} profile={profile}
        onDetail={r => { setResult(r); goTo('detail'); }}
        onApply={sc => { setApplyScheme(sc); goTo('apply'); }}
        onBack={() => goTo('chat')}
        onDelete={handleDelete} onHelpline={() => setHelpline(true)}
        helpline={helpline} setHelpline={setHelpline}
      />
    );
  }

  if (screen === 'detail' && selectedResult) {
    return (
      <DetailScreen lang={lang} result={selectedResult}
        onApply={() => { setApplyScheme(selectedResult.scheme); goTo('apply'); }}
        onBack={() => goTo('results')}
        onDelete={handleDelete} onHelpline={() => setHelpline(true)}
        helpline={helpline} setHelpline={setHelpline}
      />
    );
  }

  if (screen === 'apply' && applyScheme) {
    return (
      <ApplyScreen lang={lang} scheme={applyScheme} profile={profile}
        onSubmit={app => { setApps(prev => [...prev, app]); goTo('tracker'); }}
        onBack={() => goTo('results')}
        onDelete={handleDelete} onHelpline={() => setHelpline(true)}
        helpline={helpline} setHelpline={setHelpline}
      />
    );
  }

  if (screen === 'tracker') {
    return (
      <TrackerScreen lang={lang} applications={applications} setApps={setApps}
        onBack={() => goTo('results')}
        onDelete={handleDelete} onHelpline={() => setHelpline(true)}
        reminder={reminder} setReminder={setReminder}
        helpline={helpline} setHelpline={setHelpline}
      />
    );
  }

  return null;
}

// ─── Language screen ──────────────────────────────────────────────────────────

function LangScreen({ onSelect }) {
  useEffect(() => {
    const t = setTimeout(() => speak('Welcome to Sarkari Saathi! Choose your language.', 'en'), 400);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="lang-screen">
      <div className="lang-logo">🏛️</div>
      <h1 className="lang-title">Sarkari Saathi</h1>
      <p className="lang-tagline">Your Government Scheme Assistant</p>
      <p className="lang-tagline-sub">सरकारी योजना सहायक · அரசு திட்ட உதவியாளர்</p>
      <div className="lang-opts">
        <button className="lang-btn lang-en" onClick={() => { stopSpeaking(); onSelect('en'); }}>
          🇬🇧 English
        </button>
        <button className="lang-btn" onClick={() => { stopSpeaking(); onSelect('ta'); }}>
          🇮🇳 தமிழ்
        </button>
        <button className="lang-btn" onClick={() => { stopSpeaking(); onSelect('hi'); }}>
          🇮🇳 हिन्दी
        </button>
      </div>
      <p className="lang-hint">Tap to select your language</p>
    </div>
  );
}

// ─── Chat screen ──────────────────────────────────────────────────────────────

function ChatScreen({ lang, mode, setMode, profile, setProfile, onResults, onDelete, onHelpline, helpline, setHelpline }) {
  const [messages, setMessages]       = useState([]);
  const [step, setStep]               = useState('greeting');
  const [showTyping, setShowTyping]   = useState(false);
  const [listening, setListening]     = useState(false);
  const [voiceDenied, setVoiceDenied] = useState(!isSpeechRecognitionSupported());
  const [ageInput, setAgeInput]       = useState('');
  const [retried, setRetried]         = useState(false);
  const profileRef  = useRef(profile);
  const stepRef     = useRef(step);
  const bottomRef   = useRef(null);

  profileRef.current = profile;
  stepRef.current    = step;

  function addBot(text, opts = {}) {
    setMessages(prev => [...prev, { id: Date.now() + Math.random(), role: 'bot', text, ...opts }]);
  }
  function addUser(text) {
    setMessages(prev => [...prev, { id: Date.now() + Math.random(), role: 'user', text }]);
  }

  function botReply(text, opts = {}, delay = 650) {
    setShowTyping(true);
    setTimeout(() => {
      setShowTyping(false);
      addBot(text, opts);
      speak(text, lang);
    }, delay);
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, showTyping]);

  // Boot the conversation
  useEffect(() => {
    setTimeout(() => {
      addBot(s(lang, 'greeting'), { step: 'greeting' });
      speak(s(lang, 'greeting'), lang);
      setTimeout(() => {
        addBot(s(lang, 'consent'), { step: 'consent', chips: [
          { label: s(lang, 'consentYes'), action: 'consentYes' },
          { label: s(lang, 'consentNo'),  action: 'consentNo', danger: true },
        ]});
        speak(s(lang, 'consent'), lang);
        setStep('consent');
      }, 2000);
    }, 500);
  }, []);

  function handleChip(action, value) {
    stopSpeaking();
    // Seal the chip row on this message
    setMessages(prev => prev.map(m => m.chips ? { ...m, chips: null, sealed: m.chips } : m));

    if (action === 'consentYes') {
      addUser(s(lang, 'consentYes'));
      botReply(s(lang, 'mode'), {
        step: 'mode',
        chips: [
          { label: s(lang, 'modeSelf'),   action: 'modeSelf' },
          { label: s(lang, 'modeHelper'), action: 'modeHelper' },
        ],
      });
      setStep('mode');
    } else if (action === 'consentNo') {
      onDelete();
    } else if (action === 'modeSelf') {
      setMode('self');
      addUser(s(lang, 'modeSelf'));
      askNext({}, 'mode');
    } else if (action === 'modeHelper') {
      setMode('helper');
      addUser(s(lang, 'modeHelper'));
      askNext({}, 'mode');
    } else if (action === 'answer') {
      submitAnswer(stepRef.current, value);
    } else if (action === 'skip') {
      addUser(s(lang, 'dontKnow'));
      askNext(profileRef.current, stepRef.current);
    } else if (action === 'redo') {
      // Re-ask the current question
      const q = stepRef.current;
      botReply(s(lang, q), { step: q, question: q, chips: null });
    } else if (action === 'results') {
      onResults();
    }
  }

  function submitAnswer(question, value) {
    const newProfile = { ...profileRef.current, [question]: value };
    setProfile(newProfile);
    profileRef.current = newProfile;
    addUser(formatAnswer(lang, question, value));
    askNext(newProfile, question);
  }

  function askNext(currentProfile, justAnswered) {
    const remaining = QUESTIONS.filter(q => currentProfile[q] === undefined);

    if (justAnswered === 'mode' || remaining.length === 0 ||
        (currentProfile.age !== undefined && currentProfile.occupation !== undefined && currentProfile.income !== undefined && remaining.every(q => ['land','disability','gender'].includes(q)))) {

      if (justAnswered !== 'mode' && currentProfile.age !== undefined && currentProfile.occupation !== undefined && currentProfile.income !== undefined) {
        const { likely, maybe } = getResults(currentProfile);
        const n = likely.length + maybe.length;
        const doneText = n > 0 ? s(lang, 'done', n) : s(lang, 'noSchemes');
        botReply(doneText, {
          step: 'done',
          chips: n > 0 ? [{ label: s(lang, 'seeSchemes'), action: 'results' }] : [],
        });
        setStep('done');
        return;
      }
    }

    if (remaining.length === 0) {
      const { likely, maybe } = getResults(currentProfile);
      const n = likely.length + maybe.length;
      const doneText = n > 0 ? s(lang, 'done', n) : s(lang, 'noSchemes');
      botReply(doneText, {
        step: 'done',
        chips: n > 0 ? [{ label: s(lang, 'seeSchemes'), action: 'results' }] : [],
      });
      setStep('done');
      return;
    }

    const nextQ = remaining[0];
    const optional = ['land', 'disability', 'gender'].includes(nextQ);
    const chips = getChipsForQuestion(lang, nextQ, optional);
    setStep(nextQ);
    setRetried(false);
    botReply(s(lang, nextQ), { step: nextQ, question: nextQ, chips });
  }

  function getChipsForQuestion(lang, q, optional) {
    if (q === 'age') {
      return [
        ...AGE_BANDS.map(b => ({ label: b.label, action: 'answer', value: b.value })),
        ...(optional ? [{ label: s(lang, 'skip'), action: 'skip' }] : []),
      ];
    }
    if (q === 'occupation') {
      return OCCS.map(o => ({ label: lang === 'ta' ? o.labelTa : lang === 'hi' ? o.labelHi : o.label, action: 'answer', value: o.value }));
    }
    if (q === 'income') {
      return INCOME_BANDS.map(b => ({ label: b.label, action: 'answer', value: b.value }));
    }
    if (q === 'land' || q === 'disability') {
      return [
        { label: s(lang, 'yes'), action: 'answer', value: true },
        { label: s(lang, 'no'),  action: 'answer', value: false },
        ...(optional ? [{ label: s(lang, 'skip'), action: 'skip' }] : []),
      ];
    }
    if (q === 'gender') {
      return [
        { label: s(lang, 'female'), action: 'answer', value: 'female' },
        { label: s(lang, 'male'),   action: 'answer', value: 'male'   },
        { label: s(lang, 'skip'),   action: 'skip' },
      ];
    }
    return [];
  }

  // Voice handling
  function startListening() {
    if (voiceDenied || listening) return;
    if (step === 'greeting' || step === 'done') return;
    stopSpeaking();
    setListening(true);
    setRetried(false);

    listen(lang, (transcript) => {
      setListening(false);
      processVoice(transcript, step, false);
    }, (err) => {
      setListening(false);
      if (err === 'denied') {
        setVoiceDenied(true);
        addBot(s(lang, 'micDenied'));
      } else if (!retried) {
        setRetried(true);
        setListening(true);
        listen('en', (t2) => {
          setListening(false);
          processVoice(t2, stepRef.current, true);
        }, () => {
          setListening(false);
          addBot(s(lang, 'cantHear'));
          speak(s(lang, 'cantHear'), lang);
        });
      } else {
        addBot(s(lang, 'cantHear'));
        speak(s(lang, 'cantHear'), lang);
      }
    });
  }

  function processVoice(transcript, question, wasFallback) {
    if (question === 'consent') {
      const yn = parseYesNo(transcript);
      if (yn === true) handleChip('consentYes');
      else if (yn === false) handleChip('consentNo');
      else { addBot(s(lang, 'cantHear')); speak(s(lang, 'cantHear'), lang); }
      return;
    }
    if (question === 'mode') {
      const lc = transcript.toLowerCase();
      const helperWords = ['helper','helping','someone','else','other','किसी','மற்றொருவர்'];
      if (helperWords.some(w => lc.includes(w))) handleChip('modeHelper');
      else handleChip('modeSelf');
      return;
    }

    const r = parseInput(transcript);
    let value = null;

    if (question === 'age')        value = r.age !== undefined ? r.age : null;
    if (question === 'occupation') value = r.occupation || null;
    if (question === 'income')     value = r.income !== undefined ? r.income : null;
    if (question === 'land')       value = r.land !== undefined ? r.land : parseYesNo(transcript);
    if (question === 'disability') value = r.disability !== undefined ? r.disability : parseYesNo(transcript);
    if (question === 'gender')     value = r.gender || null;

    if (value !== null && value !== undefined) {
      // Seal chips, show user bubble, advance
      setMessages(prev => prev.map(m => m.chips ? { ...m, chips: null, sealed: m.chips } : m));
      submitAnswer(question, value);
    } else {
      addBot(s(lang, 'cantHear'));
      speak(s(lang, 'cantHear'), lang);
    }
  }

  // Find the last bot message that has active chips
  const activeChipMsg = [...messages].reverse().find(m => m.chips && m.chips.length > 0);

  return (
    <div className="chat-layout">
      {helpline && <HelplineModal lang={lang} onClose={() => setHelpline(false)} />}

      <header className="chat-header">
        <span className="chat-avatar">🏛️</span>
        <div className="chat-header-info">
          <span className="chat-name">Sarkari Saathi</span>
          <span className="chat-status">{listening ? '🔴 Listening…' : '🟢 Online'}</span>
        </div>
        <div className="chat-header-btns">
          <button className="hdr-btn" onClick={onHelpline} title="Talk to a human">📞</button>
          <button className="hdr-btn danger" onClick={onDelete} title="Delete my data">🗑</button>
        </div>
      </header>

      {voiceDenied && <div className="voice-banner">🎤 Mic off — tap the options to answer</div>}

      <div className="messages-wrap">
        {messages.map((msg) => (
          msg.role === 'bot'
            ? <BotMessage key={msg.id} msg={msg} lang={lang} onChip={handleChip} onReplay={() => speak(msg.text, lang)} />
            : <UserMessage key={msg.id} text={msg.text} onRedo={step === msg.step ? () => handleChip('redo') : null} />
        ))}

        {showTyping && (
          <div className="bubble-row bot">
            <span className="bot-av">🏛️</span>
            <div className="typing-bubble"><span /><span /><span /></div>
          </div>
        )}

        {/* Age number input if age question is active */}
        {activeChipMsg?.question === 'age' && (
          <div className="age-input-row">
            <input
              type="number" className="age-num-input"
              placeholder={lang === 'ta' ? 'சரியான வயது' : lang === 'hi' ? 'सही उम्र लिखें' : 'Type exact age'}
              value={ageInput}
              onChange={e => setAgeInput(e.target.value)}
              min="1" max="120"
            />
            <button className="age-send-btn" onClick={() => {
              const v = parseInt(ageInput, 10);
              if (v >= 1 && v <= 120) { handleChip('answer', v); setAgeInput(''); }
            }}>→</button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="input-bar">
        {!voiceDenied && (
          <button
            className={`mic-btn ${listening ? 'mic-on' : ''}`}
            onClick={startListening}
            disabled={listening || step === 'greeting' || step === 'done' || step === 'consent' || step === 'mode'}
            aria-label="Tap to speak"
          >
            <span className="mic-ring" />
            <span className="mic-icon">{listening ? '⏹' : '🎤'}</span>
            <span className="mic-lbl">{listening ? (lang === 'ta' ? 'கேட்கிறேன்…' : lang === 'hi' ? 'सुन रहा हूँ…' : 'Listening…') : (lang === 'ta' ? 'பேசவும்' : lang === 'hi' ? 'बोलें' : 'Tap to speak')}</span>
          </button>
        )}
        {voiceDenied && (
          <div className="mic-disabled">
            <span>🎤</span>
            <span>{lang === 'ta' ? 'மைக் இல்லை — கீழே தட்டவும்' : lang === 'hi' ? 'माइक नहीं — नीचे टैप करें' : 'No mic — tap options above'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── BotMessage ───────────────────────────────────────────────────────────────

function BotMessage({ msg, lang, onChip, onReplay }) {
  return (
    <div className="bot-msg-group">
      <div className="bubble-row bot">
        <span className="bot-av">🏛️</span>
        <div className="bubble bot-bubble">
          <p>{msg.text}</p>
          <button className="replay-btn" onClick={onReplay} title="Replay">▶</button>
        </div>
      </div>
      {msg.chips && msg.chips.length > 0 && (
        <div className="chip-row">
          {msg.chips.map((c, i) => (
            <button
              key={i}
              className={`chip ${c.danger ? 'chip-danger' : ''} ${c.action === 'results' ? 'chip-primary' : ''}`}
              onClick={() => onChip(c.action, c.value)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── UserMessage ──────────────────────────────────────────────────────────────

function UserMessage({ text, onRedo }) {
  return (
    <div className="bubble-row user">
      <div className="bubble user-bubble">
        <p>{text}</p>
        {onRedo && (
          <button className="redo-btn" onClick={onRedo} title="Change answer">✏️</button>
        )}
      </div>
    </div>
  );
}

// ─── Results ──────────────────────────────────────────────────────────────────

function ResultsScreen({ lang, profile, onDetail, onApply, onBack, onDelete, onHelpline, helpline, setHelpline }) {
  const { likely, maybe } = getResults(profile);
  const total = likely.length + maybe.length;

  useEffect(() => {
    const msg = total > 0 ? s(lang, 'done', total) : s(lang, 'noSchemes');
    speak(msg, lang);
  }, []);

  return (
    <div className="screen">
      {helpline && <HelplineModal lang={lang} onClose={() => setHelpline(false)} />}
      <div className="screen-header">
        <button className="back-btn" onClick={onBack}>←</button>
        <h2>{lang === 'ta' ? 'திட்டங்கள்' : lang === 'hi' ? 'योजनाएं' : 'Schemes'}</h2>
        <div className="screen-header-btns">
          <button className="hdr-btn" onClick={onHelpline}>📞</button>
          <button className="hdr-btn danger" onClick={onDelete}>🗑</button>
        </div>
      </div>

      <div className="sample-banner">⚠️ {lang === 'ta' ? 'மாதிரி தகவல். உள்ளூர் அலுவலகத்தில் உறுதிப்படுத்திக் கொள்ளுங்கள்.' : lang === 'hi' ? 'नमूना जानकारी। स्थानीय कार्यालय से पुष्टि करें।' : 'Sample information. Confirm with your local office.'}</div>

      {likely.length > 0 && (
        <>
          <div className="section-badge likely">{lang === 'ta' ? '✓ நிச்சயமாக பொருந்தும்' : lang === 'hi' ? '✓ संभावित योग्य' : '✓ Likely Eligible'}</div>
          {likely.map(r => <SchemeCard key={r.scheme.id} r={r} lang={lang} onDetail={() => onDetail(r)} onApply={() => onApply(r.scheme)} />)}
        </>
      )}
      {maybe.length > 0 && (
        <>
          <div className="section-badge maybe">{lang === 'ta' ? '? ஒருவேளை பொருந்தலாம்' : lang === 'hi' ? '? शायद योग्य' : '? Maybe Eligible'}</div>
          {maybe.map(r => <SchemeCard key={r.scheme.id} r={r} lang={lang} onDetail={() => onDetail(r)} onApply={() => onApply(r.scheme)} />)}
        </>
      )}
      {total === 0 && <p className="empty-state">{s(lang, 'noSchemes')}</p>}
    </div>
  );
}

function SchemeCard({ r, lang, onDetail, onApply }) {
  return (
    <div className={`scheme-card ${r.status}`}>
      <h4>{r.scheme.name[lang] || r.scheme.name.en}</h4>
      <p className="scheme-benefit">{r.scheme.benefit[lang] || r.scheme.benefit.en}</p>
      {r.missingFields?.length > 0 && (
        <p className="scheme-missing">Needs: {r.missingFields.join(', ')}</p>
      )}
      <div className="scheme-btns">
        <button className="scheme-btn" onClick={onDetail}>{lang === 'ta' ? 'விவரங்கள்' : lang === 'hi' ? 'विवरण' : 'Details'}</button>
        <button className="scheme-btn primary" onClick={onApply}>{lang === 'ta' ? 'விண்ணப்பிக்கவும்' : lang === 'hi' ? 'आवेदन करें' : 'Apply'}</button>
      </div>
    </div>
  );
}

// ─── Detail ───────────────────────────────────────────────────────────────────

function DetailScreen({ lang, result, onApply, onBack, onDelete, onHelpline, helpline, setHelpline }) {
  const { scheme, reasons, missingFields } = result;
  return (
    <div className="screen">
      {helpline && <HelplineModal lang={lang} onClose={() => setHelpline(false)} />}
      <div className="screen-header">
        <button className="back-btn" onClick={onBack}>←</button>
        <h2 style={{ flex: 1, fontSize: '1rem' }}>{scheme.name[lang] || scheme.name.en}</h2>
        <div className="screen-header-btns">
          <button className="hdr-btn danger" onClick={onDelete}>🗑</button>
        </div>
      </div>
      <div className="sample-banner">⚠️ {lang === 'hi' ? 'नमूना जानकारी।' : lang === 'ta' ? 'மாதிரி தகவல்.' : 'Sample information. Confirm with your local office.'}</div>

      {[
        { title: lang === 'ta' ? 'பலன்' : lang === 'hi' ? 'लाभ' : 'Benefit', body: <p>{scheme.benefit[lang] || scheme.benefit.en}</p> },
        { title: lang === 'ta' ? 'ஏன் பொருந்துகிறது' : lang === 'hi' ? 'यह क्यों?' : 'Why this?', body: <><ul>{reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>{missingFields?.length > 0 && <p className="scheme-missing" style={{marginTop:4}}>Still needs: {missingFields.join(', ')}</p>}</> },
        { title: lang === 'ta' ? 'ஆவணங்கள்' : lang === 'hi' ? 'दस्तावेज़' : 'Documents', body: <ul>{(scheme.documents[lang] || scheme.documents.en).map((d, i) => <li key={i}>{d}</li>)}</ul> },
        { title: lang === 'ta' ? 'எங்கே விண்ணப்பிக்கலாம்' : lang === 'hi' ? 'कहाँ आवेदन करें' : 'Where to Apply', body: <p>{scheme.whereToApply[lang] || scheme.whereToApply.en}</p> },
      ].map(sec => (
        <div key={sec.title} className="detail-block">
          <div className="detail-block-title">{sec.title}</div>
          {sec.body}
        </div>
      ))}
      <p className="last-verified">{lang === 'ta' ? 'கடைசியாக சரிபார்க்கப்பட்டது' : lang === 'hi' ? 'अंतिम सत्यापित' : 'Last verified'}: {scheme.lastVerified}</p>
      <button className="full-btn primary" onClick={onApply}>{lang === 'ta' ? 'இப்போது விண்ணப்பிக்கவும்' : lang === 'hi' ? 'अभी आवेदन करें' : 'Apply Now'}</button>
    </div>
  );
}

// ─── Apply ────────────────────────────────────────────────────────────────────

function ApplyScreen({ lang, scheme, profile, onSubmit, onBack, onDelete, onHelpline, helpline, setHelpline }) {
  const [name, setName] = useState('');
  const [age, setAge]   = useState(profile.age || '');
  const [occ, setOcc]   = useState(profile.occupation || '');

  function submit() {
    onSubmit({
      id: Date.now(),
      scheme: scheme.id,
      schemeName: scheme.name[lang] || scheme.name.en,
      who: name || (lang === 'ta' ? 'விண்ணப்பதாரர்' : lang === 'hi' ? 'आवेदक' : 'Applicant'),
      status: 'submitted',
      date: new Date().toLocaleDateString(),
      remind: false,
    });
  }

  return (
    <div className="screen">
      {helpline && <HelplineModal lang={lang} onClose={() => setHelpline(false)} />}
      <div className="screen-header">
        <button className="back-btn" onClick={onBack}>←</button>
        <h2>{lang === 'ta' ? 'விண்ணப்பம்' : lang === 'hi' ? 'आवेदन' : 'Apply'}</h2>
        <div className="screen-header-btns"><button className="hdr-btn danger" onClick={onDelete}>🗑</button></div>
      </div>
      <div className="sample-banner">⚠️ {lang === 'hi' ? 'नमूना आवेदन।' : lang === 'ta' ? 'மாதிரி விண்ணப்பம்.' : 'Sample application.'}</div>
      <h3 style={{ marginBottom: '1rem' }}>{scheme.name[lang] || scheme.name.en}</h3>

      <div className="form-fields">
        <label>{lang === 'ta' ? 'பெயர்' : lang === 'hi' ? 'नाम' : 'Name'}
          <input className="field-input" type="text" value={name} onChange={e => setName(e.target.value)} placeholder={lang === 'ta' ? 'பெயர் உள்ளிடவும்' : lang === 'hi' ? 'नाम दर्ज करें' : 'Enter name'} />
        </label>
        <label>{lang === 'ta' ? 'வயது' : lang === 'hi' ? 'उम्र' : 'Age'}
          <input className="field-input" type="number" value={age} onChange={e => setAge(e.target.value)} />
        </label>
        <label>{lang === 'ta' ? 'தொழில்' : lang === 'hi' ? 'व्यवसाय' : 'Occupation'}
          <select className="field-input" value={occ} onChange={e => setOcc(e.target.value)}>
            <option value="">—</option>
            {OCCS.map(o => <option key={o.value} value={o.value}>{lang === 'ta' ? o.labelTa : lang === 'hi' ? o.labelHi : o.label}</option>)}
          </select>
        </label>
      </div>
      <button className="full-btn primary" onClick={submit}>{lang === 'ta' ? '✓ சமர்ப்பிக்கப்பட்டதாக குறிக்கவும்' : lang === 'hi' ? '✓ जमा किया हुआ चिह्नित करें' : '✓ Mark as Submitted'}</button>
    </div>
  );
}

// ─── Tracker ──────────────────────────────────────────────────────────────────

const STATUS_OPTS = [
  { value: 'docsPending', en: 'Documents Pending', ta: 'ஆவணங்கள் நிலுவை', hi: 'दस्तावेज़ लंबित' },
  { value: 'submitted',   en: 'Submitted',          ta: 'சமர்ப்பிக்கப்பட்டது', hi: 'जमा किया' },
  { value: 'underReview', en: 'Under Review',       ta: 'மதிப்பாய்வில்',  hi: 'समीक्षा में' },
  { value: 'approved',    en: 'Approved',           ta: 'அங்கீகரிக்கப்பட்டது', hi: 'स्वीकृत' },
  { value: 'rejected',    en: 'Rejected',           ta: 'நிராகரிக்கப்பட்டது', hi: 'अस्वीकृत' },
];

function statusLabel(lang, val) {
  const o = STATUS_OPTS.find(s => s.value === val);
  return o ? (lang === 'ta' ? o.ta : lang === 'hi' ? o.hi : o.en) : val;
}

function TrackerScreen({ lang, applications, setApps, onBack, onDelete, onHelpline, reminder, setReminder, helpline, setHelpline }) {
  return (
    <div className="screen">
      {helpline && <HelplineModal lang={lang} onClose={() => setHelpline(false)} />}
      <div className="screen-header">
        <button className="back-btn" onClick={onBack}>←</button>
        <h2>{lang === 'ta' ? 'கண்காணிப்பு' : lang === 'hi' ? 'ट्रैकर' : 'Tracker'}</h2>
        <div className="screen-header-btns">
          <button className="hdr-btn" onClick={onHelpline}>📞</button>
          <button className="hdr-btn danger" onClick={onDelete}>🗑</button>
        </div>
      </div>
      {reminder && <div className="reminder-toast">🔔 {reminder}</div>}
      {applications.length === 0 && <p className="empty-state">{lang === 'ta' ? 'விண்ணப்பங்கள் இல்லை.' : lang === 'hi' ? 'कोई आवेदन नहीं।' : 'No applications yet.'}</p>}
      {applications.map(app => (
        <div key={app.id} className="tracker-card">
          <div className="tracker-card-top">
            <h4>{app.schemeName}</h4>
            <span className={`status-pill ${app.status}`}>{statusLabel(lang, app.status)}</span>
          </div>
          <p className="tracker-meta">{app.who} · {app.date}</p>
          <select className="status-select" value={app.status} onChange={e => setApps(apps => apps.map(a => a.id === app.id ? { ...a, status: e.target.value } : a))}>
            {STATUS_OPTS.map(o => <option key={o.value} value={o.value}>{lang === 'ta' ? o.ta : lang === 'hi' ? o.hi : o.en}</option>)}
          </select>
          {!app.remind
            ? <button className="remind-btn" onClick={() => {
                const msg = `${app.schemeName} — ${lang === 'ta' ? 'நினைவூட்டல் அமைக்கப்பட்டது' : lang === 'hi' ? 'रिमाइंडर सेट' : 'Reminder set'}`;
                setReminder(msg); setApps(apps => apps.map(a => a.id === app.id ? { ...a, remind: true } : a));
                speak(msg, lang); setTimeout(() => setReminder(null), 4000);
              }}>🔔 {lang === 'ta' ? 'நினைவூட்டு' : lang === 'hi' ? 'याद दिलाएं' : 'Remind me'}</button>
            : <span className="reminder-on">🔔 {lang === 'ta' ? 'நினைவூட்டல் உள்ளது' : lang === 'hi' ? 'रिमाइंडर सेट' : 'Reminder set'}</span>
          }
        </div>
      ))}
    </div>
  );
}

// ─── Helpline modal ───────────────────────────────────────────────────────────

function HelplineModal({ lang, onClose }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <p className="modal-icon">📞</p>
        <h3>{lang === 'ta' ? 'ஒரு மனிதரிடம் பேசுங்கள்' : lang === 'hi' ? 'किसी इंसान से बात करें' : 'Talk to a Human'}</h3>
        <p>{lang === 'ta' ? 'இது ஒரு மாதிரி மட்டுமே. உண்மையான ஹெல்ப்லைன்: 1800-XXX-XXXX' : lang === 'hi' ? 'यह केवल नमूना है। असली हेल्पलाइन: 1800-XXX-XXXX' : 'This is a placeholder. Real helpline: 1800-XXX-XXXX'}</p>
        <button className="full-btn primary" onClick={onClose}>{lang === 'ta' ? 'மூடு' : lang === 'hi' ? 'बंद करें' : 'Close'}</button>
      </div>
    </div>
  );
}
