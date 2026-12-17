// Run with: npm run test:scripts   (node --test, no extra packages)
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const {
  parseEnvFile,
  loadSettings,
  localHostPort,
  findVenvPython,
  run,
} = require('./start');

test('parseEnvFile reads values, quotes and inline comments', () => {
  const vars = parseEnvFile(
    [
      '# comment',
      'DATABASE_URL="postgresql://u:p@localhost:5432/sayra"',
      'OPENAI_API_KEY=          # AAC TTS',
      'PRONUNCIATION_ZIPA_LANGUAGES=EN',
      "PHONE_SERVICE_URL='http://127.0.0.1:8001'",
      'export PORT=3000',
      'BROKEN LINE',
    ].join('\r\n'),
  );
  assert.deepStrictEqual(vars, {
    DATABASE_URL: 'postgresql://u:p@localhost:5432/sayra',
    OPENAI_API_KEY: '',
    PRONUNCIATION_ZIPA_LANGUAGES: 'EN',
    PHONE_SERVICE_URL: 'http://127.0.0.1:8001',
    PORT: '3000',
  });
});

test('loadSettings: environment wins over .env, defaults filled in', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayra-env-'));
  fs.writeFileSync(
    path.join(dir, '.env'),
    'PRONUNCIATION_ZIPA_LANGUAGES=EN\nPHONE_SERVICE_AUTOSTART=false\n',
  );
  assert.deepStrictEqual(loadSettings(dir, {}), {
    zipaLanguages: 'EN',
    url: 'http://127.0.0.1:8001',
    autostart: false,
    python: '',
  });
  assert.strictEqual(
    loadSettings(dir, { PRONUNCIATION_ZIPA_LANGUAGES: '' }).zipaLanguages,
    '',
  );
  assert.strictEqual(
    loadSettings(dir, { PHONE_SERVICE_AUTOSTART: 'true' }).autostart,
    true,
  );
});

test('localHostPort only accepts this machine', () => {
  assert.deepStrictEqual(localHostPort('http://127.0.0.1:8001'), {
    host: '127.0.0.1',
    port: '8001',
  });
  assert.deepStrictEqual(localHostPort('http://localhost:9000/'), {
    host: '127.0.0.1',
    port: '9000',
  });
  assert.strictEqual(localHostPort('http://192.168.1.20:8001'), null);
  assert.strictEqual(localHostPort('not a url'), null);
});

