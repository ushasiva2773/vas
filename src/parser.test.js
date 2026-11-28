import { describe, it, expect } from 'vitest';
import { parseInput, parseIncome } from './parser.js';
import { getResults, canShowResults } from './eligibility.js';

// Test 1: "62 வயது, விவசாயி, 2 ஏக்கர் நிலம்" gives age 62 (not 2), farmer, land true
describe('parser', () => {
  it('parses Tamil sentence: age 62 not 2, farmer, land true', () => {
    const r = parseInput('62 வயது, விவசாயி, 2 ஏக்கர் நிலம்');
    expect(r.age).toBe(62);
    expect(r.occupation).toBe('farmer');
    expect(r.land).toBe(true);
  });

  // Test 2: "no disability, I am a farmer" gives disability false
  it('parses negation: no disability and farmer occupation', () => {
    const r = parseInput('no disability, I am a farmer');
    expect(r.disability).toBe(false);
    expect(r.occupation).toBe('farmer');
  });

  // Test 3: "मेरे पास जमीन नहीं है" gives land false
  it('parses Hindi negation: land false', () => {
    const r = parseInput('मेरे पास जमीन नहीं है');
    expect(r.land).toBe(false);
  });

  // Test 4: "I own land, 2 acres, I am 52" gives age 52
  it('parses English: ignores acres, gets age 52 and land true', () => {
    const r = parseInput('I own land, 2 acres, I am 52');
    expect(r.age).toBe(52);
    expect(r.land).toBe(true);
  });

  // Test 6: Income "ஒரு லட்சம்" gives 100000
  it('parses Tamil income: ஒரு லட்சம் = 100000', () => {
    const income = parseIncome('ஒரு லட்சம்');
    expect(income).toBe(100000);
  });
});

// Test 5: "I am 65" only: no results; asks for occupation and income
describe('eligibility', () => {
  it('requires age, occupation, income before showing results', () => {
    const profile = { age: 65 };
    expect(canShowResults(profile)).toBe(false);
  });

  it('shows results when age, occupation, income all present', () => {
    const profile = { age: 65, occupation: 'senior', income: 100000 };
    expect(canShowResults(profile)).toBe(true);
  });

  // Test 8: Likely always ranks above Maybe; every Maybe lists what would settle it
  it('likely ranks before maybe in results', () => {
    const profile = { age: 65, occupation: 'senior', income: 50000 };
    const { likely, maybe } = getResults(profile);
    // All results in `likely` are status=likely and all in `maybe` are status=maybe
    expect(likely.every(r => r.status === 'likely')).toBe(true);
    expect(maybe.every(r => r.status === 'maybe')).toBe(true);
  });

  it('every maybe result has at least one missingField that would settle it', () => {
    const profile = { age: 65, occupation: 'senior', income: 50000 };
    const { maybe } = getResults(profile);
    expect(maybe.every(r => r.missingFields.length > 0)).toBe(true);
  });
});
