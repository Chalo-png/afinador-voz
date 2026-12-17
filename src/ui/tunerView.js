// Vista del afinador: solo recibe datos y los dibuja. No sabe de audio.

const STATUS_LABELS = {
  'in-tune': 'Afinado',
  sharp: 'Alto ↓',
  flat: 'Bajo ↑',
};

const MAX_CENTS = 50; // el indicador va de -50 a +50 cents

// Medidor de nivel del micrófono, en decibeles (dB).
// dB = 20·log10(volumen): una escala logarítmica, como la percibe el oído.
// 0 dB es el máximo posible; cada −20 dB es 10 veces menos amplitud.
const LEVEL_FLOOR_DB = -70; // lo que queda en el borde izquierdo de la barra
const LEVEL_FALL_DB_PER_FRAME = 0.8; // la barra sube al instante y baja suave

const toDb = (volume) => 20 * Math.log10(Math.max(volume, 1e-6));
const levelPercent = (db) => Math.max(0, Math.min(100, (1 - db / LEVEL_FLOOR_DB) * 100));

const REASON_HINTS = {
  volume: 'Muy suave: canta más fuerte o sube el micrófono',
  clarity: 'Señal poco clara (aire o ruido)',
  range: 'Fuera del rango de voz',
};

/**
 * @param {HTMLElement} root contenedor donde dibujar
 * @param {{ toleranceCents: number, minVolume: number }} options
 *   minVolume: umbral del detector, se marca en el medidor de nivel
 */
export function createTunerView(root, { toleranceCents, minVolume }) {
  root.innerHTML = `
    <div class="tuner" data-status="idle">
      <div class="tuner__note">–</div>
      <div class="tuner__hz">&nbsp;</div>
      <div class="tuner__meter" aria-hidden="true">
        <div class="tuner__zone"></div>
        <div class="tuner__center"></div>
        <div class="tuner__needle"></div>
      </div>
      <div class="tuner__scale" aria-hidden="true">
        <span>-50</span><span>0</span><span>+50</span>
      </div>
      <div class="tuner__cents">&nbsp;</div>
      <div class="tuner__status" role="status">Presiona «Empezar» para usar el micrófono</div>
      <div class="tuner__level">
        <span class="tuner__level-label">Mic</span>
        <div class="tuner__level-bar" aria-hidden="true">
          <div class="tuner__level-fill"></div>
          <div class="tuner__level-threshold" title="Umbral de detección"></div>
        </div>
        <span class="tuner__level-hint"></span>
      </div>
    </div>
  `;

  const el = {
    tuner: root.querySelector('.tuner'),
    note: root.querySelector('.tuner__note'),
    hz: root.querySelector('.tuner__hz'),
    zone: root.querySelector('.tuner__zone'),
    needle: root.querySelector('.tuner__needle'),
    cents: root.querySelector('.tuner__cents'),
    status: root.querySelector('.tuner__status'),
    levelFill: root.querySelector('.tuner__level-fill'),
    levelThreshold: root.querySelector('.tuner__level-threshold'),
    levelHint: root.querySelector('.tuner__level-hint'),
  };

  const thresholdDb = toDb(minVolume);
  el.levelThreshold.style.left = `${levelPercent(thresholdDb)}%`;
  let shownDb = LEVEL_FLOOR_DB;

  // La zona verde del medidor refleja la tolerancia (±10 cents = 20% del ancho).
  const zoneWidth = (toleranceCents / MAX_CENTS) * 50;
  el.zone.style.left = `${50 - zoneWidth}%`;
  el.zone.style.width = `${zoneWidth * 2}%`;

  function setMessage(status, message) {
    el.tuner.dataset.status = status;
    el.note.textContent = '–';
    el.hz.innerHTML = '&nbsp;';
    el.cents.innerHTML = '&nbsp;';
    el.needle.style.left = '50%';
    el.status.textContent = message;
    el.status.title = message; // si se corta con "…", se lee completo al pasar el mouse
  }

  return {
    showIdle() {
      setMessage('idle', 'Presiona «Empezar» para usar el micrófono');
    },

    showListening() {
      setMessage('listening', 'Escuchando…');
    },

    showReference(noteName) {
      setMessage('listening', `Objetivo: ${noteName}`);
    },

    showError(message) {
      setMessage('error', message);
    },

    /** @param {{ noteName: string, hz: number, cents: number, status: string }} reading */
    showNote({ noteName, hz, cents, status }) {
      el.tuner.dataset.status = status;
      el.note.textContent = noteName;
      el.hz.textContent = `${hz.toFixed(1)} Hz`;

      const rounded = Math.round(cents);
      el.cents.textContent = `${rounded > 0 ? '+' : ''}${rounded} cents`;

      const clamped = Math.max(-MAX_CENTS, Math.min(MAX_CENTS, cents));
      el.needle.style.left = `${50 + (clamped / MAX_CENTS) * 50}%`;

      el.status.textContent = STATUS_LABELS[status];
      el.status.title = '';
    },

    /**
     * Actualiza el medidor de nivel. Recibe el análisis del detector
     * ({ volume, reason }) o null para apagarlo.
     */
    showLevel(analysis) {
      const db = analysis ? toDb(analysis.volume) : LEVEL_FLOOR_DB;
      shownDb = analysis ? Math.max(db, shownDb - LEVEL_FALL_DB_PER_FRAME) : LEVEL_FLOOR_DB;
      el.levelFill.style.width = `${levelPercent(shownDb)}%`;
      el.levelFill.classList.toggle('is-above', db >= thresholdDb);

      // Solo damos pistas si hay algo de sonido: en silencio no molestamos.
      const reason = analysis?.reason;
      const nearThreshold = db > thresholdDb - 10;
      const hint = reason && (reason !== 'volume' || nearThreshold) ? REASON_HINTS[reason] : '';
      el.levelHint.textContent = hint;
    },
  };
}
