import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, '..');
const clientDir = path.join(projectRoot, 'client');
const serverDir = path.join(projectRoot, 'server');
const viteCli = path.join(clientDir, 'node_modules', 'vite', 'bin', 'vite.js');

console.log('Building the frontend...');
const build = spawnSync(process.execPath, [viteCli, 'build'], {
  cwd: clientDir,
  stdio: 'inherit',
});

if (build.error) {
  console.error('Frontend build could not start:', build.error.message);
  process.exitCode = 1;
} else if (build.status !== 0) {
  process.exitCode = build.status ?? 1;
} else {
  const services = new Set();
  let stopping = false;

  function stopServices(signal) {
    if (stopping) return;
    stopping = true;
    for (const service of services) {
      service.kill(signal);
    }
  }

  function startService(name, args, cwd) {
    const service = spawn(process.execPath, args, { cwd, stdio: 'inherit' });
    services.add(service);

    service.on('error', (error) => {
      console.error(`${name} could not start:`, error.message);
      process.exitCode = 1;
      stopServices('SIGTERM');
    });

    service.on('exit', (code, signal) => {
      services.delete(service);
      if (!stopping) {
        console.error(`${name} stopped${signal ? ` (${signal})` : ` with exit code ${code}`}.`);
        process.exitCode = code ?? 1;
        stopServices('SIGTERM');
      }
    });

    return service;
  }

  process.on('SIGINT', () => stopServices('SIGINT'));
  process.on('SIGTERM', () => stopServices('SIGTERM'));

  startService('Backend API', ['src/server.js'], serverDir);
  startService(
    'Frontend',
    [viteCli, 'preview', '--host', '127.0.0.1', '--port', '5173', '--strictPort'],
    clientDir
  );
}
