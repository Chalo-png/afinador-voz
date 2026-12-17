import { describe, it, expect } from 'vitest';
import {
  frequencyToMidi,
  midiToFrequency,
  midiToNoteName,
  centsBetween,
  analyzeFrequency,
  tuningStatus,
} from './notes.js';

describe('frequencyToMidi / midiToFrequency', () => {
  it('La4 (440 Hz) es MIDI 69', () => {
    expect(frequencyToMidi(440)).toBeCloseTo(69, 6);
  });

  it('Do4 (MIDI 60) está a ~261.63 Hz', () => {
    expect(midiToFrequency(60)).toBeCloseTo(261.6256, 3);
  });

  it('una octava arriba duplica la frecuencia', () => {
    expect(midiToFrequency(81)).toBeCloseTo(880, 6);
  });
});

describe('midiToNoteName', () => {
  it.each([
    [69, 'La4'],
    [60, 'Do4'],
    [61, 'Do#4'],
    [71, 'Si4'],
    [72, 'Do5'],
    [57, 'La3'],
    [40, 'Mi2'],
  ])('MIDI %i → %s', (midi, name) => {
    expect(midiToNoteName(midi)).toBe(name);
  });
});

describe('centsBetween', () => {
  it('un semitono son 100 cents', () => {
    expect(centsBetween(midiToFrequency(70), midiToFrequency(69))).toBeCloseTo(100, 6);
  });

  it('una octava son 1200 cents', () => {
    expect(centsBetween(880, 440)).toBeCloseTo(1200, 6);
  });
});

describe('analyzeFrequency', () => {
  it('440 Hz → La4 afinado', () => {
    const r = analyzeFrequency(440);
    expect(r.noteName).toBe('La4');
    expect(r.cents).toBeCloseTo(0, 6);
  });

  it('445 Hz → La4 ~20 cents alto', () => {
    const r = analyzeFrequency(445);
    expect(r.noteName).toBe('La4');
    expect(r.cents).toBeCloseTo(19.56, 1);
  });

  it('435 Hz → La4 ~20 cents bajo', () => {
    const r = analyzeFrequency(435);
    expect(r.noteName).toBe('La4');
    expect(r.cents).toBeCloseTo(-19.79, 1);
  });

  it('más de 50 cents salta a la nota vecina', () => {
    // 455 Hz está ~58 cents sobre La4, más cerca de La#4
    const r = analyzeFrequency(455);
    expect(r.noteName).toBe('La#4');
    expect(r.cents).toBeLessThan(0);
  });

  it.each([0, -10, NaN, Infinity])('frecuencia inválida (%s) → null', (hz) => {
    expect(analyzeFrequency(hz)).toBeNull();
  });
});

describe('tuningStatus', () => {
  it.each([
    [0, 'in-tune'],
    [10, 'in-tune'],
    [-10, 'in-tune'],
    [10.1, 'sharp'],
    [-10.1, 'flat'],
    [35, 'sharp'],
  ])('%s cents → %s', (cents, status) => {
    expect(tuningStatus(cents)).toBe(status);
  });

  it('acepta otra tolerancia', () => {
    expect(tuningStatus(15, 20)).toBe('in-tune');
  });
});
