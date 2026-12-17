// Tono de referencia con grabaciones de un piano real
// (Salamander Grand Piano, Yamaha C5, por Alexander Holm, licencia CC-BY 3.0;
// ver CREDITS.md).
//
// Conceptos:
// - Sample: una grabación corta de un instrumento tocando una nota. Tenemos
//   17, una cada 3 semitonos (Do, Re#, Fa#, La) de Do2 a Do6.
// - playbackRate: si reproduces un sonido más rápido, su frecuencia sube en
//   la misma proporción. Para tocar Re4 con la grabación de Do#4 la
//   reproducimos 2^(1/12) ≈ 1,0595 veces más rápido (un semitono más). Como
//   nunca movemos una grabación más de ±1,5 semitonos, el timbre casi no
//   cambia.
// - decodeAudioData: convierte el MP3 (comprimido) en un AudioBuffer, es
//   decir, las muestras crudas entre -1 y 1 que Web Audio puede reproducir.
//
// Corrección de afinación: un piano real no está afinado "perfecto". Se
// afina estirado (los agudos un poco más altos) y sus armónicos suben la nota
// que se percibe. Medimos cada grabación con nuestro propio detector durante
// sus primeros 2 segundos (ver `cents` abajo) y compensamos esa diferencia en
// el playbackRate, para que la referencia quede exacta según el afinador.
//
// El resto de la app solo conoce play(hz).

export const DEFAULT_TONE_DURATION_S = 2;

const SAMPLE_DIR = 'samples/piano/'; // relativa: funciona en web y en Electron
const TARGET_PEAK = 0.6; // volumen máximo al que normalizamos cada grabación (de 1)

// midi: la nota de la grabación. cents: desvío medido (positivo = alta).
const SAMPLES = [
  { file: 'C2', midi: 36, cents: 4.9 },
  { file: 'Ds2', midi: 39, cents: 7.6 },
  { file: 'Fs2', midi: 42, cents: 2.1 },
  { file: 'A2', midi: 45, cents: 4.0 },
  { file: 'C3', midi: 48, cents: -1.3 },
  { file: 'Ds3', midi: 51, cents: 3.0 },
  { file: 'Fs3', midi: 54, cents: -0.5 },
  { file: 'A3', midi: 57, cents: 2.6 },
  { file: 'C4', midi: 60, cents: 4.6 },
  { file: 'Ds4', midi: 63, cents: 3.2 },
  { file: 'Fs4', midi: 66, cents: 0.2 },
  { file: 'A4', midi: 69, cents: 3.7 },
  { file: 'C5', midi: 72, cents: 8.0 },
  { file: 'Ds5', midi: 75, cents: 7.7 },
  { file: 'Fs5', midi: 78, cents: 5.0 },
  { file: 'A5', midi: 81, cents: 5.7 },
  { file: 'C6', midi: 84, cents: 8.6 },
];

/** La grabación más cercana a una nota (MIDI con decimales). */
export function nearestSample(midi) {
  return SAMPLES.reduce((best, s) =>
    Math.abs(s.midi - midi) < Math.abs(best.midi - midi) ? s : best,
  );
}

/**
 * Velocidad de reproducción para que `sample` suene en `midi`, compensando
 * su desvío medido. Cada semitono de diferencia multiplica por 2^(1/12).
 */
export function playbackRateFor(sample, midi) {
  const semitones = midi - (sample.midi + sample.cents / 100);
  return 2 ** (semitones / 12);
}

/** Valor absoluto más alto entre todas las muestras de todos los canales. */
function peakOf(buffer) {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    for (const v of buffer.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  }
  return peak || 1;
}

export function createReferenceTone({
  duration = DEFAULT_TONE_DURATION_S,
  volume = 1,
} = {}) {
  // Descargamos los MP3 apenas carga la página (eso no necesita audio).
  // Decodificarlos sí necesita un AudioContext, que solo se puede crear
  // después de un clic del usuario: eso ocurre en el primer play().
  const downloads = Promise.all(
    SAMPLES.map(async (s) => {
      const response = await fetch(`${SAMPLE_DIR}${s.file}.mp3`);
      if (!response.ok) throw new Error(`No se pudo cargar ${s.file}.mp3`);
      return [s.file, await response.arrayBuffer()];
    }),
  );

  let audioContext = null;
  let decoded = null; // Promise<Map<file, AudioBuffer>>

  function decodeAll() {
    decoded ??= downloads.then(async (files) => {
      const buffers = new Map();
      await Promise.all(
        files.map(async ([file, bytes]) => {
          const buffer = await audioContext.decodeAudioData(bytes);
          // Normalización: cada grabación quedó con un volumen distinto. Las
          // escalamos para que todas lleguen al mismo pico.
          buffers.set(file, { buffer, gain: TARGET_PEAK / peakOf(buffer) });
        }),
      );
      return buffers;
    });
    return decoded;
  }

  function start({ buffer, gain: normalization }, rate) {
    const t = audioContext.currentTime + 0.01;
    const end = t + duration;

    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;

    // La grabación dura 10–20 s: la cortamos con un desvanecido suave, como
    // si se soltara la tecla (el apagador baja sobre la cuerda).
    const gain = audioContext.createGain();
    gain.gain.setValueAtTime(volume * normalization, t);
    gain.gain.setTargetAtTime(0, end - 0.3, 0.08);

    source.connect(gain).connect(audioContext.destination);
    source.start(t);
    source.stop(end + 0.1);
  }

  return {
    duration,

    /** Toca una nota de frecuencia `hz`. Devuelve su duración en segundos. */
    play(hz) {
      audioContext ??= new AudioContext();
      if (audioContext.state === 'suspended') audioContext.resume();

      const midi = 69 + 12 * Math.log2(hz / 440);
      const sample = nearestSample(midi);

      decodeAll()
        .then((buffers) => start(buffers.get(sample.file), playbackRateFor(sample, midi)))
        .catch((error) => console.error('Tono de referencia:', error));

      return duration;
    },
  };
}
