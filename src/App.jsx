import React, { useState, useEffect, useRef, useCallback } from 'react';
import { t } from './i18n.js';
import { speak, stopSpeaking, isSpeechRecognitionSupported, listen } from './speech.js';
import { parseInput, parseYesNo } from './parser.js';
import { getResults, canShowResults } from './eligibility.js';
import schemes from './schemes.js';

const QUESTIONS = ['age', 'occupation', 'income', 'land', 'disability', 'gender'];

const AGE_BANDS = [
  { label: 'Under 18', value: 10 },
  { label: '18–25', value: 22 },
  { label: '26–40', value: 33 },
  { label: '41–59', value: 50 },
  { label: '60+', value: 65 },
];

const INCOME_BANDS = [
  { label: 'Under ₹1 Lakh', value: 100000 },
  { label: '₹1–2.5 Lakh', value: 250000 },
  { label: '₹2.5–5 Lakh', value: 500000 },
  { label: 'Above ₹5 Lakh', value: 600000 },
];

const OCCS = [
  { label: 'Farmer', value: 'farmer' },
  { label: 'Student', value: 'student' },
  { label: 'Worker', value: 'worker' },
  { label: 'Homemaker', value: 'homemaker' },
  { label: 'Senior Citizen', value: 'senior' },
  { label: 'Other', value: 'other' },
];

const OCC_LABELS_TA = ['விவசாயி', 'மாணவர்', 'தொழிலாளி', 'இல்லத்தரசி', 'முதியவர்', 'மற்றவை'];
const OCC_LABELS_HI = ['किसान', 'छात्र', 'मजदूर', 'गृहिणी', 'वरिष्ठ नागरिक', 'अन्य'];

function occLabel(lang, value) {
  const idx = OCCS.findIndex(o => o.value === value);
  if (lang === 'ta' && idx >= 0) return OCC_LABELS_TA[idx];
  if (lang === 'hi' && idx >= 0) return OCC_LABELS_HI[idx];
  return OCCS.find(o => o.value === value)?.label || value;
}

function incomeLabel(lang, value) {
  if (value <= 100000) return lang === 'ta' ? '₹1 லட்சத்திற்கு கீழ்' : lang === 'hi' ? '₹1 लाख से कम' : 'Under ₹1 Lakh';
  if (value <= 250000) return lang === 'ta' ? '₹1–2.5 லட்சம்' : lang === 'hi' ? '₹1–2.5 लाख' : '₹1–2.5 Lakh';
  if (value <= 500000) return lang === 'ta' ? '₹2.5–5 லட்சம்' : lang === 'hi' ? '₹2.5–5 लाख' : '₹2.5–5 Lakh';
  return lang === 'ta' ? '₹5 லட்சத்திற்கு மேல்' : lang === 'hi' ? '₹5 लाख से ऊपर' : 'Above ₹5 Lakh';
}

function formatConfirm(lang, question, value) {
  if (question === 'age') return `${value} ${lang === 'ta' ? 'வயது' : lang === 'hi' ? 'साल' : 'years old'}`;
  if (question === 'occupation') return occLabel(lang, value);
  if (question === 'income') return incomeLabel(lang, value);
  if (question === 'land') return value ? (lang === 'ta' ? 'நிலம் உள்ளது' : lang === 'hi' ? 'जमीन है' : 'You own land') : (lang === 'ta' ? 'நிலம் இல்லை' : lang === 'hi' ? 'जमीन नहीं' : 'No land');
  if (question === 'disability') return value ? (lang === 'ta' ? 'குறைபாடு உள்ளது' : lang === 'hi' ? 'विकलांगता है' : 'Has disability') : (lang === 'ta' ? 'குறைபாடு இல்லை' : lang === 'hi' ? 'विकलांगता नहीं' : 'No disability');
  if (question === 'gender') return value === 'female' ? (lang === 'ta' ? 'பெண்' : lang === 'hi' ? 'महिला' : 'Female') : (lang === 'ta' ? 'ஆண்' : lang === 'hi' ? 'पुरुष' : 'Male');
  return String(value);
}

function questionText(lang, q) {
  const map = {
    age: { ta: 'உங்கள் வயது என்ன?', hi: 'आपकी उम्र क्या है?', en: 'How old are you?' },
    occupation: { ta: 'உங்கள் தொழில் என்ன?', hi: 'आपका व्यवसाय क्या है?', en: 'What is your occupation?' },
    income: { ta: 'உங்கள் குடும்பத்தின் வருட வருமானம் என்ன?', hi: 'आपके परिवार की सालाना आय कितनी है?', en: 'What is your family\'s yearly income?' },
    land: { ta: 'நீங்கள் நிலம் வைத்திருக்கிறீர்களா?', hi: 'क्या आपके पास जमीन है?', en: 'Do you own any land?' },
    disability: { ta: 'உங்களுக்கு ஏதேனும் உடல் குறைபாடு உள்ளதா?', hi: 'क्या आपको कोई विकलांगता है?', en: 'Do you have any disability?' },
    gender: { ta: 'நீங்கள் பெண்ணா அல்லது ஆணா?', hi: 'आप महिला हैं या पुरुष?', en: 'What is your gender?' },
  };
  return (map[q] || {})[lang] || (map[q] || {}).en || q;
}

