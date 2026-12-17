// Teoría musical pura: convierte frecuencias (Hz) en notas y desvíos en cents.
// No sabe nada de audio ni del navegador, por eso se puede probar sola.
//
// Conceptos:
// - Escala temperada: la octava se divide en 12 semitonos iguales. Cada
//   semitono multiplica la frecuencia por 2^(1/12) ≈ 1.0595. Subir una octava
//   duplica la frecuencia (La4 = 440 Hz, La5 = 880 Hz).
// - Número MIDI: un entero por cada semitono. La4 = 69, Do4 = 60. Sirve para
//   hacer cálculos con notas como si fueran números.
// - Cent: la centésima parte de un semitono. ±50 cents es el máximo desvío
//   posible respecto a la nota más cercana (más allá, ya es la nota vecina).

export const A4_FREQUENCY = 440;
export const A4_MIDI = 69;

export const NOTE_NAMES = [
  'Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa',
  'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si',
];

/** Hz → número MIDI con decimales (69.3 = un poco más alto que La4). */
export function frequencyToMidi(hz) {
  return A4_MIDI + 12 * Math.log2(hz / A4_FREQUENCY);
}

/** Número MIDI → Hz. Es la inversa de frequencyToMidi. */
export function midiToFrequency(midi) {
  return A4_FREQUENCY * 2 ** ((midi - A4_MIDI) / 12);
}

/** Número MIDI entero → nombre con octava científica, p. ej. 69 → "La4". */
export function midiToNoteName(midi) {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1; // MIDI 60 = Do4
  return `${name}${octave}`;
}

/** Distancia en cents entre dos frecuencias. Positivo = hz está más alto. */
export function centsBetween(hz, referenceHz) {
  return 1200 * Math.log2(hz / referenceHz);
}

/**
 * Analiza una frecuencia: nota más cercana, su frecuencia exacta y desvío.
 * Devuelve null si la frecuencia no es válida.
 */
export function analyzeFrequency(hz) {
  if (!Number.isFinite(hz) || hz <= 0) return null;

  const midi = Math.round(frequencyToMidi(hz));
  const targetHz = midiToFrequency(midi);

  return {
    midi,
    noteName: midiToNoteName(midi),
    targetHz,
    cents: centsBetween(hz, targetHz),
  };
}

export const DEFAULT_TOLERANCE_CENTS = 10;

/** Clasifica un desvío: 'in-tune' (afinado), 'sharp' (alto) o 'flat' (bajo). */
export function tuningStatus(cents, toleranceCents = DEFAULT_TOLERANCE_CENTS) {
  if (Math.abs(cents) <= toleranceCents) return 'in-tune';
  return cents > 0 ? 'sharp' : 'flat';
}
