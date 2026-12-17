// Piano roll: dibuja en un <canvas> la nota cantada a lo largo del tiempo.
//
// - Eje vertical: número MIDI (con decimales). Cada semitono ocupa la misma
//   altura, igual que las teclas de un piano. Si usáramos Hz, las notas agudas
//   quedarían mucho más separadas que las graves.
// - Eje horizontal: tiempo. El presente está a la derecha y lo antiguo se
//   desplaza hacia la izquierda hasta desaparecer.
//
// Canvas: una superficie donde dibujamos píxel a píxel con JavaScript. Para
// algo que se redibuja ~60 veces por segundo es mucho más eficiente que crear
// y mover elementos HTML.

import { NOTE_NAMES, midiToNoteName, DEFAULT_TOLERANCE_CENTS } from '../music/notes.js';

const LABEL_WIDTH = 56; // ancho de la columna con los nombres de nota
const RIGHT_MARGIN = 10;

const COLORS = {
  naturalRow: '#232a33',
  sharpRow: '#1b2128',
  currentRow: '#2d3b35',
  octaveLine: '#3a4552',
  naturalKey: '#c9d1d9',
  naturalKeyText: '#1b2128',
  sharpKey: '#2a3038',
  sharpKeyText: '#8a96a3',
  currentKey: '#3ccf7a',
  inTune: '#3ccf7a',
  off: '#f2a33a',
  nowLine: '#8a96a3',
  target: '#6ea8fe',
  targetRow: 'rgba(110, 168, 254, 0.14)',
};

const isSharp = (midi) => NOTE_NAMES[((midi % 12) + 12) % 12].includes('#');

/**
 * Convierte una posición vertical del canvas en la nota de esa fila.
 * Es la operación inversa de dibujar: ahí pasamos de nota → y, aquí de y → nota.
 */
export function midiAtY(y, height, centerMidi, visibleSemitones) {
  const maxMidi = centerMidi + visibleSemitones / 2;
  return Math.round(maxMidi - (y / height) * visibleSemitones);
}

// Límites de la vista: no tiene sentido desplazarse más allá del piano.
export const MIN_VISIBLE_MIDI = 24; // Do1
export const MAX_VISIBLE_MIDI = 96; // Do7

/** Ajusta el centro para que la vista no salga de [MIN_VISIBLE_MIDI, MAX_VISIBLE_MIDI]. */
export function clampCenter(center, visibleSemitones) {
  const half = visibleSemitones / 2;
  return Math.min(MAX_VISIBLE_MIDI - half, Math.max(MIN_VISIBLE_MIDI + half, center));
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ windowMs: number, visibleSemitones?: number, toleranceCents?: number,
 *           onKeyClick?: (midi: number) => void }} options
 */