function loadStorage() {
  try { return JSON.parse(localStorage.getItem('ss_data') || '{}'); } catch { return {}; }
}
function saveStorage(data) {
  try { localStorage.setItem('ss_data', JSON.stringify(data)); } catch {}
}

// ---- Main App ----
export default function App() {
  const stored = loadStorage();
  const [screen, setScreen] = useState(stored.screen || 'lang');
  const [lang, setLang] = useState(stored.lang || 'en');
  const [mode, setMode] = useState(stored.mode || 'self');
  const [profile, setProfile] = useState(stored.profile || {});
  const [applications, setApplications] = useState(stored.applications || []);
  const [selectedScheme, setSelectedScheme] = useState(null);
  const [applyScheme, setApplyScheme] = useState(null);
  const [helplineVisible, setHelplineVisible] = useState(false);
  const [reminderMsg, setReminderMsg] = useState(null);

  useEffect(() => {
    saveStorage({ screen, lang, mode, profile, applications });
  }, [screen, lang, mode, profile, applications]);

  function goTo(s) { setScreen(s); }

  function handleDelete() {
    localStorage.removeItem('ss_data');
    setScreen('lang'); setLang('en'); setMode('self');
    setProfile({}); setApplications([]);
  }

  if (screen === 'lang') {
    return <LangScreen onSelect={(l) => { setLang(l); goTo('chat'); }} />;
  }

  if (screen === 'chat') {
    return (
      <ChatScreen
        lang={lang} mode={mode} setMode={setMode}
        profile={profile} setProfile={setProfile}
        onResults={() => goTo('results')}
        onDelete={handleDelete}
        onTalkHuman={() => setHelplineVisible(true)}
        helplineVisible={helplineVisible}
        setHelplineVisible={setHelplineVisible}
      />
    );
  }

  if (screen === 'results') {
    return (
      <ResultsScreen
        lang={lang} profile={profile}
        onDetail={(r) => { setSelectedScheme(r); goTo('detail'); }}
        onApply={(s) => { setApplyScheme(s); goTo('apply'); }}
        onBack={() => goTo('chat')}
        onDelete={handleDelete}
        onTalkHuman={() => setHelplineVisible(true)}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
      />
    );
  }

  if (screen === 'detail' && selectedScheme) {
    return (
      <DetailScreen
        lang={lang} result={selectedScheme}
        onApply={() => { setApplyScheme(selectedScheme.scheme); goTo('apply'); }}
        onBack={() => goTo('results')}
        onDelete={handleDelete}
        onTalkHuman={() => setHelplineVisible(true)}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
      />
    );
  }

  if (screen === 'apply' && applyScheme) {
    return (
      <ApplyScreen
        lang={lang} scheme={applyScheme} profile={profile}
        onSubmit={(app) => { setApplications(prev => [...prev, app]); goTo('tracker'); }}
        onBack={() => goTo('results')}
        onDelete={handleDelete}
        onTalkHuman={() => setHelplineVisible(true)}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
      />
    );
  }

  if (screen === 'tracker') {
    return (
      <TrackerScreen
        lang={lang} applications={applications} setApplications={setApplications}
        onDelete={handleDelete}
        onTalkHuman={() => setHelplineVisible(true)}
        reminderMsg={reminderMsg} setReminderMsg={setReminderMsg}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
        onBack={() => goTo('results')}
      />
    );
  }

  return <div className="screen"><p>Loading…</p></div>;
}

// ---- Language screen ----
function LangScreen({ onSelect }) {
  useEffect(() => {
    setTimeout(() => speak('Welcome to Sarkari Saathi! Choose your language.', 'en'), 300);
  }, []);

  return (
    <div className="lang-screen">
      <div className="lang-logo">🏛️</div>
      <h1 className="lang-title">Sarkari Saathi</h1>
      <p className="lang-subtitle">Your government scheme assistant</p>
      <p className="lang-subtitle" style={{ marginTop: 4 }}>सरकारी योजना सहायक · அரசு திட்ட உதவியாளர்</p>
      <div className="lang-btn-group">
        <button className="lang-opt lang-opt-en" onClick={() => { stopSpeaking(); onSelect('en'); }}>
          🇬🇧 English
        </button>
        <button className="lang-opt" onClick={() => { stopSpeaking(); onSelect('ta'); }}>
          தமிழ்
        </button>
        <button className="lang-opt" onClick={() => { stopSpeaking(); onSelect('hi'); }}>
          हिन्दी
        </button>
      </div>
    </div>
  );
}

// ---- Chat screen (core voice flow) ----
const CHAT_STEPS = ['consent', 'mode', ...QUESTIONS, 'done'];

