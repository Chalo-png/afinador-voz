// Hook PostToolUse de Claude Code: corre `npm test` cuando Claude edita un
// archivo dentro de src/. Si las pruebas fallan, sale con código 2 y el
// resultado le llega a Claude para que lo corrija en el momento.
//
// Claude Code le pasa por stdin un JSON con la herramienta usada y su entrada,
// p. ej. { "tool_name": "Edit", "tool_input": { "file_path": "..." } }.

import { spawnSync } from 'node:child_process';
import { dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const srcDir = resolve(projectDir, 'src');

let input = '';
for await (const chunk of process.stdin) input += chunk;

let filePath;
try {
  const payload = JSON.parse(input);
  filePath = payload.tool_input?.file_path ?? payload.tool_response?.filePath;
} catch {
  process.exit(0); // entrada inesperada: no bloqueamos nada
}

// Solo nos interesan archivos dentro de src/
if (!filePath) process.exit(0);
const rel = relative(srcDir, resolve(filePath));
if (rel.startsWith('..') || isAbsolute(rel)) process.exit(0);

const result = spawnSync('npm', ['test'], {
  cwd: projectDir,
  encoding: 'utf8',
  shell: true, // necesario en Windows para encontrar npm.cmd
});

if (result.status !== 0) {
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim();
  process.stderr.write(`Las pruebas fallaron tras editar ${rel}:\n\n${output.slice(-4000)}\n`);
  process.exit(2);
}
