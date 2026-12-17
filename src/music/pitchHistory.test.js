import { describe, it, expect } from 'vitest';
import { createPitchHistory } from './pitchHistory.js';

describe('createPitchHistory', () => {
  it('guarda los puntos en orden', () => {
    const h = createPitchHistory();
    h.push(0, 60);
    h.push(16, 60.1);
    expect(h.points()).toEqual([
      { time: 0, midi: 60 },
      { time: 16, midi: 60.1 },
    ]);
  });

  it('descarta los puntos más antiguos que la ventana', () => {
    const h = createPitchHistory({ windowMs: 1000 });
    h.push(0, 60);
    h.push(500, 61);
    h.push(1600, 62);
    expect(h.points().map((p) => p.midi)).toEqual([62]);
  });

  it('conserva el punto justo en el borde de la ventana', () => {
    const h = createPitchHistory({ windowMs: 1000 });
    h.push(0, 60);
    h.push(1000, 61);
    expect(h.points()).toHaveLength(2);
  });

  it('registra los silencios como null', () => {
    const h = createPitchHistory();
    h.push(0, 60);
    h.push(16, null);
    expect(h.points()[1].midi).toBeNull();
  });

  it('lastVoicedMidi ignora los silencios', () => {
    const h = createPitchHistory();
    expect(h.lastVoicedMidi()).toBeNull();
    h.push(0, 64);
    h.push(16, null);
    expect(h.lastVoicedMidi()).toBe(64);
  });

  it('clear vacía el historial', () => {
    const h = createPitchHistory();
    h.push(0, 60);
    h.clear();
    expect(h.points()).toEqual([]);
  });
});
