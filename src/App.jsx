import React, { useState, useEffect, useCallback } from 'react';
import { t } from './i18n.js';
import { speak, stopSpeaking, isSpeechRecognitionSupported, listen } from './speech.js';
import { parseInput, parseYesNo } from './parser.js';
import { getResults, canShowResults } from './eligibility.js';
import schemes from './schemes.js';

const SCREENS = { lang: 'lang', mode: 'mode', consent: 'consent', ask: 'ask', results: 'results', detail: 'detail', docs: 'docs', apply: 'apply', tracker: 'tracker', helper: 'helper' };

const QUESTIONS = ['age', 'occupation', 'income', 'land', 'disability', 'gender'];

const AGE_BANDS = [
  { label: 'under18', max: 17, mid: 10 },
  { label: 'age1825', min: 18, max: 25, mid: 22 },
  { label: 'age2640', min: 26, max: 40, mid: 33 },
  { label: 'age4159', min: 41, max: 59, mid: 50 },
  { label: 'age60plus', min: 60, mid: 65 },
];

const INCOME_BANDS = [
  { label: 'under1L', value: 100000 },
  { label: 'income1to2_5', value: 250000 },
  { label: 'income2_5to5', value: 500000 },
  { label: 'above5L', value: 600000 },
];

const OCCS = ['farmer', 'student', 'worker', 'homemaker', 'senior', 'other'];

function loadStorage() {
  try {
    return JSON.parse(localStorage.getItem('ss_data') || '{}');
  } catch { return {}; }
}

function saveStorage(data) {
  try { localStorage.setItem('ss_data', JSON.stringify(data)); } catch {}
}

