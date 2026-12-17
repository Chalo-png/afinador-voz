// Acceso al micrófono con Web Audio API.
//
// Conceptos:
// - getUserMedia: pide permiso y entrega un "stream" con el audio del micrófono.
// - AudioContext: el motor de audio del navegador. Trabaja a un sample rate
//   fijo (normalmente 48000 muestras por segundo).
// - Grafo de audio: el audio fluye por "nodos" conectados entre sí. Aquí:
//   micrófono (MediaStreamSource) → AnalyserNode. No lo conectamos a los
//   parlantes, así que no te escuchas a ti mismo.
// - AnalyserNode: nos deja "mirar" las últimas N muestras de la onda (el
//   buffer) sin modificarla. Cada muestra es un número entre -1 y 1.

export const DEFAULT_BUFFER_SIZE = 2048;

/**
 * Pide permiso para usar el micrófono y empieza a capturar.
 * Debe llamarse desde un clic del usuario: los navegadores no dejan iniciar
 * audio sin una interacción previa (política de autoplay).
 *
 * @param {{ bufferSize?: number, deviceId?: string }} options
 *   deviceId: micrófono a usar (de listMicrophones). Vacío = el predeterminado
 *   del sistema. Si ese micrófono ya no está conectado, se lanza un error
 *   'OverconstrainedError' o 'NotFoundError'.
 * @returns {Promise<{ sampleRate: number, bufferSize: number, label: string,
 *   readSamples: () => Float32Array, stop: () => Promise<void> }>}
 */
export async function startMicrophone({ bufferSize = DEFAULT_BUFFER_SIZE, deviceId = '' } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      // "exact": ese micrófono y ningún otro. Sin deviceId, el navegador usa
      // el predeterminado de Windows.
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      // Estos filtros están pensados para videollamadas: recortan y deforman la
      // voz, y eso empeora la detección de tono. Los apagamos.
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });

  const audioContext = new AudioContext();
  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();

  // fftSize define cuántas muestras guarda el analizador. Con 2048 muestras a
  // 48 kHz tenemos ~43 ms de audio: suficiente para ver varios ciclos incluso
  // de una voz grave (~80 Hz → un ciclo cada 12,5 ms).
  analyser.fftSize = bufferSize;
  source.connect(analyser);

  const samples = new Float32Array(analyser.fftSize);

  return {
    sampleRate: audioContext.sampleRate,
    bufferSize: analyser.fftSize,
    /** Nombre del micrófono que realmente se está usando. */
    label: stream.getAudioTracks()[0]?.label ?? '',

    /** Copia las últimas muestras de la onda en el buffer y lo devuelve. */
    readSamples() {
      analyser.getFloatTimeDomainData(samples);
      return samples;
    },

    /** Suelta el micrófono (se apaga el indicador del navegador). */
    async stop() {
      stream.getTracks().forEach((track) => track.stop());
      await audioContext.close();
    },
  };
}

/**
 * Lista los micrófonos conectados.
 * Ojo: por privacidad, el navegador entrega los nombres ("label") vacíos hasta
 * que el usuario da permiso de micrófono al menos una vez.
 *
 * @returns {Promise<MediaDeviceInfo[]>}
 */
export async function listMicrophones() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === 'audioinput');
}

/** Avisa cuando se conecta o desconecta un dispositivo de audio. */
export function onMicrophonesChanged(callback) {
  navigator.mediaDevices.addEventListener('devicechange', callback);
}
