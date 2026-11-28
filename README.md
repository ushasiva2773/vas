# Sarkari Saathi

Voice-first assistant that helps people in Tamil Nadu find government schemes they may qualify for and prepare applications.

## Run

```
docker compose up --build
```

Open http://localhost:8080 in Chrome (mic needs localhost or HTTPS).

No keys or `.env` file needed.

## Tests

```
npm test
```

## Real vs Mocked

- **Real:** voice Q&A, eligibility rules, scheme matching, localStorage persistence, all three languages
- **Mocked:** photo upload check, reminders (shown in-app only), helpline number, scheme data (invented names and rules — not real schemes)

## Supported Languages

Tamil (default), Hindi, English. Code-mixed input accepted at every step.

## Known Limits

- Compound Tamil number words (e.g. "அறுபத்தி இரண்டு") cannot be parsed; user is asked to tap a band instead
- Browser speech recognition accuracy depends on mic quality and internet connection
- Voice recognition requires internet (browser speech service)
- SpeechSynthesis voice availability varies by OS/browser

## Project Structure

```
src/
  main.jsx       — entry point
  App.jsx        — all screens and UI logic
  speech.js      — Web Speech API (listen + speak)
  parser.js      — keyword parser for ta/hi/en
  eligibility.js — rule-based scheme matching
  schemes.js     — 12 sample schemes
  i18n.js        — UI strings (ta/hi/en)
  styles.css     — mobile-first plain CSS
  parser.test.js — parser and eligibility unit tests
  flow.test.js   — tap-only flow and eligibility rule tests
```
