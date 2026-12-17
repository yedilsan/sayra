#!/usr/bin/env node
/**
 * Starts the backend, and the ZIPA phone service with it when English (or any
 * language) is routed to ZIPA. One window, one Ctrl+C for both.
 *
 *   npm start              -> node scripts/start.js            (nest start)
 *   npm run start:dev      -> node scripts/start.js --watch    (nest start --watch)
 *
 * The phone service is started only when all of these hold:
 *   - PRONUNCIATION_ZIPA_LANGUAGES is not empty (backend/.env or the environment)
 *   - PHONE_SERVICE_AUTOSTART is not "false" / "0"
 *   - PHONE_SERVICE_URL points to this machine (127.0.0.1 / localhost)
 *   - nothing answers on PHONE_SERVICE_URL/health yet (a running one is reused)
 * It runs with phone-service/.venv's Python (or PHONE_SERVICE_PYTHON). When that
 * is missing, a message says how to set it up and the backend starts anyway.
 */
'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const BACKEND_DIR = path.resolve(__dirname, '..');
const PHONE_DIR = path.resolve(BACKEND_DIR, '..', 'phone-service');
const DEFAULT_URL = 'http://127.0.0.1:8001';
const TAG = '[zipa]';

/** Reads KEY=VALUE lines the way dotenv does for this project's .env. */
function parseEnvFile(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/.exec(
      line,
    );
    if (!m) continue;
    let value = m[2];
    const quote = value[0];
    if (
      (quote === '"' || quote === "'" || quote === '`') &&
      value.indexOf(quote, 1) > 0
    ) {
      value = value.slice(1, value.indexOf(quote, 1));
    } else {
      value = value.startsWith('#') ? '' : value.replace(/\s+#.*$/, '').trim();
    }
    out[m[1]] = value;
  }
  return out;
}

/** .env values, with real environment variables winning (as in @nestjs/config). */
function loadSettings(backendDir, env) {
  let fileVars = {};
  const envPath = path.join(backendDir, '.env');
  if (fs.existsSync(envPath)) {
    fileVars = parseEnvFile(fs.readFileSync(envPath, 'utf8'));
  }
  const get = (key) => (env[key] !== undefined ? env[key] : fileVars[key]);
  return {
    zipaLanguages: (get('PRONUNCIATION_ZIPA_LANGUAGES') || '').trim(),
    url: (get('PHONE_SERVICE_URL') || '').trim() || DEFAULT_URL,
    autostart: !/^(false|0|no|off)$/i.test(
      (get('PHONE_SERVICE_AUTOSTART') || '').trim(),
    ),
    python: (get('PHONE_SERVICE_PYTHON') || '').trim(),
  };
}

/** Host and port for uvicorn, or null when the URL is not on this machine. */
function localHostPort(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!['127.0.0.1', 'localhost', '::1', '0.0.0.0'].includes(host)) return null;
  const port = u.port || (u.protocol === 'https:' ? '443' : '80');
  return { host: host === 'localhost' ? '127.0.0.1' : host, port };
}

/** phone-service/.venv's Python for Windows or macOS/Linux, or null. */
function findVenvPython(phoneDir, platform = process.platform) {
  const candidates =
    platform === 'win32'
      ? [path.join(phoneDir, '.venv', 'Scripts', 'python.exe')]
      : [
          path.join(phoneDir, '.venv', 'bin', 'python'),
          path.join(phoneDir, '.venv', 'bin', 'python3'),
        ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/** Resolves true when GET url/health answers 200 within timeoutMs. */
function isHealthy(url, timeoutMs = 1000) {
  return new Promise((resolve) => {
    let target;
    try {
      target = new URL('/health', url);
    } catch {
      resolve(false);
      return;
    }
    const req = http.get(target, { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
  });
}

function prefixLines(stream, out, prefix) {
  let buf = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buf += chunk;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop();
    for (const line of lines) out.write(`${prefix} ${line}\n`);
  });
  stream.on('end', () => {
    if (buf) out.write(`${prefix} ${buf}\n`);
  });
}

/** Stops a child and everything it started (the venv launcher on Windows has a child). */
function killTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
    });
  } else {
    child.kill('SIGTERM');
  }
}

/**
 * Decides whether to start the phone service and starts it. Returns the child
 * process, or null when it is not needed, already running, or cannot start.
 */
