// Rule-based eligibility checker
// Returns { status: 'likely'|'maybe'|'not_eligible', reasons: [], missingFields: [] }

import schemes from './schemes.js';

const INCOME_BANDS = {
  under1L: 100000,
  '1to2_5': 250000,
  '2_5to5': 500000,
  above5L: Infinity,
};

export function checkEligibility(profile, scheme) {
  const reasons = [];
  const missingFields = [];
  let failed = false;

  const rules = scheme.rules;

  if (rules.minAge !== undefined) {
    if (profile.age === undefined) {
      missingFields.push('age');
    } else if (profile.age < rules.minAge) {
      failed = true;
    } else {
      reasons.push(`age >= ${rules.minAge}`);
    }
  }

  if (rules.maxAge !== undefined) {
    if (profile.age === undefined) {
      if (!missingFields.includes('age')) missingFields.push('age');
    } else if (profile.age > rules.maxAge) {
      failed = true;
    } else {
      reasons.push(`age <= ${rules.maxAge}`);
    }
  }

  if (rules.maxIncome !== undefined) {
    if (profile.income === undefined) {
      missingFields.push('income');
    } else if (profile.income > rules.maxIncome) {
      failed = true;
    } else {
      reasons.push(`income <= ${rules.maxIncome}`);
    }
  }

  if (rules.occupation !== undefined) {
    if (profile.occupation === undefined) {
      missingFields.push('occupation');
    } else if (profile.occupation !== rules.occupation) {
      failed = true;
    } else {
      reasons.push(`occupation: ${rules.occupation}`);
    }
  }

  if (rules.gender !== undefined) {
    if (profile.gender === undefined) {
      missingFields.push('gender');
    } else if (profile.gender !== rules.gender) {
      failed = true;
    } else {
      reasons.push(`gender: ${rules.gender}`);
    }
  }

  if (rules.land !== undefined) {
    if (profile.land === undefined) {
      missingFields.push('land');
    } else if (profile.land !== rules.land) {
      failed = true;
    } else {
      reasons.push(`land: ${rules.land}`);
    }
  }

  if (rules.disability !== undefined) {
    if (profile.disability === undefined) {
      missingFields.push('disability');
    } else if (profile.disability !== rules.disability) {
      failed = true;
    } else {
      reasons.push(`disability: ${rules.disability}`);
    }
  }

  if (failed) return { status: 'not_eligible', reasons: [], missingFields: [] };

  if (missingFields.length > 0) {
    return { status: 'maybe', reasons, missingFields };
  }

  return { status: 'likely', reasons, missingFields: [] };
}

export function getResults(profile) {
  const results = schemes.map(scheme => {
    const eligibility = checkEligibility(profile, scheme);
    return { scheme, ...eligibility };
  });

  const likely = results.filter(r => r.status === 'likely');
  const maybe = results
    .filter(r => r.status === 'maybe')
    .sort((a, b) => a.missingFields.length - b.missingFields.length);

  return { likely, maybe };
}

export function canShowResults(profile) {
  return (
    profile.age !== undefined &&
    profile.occupation !== undefined &&
    profile.income !== undefined
  );
}
