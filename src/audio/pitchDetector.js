// Detección de tono: recibe muestras de audio y devuelve la frecuencia en Hz.
//
// Usa pitchy (McLeod Pitch Method). La idea, en simple: compara la onda
// consigo misma desplazada en el tiempo. Cuando el desplazamiento coincide con
// un ciclo completo, la onda "calza" consigo misma. Ese desplazamiento es el
// período, y la frecuencia es 1 / período.
//
// El resto del código solo conoce createPitchDetector. Si algún día quieres
// cambiar pitchy por un YIN propio, este es el único archivo que cambia.

import { PitchDetector } from 'pitchy';

export const DEFAULT_DETECTOR_OPTIONS = {
  // Claridad: qué tan "periódica" es la señal (0 a 1). Una voz sostenida da
  // >0.9; ruido, respiración o consonantes dan valores bajos.
  minClarity: 0.9,
  // Rango aproximado de la voz humana cantada (bajo profundo a soprano).
  minHz: 70,
  maxHz: 1100,
  // Volumen mínimo, medido como RMS (raíz del promedio de los cuadrados de
  // las muestras, una forma estándar de medir "cuánta energía" tiene la onda).
  // 0.003 ≈ −50 dB: descarta el silencio, pero acepta una voz suave. El
  // ruido de fondo que lo supere igual lo frena el filtro de claridad.
  minVolume: 0.003,
};

/** Volumen RMS de un buffer de muestras (0 = silencio, ~0.7 = senoidal al máximo). */
export function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/**
 * Crea un detector para buffers de un tamaño fijo.
 * - analyze(samples): análisis completo, también cuando no hay nota.
 *   Devuelve { hz, clarity, volume, voiced, reason }, donde `reason` dice qué
 *   filtro la descartó: 'volume', 'clarity', 'range', o null si pasó.
 * - detect(samples): atajo que devuelve { hz, clarity } o null.
 */
export function createPitchDetector(bufferSize, sampleRate, options = {}) {
  const { minClarity, minHz, maxHz, minVolume } = {
    ...DEFAULT_DETECTOR_OPTIONS,
    ...options,
  };

  // El filtro de volumen lo hacemos nosotros (y no pitchy) para conocer la
  // claridad incluso cuando la voz es muy suave: así el medidor puede decirte
  // cuál de los dos filtros te está frenando.
  const detector = PitchDetector.forFloat32Array(bufferSize);

  function analyze(samples) {
    const volume = rms(samples);
    const [hz, clarity] = detector.findPitch(samples, sampleRate);

    let reason = null;
    if (volume < minVolume) reason = 'volume';
    else if (clarity < minClarity) reason = 'clarity';
    else if (hz < minHz || hz > maxHz) reason = 'range';

    return { hz, clarity, volume, voiced: reason === null, reason };
  }

  return {
    minVolume,
    analyze,
    detect(samples) {
      const a = analyze(samples);
      return a.voiced ? { hz: a.hz, clarity: a.clarity } : null;
    },
  };
}

/**
 * Suavizado: la voz real vibra un poco y el detector tiene ruido, así que la
 * lectura salta de un cuadro a otro. Promediamos cada lectura nueva con la
 * anterior para que el indicador no tiemble.
 *
 * - amount: cuánto pesa la lectura nueva (0 a 1). Más bajo = más suave pero
 *   más lento en reaccionar.
 * - resetCents: si la nota cambia más que esto, no promediamos: saltamos
 *   directo, para que un cambio de nota se vea al instante.
 *
 * Se promedia en escala logarítmica (en cents) porque así percibe el oído la
 * altura: de 100 a 200 Hz hay la misma distancia musical que de 200 a 400 Hz.
 */
export function createPitchSmoother({ amount = 0.35, resetCents = 80 } = {}) {
  let current = null;

  return {
    push(hz) {
      if (current === null || Math.abs(1200 * Math.log2(hz / current)) > resetCents) {
        current = hz;
      } else {
        current = current * (hz / current) ** amount;
      }
      return current;
    },
    reset() {
      current = null;
    },
  };
}
