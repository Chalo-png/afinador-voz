// Punto de entrada: conecta micrófono → detector → teoría musical → vista.
// No contiene lógica propia; solo orquesta las piezas.

import './styles.css';
import { startMicrophone, listMicrophones, onMicrophonesChanged } from './audio/microphone.js';
import {
  createPitchDetector,
  createPitchSmoother,
  DEFAULT_DETECTOR_OPTIONS,
} from './audio/pitchDetector.js';
import { createReferenceTone } from './audio/referenceTone.js';
import {
  analyzeFrequency,
  frequencyToMidi,
  midiToFrequency,
  midiToNoteName,
  tuningStatus,
  DEFAULT_TOLERANCE_CENTS,
} from './music/notes.js';
import { createPitchHistory } from './music/pitchHistory.js';
import { createTunerView } from './ui/tunerView.js';
import { createPitchRollView } from './ui/pitchRollView.js';
import { createMicrophoneSelect } from './ui/microphoneSelect.js';

// Si dejas de cantar, mantenemos la última nota en pantalla un momento para
// que no parpadee entre sílabas o respiraciones cortas.
const HOLD_MS = 400;

// ¿Dejar de escuchar el micrófono mientras suena la nota de referencia?
// - false (actual): puedes cantar junto al piano. Requiere audífonos; con
//   parlantes el micrófono capta el piano y lo muestra como si fuera tu voz.
// - true: se pausa la detección mientras suena (útil sin audífonos).
const PAUSE_WHILE_REFERENCE_PLAYS = false;

// Si se pausa: margen extra tras la nota para que el eco de la sala se apague.
const REFERENCE_TAIL_MS = 200;

const toggleButton = document.querySelector('#toggle');
const view = createTunerView(document.querySelector('#tuner'), {
  toleranceCents: DEFAULT_TOLERANCE_CENTS,
  minVolume: DEFAULT_DETECTOR_OPTIONS.minVolume,
});
const history = createPitchHistory();
const tone = createReferenceTone();
const roll = createPitchRollView(document.querySelector('#roll'), {
  windowMs: history.windowMs,
  toleranceCents: DEFAULT_TOLERANCE_CENTS,
  onKeyClick: playReference,
});

let microphone = null;
let frameId = null;

let detectionPausedUntil = 0;

// Micrófono elegido. localStorage guarda datos simples en el navegador (o en
// la app de escritorio) y sobreviven al cerrarla: así recordamos la elección.
// '' = el predeterminado de Windows.
const MIC_STORAGE_KEY = 'canto.microphoneId';
let selectedMicId = localStorage.getItem(MIC_STORAGE_KEY) ?? '';

const micSelect = createMicrophoneSelect(document.querySelector('#mic-select'), {
  onChange: async (deviceId) => {
    selectedMicId = deviceId;
    localStorage.setItem(MIC_STORAGE_KEY, deviceId);
    // Si ya estaba escuchando, cambiamos de micrófono al tiro.
    if (microphone) {
      await stop();
      await start();
    }
  },
});

async function refreshMicrophones() {
  micSelect.setDevices(await listMicrophones(), selectedMicId);
}

refreshMicrophones();
onMicrophonesChanged(refreshMicrophones);

function playReference(midi) {
  roll.setTarget(midi);
  const seconds = tone.play(midiToFrequency(midi));
  if (PAUSE_WHILE_REFERENCE_PLAYS) {
    detectionPausedUntil = performance.now() + seconds * 1000 + REFERENCE_TAIL_MS;
  }
  if (microphone) view.showReference(midiToNoteName(midi));
}

async function start() {
  toggleButton.disabled = true;
  micSelect.setDisabled(true);
  try {
    microphone = await openSelectedMicrophone();
  } catch (error) {
    view.showError(describeMicError(error));
    toggleButton.disabled = false;
    micSelect.setDisabled(false);
    return;
  }
  micSelect.setDisabled(false);
  // Con el permiso ya dado, el navegador entrega los nombres reales.
  await refreshMicrophones();

  const detector = createPitchDetector(microphone.bufferSize, microphone.sampleRate);
  const smoother = createPitchSmoother();
  let lastHeardAt = 0;
  history.clear();

  view.showListening();
  toggleButton.textContent = 'Detener';
  toggleButton.disabled = false;

  // requestAnimationFrame llama a la función antes de cada repintado de
  // pantalla (~60 veces por segundo): una lectura por cuadro.
  const loop = (now) => {
    const paused = now < detectionPausedUntil;
    const analysis = paused ? null : detector.analyze(microphone.readSamples());
    const pitch = analysis?.voiced ? analysis : null;
    let midi = null;

    view.showLevel(analysis);

    if (paused) {
      // Olvidamos la voz anterior: al terminar la referencia partimos de cero.
      lastHeardAt = 0;
      smoother.reset();
    } else if (pitch) {
      lastHeardAt = now;
      const hz = smoother.push(pitch.hz);
      const note = analyzeFrequency(hz);
      midi = frequencyToMidi(hz);
      view.showNote({ ...note, hz, status: tuningStatus(note.cents) });
    } else if (lastHeardAt && now - lastHeardAt > HOLD_MS) {
      lastHeardAt = 0;
      smoother.reset();
      view.showListening();
    }

    history.push(now, midi);
    roll.render({
      points: history.points(),
      now,
      currentMidi: midi,
    });

    frameId = requestAnimationFrame(loop);
  };
  frameId = requestAnimationFrame(loop);
}

async function stop() {
  cancelAnimationFrame(frameId);
  await microphone?.stop();
  microphone = null;
  toggleButton.textContent = 'Empezar';
  view.showIdle();
  view.showLevel(null);
}

/**
 * Abre el micrófono elegido. Si ya no está conectado (por ejemplo, desenchufaste
 * el micrófono USB), vuelve al predeterminado y lo recuerda.
 */
async function openSelectedMicrophone() {
  try {
    return await startMicrophone({ deviceId: selectedMicId });
  } catch (error) {
    const deviceMissing = ['OverconstrainedError', 'NotFoundError'].includes(error?.name);
    if (!selectedMicId || !deviceMissing) throw error;
    selectedMicId = '';
    localStorage.setItem(MIC_STORAGE_KEY, '');
    return startMicrophone();
  }
}

function describeMicError(error) {
  switch (error?.name) {
    case 'NotAllowedError':
      return 'Permiso de micrófono denegado. Actívalo con el ícono del candado en la barra de direcciones y vuelve a intentar.';
    case 'NotFoundError':
      return 'No se encontró ningún micrófono conectado.';
    case 'NotReadableError':
      return 'El micrófono está ocupado por otra aplicación.';
    default:
      return `No se pudo iniciar el micrófono: ${error?.message ?? error}`;
  }
}

toggleButton.addEventListener('click', () => (microphone ? stop() : start()));
