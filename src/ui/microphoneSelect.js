// Selector de micrófono: un <select> con los micrófonos conectados.
// No toca el audio; solo muestra la lista y avisa qué eligió el usuario.

// Windows expone dos entradas "virtuales" además de los micrófonos reales:
// - 'default': el micrófono predeterminado del sistema;
// - 'communications': el predeterminado para llamadas.
// Las reemplazamos por una sola opción "Predeterminado del sistema" (valor '')
// que muestra a qué micrófono real corresponde.
const VIRTUAL_IDS = new Set(['default', 'communications']);

export const DEFAULT_OPTION_VALUE = '';

/**
 * Convierte la lista de dispositivos en opciones para el <select>.
 * Función pura (sin DOM) para poder probarla.
 *
 * @param {{ deviceId: string, label: string }[]} devices
 * @returns {{ value: string, label: string }[]}
 */
export function microphoneOptions(devices) {
  const defaultDevice = devices.find((d) => d.deviceId === 'default');
  // La etiqueta viene como "Predeterminado - Micrófono (Realtek)" o
  // "Default - Micrófono (Realtek)": nos quedamos con lo que va después del guion.
  const defaultName = defaultDevice?.label.replace(/^[^-]+-\s*/, '') ?? '';

  const options = [
    {
      value: DEFAULT_OPTION_VALUE,
      label: defaultName ? `Predeterminado (${defaultName})` : 'Predeterminado del sistema',
    },
  ];

  let unnamed = 0;
  for (const device of devices) {
    if (VIRTUAL_IDS.has(device.deviceId)) continue;
    // Sin permiso aún, el navegador no entrega el nombre.
    const label = device.label || `Micrófono ${++unnamed}`;
    options.push({ value: device.deviceId, label });
  }
  return options;
}

/**
 * @param {HTMLSelectElement} select
 * @param {{ onChange: (deviceId: string) => void }} options
 */
export function createMicrophoneSelect(select, { onChange }) {
  select.addEventListener('change', () => onChange(select.value));

  return {
    /**
     * Rellena la lista y deja marcada la opción elegida. Si el micrófono
     * elegido ya no está conectado, se marca "Predeterminado".
     */
    setDevices(devices, selectedId) {
      const options = microphoneOptions(devices);
      select.replaceChildren(
        ...options.map(({ value, label }) => new Option(label, value)),
      );
      const exists = options.some((o) => o.value === selectedId);
      select.value = exists ? selectedId : DEFAULT_OPTION_VALUE;
      select.title = select.selectedOptions[0]?.textContent ?? '';
    },

    setDisabled(disabled) {
      select.disabled = disabled;
    },
  };
}