async function startPhoneService({ settings, phoneDir, log, env }) {
  if (!settings.zipaLanguages) return null;
  if (!settings.autostart) {
    log(`${TAG} PHONE_SERVICE_AUTOSTART is off, not starting it.`);
    return null;
  }
  const hp = localHostPort(settings.url);
  if (!hp) {
    log(
      `${TAG} PHONE_SERVICE_URL=${settings.url} is not on this machine, not starting it here.`,
    );
    return null;
  }
  if (await isHealthy(settings.url)) {
    log(`${TAG} already running at ${settings.url}, using it.`);
    return null;
  }
  const python = settings.python || findVenvPython(phoneDir);
  if (!python || !fs.existsSync(python)) {
    log(
      `${TAG} phone-service/.venv not found, so English scoring will answer 503.\n` +
        `${TAG} Set it up once (see README, "Phone-level scoring"):\n` +
        `${TAG}   cd phone-service && python -m venv .venv && <venv python> -m pip install -r requirements.txt\n` +
        `${TAG}   <venv python> scripts/download_assets.py\n` +
        `${TAG} Or set PHONE_SERVICE_AUTOSTART=false in backend/.env to hide this message.`,
    );
    return null;
  }
  log(`${TAG} starting on ${hp.host}:${hp.port} (${python})`);
  const child = spawn(
    python,
    ['-m', 'uvicorn', 'app:app', '--host', hp.host, '--port', hp.port],
    {
      cwd: phoneDir,
      env: { ...env, PYTHONUNBUFFERED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  );
  prefixLines(child.stdout, process.stdout, TAG);
  prefixLines(child.stderr, process.stderr, TAG);
  child.on('error', (err) => log(`${TAG} could not start: ${err.message}`));
  return child;
}

function nestCommand(backendDir, nestArgs) {
  const bin = path.join(
    backendDir,
    'node_modules',
    '@nestjs',
    'cli',
    'bin',
    'nest.js',
  );
  if (!fs.existsSync(bin)) {
    throw new Error('Nest CLI not found. Run "npm install" in backend/ first.');
  }
  return { command: process.execPath, args: [bin, 'start', ...nestArgs] };
}

/**
 * Runs the phone service (when wanted) and the backend. Resolves with the
 * backend's exit code once both have stopped.
 */
async function run({
  backendDir = BACKEND_DIR,
  phoneDir = PHONE_DIR,
  nestArgs = [],
  backend, // { command, args } — tests replace the Nest CLI with this
  env = process.env,
  log = (msg) => console.log(msg),
  handleSignals = true,
} = {}) {
  const settings = loadSettings(backendDir, env);
  const { command, args } = backend || nestCommand(backendDir, nestArgs);
  const zipa = await startPhoneService({ settings, phoneDir, log, env });
  let stopping = false;

  if (zipa) {
    zipa.on('exit', (code, signal) => {
      if (!stopping) {
        log(
          `${TAG} stopped (${signal || `exit code ${code}`}). ` +
            'English scoring answers 503 until it runs again; the backend keeps running.',
        );
      }
    });
  }

  const api = spawn(command, args, { cwd: backendDir, env, stdio: 'inherit' });

  const stopAll = (signal) => {
    if (stopping) return;
    stopping = true;
    if (process.platform === 'win32') {
      // Ctrl+C already reached both (same console); give them a moment to exit on their own.
      setTimeout(() => {
        killTree(zipa);
        killTree(api);
      }, 3000).unref();
    } else {
      for (const child of [zipa, api]) {
        if (child && child.exitCode === null && child.signalCode === null)
          child.kill(signal);
      }
      setTimeout(() => {
        for (const child of [zipa, api]) {
          if (child && child.exitCode === null && child.signalCode === null)
            child.kill('SIGKILL');
        }
      }, 5000).unref();
    }
  };

  const onSignal = (signal) => () => stopAll(signal);
  const handlers = { SIGINT: onSignal('SIGINT'), SIGTERM: onSignal('SIGTERM') };
  if (handleSignals) {
    for (const [sig, fn] of Object.entries(handlers)) process.on(sig, fn);
  }

  const exited = (child) =>
    new Promise((resolve) => {
      if (!child || child.exitCode !== null || child.signalCode !== null) {
        resolve(child ? child.exitCode : 0);
        return;
      }
      child.once('exit', (code) => resolve(code));
      child.once('error', () => resolve(1));
    });

  const apiCode = await exited(api);
  // The backend stopped (Ctrl+C, crash or build error): stop the phone service too.
  stopping = true;
  killTree(zipa);
  await exited(zipa);
  if (handleSignals) {
    for (const [sig, fn] of Object.entries(handlers)) process.off(sig, fn);
  }
  return apiCode === null ? 1 : apiCode;
}

module.exports = {
  parseEnvFile,
  loadSettings,
  localHostPort,
  findVenvPython,
  run,
};

if (require.main === module) {
  run({ nestArgs: process.argv.slice(2) })
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err.message || err);
      process.exit(1);
    });
}
