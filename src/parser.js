// Keyword parser for Tamil, Hindi, English voice input
// Handles numbers, income/age cues, negation, and code-mixed words

const tamilDigits = { 'ஒன்று': 1, 'இரண்டு': 2, 'மூன்று': 3, 'நான்கு': 4, 'ஐந்து': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9, 'பத்து': 10, 'பதினொன்று': 11, 'பன்னிரண்டு': 12, 'பதிமூன்று': 13, 'பதினான்கு': 14, 'பதினைந்து': 15, 'பதினாறு': 16, 'பதினேழு': 17, 'பதினெட்டு': 18, 'பத்தொன்பது': 19, 'இருபது': 20, 'முப்பது': 30, 'நாற்பது': 40, 'ஐம்பது': 50, 'அறுபது': 60, 'எழுபது': 70, 'எண்பது': 80, 'தொண்ணூறு': 90, 'நூறு': 100 };
const hindiDigits = { 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19, 'बीस': 20, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90, 'सौ': 100 };
const englishDigits = { 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12, 'thirteen': 13, 'fourteen': 14, 'fifteen': 15, 'sixteen': 16, 'seventeen': 17, 'eighteen': 18, 'nineteen': 19, 'twenty': 20, 'thirty': 30, 'forty': 40, 'fifty': 50, 'sixty': 60, 'seventy': 70, 'eighty': 80, 'ninety': 90, 'hundred': 100 };

const AGE_CUES = /(?:age|i am|i'm|aged|வயது|வயதுள்ள|उम्र|साल|year(?:s)?)\s*(?:is|of|:)?\s*/i;
const INCOME_CUES = /(?:income|salary|earn|வருமானம்|வருவாய்|आय|कमाई|rupees|₹|rs\.?)\s*/i;
const SKIP_UNITS = /(?:acre|ஏக்கர்|एकड़|rupee|₹|rs\.?|kid|son|daughter|child|children|member)/i;
const LAKH_PATTERN = /(?:lakh|லட்சம்|lacs?|लाख)/i;
const ONE_LAKH_PATTERN = /(?:ஒரு\s+லட்சம்|one\s+lakh|ek\s+lakh|एक\s+लाख)/i;

const OCCUPATION_MAP = {
  farmer: 'farmer', vivasayi: 'farmer', விவசாயி: 'farmer', kisan: 'farmer', किसान: 'farmer',
  student: 'student', student: 'student', மாணவர்: 'student', छात्र: 'student', छात्रा: 'student',
  worker: 'worker', தொழிலாளி: 'worker', मजदूर: 'worker', labour: 'worker', labor: 'worker', labourer: 'worker',
  homemaker: 'homemaker', இல்லத்தரசி: 'homemaker', गृहिणी: 'homemaker', housewife: 'homemaker',
  senior: 'senior', முதியவர்: 'senior', वरिष्ठ: 'senior', pension: 'senior', பென்ஷன்: 'senior',
};

function wordToNumber(text) {
  let t = text.toLowerCase().trim();
  for (const [word, val] of Object.entries(tamilDigits)) {
    if (t.includes(word)) return val;
  }
  for (const [word, val] of Object.entries(hindiDigits)) {
    if (t.includes(word)) return val;
  }
  for (const [word, val] of Object.entries(englishDigits)) {
    const re = new RegExp(`\\b${word}\\b`, 'i');
    if (re.test(t)) return val;
  }
  return null;
}

function extractLakhAmount(text) {
  if (ONE_LAKH_PATTERN.test(text)) return 100000;
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:lakh|லட்சம்|lacs?|लाख)/i);
  if (m) return Math.round(parseFloat(m[1]) * 100000);
  const wordMatch = text.match(/(\w+)\s*(?:lakh|லட்சம்|lacs?|लाख)/i);
  if (wordMatch) {
    const n = wordToNumber(wordMatch[1]);
    if (n !== null) return n * 100000;
  }
  return null;
}

function isNegated(text, keyword) {
  const negWords = ['no', 'not', 'none', 'இல்லை', 'நிலம் இல்லை', 'नहीं', 'नही'];
  const lowerText = text.toLowerCase();
  for (const neg of negWords) {
    if (lowerText.includes(neg)) return true;
  }
  return false;
}

