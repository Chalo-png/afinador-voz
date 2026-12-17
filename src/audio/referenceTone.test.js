import { describe, it, expect } from 'vitest';
import { nearestSample, playbackRateFor } from './referenceTone.js';

describe('nearestSample', () => {
  it('usa la grabación exacta si existe', () => {
    expect(nearestSample(60).file).toBe('C4');
  });

  it('elige la grabación más cercana', () => {
    expect(nearestSample(61).file).toBe('C4'); // Do#4: a 1 semitono de Do4
    expect(nearestSample(62).file).toBe('Ds4'); // Re4: a 1 semitono de Re#4
  });

  it('fuera del rango usa la grabación del extremo', () => {
    expect(nearestSample(30).file).toBe('C2');
    expect(nearestSample(90).file).toBe('C6');
  });
});

describe('playbackRateFor', () => {
  const exact = { midi: 60, cents: 0 };

  it('la misma nota se reproduce a velocidad normal', () => {
    expect(playbackRateFor(exact, 60)).toBeCloseTo(1, 10);
  });

  it('un semitono arriba es ×2^(1/12)', () => {
    expect(playbackRateFor(exact, 61)).toBeCloseTo(2 ** (1 / 12), 10);
  });

  it('una grabación 5 cents alta se reproduce un poco más lento', () => {
    const sharp = { midi: 60, cents: 5 };
    expect(playbackRateFor(sharp, 60)).toBeCloseTo(2 ** (-5 / 1200), 10);
  });
});
