import { describe, it, expect } from 'vitest';
import { midiAtY, clampCenter } from './pitchRollView.js';

describe('clampCenter', () => {
  // Con 24 semitonos visibles, el centro puede ir de 36 (Do1+12) a 84 (Do7−12).
  it('deja pasar un centro dentro del rango', () => {
    expect(clampCenter(57, 24)).toBe(57);
  });

  it('no deja bajar más allá de Do1', () => {
    expect(clampCenter(20, 24)).toBe(36);
  });

  it('no deja subir más allá de Do7', () => {
    expect(clampCenter(100, 24)).toBe(84);
  });
});

// Vista de 24 semitonos centrada en La3 (57), en un canvas de 480 px de alto:
// cada fila mide 20 px, arriba está MIDI 69 (La4) y abajo MIDI 45 (La2).
const HEIGHT = 480;
const CENTER = 57;
const VISIBLE = 24;

describe('midiAtY', () => {
  it('el centro del canvas es la nota central', () => {
    expect(midiAtY(240, HEIGHT, CENTER, VISIBLE)).toBe(57);
  });

  it('una fila más arriba es un semitono más agudo', () => {
    expect(midiAtY(220, HEIGHT, CENTER, VISIBLE)).toBe(58);
  });

  it('cualquier punto dentro de la fila da la misma nota', () => {
    // La fila de La3 va de y=230 a y=250
    expect(midiAtY(231, HEIGHT, CENTER, VISIBLE)).toBe(57);
    expect(midiAtY(249, HEIGHT, CENTER, VISIBLE)).toBe(57);
  });

  it('funciona con un centro no entero (vista en movimiento)', () => {
    expect(midiAtY(240, HEIGHT, 60.3, VISIBLE)).toBe(60);
  });
});
