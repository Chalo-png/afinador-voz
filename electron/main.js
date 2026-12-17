// Proceso principal de Electron (corre en Node.js).
//
// Electron tiene dos tipos de proceso:
// - el principal (este archivo): crea ventanas y habla con el sistema operativo;
// - el "renderer": la página web de siempre (index.html + src/), sin cambios.
//
// Aquí solo abrimos una ventana con la app ya compilada (carpeta build/) y
// decidimos qué permisos puede pedir la página.

import { app, BrowserWindow, session } from 'electron';
import path from 'node:path';

// Único permiso que la app necesita: el micrófono. getUserMedia pide el
// permiso 'media'; revisamos además que no pida la cámara.
function isMicrophoneOnly(permission, details) {
  if (permission !== 'media') return false;
  const types = details?.mediaTypes ?? [];
  return types.length > 0 && types.every((type) => type === 'audio');
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 480,
    minHeight: 600,
    title: 'Canto',
    icon: path.join(import.meta.dirname, '..', 'resources', 'icon.png'),
    backgroundColor: '#101418', // evita un destello blanco al abrir
    autoHideMenuBar: true,
    webPreferences: {
      // Seguridad: la página no tiene acceso a Node.js ni a tus archivos.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.loadFile(path.join(import.meta.dirname, '..', 'build', 'index.html'));
}

app.whenReady().then(() => {
  // Electron, por defecto, concede todos los permisos. Lo restringimos.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback, details) => {
    callback(isMicrophoneOnly(permission, details));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media');

  createWindow();
});

// En Windows la app termina al cerrar su última ventana.
app.on('window-all-closed', () => app.quit());
