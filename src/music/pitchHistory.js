// Historial de las últimas notas cantadas, para dibujar el piano roll.
//
// Guarda puntos { time, midi } de los últimos `windowMs` milisegundos.
// `midi` es el número MIDI con decimales (69.2 = La4 un poco alto), o null
// cuando no se detectó voz: así el dibujo corta la línea en los silencios en
// vez de unir dos notas separadas.

export const DEFAULT_WINDOW_MS = 8000;

export function createPitchHistory({ windowMs = DEFAULT_WINDOW_MS } = {}) {
  let points = [];

  return {
    windowMs,

    /** Agrega una lectura y descarta las que ya salieron de la ventana. */
    push(time, midi) {
      points.push({ time, midi });
      const oldest = time - windowMs;
      let firstKept = 0;
      while (firstKept < points.length && points[firstKept].time < oldest) firstKept++;
      if (firstKept > 0) points = points.slice(firstKept);
    },

    /** Puntos dentro de la ventana, del más antiguo al más reciente. */
    points() {
      return points;
    },

    /** Última nota detectada (ignorando silencios), o null. */
    lastVoicedMidi() {
      for (let i = points.length - 1; i >= 0; i--) {
        if (points[i].midi !== null) return points[i].midi;
      }
      return null;
    },

    clear() {
      points = [];
    },
  };
}