export function createPitchRollView(
  canvas,
  { windowMs, visibleSemitones = 24, toleranceCents = DEFAULT_TOLERANCE_CENTS, onKeyClick },
) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let targetMidi = null; // nota objetivo elegida con un clic en el teclado

  // Centro vertical de la vista (en MIDI). Parte en La3 (57), al medio del
  // rango de la mayoría de las voces. Solo se mueve manualmente: rueda del
  // mouse o arrastrando el gráfico.
  let center = 57;

  let lastFrame = { points: [], now: 0, currentMidi: null };

  // devicePixelRatio: en pantallas de alta densidad un "píxel CSS" equivale a
  // varios píxeles físicos. Agrandamos el canvas en esa proporción y escalamos
  // el dibujo, así las líneas y el texto se ven nítidos y no borrosos.
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(lastFrame);
  }

  new ResizeObserver(resize).observe(canvas);

  // Clic en la columna del teclado → avisamos qué nota se eligió.
  // offsetX/offsetY: posición del mouse relativa al canvas, en píxeles CSS.
  const isOnKeys = (event) => event.offsetX < LABEL_WIDTH;

  canvas.addEventListener('click', (event) => {
    if (!isOnKeys(event) || !onKeyClick) return;
    onKeyClick(midiAtY(event.offsetY, height, center, visibleSemitones));
  });

  /** Mueve la vista a un nuevo centro (sin salir del rango) y redibuja. */
  function scrollTo(newCenter) {
    center = clampCenter(newCenter, visibleSemitones);
    draw(lastFrame);
  }

  // Rueda del mouse: cada "clic" de la rueda (deltaY ≈ 100) mueve un semitono.
  // Rueda hacia arriba → notas más agudas. `passive: false` permite cancelar
  // el scroll de la página con preventDefault.
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      scrollTo(center - event.deltaY / 100);
    },
    { passive: false },
  );

  // Arrastrar el gráfico (fuera del teclado): el contenido sigue al mouse,
  // como al arrastrar un mapa. setPointerCapture hace que sigamos recibiendo
  // el movimiento aunque el mouse salga del canvas mientras arrastras.
  let drag = null;

  canvas.addEventListener('pointerdown', (event) => {
    if (isOnKeys(event)) return;
    drag = { startY: event.clientY, startCenter: center };
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  });

  canvas.addEventListener('pointermove', (event) => {
    if (drag) {
      const rowHeight = height / visibleSemitones;
      scrollTo(drag.startCenter + (event.clientY - drag.startY) / rowHeight);
    } else {
      canvas.style.cursor = isOnKeys(event) ? 'pointer' : 'grab';
    }
  });

  const endDrag = () => {
    drag = null;
    canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function draw({ points, now, currentMidi }) {
    if (!width || !height) return;

    const minMidi = center - visibleSemitones / 2;
    const maxMidi = center + visibleSemitones / 2;
    const rowHeight = height / visibleSemitones;
    const plotWidth = width - LABEL_WIDTH - RIGHT_MARGIN;
    const currentNote = currentMidi === null ? null : Math.round(currentMidi);

    const yOf = (midi) => ((maxMidi - midi) / visibleSemitones) * height;
    const xOf = (time) => LABEL_WIDTH + plotWidth * (1 - (now - time) / windowMs);

    ctx.clearRect(0, 0, width, height);

    // 1. Filas (una por semitono) y columna de teclas con su nombre.
    ctx.font = `${Math.min(13, rowHeight * 0.75)}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    for (let n = Math.floor(minMidi) - 1; n <= Math.ceil(maxMidi) + 1; n++) {
      const top = yOf(n + 0.5);
      const sharp = isSharp(n);
      const isCurrent = n === currentNote;

      ctx.fillStyle = isCurrent ? COLORS.currentRow : sharp ? COLORS.sharpRow : COLORS.naturalRow;
      ctx.fillRect(LABEL_WIDTH, top, width - LABEL_WIDTH, rowHeight);

      ctx.fillStyle = isCurrent ? COLORS.currentKey : sharp ? COLORS.sharpKey : COLORS.naturalKey;
      ctx.fillRect(0, top + 0.5, LABEL_WIDTH - 2, rowHeight - 1);

      if (rowHeight >= 9) {
        ctx.fillStyle = sharp && !isCurrent ? COLORS.sharpKeyText : COLORS.naturalKeyText;
        ctx.fillText(midiToNoteName(n), 8, top + rowHeight / 2);
      }

      // Línea más marcada bajo cada Do: separa las octavas.
      if (((n % 12) + 12) % 12 === 0) {
        ctx.fillStyle = COLORS.octaveLine;
        ctx.fillRect(LABEL_WIDTH, top + rowHeight - 1, width - LABEL_WIDTH, 1);
      }
    }

    // 1b. Nota objetivo: fila teñida y con borde, también en su tecla.
    if (targetMidi !== null) {
      const top = yOf(targetMidi + 0.5);
      ctx.fillStyle = COLORS.targetRow;
      ctx.fillRect(LABEL_WIDTH, top, width - LABEL_WIDTH, rowHeight);
      ctx.strokeStyle = COLORS.target;
      ctx.lineWidth = 2;
      ctx.strokeRect(1, top + 1, width - 2, rowHeight - 2);
    }

    // 2. Línea del "ahora".
    ctx.fillStyle = COLORS.nowLine;
    ctx.fillRect(LABEL_WIDTH + plotWidth, 0, 1, height);

    // 3. Trazo de la voz. Cada tramo se pinta verde si está afinado y naranja
    //    si no. Un punto null (silencio) corta la línea.
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      if (a.midi === null || b.midi === null) continue;

      const cents = (b.midi - Math.round(b.midi)) * 100;
      ctx.strokeStyle = Math.abs(cents) <= toleranceCents ? COLORS.inTune : COLORS.off;
      ctx.beginPath();
      ctx.moveTo(xOf(a.time), yOf(a.midi));
      ctx.lineTo(xOf(b.time), yOf(b.midi));
      ctx.stroke();
    }

    // 4. Punto en la posición actual.
    if (currentMidi !== null) {
      const cents = (currentMidi - currentNote) * 100;
      ctx.fillStyle = Math.abs(cents) <= toleranceCents ? COLORS.inTune : COLORS.off;
      ctx.beginPath();
      ctx.arc(LABEL_WIDTH + plotWidth, yOf(currentMidi), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    /**
     * @param {{ points: {time:number, midi:number|null}[], now: number,
     *           currentMidi: number|null }} frame
     */
    render(frame) {
      lastFrame = frame;
      draw(frame);
    },

    /** Marca (o quita, con null) la nota objetivo. */
    setTarget(midi) {
      targetMidi = midi;
      draw(lastFrame);
    },
  };
}