function ChatScreen({ lang, mode, setMode, profile, setProfile, onResults, onDelete, onTalkHuman, helplineVisible, setHelplineVisible }) {
  const [messages, setMessages] = useState([]);
  const [step, setStep] = useState('consent');
  const [awaitConfirm, setAwaitConfirm] = useState(null); // { question, value }
  const [listening, setListening] = useState(false);
  const [voiceDenied, setVoiceDenied] = useState(!isSpeechRecognitionSupported());
  const [ageInput, setAgeInput] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const bottomRef = useRef(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  function addMsg(role, text, opts = {}) {
    setMessages(prev => [...prev, { role, text, ...opts }]);
  }

  function botSay(text, opts = {}) {
    addMsg('bot', text, opts);
    speak(text, lang);
  }

  function userSay(text) {
    addMsg('user', text);
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Start conversation
  useEffect(() => {
    const greeting = lang === 'ta'
      ? 'வணக்கம்! நான் சர்க்கார் சாத்தி. உங்களுக்கு பொருந்தும் அரசு திட்டங்களை கண்டுபிடிக்க உதவுவேன்.'
      : lang === 'hi'
      ? 'नमस्ते! मैं सरकारी साथी हूँ। मैं आपके लिए सही सरकारी योजनाएं खोजने में मदद करूँगा।'
      : 'Hello! I am Sarkari Saathi. I will help you find government schemes you may qualify for.';

    const consentMsg = lang === 'ta'
      ? 'உங்கள் குரல் உங்கள் உலாவியில் மட்டுமே பயன்படுத்தப்படும். ஆதார் அல்லது வங்கி எண்களை சொல்லாதீர்கள். தொடரலாமா?'
      : lang === 'hi'
      ? 'आपकी आवाज़ केवल आपके ब्राउज़र में प्रोसेस होती है। कृपया आधार या बैंक नंबर न बोलें। क्या हम आगे बढ़ें?'
      : "Your voice is only processed in your browser. Please don't say Aadhaar or bank numbers. Ready to start?";

    setTimeout(() => {
      addMsg('bot', greeting);
      speak(greeting, lang);
      setTimeout(() => {
        addMsg('bot', consentMsg, { isConsent: true });
        speak(consentMsg, lang);
      }, 1200);
    }, 400);
  }, []);

  function advanceStep(currentProfile) {
    // Find next unanswered question
    const remaining = QUESTIONS.filter(q => currentProfile[q] === undefined);

    if (remaining.length === 0 || (currentProfile.age !== undefined && currentProfile.occupation !== undefined && currentProfile.income !== undefined)) {
      // We have minimum required — offer results
      const doneMsg = lang === 'ta'
        ? 'நன்றி! இப்போது உங்களுக்கு பொருந்தும் திட்டங்களை காட்டுகிறேன்.'
        : lang === 'hi'
        ? 'धन्यवाद! अब मैं आपके लिए योजनाएं दिखाता हूँ।'
        : 'Great, thank you! Let me show you the schemes you may qualify for.';

      setTimeout(() => {
        addMsg('bot', doneMsg, { showResults: true });
        speak(doneMsg, lang);
      }, 300);
      setStep('done');
      return;
    }

    const nextQ = remaining[0];
    setStep(nextQ);
    const qText = questionText(lang, nextQ);
    setTimeout(() => {
      addMsg('bot', qText, { question: nextQ });
      speak(qText, lang);
    }, 300);
  }

  function handleConsentYes() {
    userSay(lang === 'ta' ? 'ஒப்புக்கொள்கிறேன்' : lang === 'hi' ? 'हाँ, शुरू करें' : 'Yes, let\'s start');
    const modeMsg = lang === 'ta'
      ? 'இது உங்களுக்காகவா அல்லது வேறொருவருக்கு உதவுகிறீர்களா?'
      : lang === 'hi'
      ? 'क्या यह आपके लिए है या किसी और के लिए?'
      : 'Is this for yourself, or are you helping someone else?';
    setTimeout(() => {
      addMsg('bot', modeMsg, { isModeQ: true });
      speak(modeMsg, lang);
    }, 400);
    setStep('mode');
  }

  function handleModeSelect(m) {
    setMode(m);
    const label = m === 'self'
      ? (lang === 'ta' ? 'என்னுடையது' : lang === 'hi' ? 'मेरे लिए' : 'For myself')
      : (lang === 'ta' ? 'யாரோவொருவருக்கு உதவுகிறேன்' : lang === 'hi' ? 'किसी और के लिए' : "Helping someone else");
    userSay(label);
    const ageQ = questionText(lang, 'age');
    setTimeout(() => {
      addMsg('bot', ageQ, { question: 'age' });
      speak(ageQ, lang);
    }, 400);
    setStep('age');
  }

  function handleTapAnswer(question, value) {
    const display = formatConfirm(lang, question, value);
    const confirmMsg = lang === 'ta'
      ? `நான் கேட்டது: ${display}. சரியா?`
      : lang === 'hi'
      ? `मैंने सुना: ${display}. क्या यह सही है?`
      : `I heard: ${display}. Is that right?`;
    userSay(display);
    setTimeout(() => {
      addMsg('bot', confirmMsg, { isConfirm: true, question, value });
      speak(confirmMsg, lang);
      setAwaitConfirm({ question, value });
    }, 300);
  }

  function handleVoiceResult(transcript, question) {
    const r = parseInput(transcript);
    let value = null;

    if (question === 'age') value = r.age !== undefined ? r.age : null;
    else if (question === 'occupation') value = r.occupation || null;
    else if (question === 'income') value = r.income !== undefined ? r.income : null;
    else if (question === 'land') value = r.land !== undefined ? r.land : parseYesNo(transcript);
    else if (question === 'disability') value = r.disability !== undefined ? r.disability : parseYesNo(transcript);
    else if (question === 'gender') value = r.gender || null;

    if (value !== null && value !== undefined) {
      handleTapAnswer(question, value);
    } else {
      const retry = lang === 'ta'
        ? 'தெளிவாக புரியவில்லை. மீண்டும் முயற்சிக்கவும் அல்லது கீழே உள்ள பொத்தானை தட்டவும்.'
        : lang === 'hi'
        ? 'स्पष्ट नहीं हुआ। कृपया फिर कोशिश करें या नीचे टैप करें।'
        : "I didn't catch that. Please try again or tap an option below.";
      addMsg('bot', retry);
      speak(retry, lang);
    }
  }

  function confirmAnswer(question, value) {
    const newProfile = { ...profileRef.current };
    if (value !== undefined) newProfile[question] = value;
    setProfile(newProfile);
    setAwaitConfirm(null);
    advanceStep(newProfile);
  }

  function rejectAnswer() {
    setAwaitConfirm(null);
    const reaskMsg = lang === 'ta'
      ? 'மன்னிக்கவும்! மீண்டும் கேட்கிறேன். ' + questionText(lang, step)
      : lang === 'hi'
      ? 'माफ करें! फिर से पूछता हूँ। ' + questionText(lang, step)
      : 'Sorry about that! Let me ask again. ' + questionText(lang, step);
    setTimeout(() => {
      addMsg('bot', reaskMsg, { question: step });
      speak(reaskMsg, lang);
    }, 300);
  }

  function skipOptional() {
    const skipped = lang === 'ta' ? 'தெரியவில்லை' : lang === 'hi' ? 'पता नहीं' : "Don't know";
    userSay(skipped);
    confirmAnswer(step, undefined);
  }

  function startListening() {
    if (voiceDenied || listening || awaitConfirm) return;
    setListening(true);
    setRetryCount(0);
    const rec = listen(lang, (transcript) => {
      setListening(false);
      if (awaitConfirm) {
        const yn = parseYesNo(transcript);
        if (yn === true) confirmAnswer(awaitConfirm.question, awaitConfirm.value);
        else if (yn === false) rejectAnswer();
      } else if (step !== 'consent' && step !== 'mode' && step !== 'done') {
        handleVoiceResult(transcript, step);
      }
    }, (err) => {
      setListening(false);
      if (err === 'denied') {
        setVoiceDenied(true);
        addMsg('bot', lang === 'ta' ? 'மைக் அனுமதி மறுக்கப்பட்டது. கீழே உள்ள பொத்தான்களை தட்டவும்.' : lang === 'hi' ? 'माइक की अनुमति नहीं मिली। नीचे टैप करें।' : 'Mic access denied. Please tap the options below.');
      } else if (retryCount < 1) {
        setRetryCount(1);
        setListening(true);
        listen('en', (t2) => {
          setListening(false);
          if (step !== 'consent' && step !== 'mode' && step !== 'done') handleVoiceResult(t2, step);
        }, () => {
          setListening(false);
          addMsg('bot', lang === 'en' ? "Couldn't hear clearly. Please tap an option." : "I couldn't hear. Please tap an option below.");
        });
      } else {
        addMsg('bot', lang === 'ta' ? 'தெளிவாக கேட்கவில்லை. கீழே தட்டவும்.' : lang === 'hi' ? 'स्पष्ट नहीं सुना। नीचे टैप करें।' : "Couldn't hear. Please tap an option.");
      }
    });
  }

  const lastBotMsg = [...messages].reverse().find(m => m.role === 'bot');
  const isOptional = ['land', 'disability', 'gender'].includes(step);

  return (
    <div className="chat-layout">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}

      <div className="chat-header">
        <span className="chat-header-icon">🏛️</span>
        <span className="chat-header-name">Sarkari Saathi</span>
        <div className="chat-header-actions">
          <button className="header-btn" onClick={onTalkHuman} title="Talk to a human">📞</button>
          <button className="header-btn danger" onClick={onDelete} title="Delete my data">🗑</button>
        </div>
      </div>

      {voiceDenied && (
        <div className="voice-off-bar">Voice is off — tap the options to answer</div>
      )}

      <div className="chat-messages">
        {messages.map((msg, i) => (
          <div key={i} className={`chat-bubble-wrap ${msg.role}`}>
            {msg.role === 'bot' && <span className="bot-avatar">🏛️</span>}
            <div className={`chat-bubble ${msg.role}`}>
              <p>{msg.text}</p>
              {msg.role === 'bot' && (
                <button className="replay-inline" onClick={() => speak(msg.text, lang)} title="Replay">▶</button>
              )}
            </div>
          </div>
        ))}

        {/* Inline action buttons attached to last bot message */}
        {lastBotMsg?.isConsent && step === 'consent' && (
          <div className="quick-replies">
            <button className="qr-btn primary" onClick={handleConsentYes}>
              {lang === 'ta' ? '✓ ஒப்புக்கொள்கிறேன்' : lang === 'hi' ? '✓ सहमत हूँ' : '✓ Agree & Start'}
            </button>
            <button className="qr-btn danger" onClick={onDelete}>
              {lang === 'ta' ? '🗑 தகவல்களை நீக்கு' : lang === 'hi' ? '🗑 डेटा हटाएं' : '🗑 Delete my data'}
            </button>
          </div>
        )}

        {lastBotMsg?.isModeQ && step === 'mode' && (
          <div className="quick-replies">
            <button className="qr-btn primary" onClick={() => handleModeSelect('self')}>
              {lang === 'ta' ? '👤 என்னுடையது' : lang === 'hi' ? '👤 मेरे लिए' : '👤 For myself'}
            </button>
            <button className="qr-btn" onClick={() => handleModeSelect('helper')}>
              {lang === 'ta' ? '👥 வேறொருவருக்கு' : lang === 'hi' ? '👥 किसी और के लिए' : '👥 Helping someone'}
            </button>
          </div>
        )}

        {awaitConfirm && (
          <div className="quick-replies">
            <button className="qr-btn primary" onClick={() => confirmAnswer(awaitConfirm.question, awaitConfirm.value)}>
              {lang === 'ta' ? '✓ ஆம், சரி' : lang === 'hi' ? '✓ हाँ, सही है' : '✓ Yes, correct'}
            </button>
            <button className="qr-btn" onClick={rejectAnswer}>
              {lang === 'ta' ? '✗ இல்லை, மாற்று' : lang === 'hi' ? '✗ नहीं, बदलें' : '✗ No, change it'}
            </button>
          </div>
        )}

        {!awaitConfirm && step !== 'consent' && step !== 'mode' && step !== 'done' && (
          <TapOptions lang={lang} question={step} ageInput={ageInput} setAgeInput={setAgeInput}
            onTap={(v) => handleTapAnswer(step, v)}
            isOptional={isOptional} onSkip={skipOptional} />
        )}

        {step === 'done' && (
          <div className="quick-replies">
            <button className="qr-btn primary big" onClick={onResults}>
              {lang === 'ta' ? '📋 திட்டங்களை காண்க' : lang === 'hi' ? '📋 योजनाएं देखें' : '📋 See my schemes'}
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="chat-input-bar">
        {!voiceDenied && (
          <button
            className={`mic-fab ${listening ? 'mic-active' : ''}`}
            onClick={startListening}
            disabled={listening || step === 'consent' || step === 'mode' || step === 'done'}
            aria-label="Speak"
          >
            {listening ? (
              <><span className="mic-icon">⏹</span><span className="mic-label">Listening…</span></>
            ) : (
              <><span className="mic-icon">🎤</span><span className="mic-label">Tap to speak</span></>
            )}
          </button>
        )}
        {step === 'done' && (
          <button className="tracker-fab" onClick={() => {}}>
            {lang === 'ta' ? '📋 கண்காணிப்பு' : lang === 'hi' ? '📋 ट्रैकर' : '📋 Tracker'}
          </button>
        )}
      </div>
    </div>
  );
}

// ---- Tap option chips ----
function TapOptions({ lang, question, ageInput, setAgeInput, onTap, isOptional, onSkip }) {
  if (question === 'age') {
    return (
      <div className="tap-section">
        <div className="quick-replies">
          {AGE_BANDS.map(b => (
            <button key={b.value} className="qr-btn" onClick={() => onTap(b.value)}>{b.label}</button>
          ))}
        </div>
        <div className="age-row">
          <input type="number" className="age-input" placeholder={lang === 'ta' ? 'வயது உள்ளிடவும்' : lang === 'hi' ? 'उम्र लिखें' : 'Type exact age'} value={ageInput} onChange={e => setAgeInput(e.target.value)} min="1" max="120" />
          <button className="qr-btn primary" onClick={() => { const v = parseInt(ageInput, 10); if (v >= 1 && v <= 120) onTap(v); }}>→</button>
        </div>
      </div>
    );
  }
  if (question === 'occupation') {
    const labels = lang === 'ta' ? OCC_LABELS_TA : lang === 'hi' ? OCC_LABELS_HI : OCCS.map(o => o.label);
    return (
      <div className="quick-replies">
        {OCCS.map((o, i) => (
          <button key={o.value} className="qr-btn" onClick={() => onTap(o.value)}>{labels[i]}</button>
        ))}
      </div>
    );
  }
  if (question === 'income') {
    return (
      <div className="quick-replies">
        {INCOME_BANDS.map(b => (
          <button key={b.value} className="qr-btn" onClick={() => onTap(b.value)}>{b.label}</button>
        ))}
      </div>
    );
  }
  if (question === 'land' || question === 'disability') {
    return (
      <div className="quick-replies">
        <button className="qr-btn primary" onClick={() => onTap(true)}>{lang === 'ta' ? '✓ ஆம்' : lang === 'hi' ? '✓ हाँ' : '✓ Yes'}</button>
        <button className="qr-btn" onClick={() => onTap(false)}>{lang === 'ta' ? '✗ இல்லை' : lang === 'hi' ? '✗ नहीं' : '✗ No'}</button>
        {isOptional && <button className="qr-btn skip" onClick={onSkip}>{lang === 'ta' ? 'தெரியவில்லை' : lang === 'hi' ? 'पता नहीं' : "Don't know"}</button>}
      </div>
    );
  }
  if (question === 'gender') {
    return (
      <div className="quick-replies">
        <button className="qr-btn" onClick={() => onTap('female')}>{lang === 'ta' ? '👩 பெண்' : lang === 'hi' ? '👩 महिला' : '👩 Female'}</button>
        <button className="qr-btn" onClick={() => onTap('male')}>{lang === 'ta' ? '👨 ஆண்' : lang === 'hi' ? '👨 पुरुष' : '👨 Male'}</button>
        {isOptional && <button className="qr-btn skip" onClick={onSkip}>{lang === 'ta' ? 'தெரியவில்லை' : lang === 'hi' ? 'पता नहीं' : "Skip"}</button>}
      </div>
    );
  }
  return null;
}

// ---- Results screen ----
function ResultsScreen({ lang, profile, onDetail, onApply, onBack, onDelete, onTalkHuman, helplineVisible, setHelplineVisible }) {
  const { likely, maybe } = getResults(profile);
  const total = likely.length + maybe.length;

  useEffect(() => {
    const msg = total > 0
      ? (lang === 'ta' ? `நீங்கள் ${total} திட்டங்களுக்கு தகுதி பெறலாம்.` : lang === 'hi' ? `आप ${total} योजनाओं के लिए योग्य हो सकते हैं।` : `You may qualify for ${total} scheme${total !== 1 ? 's' : ''}.`)
      : (lang === 'ta' ? 'தற்போது பொருந்தும் திட்டங்கள் இல்லை.' : lang === 'hi' ? 'अभी कोई मेल खाती योजना नहीं।' : 'No matching schemes found.');
    speak(msg, lang);
  }, []);

  return (
    <div className="screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      <div className="results-header">
        <button className="back-btn" onClick={onBack}>← {lang === 'ta' ? 'திரும்பு' : lang === 'hi' ? 'वापस' : 'Back'}</button>
        <div className="results-actions">
          <button className="header-btn" onClick={onTalkHuman}>📞</button>
          <button className="header-btn danger" onClick={onDelete}>🗑</button>
        </div>
      </div>
      <div className="sample-banner">⚠️ {lang === 'ta' ? 'மாதிரி தகவல். உள்ளூர் அலுவலகத்தில் உறுதிப்படுத்திக் கொள்ளுங்கள்.' : lang === 'hi' ? 'नमूना जानकारी। स्थानीय कार्यालय से पुष्टि करें।' : 'Sample information. Confirm with your local office.'}</div>

      <h2 className="results-title">
        {total > 0
          ? (lang === 'ta' ? `${total} திட்டங்கள் கண்டுபிடிக்கப்பட்டன` : lang === 'hi' ? `${total} योजनाएं मिलीं` : `${total} scheme${total !== 1 ? 's' : ''} found`)
          : (lang === 'ta' ? 'திட்டங்கள் இல்லை' : lang === 'hi' ? 'कोई योजना नहीं' : 'No schemes found')
        }
      </h2>

      {likely.length > 0 && (
        <section>
          <div className="result-section-label likely">{lang === 'ta' ? '✓ நிச்சயமாக பொருந்தும்' : lang === 'hi' ? '✓ संभावित योग्य' : '✓ Likely Eligible'}</div>
          {likely.map(r => <SchemeCard key={r.scheme.id} result={r} lang={lang} onDetail={() => onDetail(r)} onApply={() => onApply(r.scheme)} />)}
        </section>
      )}

      {maybe.length > 0 && (
        <section>
          <div className="result-section-label maybe">{lang === 'ta' ? '? ஒருவேளை பொருந்தலாம்' : lang === 'hi' ? '? शायद योग्य' : '? Maybe Eligible'}</div>
          {maybe.map(r => <SchemeCard key={r.scheme.id} result={r} lang={lang} onDetail={() => onDetail(r)} onApply={() => onApply(r.scheme)} />)}
        </section>
      )}

      {total === 0 && <p className="no-schemes">{lang === 'ta' ? 'தற்போது பொருந்தும் திட்டங்கள் இல்லை.' : lang === 'hi' ? 'अभी कोई मेल खाती योजना नहीं।' : 'No matching schemes at this time.'}</p>}
    </div>
  );
}

function SchemeCard({ result, lang, onDetail, onApply }) {
  const { scheme, status, missingFields } = result;
  return (
    <div className={`scheme-card ${status}`}>
      <h4>{scheme.name[lang] || scheme.name.en}</h4>
      <p className="benefit-text">{scheme.benefit[lang] || scheme.benefit.en}</p>
      {missingFields?.length > 0 && (
        <p className="missing-info">
          {lang === 'ta' ? 'தேவை: ' : lang === 'hi' ? 'चाहिए: ' : 'Needs: '}{missingFields.join(', ')}
        </p>
      )}
      <div className="card-actions">
        <button className="card-btn" onClick={onDetail}>{lang === 'ta' ? 'விவரங்கள்' : lang === 'hi' ? 'विवरण' : 'Details'}</button>
        <button className="card-btn primary" onClick={onApply}>{lang === 'ta' ? 'விண்ணப்பிக்கவும்' : lang === 'hi' ? 'आवेदन करें' : 'Apply'}</button>
      </div>
    </div>
  );
}

// ---- Detail screen ----
function DetailScreen({ lang, result, onApply, onBack, onDelete, onTalkHuman, helplineVisible, setHelplineVisible }) {
  const { scheme, reasons, missingFields } = result;
  return (
    <div className="screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      <div className="results-header">
        <button className="back-btn" onClick={onBack}>←</button>
        <div className="results-actions">
          <button className="header-btn" onClick={onTalkHuman}>📞</button>
          <button className="header-btn danger" onClick={onDelete}>🗑</button>
        </div>
      </div>
      <div className="sample-banner">⚠️ {lang === 'ta' ? 'மாதிரி தகவல். உள்ளூர் அலுவலகத்தில் உறுதிப்படுத்திக் கொள்ளுங்கள்.' : lang === 'hi' ? 'नमूना जानकारी।' : 'Sample information. Confirm with your local office.'}</div>

      <h2>{scheme.name[lang] || scheme.name.en}</h2>

      <div className="detail-card">
        <div className="detail-row"><strong>{lang === 'ta' ? 'பலன்' : lang === 'hi' ? 'लाभ' : 'Benefit'}:</strong><p>{scheme.benefit[lang] || scheme.benefit.en}</p></div>
      </div>
      <div className="detail-card">
        <div className="detail-row"><strong>{lang === 'ta' ? 'ஏன் பொருந்துகிறது' : lang === 'hi' ? 'यह क्यों?' : 'Why this?'}:</strong>
          <ul>{reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
          {missingFields?.length > 0 && <p className="missing-info">{lang === 'ta' ? 'இன்னும் தேவை: ' : lang === 'hi' ? 'अभी चाहिए: ' : 'Still needs: '}{missingFields.join(', ')}</p>}
        </div>
      </div>
      <div className="detail-card">
        <div className="detail-row"><strong>{lang === 'ta' ? 'ஆவணங்கள்' : lang === 'hi' ? 'दस्तावेज़' : 'Documents'}:</strong>
          <ul>{(scheme.documents[lang] || scheme.documents.en).map((d, i) => <li key={i}>{d}</li>)}</ul>
        </div>
      </div>
      <div className="detail-card">
        <div className="detail-row"><strong>{lang === 'ta' ? 'எங்கே விண்ணப்பிக்கலாம்' : lang === 'hi' ? 'कहाँ आवेदन करें' : 'Where to Apply'}:</strong><p>{scheme.whereToApply[lang] || scheme.whereToApply.en}</p></div>
        <p className="last-verified">{lang === 'ta' ? 'கடைசியாக சரிபார்க்கப்பட்டது' : lang === 'hi' ? 'अंतिम सत्यापित' : 'Last verified'}: {scheme.lastVerified}</p>
      </div>

      <button className="big-btn primary" style={{ width: '100%', marginTop: '1rem' }} onClick={onApply}>
        {lang === 'ta' ? 'இப்போது விண்ணப்பிக்கவும்' : lang === 'hi' ? 'अभी आवेदन करें' : 'Apply Now'}
      </button>
    </div>
  );
}

// ---- Apply screen ----
function ApplyScreen({ lang, scheme, profile, onSubmit, onBack, onDelete, onTalkHuman, helplineVisible, setHelplineVisible }) {
  const [name, setName] = useState('');
  const [localProfile, setLocalProfile] = useState({ ...profile });

  function handleSubmit() {
    const app = {
      id: Date.now(),
      scheme: scheme.id,
      schemeName: scheme.name[lang] || scheme.name.en,
      who: name || (lang === 'ta' ? 'விண்ணப்பதாரர்' : lang === 'hi' ? 'आवेदक' : 'Applicant'),
      status: 'submitted',
      date: new Date().toLocaleDateString(),
      remind: false,
    };
    onSubmit(app);
  }

  return (
    <div className="screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      <div className="results-header">
        <button className="back-btn" onClick={onBack}>←</button>
        <div className="results-actions"><button className="header-btn danger" onClick={onDelete}>🗑</button></div>
      </div>
      <div className="sample-banner">⚠️ {lang === 'ta' ? 'மாதிரி விண்ணப்பம்.' : lang === 'hi' ? 'नमूना आवेदन।' : 'Sample application form.'}</div>
      <h2>{scheme.name[lang] || scheme.name.en}</h2>

      <div className="apply-form">
        <label>{lang === 'ta' ? 'பெயர்' : lang === 'hi' ? 'नाम' : 'Name'}
          <input type="text" className="text-input" value={name} onChange={e => setName(e.target.value)} placeholder={lang === 'ta' ? 'பெயர் உள்ளிடவும்' : lang === 'hi' ? 'नाम दर्ज करें' : 'Enter name'} />
        </label>
        <label>{lang === 'ta' ? 'வயது' : lang === 'hi' ? 'उम्र' : 'Age'}
          <input type="number" className="text-input" value={localProfile.age || ''} onChange={e => setLocalProfile(p => ({ ...p, age: parseInt(e.target.value) || undefined }))} />
        </label>
        <label>{lang === 'ta' ? 'தொழில்' : lang === 'hi' ? 'व्यवसाय' : 'Occupation'}
          <select className="text-input" value={localProfile.occupation || ''} onChange={e => setLocalProfile(p => ({ ...p, occupation: e.target.value }))}>
            <option value="">—</option>
            {OCCS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      </div>

      <button className="big-btn primary" style={{ width: '100%', marginTop: '1rem' }} onClick={handleSubmit}>
        {lang === 'ta' ? '✓ சமர்ப்பிக்கப்பட்டதாக குறிக்கவும்' : lang === 'hi' ? '✓ जमा किया हुआ चिह्नित करें' : '✓ Mark as Submitted'}
      </button>
    </div>
  );
}

// ---- Tracker screen ----
function TrackerScreen({ lang, applications, setApplications, onDelete, onTalkHuman, reminderMsg, setReminderMsg, helplineVisible, setHelplineVisible, onBack }) {
  const statuses = [
    { value: 'docsPending', label: lang === 'ta' ? 'ஆவணங்கள் நிலுவை' : lang === 'hi' ? 'दस्तावेज़ लंबित' : 'Documents Pending' },
    { value: 'submitted', label: lang === 'ta' ? 'சமர்ப்பிக்கப்பட்டது' : lang === 'hi' ? 'जमा किया' : 'Submitted' },
    { value: 'underReview', label: lang === 'ta' ? 'மதிப்பாய்வில்' : lang === 'hi' ? 'समीक्षा में' : 'Under Review' },
    { value: 'approved', label: lang === 'ta' ? 'அங்கீகரிக்கப்பட்டது' : lang === 'hi' ? 'स्वीकृत' : 'Approved' },
    { value: 'rejected', label: lang === 'ta' ? 'நிராகரிக்கப்பட்டது' : lang === 'hi' ? 'अस्वीकृत' : 'Rejected' },
  ];

  return (
    <div className="screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      <div className="results-header">
        <button className="back-btn" onClick={onBack}>← {lang === 'ta' ? 'திரும்பு' : lang === 'hi' ? 'वापस' : 'Back'}</button>
        <div className="results-actions">
          <button className="header-btn" onClick={onTalkHuman}>📞</button>
          <button className="header-btn danger" onClick={onDelete}>🗑</button>
        </div>
      </div>
      <h2>{lang === 'ta' ? 'விண்ணப்ப கண்காணிப்பு' : lang === 'hi' ? 'आवेदन ट्रैकर' : 'Application Tracker'}</h2>
      {reminderMsg && <div className="reminder-toast">🔔 {reminderMsg}</div>}
      {applications.length === 0 && <p className="no-schemes">{lang === 'ta' ? 'விண்ணப்பங்கள் இல்லை.' : lang === 'hi' ? 'कोई आवेदन नहीं।' : 'No applications yet.'}</p>}
      {applications.map(app => {
        const statusLabel = statuses.find(s => s.value === app.status)?.label || app.status;
        return (
          <div key={app.id} className="tracker-card">
            <h4>{app.schemeName}</h4>
            <p>{app.who} · {app.date}</p>
            <select className="status-select" value={app.status} onChange={e => setApplications(apps => apps.map(a => a.id === app.id ? { ...a, status: e.target.value } : a))}>
              {statuses.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            {!app.remind && (
              <button className="remind-btn" onClick={() => {
                const msg = `${app.schemeName} — ${lang === 'ta' ? 'நினைவூட்டல் அமைக்கப்பட்டது' : lang === 'hi' ? 'रिमाइंडर सेट' : 'Reminder set'}`;
                setReminderMsg(msg);
                setApplications(apps => apps.map(a => a.id === app.id ? { ...a, remind: true } : a));
                speak(msg, lang);
                setTimeout(() => setReminderMsg(null), 4000);
              }}>🔔 {lang === 'ta' ? 'நினைவூட்டு' : lang === 'hi' ? 'याद दिलाएं' : 'Remind me'}</button>
            )}
            {app.remind && <span className="reminder-set">🔔 {lang === 'ta' ? 'நினைவூட்டல் உள்ளது' : lang === 'hi' ? 'रिमाइंडर सेट' : 'Reminder set'}</span>}
          </div>
        );
      })}
    </div>
  );
}

function HelplineModal({ lang, onClose }) {
  const msg = lang === 'ta' ? 'இது ஒரு மாதிரி மட்டுமே. உண்மையான ஹெல்ப்லைன்: 1800-XXX-XXXX' : lang === 'hi' ? 'यह केवल नमूना है। असली हेल्पलाइन: 1800-XXX-XXXX' : 'This is a placeholder only. Real helpline: 1800-XXX-XXXX';
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <h3>📞 {lang === 'ta' ? 'ஒரு மனிதரிடம் பேசுங்கள்' : lang === 'hi' ? 'किसी इंसान से बात करें' : 'Talk to a Human'}</h3>
        <p>{msg}</p>
        <button className="big-btn primary" onClick={onClose}>{lang === 'ta' ? 'மூடு' : lang === 'hi' ? 'बंद करें' : 'Close'}</button>
      </div>
    </div>
  );
}
