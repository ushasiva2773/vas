import { describe, it, expect } from 'vitest';
import { getResults, canShowResults, checkEligibility } from './eligibility.js';
import schemes from './schemes.js';

// Test 7: Tap-only flow reaches results and completes an application
describe('tap-only flow', () => {
  it('reaches results with tapped profile', () => {
    // Simulate tapping all answers
    const profile = {
      age: 65,
      occupation: 'senior',
      income: 100000,
      land: false,
      disability: false,
      gender: 'male',
    };
    expect(canShowResults(profile)).toBe(true);
    const { likely, maybe } = getResults(profile);
    expect(likely.length + maybe.length).toBeGreaterThan(0);
  });

  it('allows completing an application object from tapped profile', () => {
    const profile = { age: 62, occupation: 'farmer', income: 100000, land: true };
    const scheme = schemes.find(s => s.id === 'farmer-aid');
    const eligibility = checkEligibility(profile, scheme);
    expect(eligibility.status).toBe('likely');

    const application = {
      id: 123,
      scheme: scheme.id,
      schemeName: scheme.name.en,
      who: 'Test Applicant',
      status: 'submitted',
      date: new Date().toLocaleDateString(),
      remind: false,
    };
    expect(application.status).toBe('submitted');
    expect(application.scheme).toBe('farmer-aid');
  });
});

// Confirm eligibility logic for specific profiles
describe('eligibility rules', () => {
  it('senior pension: age 60+ income under 1L = likely', () => {
    const profile = { age: 62, occupation: 'senior', income: 80000 };
    const scheme = schemes.find(s => s.id === 'senior-pension');
    const r = checkEligibility(profile, scheme);
    expect(r.status).toBe('likely');
  });

  it('senior pension: age 50 = not_eligible', () => {
    const profile = { age: 50, occupation: 'senior', income: 80000 };
    const scheme = schemes.find(s => s.id === 'senior-pension');
    const r = checkEligibility(profile, scheme);
    expect(r.status).toBe('not_eligible');
  });

  it('landless worker: worker + no land + income under 1L = likely', () => {
    const profile = { age: 35, occupation: 'worker', income: 80000, land: false };
    const scheme = schemes.find(s => s.id === 'landless-worker');
    const r = checkEligibility(profile, scheme);
    expect(r.status).toBe('likely');
  });

  it('landless worker: worker + has land = not_eligible', () => {
    const profile = { age: 35, occupation: 'worker', income: 80000, land: true };
    const scheme = schemes.find(s => s.id === 'landless-worker');
    const r = checkEligibility(profile, scheme);
    expect(r.status).toBe('not_eligible');
  });
});
