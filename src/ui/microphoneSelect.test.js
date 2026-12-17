import { describe, it, expect } from 'vitest';
import { microphoneOptions } from './microphoneSelect.js';

describe('microphoneOptions', () => {
  it('pone primero "Predeterminado" con el nombre del micrófono real', () => {
    const options = microphoneOptions([
      { deviceId: 'default', label: 'Predeterminado - Micrófono (Realtek Audio)' },
      { deviceId: 'communications', label: 'Comunicaciones - Micrófono (Realtek Audio)' },
      { deviceId: 'abc', label: 'Micrófono (Realtek Audio)' },
      { deviceId: 'usb', label: 'Micrófono (USB Audio)' },
    ]);
    expect(options).toEqual([
      { value: '', label: 'Predeterminado (Micrófono (Realtek Audio))' },
      { value: 'abc', label: 'Micrófono (Realtek Audio)' },
      { value: 'usb', label: 'Micrófono (USB Audio)' },
    ]);
  });

  it('numera los micrófonos cuando aún no hay permiso (sin nombres)', () => {
    const options = microphoneOptions([
      { deviceId: 'a', label: '' },
      { deviceId: 'b', label: '' },
    ]);
    expect(options.map((o) => o.label)).toEqual([
      'Predeterminado del sistema',
      'Micrófono 1',
      'Micrófono 2',
    ]);
  });

  it('sin micrófonos deja solo la opción predeterminada', () => {
    expect(microphoneOptions([])).toEqual([{ value: '', label: 'Predeterminado del sistema' }]);
  });
});