test('findVenvPython picks the Windows or POSIX layout', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayra-venv-'));
  assert.strictEqual(findVenvPython(dir, 'win32'), null);
  fs.mkdirSync(path.join(dir, '.venv', 'Scripts'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.venv', 'Scripts', 'python.exe'), '');
  assert.strictEqual(
    findVenvPython(dir, 'win32'),
    path.join(dir, '.venv', 'Scripts', 'python.exe'),
  );
  assert.strictEqual(findVenvPython(dir, 'linux'), null);
});

// ---- end-to-end with stand-ins for Python and Nest (POSIX only: the fake python is a script)

const posixOnly = {
  skip: process.platform === 'win32' ? 'fake python is a POSIX script' : false,
};

function freePort() {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** backend/ and phone-service/ side by side; the fake python serves /health. */
function makeProject({ withVenv, env }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sayra-start-'));
  const backendDir = path.join(root, 'backend');
  const phoneDir = path.join(root, 'phone-service');
  fs.mkdirSync(backendDir);
  fs.mkdirSync(phoneDir);
  fs.writeFileSync(path.join(backendDir, '.env'), env);
  const marker = path.join(root, 'zipa-args.txt');
  if (withVenv) {
    const bin = path.join(phoneDir, '.venv', 'bin');
    fs.mkdirSync(bin, { recursive: true });
    const py = path.join(bin, 'python');
    fs.writeFileSync(
      py,
      `#!${process.execPath}
const args = process.argv.slice(2);
require('fs').writeFileSync(${JSON.stringify(marker)}, args.join(' ') + '\\n' + process.cwd());
const port = Number(args[args.indexOf('--port') + 1]);
require('http').createServer((q, r) => { r.end('{"status":"ok"}'); }).listen(port, '127.0.0.1', () => console.log('Uvicorn running'));
process.on('SIGTERM', () => process.exit(0));
`,
    );
    fs.chmodSync(py, 0o755);
  }
  return { backendDir, phoneDir, marker };
}

/** Stand-in backend: waits until /health answers (or gives up), then exits 0. */
function fakeBackend(url) {
  const code = `
const http = require('http');
let tries = 0;
(function poll() {
  http.get(${JSON.stringify(url + '/health')}, (r) => { r.resume(); console.log('backend saw zipa'); process.exit(0); })
    .on('error', () => { if (++tries > 40) { console.log('backend: no zipa'); process.exit(0); } setTimeout(poll, 100); });
})();`;
  return { command: process.execPath, args: ['-e', code] };
}

function isUp(url) {
  return new Promise((resolve) => {
    http
      .get(url + '/health', (r) => {
        r.resume();
        resolve(true);
      })
      .on('error', () => resolve(false));
  });
}

test(
  'starts the phone service from .venv, then stops it when the backend exits',
  posixOnly,
  async () => {
    const port = await freePort();
    const url = `http://127.0.0.1:${port}`;
    const { backendDir, phoneDir, marker } = makeProject({
      withVenv: true,
      env: `PRONUNCIATION_ZIPA_LANGUAGES=EN\nPHONE_SERVICE_URL=${url}\n`,
    });
    const logs = [];
    const code = await run({
      backendDir,
      phoneDir,
      backend: fakeBackend(url),
      env: {},
      log: (m) => logs.push(m),
      handleSignals: false,
    });
    assert.strictEqual(code, 0);
    const [args, cwd] = fs.readFileSync(marker, 'utf8').split('\n');
    assert.strictEqual(
      args,
      `-m uvicorn app:app --host 127.0.0.1 --port ${port}`,
    );
    assert.strictEqual(fs.realpathSync(cwd), fs.realpathSync(phoneDir));
    assert.ok(logs.some((l) => l.includes('starting on')));
    assert.strictEqual(
      await isUp(url),
      false,
      'phone service should be stopped',
    );
  },
);

test('no .venv: explains and still starts the backend', posixOnly, async () => {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const { backendDir, phoneDir } = makeProject({
    withVenv: false,
    env: `PRONUNCIATION_ZIPA_LANGUAGES=EN\nPHONE_SERVICE_URL=${url}\n`,
  });
  const logs = [];
  const code = await run({
    backendDir,
    phoneDir,
    backend: { command: process.execPath, args: ['-e', 'process.exit(0)'] },
    env: {},
    log: (m) => logs.push(m),
    handleSignals: false,
  });
  assert.strictEqual(code, 0);
  assert.ok(logs.join('\n').includes('.venv not found'));
});

test('ZIPA off: only the backend runs', posixOnly, async () => {
  const { backendDir, phoneDir, marker } = makeProject({
    withVenv: true,
    env: 'PRONUNCIATION_ZIPA_LANGUAGES=\n',
  });
  const logs = [];
  const code = await run({
    backendDir,
    phoneDir,
    backend: { command: process.execPath, args: ['-e', 'process.exit(3)'] },
    env: {},
    log: (m) => logs.push(m),
    handleSignals: false,
  });
  assert.strictEqual(code, 3, 'backend exit code is passed through');
  assert.strictEqual(fs.existsSync(marker), false);
  assert.deepStrictEqual(logs, []);
});

test('reuses a phone service that is already running', posixOnly, async () => {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const server = http
    .createServer((q, r) => r.end('ok'))
    .listen(port, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  try {
    const { backendDir, phoneDir, marker } = makeProject({
      withVenv: true,
      env: `PRONUNCIATION_ZIPA_LANGUAGES=EN\nPHONE_SERVICE_URL=${url}\n`,
    });
    const logs = [];
    await run({
      backendDir,
      phoneDir,
      backend: { command: process.execPath, args: ['-e', 'process.exit(0)'] },
      env: {},
      log: (m) => logs.push(m),
      handleSignals: false,
    });
    assert.strictEqual(fs.existsSync(marker), false);
    assert.ok(logs.some((l) => l.includes('already running')));
  } finally {
    server.close();
  }
});
