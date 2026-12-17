// Convierte resources/icon.svg en resources/icon.png (512×512) usando el
// Chromium de Electron, sin instalar herramientas extra: dibuja el SVG en un
// <canvas> dentro de una ventana oculta y guarda el resultado como PNG.
// Uso: npx electron resources/render-icon.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const SIZE = 512;
const svgPath = path.join(__dirname, 'icon.svg');
const pngPath = path.join(__dirname, 'icon.png');

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ show: false });
    await win.loadURL('data:text/html,<html></html>');
    const svg = fs.readFileSync(svgPath, 'utf8');
    const dataUrl = await win.webContents.executeJavaScript(`
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = ${SIZE};
          canvas.getContext('2d').drawImage(img, 0, 0, ${SIZE}, ${SIZE});
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => reject(new Error('No se pudo leer el SVG'));
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svg)});
      })
    `);
    fs.writeFileSync(pngPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
    console.log('Ícono generado:', pngPath);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
  app.quit();
});
