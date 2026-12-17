import { describe, it, expect } from 'vitest';
import { createPitchDetector, createPitchSmoother, rms } from './pitchDetector.js';

const SAMPLE_RATE = 48000;
const BUFFER_SIZE = 2048;

/** Genera una onda senoidal: el "tono puro" más simple posible. */
function sine(hz, amplitude = 0.5) {
  const buffer = new Float32Array(BUFFER_SIZE);
  for (let i = 0; i < BUFFER_SIZE; i++) {
    buffer[i] = amplitude * Math.sin((2 * Math.PI * hz * i) / SAMPLE_RATE);
  }
  return buffer;
}

describe('createPitchDetector', () => {
  const detector = createPitchDetector(BUFFER_SIZE, SAMPLE_RATE);

  it.each([110, 220, 440, 659.25])('detecta una senoidal de %s Hz', (hz) => {
    const result = detector.detect(sine(hz));
    expect(result).not.toBeNull();
    expect(result.hz).toBeCloseTo(hz, 0);
  });

  it('ignora el silencio', () => {
    expect(detector.detect(new Float32Array(BUFFER_SIZE))).toBeNull();
  });

  it('ignora sonidos demasiado suaves', () => {
    // amplitud 0.002 → RMS ≈ 0.0014, bajo el umbral de 0.003
    expect(detector.detect(sine(440, 0.002))).toBeNull();
  });

  it('acepta una voz suave sobre el umbral', () => {
    // amplitud 0.01 → RMS ≈ 0.007 (antes, con umbral 0.01, se descartaba)
    expect(detector.detect(sine(440, 0.01))).not.toBeNull();
  });

  it('ignora frecuencias fuera del rango de la voz', () => {
    expect(detector.detect(sine(2000))).toBeNull();
  });

  it('ignora ruido', () => {
    const noise = new Float32Array(BUFFER_SIZE).map(() => Math.random() - 0.5);
    expect(detector.detect(noise)).toBeNull();
  });
});

describe('rms', () => {
  it('el silencio tiene volumen 0', () => {
    expect(rms(new Float32Array(BUFFER_SIZE))).toBe(0);
  });

  it('una senoidal tiene RMS = amplitud / √2', () => {
    expect(rms(sine(440, 0.5))).toBeCloseTo(0.5 / Math.SQRT2, 2);
  });
});

describe('analyze: dice qué filtro descartó la lectura', () => {
  const detector = createPitchDetector(BUFFER_SIZE, SAMPLE_RATE);

  it('voz clara → voiced, sin motivo', () => {
    const a = detector.analyze(sine(440));
    expect(a.voiced).toBe(true);
    expect(a.reason).toBeNull();
    expect(a.volume).toBeCloseTo(0.354, 2);
  });

  it('muy suave → motivo "volume", pero igual calcula la claridad', () => {
    const a = detector.analyze(sine(440, 0.002));
    expect(a.reason).toBe('volume');
    expect(a.clarity).toBeGreaterThan(0.9);
  });

  it('ruido → motivo "clarity"', () => {
    const noise = new Float32Array(BUFFER_SIZE).map(() => Math.random() - 0.5);
    expect(detector.analyze(noise).reason).toBe('clarity');
  });

  it('demasiado agudo → motivo "range"', () => {
    expect(detector.analyze(sine(2000)).reason).toBe('range');
  });
});

describe('createPitchSmoother', () => {
  it('la primera lectura pasa tal cual', () => {
    expect(createPitchSmoother().push(440)).toBe(440);
  });

  it('suaviza variaciones pequeñas', () => {
    const s = createPitchSmoother({ amount: 0.5 });
    s.push(440);
    const v = s.push(450);
    expect(v).toBeGreaterThan(440);
    expect(v).toBeLessThan(450);
  });

  it('salta directo ante un cambio grande de nota', () => {
    const s = createPitchSmoother();
    s.push(440);
    expect(s.push(523.25)).toBe(523.25);
  });

  it('reset olvida la lectura anterior', () => {
    const s = createPitchSmoother({ amount: 0.5 });
    s.push(440);
    s.reset();
    expect(s.push(450)).toBe(450);
  });
});