export function parseInput(text) {
  const result = {};
  let working = text;

  // Parse income first and remove from text to avoid mis-reading as age
  const lakhAmt = extractLakhAmount(working);
  if (lakhAmt !== null) {
    result.income = lakhAmt;
    working = working.replace(LAKH_PATTERN, '').replace(ONE_LAKH_PATTERN, '').replace(/\d+(?:\.\d+)?/, '');
  } else if (INCOME_CUES.test(working)) {
    const incomeSection = working.match(new RegExp(INCOME_CUES.source + '(\\d+)', 'i'));
    if (incomeSection) {
      result.income = parseInt(incomeSection[1], 10);
      working = working.replace(incomeSection[0], '');
    }
  }

  // Parse occupation — use simple includes for non-ASCII words, word boundary for ASCII
  for (const [word, occ] of Object.entries(OCCUPATION_MAP)) {
    const isAscii = /^[\x00-\x7F]+$/.test(word);
    const matched = isAscii
      ? new RegExp(`\\b${word}\\b`, 'i').test(working)
      : working.includes(word);
    if (matched) {
      result.occupation = occ;
      break;
    }
  }

  // Parse land
  const landKeywords = /(?:land|நிலம்|जमीन|ज़मीन|acres?|ஏக்கர்)/i;
  if (landKeywords.test(working)) {
    if (isNegated(working, '(?:land|நிலம்|जमीन|ज़मीन)')) {
      result.land = false;
    } else {
      result.land = true;
    }
  }

  // Parse disability
  const disabilityKeywords = /(?:disability|disabled|குறைபாடு|மாற்றுத்திறன்|विकलांग|विकलांगता)/i;
  if (disabilityKeywords.test(working)) {
    if (isNegated(working, '(?:disability|disabled|குறைபாடு|மாற்றுத்திறன்|विकलांग|விகலாங)')) {
      result.disability = false;
    } else {
      result.disability = true;
    }
  }

  // Parse gender
  const femaleWords = /(?:\bfemale\b|\bwoman\b|\bwomen\b|\bgirl\b|பெண்|महिला|औरत)/i;
  const maleWords = /(?:\bmale\b|\bman\b|\bmen\b|\bboy\b|ஆண்|पुरुष)/i;
  if (femaleWords.test(working)) result.gender = 'female';
  else if (maleWords.test(working)) result.gender = 'male';

  // Parse age — look near age cues, avoid numbers followed by skip units
  const ageCueMatch = working.match(new RegExp(AGE_CUES.source + '(\\d+)', 'i'));
  if (ageCueMatch) {
    const ageVal = parseInt(ageCueMatch[1], 10);
    if (ageVal >= 1 && ageVal <= 120) result.age = ageVal;
  } else {
    // Find all numbers not followed by skip units and not already used as income
    const numberMatches = [...working.matchAll(/(\d+)\s*(\w*)/g)];
    for (const m of numberMatches) {
      const num = parseInt(m[1], 10);
      const unit = m[2];
      if (SKIP_UNITS.test(unit)) continue;
      if (num >= 1 && num <= 120 && result.income === undefined) {
        result.age = num;
        break;
      } else if (num >= 1 && num <= 120 && result.income !== undefined && num !== result.income / 100000) {
        result.age = num;
        break;
      }
    }
  }

  return result;
}

export function parseAge(text) {
  const r = parseInput(text);
  return r.age !== undefined ? r.age : null;
}

export function parseOccupation(text) {
  const r = parseInput(text);
  return r.occupation || null;
}

export function parseIncome(text) {
  const r = parseInput(text);
  return r.income !== undefined ? r.income : null;
}

export function parseLand(text) {
  const r = parseInput(text);
  if (r.land !== undefined) return r.land;
  const yes = /(?:\byes\b|\bhave\b|\bown\b|\bi do\b|உள்ளது|வைத்திருக்கிறேன்|हाँ|है)/i;
  const no = /(?:\bno\b|\bnot\b|\bnone\b|இல்லை|नहीं)/i;
  if (yes.test(text) && !no.test(text)) return true;
  if (no.test(text)) return false;
  return null;
}

export function parseDisability(text) {
  const r = parseInput(text);
  if (r.disability !== undefined) return r.disability;
  const yes = /(?:\byes\b|\bhave\b|\bi do\b|உள்ளது|हाँ|है)/i;
  const no = /(?:\bno\b|\bnot\b|\bnone\b|இல்லை|नहीं)/i;
  if (yes.test(text) && !no.test(text)) return true;
  if (no.test(text)) return false;
  return null;
}

export function parseGender(text) {
  const r = parseInput(text);
  return r.gender || null;
}

export function parseYesNo(text) {
  const yes = /(?:\byes\b|\byeah\b|\bha\b|\bhaan\b|\bok\b|\bokay\b|ஆம்|சரி|हाँ|हां|जी)/i;
  const no = /(?:\bno\b|\bnahi\b|\bnope\b|இல்லை|नहीं|नही)/i;
  if (yes.test(text)) return true;
  if (no.test(text)) return false;
  return null;
}
