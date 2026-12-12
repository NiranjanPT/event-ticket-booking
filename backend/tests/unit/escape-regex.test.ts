import { describe, expect, it } from 'vitest';
import { escapeRegex } from '../../src/shared/escape-regex';

describe('escapeRegex', () => {
  it('leaves plain text unchanged', () => {
    expect(escapeRegex('Rock Night 2026')).toBe('Rock Night 2026');
  });

  it('escapes the metacharacters in "C++ (live)"', () => {
    expect(escapeRegex('C++ (live)')).toBe('C\\+\\+ \\(live\\)');
  });

  it.each(['\\', '^', '$', '.', '*', '+', '?', '(', ')', '[', ']', '{', '}', '|'])(
    'escapes %s with a backslash',
    (character) => {
      expect(escapeRegex(character)).toBe(`\\${character}`);
    },
  );

  it('builds a pattern that matches the text literally', () => {
    const pattern = new RegExp(escapeRegex('a.c'));

    expect(pattern.test('a.c')).toBe(true);
    expect(pattern.test('abc')).toBe(false);
  });

  it('builds a pattern that finds "C++ (live)" inside a longer name', () => {
    const pattern = new RegExp(escapeRegex('C++ (live)'), 'i');

    expect(pattern.test('Learn c++ (LIVE) in Pune')).toBe(true);
    expect(pattern.test('C (live)')).toBe(false);
  });
});