function MicButton({ onClick, listening, disabled }) {
  return (
    <button
      className={`mic-btn ${listening ? 'mic-active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-label="Start listening"
    >
      <span className="mic-icon">{listening ? '⏹' : '🎤'}</span>
      <span className="mic-label">{listening ? 'Listening…' : 'Speak'}</span>
    </button>
  );
}

function ReplayButton({ text, lang }) {
  return (
    <button className="replay-btn" onClick={() => speak(text, lang)}>
      ▶ {t(lang, 'replay')}
    </button>
  );
}

function BottomNav({ lang, screen, setScreen, mode, onDeleteData, onTalkHuman }) {
  return (
    <nav className="bottom-nav">
      <button
        className={screen === SCREENS.ask || screen === SCREENS.results ? 'nav-active' : ''}
        onClick={() => setScreen(canShowResults ? SCREENS.results : SCREENS.ask)}
      >
        🏠 Home
      </button>
      <button
        className={screen === SCREENS.tracker ? 'nav-active' : ''}
        onClick={() => setScreen(SCREENS.tracker)}
      >
        📋 {t(lang, 'tracker')}
      </button>
      {mode === 'helper' && (
        <button
          className={screen === SCREENS.helper ? 'nav-active' : ''}
          onClick={() => setScreen(SCREENS.helper)}
        >
          👥 {t(lang, 'helperDash')}
        </button>
      )}
      <button onClick={onTalkHuman}>📞 {t(lang, 'talkHuman')}</button>
      <button onClick={onDeleteData} className="delete-btn">🗑 {t(lang, 'deleteData')}</button>
    </nav>
  );
}

export default function App() {
  const stored = loadStorage();

  const [screen, setScreen] = useState(stored.screen || SCREENS.lang);
  const [lang, setLang] = useState(stored.lang || 'en');
  const [mode, setMode] = useState(stored.mode || 'self');
  const [profile, setProfile] = useState(stored.profile || {});
  const [applications, setApplications] = useState(stored.applications || []);
  const [helperLog, setHelperLog] = useState(stored.helperLog || []);

  const [qIndex, setQIndex] = useState(0);
  const [pendingValue, setPendingValue] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [voiceError, setVoiceError] = useState(null);
  const [voiceDenied, setVoiceDenied] = useState(!isSpeechRecognitionSupported());
  const [listening, setListening] = useState(false);
  const [recognition, setRecognition] = useState(null);
  const [ageInput, setAgeInput] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  const [selectedScheme, setSelectedScheme] = useState(null);
  const [helplineVisible, setHelplineVisible] = useState(false);
  const [reminderMsg, setReminderMsg] = useState(null);
  const [applyScheme, setApplyScheme] = useState(null);
  const [applyName, setApplyName] = useState('');

  const persist = useCallback((patch) => {
    const next = { screen, lang, mode, profile, applications, helperLog, ...patch };
    saveStorage(next);
  }, [screen, lang, mode, profile, applications, helperLog]);

  useEffect(() => {
    persist({});
  }, [screen, lang, mode, profile, applications, helperLog]);

  function goTo(s) { setScreen(s); persist({ screen: s }); }

  function handleDeleteData() {
    localStorage.removeItem('ss_data');
    setScreen(SCREENS.lang); setLang('en'); setMode('self');
    setProfile({}); setApplications([]); setHelperLog([]);
    setQIndex(0); setPendingValue(null); setConfirming(false);
  }

  function handleTalkHuman() {
    setHelplineVisible(true);
    speak(t(lang, 'helplineNote'), lang);
  }

  // ---- Language screen ----
  if (screen === SCREENS.lang) {
    return <LangScreen onSelect={(l) => { setLang(l); goTo(SCREENS.mode); }} />;
  }

  // ---- Mode screen ----
  if (screen === SCREENS.mode) {
    return <ModeScreen lang={lang} onSelect={(m) => { setMode(m); goTo(SCREENS.consent); speak(t(lang, 'consentText'), lang); }} />;
  }

  // ---- Consent screen ----
  if (screen === SCREENS.consent) {
    return (
      <div className="screen">
        <h2>{t(lang, 'consentTitle')}</h2>
        <p className="consent-text">{t(lang, 'consentText')}</p>
        <ReplayButton text={t(lang, 'consentText')} lang={lang} />
        <div className="btn-row">
          <button className="big-btn primary" onClick={() => { goTo(SCREENS.ask); setQIndex(0); speak(questionText(lang, 0), lang); }}>
            {t(lang, 'agree')}
          </button>
          <button className="big-btn danger" onClick={handleDeleteData}>
            {t(lang, 'deleteData')}
          </button>
        </div>
      </div>
    );
  }

  // ---- Ask screen ----
  if (screen === SCREENS.ask) {
    return (
      <AskScreen
        lang={lang} profile={profile} setProfile={setProfile}
        qIndex={qIndex} setQIndex={setQIndex}
        pendingValue={pendingValue} setPendingValue={setPendingValue}
        confirming={confirming} setConfirming={setConfirming}
        voiceError={voiceError} setVoiceError={setVoiceError}
        voiceDenied={voiceDenied} setVoiceDenied={setVoiceDenied}
        listening={listening} setListening={setListening}
        recognition={recognition} setRecognition={setRecognition}
        ageInput={ageInput} setAgeInput={setAgeInput}
        retryCount={retryCount} setRetryCount={setRetryCount}
        onDone={() => goTo(SCREENS.results)}
        mode={mode}
        onDeleteData={handleDeleteData} onTalkHuman={handleTalkHuman}
        setScreen={setScreen} applications={applications} helperLog={helperLog}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
      />
    );
  }

  // ---- Results screen ----
  if (screen === SCREENS.results) {
    const { likely, maybe } = getResults(profile);
    const total = likely.length + maybe.length;
    const msg = total > 0 ? t(lang, 'youMayQualify', { n: total }) : t(lang, 'noSchemes');
    return (
      <div className="screen">
        {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
        <h2>{msg}</h2>
        <ReplayButton text={msg} lang={lang} />
        <div className="sample-banner">{t(lang, 'sampleBanner')}</div>

        {likely.length > 0 && (
          <section>
            <h3 className="section-label likely-label">{t(lang, 'likely')}</h3>
            {likely.map(r => (
              <SchemeCard key={r.scheme.id} result={r} lang={lang}
                onDetail={() => { setSelectedScheme(r); goTo(SCREENS.detail); }}
                onApply={() => { setApplyScheme(r.scheme); goTo(SCREENS.apply); }}
              />
            ))}
          </section>
        )}

        {maybe.length > 0 && (
          <section>
            <h3 className="section-label maybe-label">{t(lang, 'maybe')}</h3>
            {maybe.map(r => (
              <SchemeCard key={r.scheme.id} result={r} lang={lang}
                onDetail={() => { setSelectedScheme(r); goTo(SCREENS.detail); }}
                onApply={() => { setApplyScheme(r.scheme); goTo(SCREENS.apply); }}
              />
            ))}
          </section>
        )}

        {total === 0 && <p className="no-schemes">{t(lang, 'noSchemes')}</p>}

        <BottomNav lang={lang} screen={screen} setScreen={goTo} mode={mode}
          onDeleteData={handleDeleteData} onTalkHuman={handleTalkHuman} />
      </div>
    );
  }

  // ---- Detail screen ----
  if (screen === SCREENS.detail && selectedScheme) {
    const { scheme, reasons, missingFields } = selectedScheme;
    return (
      <div className="screen">
        {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
        <button className="back-btn" onClick={() => goTo(SCREENS.results)}>← {t(lang, 'back')}</button>
        <div className="sample-banner">{t(lang, 'sampleBanner')}</div>
        <h2>{scheme.name[lang] || scheme.name.en}</h2>
        <div className="detail-section">
          <strong>{t(lang, 'benefit')}:</strong>
          <p>{scheme.benefit[lang] || scheme.benefit.en}</p>
        </div>
        <div className="detail-section">
          <strong>{t(lang, 'whyThis')}:</strong>
          <ul>{reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
          {missingFields.length > 0 && (
            <p className="missing-note">{t(lang, 'needsAnswer', { field: missingFields.join(', ') })}</p>
          )}
        </div>
        <div className="detail-section">
          <strong>{t(lang, 'documents')}:</strong>
          <ul>{(scheme.documents[lang] || scheme.documents.en).map((d, i) => <li key={i}>{d}</li>)}</ul>
        </div>
        <div className="detail-section">
          <strong>{t(lang, 'whereToApply')}:</strong>
          <p>{scheme.whereToApply[lang] || scheme.whereToApply.en}</p>
        </div>
        <div className="detail-section">
          <small>{t(lang, 'lastVerified')}: {scheme.lastVerified}</small>
        </div>
        <button className="big-btn primary" onClick={() => { setApplyScheme(scheme); goTo(SCREENS.apply); }}>
          {t(lang, 'applyNow')}
        </button>
        <BottomNav lang={lang} screen={screen} setScreen={goTo} mode={mode}
          onDeleteData={handleDeleteData} onTalkHuman={handleTalkHuman} />
      </div>
    );
  }

  // ---- Docs screen ----
  if (screen === SCREENS.docs && selectedScheme) {
    return (
      <DocsScreen lang={lang} scheme={selectedScheme.scheme}
        onBack={() => goTo(SCREENS.detail)}
        onDeleteData={handleDeleteData} onTalkHuman={handleTalkHuman}
        screen={screen} setScreen={goTo} mode={mode}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
      />
    );
  }

  // ---- Apply screen ----
  if (screen === SCREENS.apply && applyScheme) {
    return (
      <ApplyScreen lang={lang} scheme={applyScheme} profile={profile}
        applyName={applyName} setApplyName={setApplyName}
        onSubmit={(app) => {
          const newApps = [...applications, app];
          setApplications(newApps);
          if (mode === 'helper') {
            setHelperLog(prev => [...prev, { ...app, helper: true }]);
          }
          goTo(SCREENS.tracker);
        }}
        onBack={() => goTo(SCREENS.results)}
        onDeleteData={handleDeleteData} onTalkHuman={handleTalkHuman}
        screen={screen} setScreen={goTo} mode={mode}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
      />
    );
  }

  // ---- Tracker screen ----
  if (screen === SCREENS.tracker) {
    return (
      <TrackerScreen lang={lang} applications={applications} setApplications={setApplications}
        onDeleteData={handleDeleteData} onTalkHuman={handleTalkHuman}
        screen={screen} setScreen={goTo} mode={mode}
        reminderMsg={reminderMsg} setReminderMsg={setReminderMsg}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
      />
    );
  }

  // ---- Helper dashboard ----
  if (screen === SCREENS.helper) {
    return (
      <HelperDash lang={lang} helperLog={helperLog} applications={applications}
        onDeleteData={handleDeleteData} onTalkHuman={handleTalkHuman}
        screen={screen} setScreen={goTo} mode={mode}
        helplineVisible={helplineVisible} setHelplineVisible={setHelplineVisible}
      />
    );
  }

  return <div className="screen"><p>Loading…</p></div>;
}

// ---- Language selection screen ----
function LangScreen({ onSelect }) {
  useEffect(() => {
    speak('Welcome to Sarkari Saathi! Which language do you prefer?', 'en');
  }, []);

  return (
    <div className="screen lang-screen">
      <h1 className="app-title">Sarkari Saathi</h1>
      <p className="welcome-text">Welcome! Choose your language.</p>
      <div className="lang-btn-group">
        <button className="lang-btn lang-btn-primary" onClick={() => { stopSpeaking(); speak('For yourself, or helping someone?', 'en'); onSelect('en'); }}>
          🇬🇧 English
          <span className="lang-default-badge">Default</span>
        </button>
        <button className="lang-btn" onClick={() => { stopSpeaking(); speak('நீங்கள் யாருக்காக விண்ணப்பிக்கிறீர்கள்?', 'ta'); onSelect('ta'); }}>
          தமிழ்
        </button>
        <button className="lang-btn" onClick={() => { stopSpeaking(); speak('यह किसके लिए है?', 'hi'); onSelect('hi'); }}>
          हिन्दी
        </button>
      </div>
      <p className="lang-hint">Tap to select · You can speak in Tamil, Hindi, or English at any time</p>
    </div>
  );
}

// ---- Mode screen ----
function ModeScreen({ lang, onSelect }) {
  const msg = lang === 'ta'
    ? 'இது உங்களுக்காகவா அல்லது வேறொருவருக்கு உதவுகிறீர்களா?'
    : lang === 'hi'
    ? 'यह आपके लिए है या किसी और की मदद कर रहे हैं?'
    : 'Is this for yourself, or are you helping someone else?';

  useEffect(() => {
    speak(msg, lang);
  }, []);

  return (
    <div className="screen">
      <h2>{msg}</h2>
      <ReplayButton text={msg} lang={lang} />
      <div className="btn-row" style={{ marginTop: '1.5rem' }}>
        <button className="big-btn primary" onClick={() => onSelect('self')}>
          {t(lang, 'selfMode')}
        </button>
        <button className="big-btn" onClick={() => onSelect('helper')}>
          {t(lang, 'helperMode')}
        </button>
      </div>
    </div>
  );
}

// ---- Helper: question text ----
function questionText(lang, index) {
  const keys = ['askAge', 'askOccupation', 'askIncome', 'askLand', 'askDisability', 'askGender'];
  return t(lang, keys[index] || 'askAge');
}

// ---- AskScreen ----
function AskScreen({ lang, profile, setProfile, qIndex, setQIndex, pendingValue, setPendingValue, confirming, setConfirming, voiceError, setVoiceError, voiceDenied, setVoiceDenied, listening, setListening, recognition, setRecognition, ageInput, setAgeInput, retryCount, setRetryCount, onDone, mode, onDeleteData, onTalkHuman, setScreen, applications, helperLog, helplineVisible, setHelplineVisible }) {
  const question = QUESTIONS[qIndex];
  const qText = questionText(lang, qIndex);

  useEffect(() => {
    speak(qText, lang);
  }, [qIndex]);

  function startListening() {
    if (voiceDenied) return;
    setVoiceError(null);
    setListening(true);
    const rec = listen(lang, (transcript, confidence) => {
      setListening(false);
      handleVoiceResult(transcript);
    }, (err) => {
      setListening(false);
      if (err === 'denied') {
        setVoiceDenied(true);
      } else if (retryCount < 1) {
        setRetryCount(c => c + 1);
        // Retry once with English as fallback
        const rec2 = listen('en', (t2) => { setListening(false); handleVoiceResult(t2); }, () => {
          setListening(false);
          setVoiceError('failed');
          speak(t(lang, 'couldntHear'), lang);
        });
        setRecognition(rec2);
      } else {
        setVoiceError(err);
        speak(t(lang, 'couldntHear'), lang);
      }
    });
    setRecognition(rec);
  }

  function handleVoiceResult(transcript) {
    const parsed = parseFromQuestion(question, transcript);
    if (parsed !== null && parsed !== undefined) {
      setPendingValue(parsed);
      setConfirming(true);
      const readback = `${t(lang, 'iHeard')} ${formatValue(lang, question, parsed)}. ${t(lang, 'isCorrect')}`;
      speak(readback, lang);
    } else {
      setVoiceError('parse_fail');
      speak(t(lang, 'couldntHear'), lang);
    }
  }

  function parseFromQuestion(q, text) {
    const r = parseInput(text);
    if (q === 'age') return r.age !== undefined ? r.age : null;
    if (q === 'occupation') return r.occupation || null;
    if (q === 'income') return r.income !== undefined ? r.income : null;
    if (q === 'land') {
      if (r.land !== undefined) return r.land;
      const yn = parseYesNo(text);
      return yn;
    }
    if (q === 'disability') {
      if (r.disability !== undefined) return r.disability;
      return parseYesNo(text);
    }
    if (q === 'gender') return r.gender || null;
    return null;
  }

  function confirmAnswer(val) {
    const newProfile = { ...profile };
    if (val !== undefined) newProfile[question] = val;
    setProfile(newProfile);
    setConfirming(false);
    setPendingValue(null);
    setRetryCount(0);

    const nextIndex = qIndex + 1;
    if (nextIndex >= QUESTIONS.length) {
      onDone();
    } else {
      setQIndex(nextIndex);
      speak(questionText(lang, nextIndex), lang);
    }
  }

  function rejectAnswer() {
    setConfirming(false);
    setPendingValue(null);
    speak(qText, lang);
  }

  function tapAnswer(val) {
    setPendingValue(val);
    setConfirming(true);
    const readback = `${t(lang, 'iHeard')} ${formatValue(lang, question, val)}. ${t(lang, 'isCorrect')}`;
    speak(readback, lang);
  }

  if (confirming && pendingValue !== null) {
    const readback = `${t(lang, 'iHeard')} ${formatValue(lang, question, pendingValue)}. ${t(lang, 'isCorrect')}`;
    return (
      <div className="screen">
        {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
        <div className="confirm-box">
          <p className="confirm-text">{readback}</p>
          <ReplayButton text={readback} lang={lang} />
          <div className="btn-row">
            <button className="big-btn primary" onClick={() => confirmAnswer(pendingValue)}>{t(lang, 'yes')}</button>
            <button className="big-btn" onClick={rejectAnswer}>{t(lang, 'no')}</button>
          </div>
        </div>
        <BottomNav lang={lang} screen="ask" setScreen={setScreen} mode={mode}
          onDeleteData={onDeleteData} onTalkHuman={onTalkHuman} />
      </div>
    );
  }

  const optional = ['land', 'disability', 'gender'];
  const isOptional = optional.includes(question);

  return (
    <div className="screen ask-screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      {voiceDenied && <div className="voice-off-banner">{t(lang, 'voiceOff')}</div>}

      <div className="progress-bar-wrap">
        <div className="progress-bar" style={{ width: `${((qIndex + 1) / QUESTIONS.length) * 100}%` }} />
      </div>
      <p className="step-label">Step {qIndex + 1} of {QUESTIONS.length}</p>

      <div className="question-area">
        <p className="question-text">{qText}</p>
        <ReplayButton text={qText} lang={lang} />
      </div>

      {!voiceDenied && (
        <MicButton onClick={startListening} listening={listening} disabled={listening} />
      )}

      {listening && <p className="listening-hint">Listening… speak now</p>}

      {voiceError && (
        <div className="voice-error-wrap">
          <p className="voice-error">{t(lang, 'couldntHear')}</p>
          {voiceError === 'failed' && (
            <button className="retry-voice-btn" onClick={() => { setVoiceError(null); setRetryCount(0); }}>
              {t(lang, 'tryVoiceAgain')}
            </button>
          )}
        </div>
      )}

      <div className="tap-label">— or tap an answer —</div>
      <TapOptions lang={lang} question={question} ageInput={ageInput} setAgeInput={setAgeInput}
        onTap={tapAnswer} />

      {isOptional && (
        <button className="skip-btn" onClick={() => confirmAnswer(undefined)}>
          {lang === 'ta' ? 'தெரியவில்லை / தவிர்' : lang === 'hi' ? 'पता नहीं / छोड़ें' : "Don't know / Skip"}
        </button>
      )}

      <BottomNav lang={lang} screen="ask" setScreen={setScreen} mode={mode}
        onDeleteData={onDeleteData} onTalkHuman={onTalkHuman} />
    </div>
  );
}

function TapOptions({ lang, question, ageInput, setAgeInput, onTap }) {
  if (question === 'age') {
    return (
      <div className="tap-options">
        {AGE_BANDS.map(b => (
          <button key={b.label} className="tap-btn" onClick={() => onTap(b.mid)}>
            {t(lang, b.label)}
          </button>
        ))}
        <div className="age-input-row">
          <input
            type="number" className="age-input" placeholder="Enter age"
            value={ageInput} onChange={e => setAgeInput(e.target.value)}
            min="1" max="120"
          />
          <button className="tap-btn" onClick={() => { const v = parseInt(ageInput, 10); if (v >= 1 && v <= 120) onTap(v); }}>
            {t(lang, 'next')}
          </button>
        </div>
      </div>
    );
  }
  if (question === 'occupation') {
    return (
      <div className="tap-options">
        {OCCS.map(o => (
          <button key={o} className="tap-btn" onClick={() => onTap(o)}>
            {t(lang, o)}
          </button>
        ))}
      </div>
    );
  }
  if (question === 'income') {
    return (
      <div className="tap-options">
        {INCOME_BANDS.map(b => (
          <button key={b.label} className="tap-btn" onClick={() => onTap(b.value)}>
            {t(lang, b.label)}
          </button>
        ))}
      </div>
    );
  }
  if (question === 'land' || question === 'disability') {
    return (
      <div className="tap-options">
        <button className="tap-btn" onClick={() => onTap(true)}>{t(lang, 'yes')}</button>
        <button className="tap-btn" onClick={() => onTap(false)}>{t(lang, 'no')}</button>
      </div>
    );
  }
  if (question === 'gender') {
    return (
      <div className="tap-options">
        <button className="tap-btn" onClick={() => onTap('female')}>{t(lang, 'female')}</button>
        <button className="tap-btn" onClick={() => onTap('male')}>{t(lang, 'male')}</button>
      </div>
    );
  }
  return null;
}

function formatValue(lang, question, value) {
  if (question === 'age') return `${value} ${lang === 'ta' ? 'வயது' : lang === 'hi' ? 'साल' : 'years'}`;
  if (question === 'occupation') return t(lang, value);
  if (question === 'income') {
    if (value >= 100000) return `₹${(value / 100000).toFixed(1)} ${lang === 'ta' ? 'லட்சம்' : lang === 'hi' ? 'लाख' : 'lakh'}`;
    return `₹${value}`;
  }
  if (question === 'land' || question === 'disability') return t(lang, value ? 'yes' : 'no');
  if (question === 'gender') return t(lang, value);
  return String(value);
}

function SchemeCard({ result, lang, onDetail, onApply }) {
  const { scheme, status, missingFields } = result;
  return (
    <div className={`scheme-card ${status}`}>
      <h4>{scheme.name[lang] || scheme.name.en}</h4>
      <p className="benefit-short">{scheme.benefit[lang] || scheme.benefit.en}</p>
      {missingFields && missingFields.length > 0 && (
        <p className="missing-fields">
          {missingFields.map(f => t(lang, 'needsAnswer', { field: t(lang, f + 'Label') || f })).join(' · ')}
        </p>
      )}
      <div className="card-actions">
        <button className="card-btn" onClick={onDetail}>{t(lang, 'viewDetails')}</button>
        <button className="card-btn primary" onClick={onApply}>{t(lang, 'applyNow')}</button>
      </div>
    </div>
  );
}

// ---- Docs screen ----
function DocsScreen({ lang, scheme, onBack, onDeleteData, onTalkHuman, screen, setScreen, mode, helplineVisible, setHelplineVisible }) {
  const docs = scheme.documents[lang] || scheme.documents.en;
  const [checked, setChecked] = useState({});
  const [photoMock, setPhotoMock] = useState({});

  const missing = docs.filter((_, i) => !checked[i]);
  useEffect(() => {
    if (missing.length > 0) speak(missing.join(', '), lang);
  }, []);

  return (
    <div className="screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      <button className="back-btn" onClick={onBack}>← {t(lang, 'back')}</button>
      <div className="sample-banner">{t(lang, 'sampleBanner')}</div>
      <h2>{t(lang, 'documents')}</h2>
      <ul className="doc-list">
        {docs.map((doc, i) => (
          <li key={i} className="doc-item">
            <label>
              <input type="checkbox" checked={!!checked[i]} onChange={() => setChecked(c => ({ ...c, [i]: !c[i] }))} />
              <span className={checked[i] ? 'ticked' : ''}>{doc}</span>
            </label>
            <button className="photo-btn" onClick={() => setPhotoMock(p => ({ ...p, [i]: true }))}>
              {photoMock[i] ? `✓ ${t(lang, 'ticked')}` : t(lang, 'uploadPhoto')}
            </button>
          </li>
        ))}
      </ul>
      <BottomNav lang={lang} screen={screen} setScreen={setScreen} mode={mode}
        onDeleteData={onDeleteData} onTalkHuman={onTalkHuman} />
    </div>
  );
}

// ---- Apply screen ----
function ApplyScreen({ lang, scheme, profile, applyName, setApplyName, onSubmit, onBack, onDeleteData, onTalkHuman, screen, setScreen, mode, helplineVisible, setHelplineVisible }) {
  const [localProfile, setLocalProfile] = useState({ ...profile });

  function handleSubmit() {
    const app = {
      id: Date.now(),
      scheme: scheme.id,
      schemeName: scheme.name[lang] || scheme.name.en,
      who: applyName || (lang === 'ta' ? 'விண்ணப்பதாரர்' : lang === 'hi' ? 'आवेदक' : 'Applicant'),
      status: 'submitted',
      date: new Date().toLocaleDateString(),
      remind: false,
    };
    onSubmit(app);
    speak(t(lang, 'submitted'), lang);
  }

  return (
    <div className="screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      <button className="back-btn" onClick={onBack}>← {t(lang, 'back')}</button>
      <div className="sample-banner">{t(lang, 'sampleBanner')}</div>
      <h2>{scheme.name[lang] || scheme.name.en}</h2>

      <div className="apply-form">
        <label>{t(lang, 'name')}
          <input type="text" value={applyName} onChange={e => setApplyName(e.target.value)}
            placeholder={t(lang, 'enterName')} className="text-input" />
        </label>

        <label>{t(lang, 'ageLabel')}
          <input type="number" value={localProfile.age || ''} className="text-input"
            onChange={e => setLocalProfile(p => ({ ...p, age: parseInt(e.target.value) || undefined }))} />
        </label>

        <label>{t(lang, 'occupationLabel')}
          <select value={localProfile.occupation || ''} className="text-input"
            onChange={e => setLocalProfile(p => ({ ...p, occupation: e.target.value }))}>
            <option value="">—</option>
            {OCCS.map(o => <option key={o} value={o}>{t(lang, o)}</option>)}
          </select>
        </label>

        <label>{t(lang, 'incomeLabel')}
          <select value={localProfile.income || ''} className="text-input"
            onChange={e => setLocalProfile(p => ({ ...p, income: parseInt(e.target.value) }))}>
            <option value="">—</option>
            {INCOME_BANDS.map(b => <option key={b.label} value={b.value}>{t(lang, b.label)}</option>)}
          </select>
        </label>
      </div>

      <button className="big-btn primary" onClick={handleSubmit}>{t(lang, 'markSubmitted')}</button>
      <BottomNav lang={lang} screen={screen} setScreen={setScreen} mode={mode}
        onDeleteData={onDeleteData} onTalkHuman={onTalkHuman} />
    </div>
  );
}

// ---- Tracker screen ----
const STATUS_OPTIONS = ['docsPending', 'submitted', 'underReview', 'approved', 'rejected'];

function TrackerScreen({ lang, applications, setApplications, onDeleteData, onTalkHuman, screen, setScreen, mode, reminderMsg, setReminderMsg, helplineVisible, setHelplineVisible }) {
  function updateStatus(id, status) {
    setApplications(apps => apps.map(a => a.id === id ? { ...a, status } : a));
  }

  function setReminder(app) {
    const msg = `${t(lang, 'reminderSet')} — ${app.schemeName}`;
    setReminderMsg(msg);
    setApplications(apps => apps.map(a => a.id === app.id ? { ...a, remind: true } : a));
    speak(msg, lang);
    setTimeout(() => setReminderMsg(null), 4000);
  }

  return (
    <div className="screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      <h2>{t(lang, 'tracker')}</h2>
      {reminderMsg && <div className="reminder-toast">{reminderMsg}</div>}
      {applications.length === 0 && <p>{lang === 'ta' ? 'விண்ணப்பங்கள் இல்லை.' : lang === 'hi' ? 'कोई आवेदन नहीं।' : 'No applications yet.'}</p>}
      {applications.map(app => (
        <div key={app.id} className="tracker-card">
          <h4>{app.schemeName}</h4>
          <p>{app.who} · {app.date}</p>
          <select value={app.status} className="status-select"
            onChange={e => updateStatus(app.id, e.target.value)}>
            {STATUS_OPTIONS.map(s => (
              <option key={s} value={s}>{t(lang, s)}</option>
            ))}
          </select>
          {!app.remind && (
            <button className="remind-btn" onClick={() => setReminder(app)}>{t(lang, 'remindMe')}</button>
          )}
          {app.remind && <span className="reminder-set">🔔 {t(lang, 'reminderSet')}</span>}
        </div>
      ))}
      <BottomNav lang={lang} screen={screen} setScreen={setScreen} mode={mode}
        onDeleteData={onDeleteData} onTalkHuman={onTalkHuman} />
    </div>
  );
}

// ---- Helper dashboard ----
function HelperDash({ lang, helperLog, applications, onDeleteData, onTalkHuman, screen, setScreen, mode, helplineVisible, setHelplineVisible }) {
  const thisWeek = applications.filter(a => {
    const d = new Date(a.date);
    const now = new Date();
    const diff = (now - d) / (1000 * 60 * 60 * 24);
    return diff <= 7;
  });

  const statusCounts = {};
  applications.forEach(a => { statusCounts[a.status] = (statusCounts[a.status] || 0) + 1; });

  return (
    <div className="screen">
      {helplineVisible && <HelplineModal lang={lang} onClose={() => setHelplineVisible(false)} />}
      <h2>{t(lang, 'helperDash')}</h2>
      <div className="helper-stats">
        <div className="stat-box">
          <div className="stat-num">{applications.length}</div>
          <div className="stat-label">{t(lang, 'peopleHelped')}</div>
        </div>
        <div className="stat-box">
          <div className="stat-num">{thisWeek.length}</div>
          <div className="stat-label">{t(lang, 'appsThisWeek')}</div>
        </div>
      </div>
      <div className="status-breakdown">
        {Object.entries(statusCounts).map(([s, n]) => (
          <div key={s} className="status-row">
            <span>{t(lang, s)}</span>
            <span className="status-count">{n}</span>
          </div>
        ))}
      </div>
      {applications.length === 0 && <p style={{ marginTop: '1rem' }}>{lang === 'ta' ? 'இன்னும் விண்ணப்பங்கள் இல்லை.' : 'No applications yet.'}</p>}
      <BottomNav lang={lang} screen={screen} setScreen={setScreen} mode={mode}
        onDeleteData={onDeleteData} onTalkHuman={onTalkHuman} />
    </div>
  );
}

function HelplineModal({ lang, onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <h3>{t(lang, 'talkHuman')}</h3>
        <p>{t(lang, 'helplineNote')}</p>
        <button className="big-btn" onClick={onClose}>{t(lang, 'close')}</button>
      </div>
    </div>
  );
}
