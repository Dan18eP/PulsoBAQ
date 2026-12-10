#!/usr/bin/env node
/**
 * HU-17 / HU-16: Runner reproducible de verificación integral para PulsoBAQ.
 *
 * Ejecuta en orden los chequeos requeridos (backend, frontend, ETL/QVAC offline)
 * y, solo cuando sus prerrequisitos locales están presentes o habilitados,
 * los módulos opcionales (WDK, P2P, Visión, E2E PostgreSQL aislado).
 *
 * No realiza llamadas reales a QVAC, SMSGate, Telegram ni Sepolia testnet.
 * No modifica `.env`, `challenge/` ni la base de datos de desarrollo.
 */

import { existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..');

function listFiles(dirPath, suffix) {
  if (!existsSync(dirPath)) return [];
  return readdirSync(dirPath)
    .filter((name) => name.endsWith(suffix))
    .sort()
    .map((name) => join(dirPath, name));
}

const JS_ENTRYPOINTS = {
  tsx: ['tsx', 'dist', 'cli.mjs'],
  tsc: ['typescript', 'bin', 'tsc'],
  vite: ['vite', 'bin', 'vite.js'],
};

function resolveNodeTool(baseDir, name) {
  const parts = JS_ENTRYPOINTS[name];
  if (parts) {
    const jsPath = join(baseDir, 'node_modules', ...parts);
    if (existsSync(jsPath)) {
      return { command: process.execPath, prefixArgs: [jsPath] };
    }
  }
  const ext = process.platform === 'win32' ? '.cmd' : '';
  const binPath = join(baseDir, 'node_modules', '.bin', `${name}${ext}`);
  if (existsSync(binPath)) return { command: binPath, prefixArgs: [] };
  const posixPath = join(baseDir, 'node_modules', '.bin', name);
  return existsSync(posixPath) ? { command: posixPath, prefixArgs: [] } : null;
}

function resolvePython() {
  for (const cmd of process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python']) {
    const res = spawnSync(cmd, ['--version'], { cwd: REPO_ROOT, encoding: 'utf8' });
    if (res.status === 0) return cmd;
  }
  return null;
}

function runCommand(command, args, cwd = REPO_ROOT, extraEnv = {}) {
  const startedAt = Date.now();
  const res = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
    shell: false,
    maxBuffer: 10 * 1024 * 1024,
  });
  const durationMs = Date.now() - startedAt;
  const output = `${res.stdout ?? ''}${res.stderr ?? ''}`.trim();
  return {
    ok: res.status === 0 && !res.error,
    status: res.status,
    durationMs,
    output,
    error: res.error ? res.error.message : null,
  };
}

function runTool(tool, args, cwd = REPO_ROOT, extraEnv = {}) {
  return runCommand(tool.command, [...tool.prefixArgs, ...args], cwd, extraEnv);
}

function summarizeNodeTestOutput(output) {
  const passMatch = output.match(/(?:#|ℹ)\s*pass\s+(\d+)/i);
  const failMatch = output.match(/(?:#|ℹ)\s*fail\s+(\d+)/i);
  const skipMatch = output.match(/(?:#|ℹ)\s*skipped\s+(\d+)/i);
  if (!passMatch && !failMatch && !skipMatch) return null;
  const pass = passMatch ? Number(passMatch[1]) : 0;
  const fail = failMatch ? Number(failMatch[1]) : 0;
  const skipped = skipMatch ? Number(skipMatch[1]) : 0;
  return `${pass} passed, ${fail} failed, ${skipped} skipped`;
}

const results = [];
const verbose = process.argv.includes('--verbose');

function record(suite) {
  results.push(suite);
  const badge =
    suite.status === 'PASS' ? '[PASS]' : suite.status === 'SKIPPED' ? '[SKIP]' : '[FAIL]';
  const suffix = suite.detail ? ` — ${suite.detail}` : '';
  console.log(`${badge} ${suite.name} (${suite.required ? 'requerido' : 'opcional'})${suffix}`);
  if ((suite.status === 'FAIL' || verbose) && suite.output) {
    console.log(
      suite.output
        .split(/\r?\n/)
        .slice(-25)
        .map((line) => `  | ${line}`)
        .join('\n')
    );
  }
}

const apiDir = join(REPO_ROOT, 'apps', 'api');
const webDir = join(REPO_ROOT, 'apps', 'web');
const wdkDir = join(apiDir, 'src', 'infrastructure', 'wdk');
const p2pDir = join(apiDir, 'src', 'infrastructure', 'p2p');
const qvacLocalDir = join(apiDir, 'src', 'infrastructure', 'qvac-local');

const apiTsx = resolveNodeTool(apiDir, 'tsx');
const apiTsc = resolveNodeTool(apiDir, 'tsc');
const webTsc = resolveNodeTool(webDir, 'tsc');
const webVite = resolveNodeTool(webDir, 'vite');
const wdkTsx = resolveNodeTool(wdkDir, 'tsx');
const wdkTsc = resolveNodeTool(wdkDir, 'tsc');
const qvacLocalTsx = resolveNodeTool(qvacLocalDir, 'tsx');
const qvacLocalTsc = resolveNodeTool(qvacLocalDir, 'tsc');
const pythonCmd = resolvePython();

// 1. Backend unit tests
const apiTestFiles = listFiles(join(apiDir, 'tests'), '.test.ts');
if (!apiTsx || apiTestFiles.length === 0) {
  record({
    name: 'api-unit-tests',
    required: true,
    status: 'FAIL',
    detail: 'Falta apps/api/node_modules/tsx o archivos apps/api/tests/*.test.ts',
    output: '',
  });
} else {
  const res = runTool(apiTsx, ['--test', ...apiTestFiles], REPO_ROOT);
  record({
    name: 'api-unit-tests',
    required: true,
    status: res.ok ? 'PASS' : 'FAIL',
    detail: summarizeNodeTestOutput(res.output) ?? `${apiTestFiles.length} archivo(s), ${res.durationMs}ms`,
    output: res.output,
  });
}

// 2. Backend typecheck
if (!apiTsc) {
  record({
    name: 'api-typecheck',
    required: true,
    status: 'FAIL',
    detail: 'Falta apps/api/node_modules/typescript',
    output: '',
  });
} else {
  const res = runTool(apiTsc, ['-p', join(apiDir, 'tsconfig.json'), '--noEmit'], REPO_ROOT);
  record({
    name: 'api-typecheck',
    required: true,
    status: res.ok ? 'PASS' : 'FAIL',
    detail: `tsc --noEmit (${res.durationMs}ms)`,
    output: res.output,
  });
}

// 3. Frontend tests (tsx --test sobre apps/web/tests/*.test.ts y campo.test.cjs)
const webTestFiles = [
  ...listFiles(join(webDir, 'tests'), '.test.ts'),
  ...(existsSync(join(webDir, 'src', 'features', 'campo', 'tests', 'campo.test.cjs'))
    ? [join(webDir, 'src', 'features', 'campo', 'tests', 'campo.test.cjs')]
    : []),
];
if (!apiTsx || webTestFiles.length === 0) {
  record({
    name: 'web-unit-tests',
    required: true,
    status: 'FAIL',
    detail: 'Falta tsx o pruebas de frontend',
    output: '',
  });
} else {
  let totalPass = 0;
  let totalFail = 0;
  let totalSkip = 0;
  let allOk = true;
  const outputs = [];
  let durationMs = 0;

  for (const group of [
    listFiles(join(webDir, 'tests'), '.test.ts'),
    webTestFiles.filter((file) => file.endsWith('campo.test.cjs')),
  ]) {
    if (group.length === 0) continue;
    const res = runTool(apiTsx, ['--test', ...group], REPO_ROOT);
    durationMs += res.durationMs;
    if (!res.ok) allOk = false;
    outputs.push(res.output);
    const passMatch = res.output.match(/(?:#|ℹ)\s*pass\s+(\d+)/i);
    const failMatch = res.output.match(/(?:#|ℹ)\s*fail\s+(\d+)/i);
    const skipMatch = res.output.match(/(?:#|ℹ)\s*skipped\s+(\d+)/i);
    totalPass += passMatch ? Number(passMatch[1]) : 0;
    totalFail += failMatch ? Number(failMatch[1]) : 0;
    totalSkip += skipMatch ? Number(skipMatch[1]) : 0;
  }

  record({
    name: 'web-unit-tests',
    required: true,
    status: allOk ? 'PASS' : 'FAIL',
    detail: `${totalPass} passed, ${totalFail} failed, ${totalSkip} skipped (${durationMs}ms)`,
    output: outputs.join('\n'),
  });
}

// 4. Frontend typecheck
if (!webTsc) {
  record({
    name: 'web-typecheck',
    required: true,
    status: 'FAIL',
    detail: 'Falta apps/web/node_modules/typescript',
    output: '',
  });
} else {
  const res = runTool(webTsc, ['-p', join(webDir, 'tsconfig.json'), '--noEmit'], REPO_ROOT);
  record({
    name: 'web-typecheck',
    required: true,
    status: res.ok ? 'PASS' : 'FAIL',
    detail: `tsc --noEmit (${res.durationMs}ms)`,
    output: res.output,
  });
}

// 5. Frontend build
if (!webVite) {
  record({
    name: 'web-build',
    required: true,
    status: 'FAIL',
    detail: 'Falta apps/web/node_modules/vite',
    output: '',
  });
} else {
  const res = runTool(webVite, ['build', webDir], REPO_ROOT);
  record({
    name: 'web-build',
    required: true,
    status: res.ok ? 'PASS' : 'FAIL',
    detail: `vite build (${res.durationMs}ms)`,
    output: res.output,
  });
}

// 6. ETL & QVAC offline Python checks
if (!pythonCmd) {
  record({
    name: 'etl-python-tests',
    required: true,
    status: 'FAIL',
    detail: 'No se encontró intérprete Python en PATH',
    output: '',
  });
} else {
  const etlRes = runCommand(
    pythonCmd,
    ['-m', 'pytest', join(REPO_ROOT, 'scripts', 'tests', 'test_clean_sample.py'), '-q'],
    REPO_ROOT
  );
  record({
    name: 'etl-python-tests',
    required: true,
    status: etlRes.ok ? 'PASS' : 'FAIL',
    detail: etlRes.output.split(/\r?\n/).pop() || `${etlRes.durationMs}ms`,
    output: etlRes.output,
  });

  const qvacScript = join(REPO_ROOT, 'scripts', 'qvac_knowledge_and_eval.py');
  if (existsSync(qvacScript)) {
    const qvacRes = runCommand(pythonCmd, [qvacScript, '--self-test'], REPO_ROOT);
    record({
      name: 'qvac-eval-self-test',
      required: true,
      status: qvacRes.ok ? 'PASS' : 'FAIL',
      detail: `qvac_knowledge_and_eval.py --self-test (${qvacRes.durationMs}ms)`,
      output: qvacRes.output,
    });
  }
}

// 7. Optional WDK module tests
const wdkTests = listFiles(join(wdkDir, 'tests'), '.test.ts');
if (!existsSync(join(wdkDir, 'node_modules')) || !wdkTsx || wdkTests.length === 0) {
  record({
    name: 'optional-wdk-tests',
    required: false,
    status: 'SKIPPED',
    detail: 'Dependencias locales de WDK no instaladas (módulo opcional separado del núcleo)',
    output: '',
  });
} else {
  const testRes = runTool(wdkTsx, ['--test', ...wdkTests], REPO_ROOT);
  const tscRes = wdkTsc
    ? runTool(wdkTsc, ['--noEmit', '-p', join(wdkDir, 'tsconfig.json')], REPO_ROOT)
    : { ok: true, output: '' };
  record({
    name: 'optional-wdk-tests',
    required: false,
    status: testRes.ok && tscRes.ok ? 'PASS' : 'FAIL',
    detail: summarizeNodeTestOutput(testRes.output) ?? `${wdkTests.length} archivo(s)`,
    output: `${testRes.output}\n${tscRes.output}`.trim(),
  });
}

// 8. Optional P2P module tests (Holesail DHT público permanece omitido salvo PULSO_TEST_PUBLIC_DHT=1)
const p2pTests = listFiles(join(p2pDir, 'tests'), '.test.cjs');
if (!existsSync(join(p2pDir, 'node_modules')) || p2pTests.length === 0) {
  record({
    name: 'optional-p2p-tests',
    required: false,
    status: 'SKIPPED',
    detail: 'Dependencias locales P2P no instaladas (módulo opcional separado del núcleo)',
    output: '',
  });
} else {
  const p2pRes = runCommand(process.execPath, ['--test', ...p2pTests], REPO_ROOT);
  const summary = summarizeNodeTestOutput(p2pRes.output) ?? `${p2pTests.length} archivo(s)`;
  record({
    name: 'optional-p2p-tests',
    required: false,
    status: p2pRes.ok ? 'PASS' : 'FAIL',
    detail: `${summary} (Holesail público omitido salvo PULSO_TEST_PUBLIC_DHT=1)`,
    output: p2pRes.output,
  });
}

// 8b. Optional QVAC Local SDK module tests (@qvac/sdk: TTS, Whisper, RAG, LLM fallback)
const qvacLocalTests = listFiles(join(qvacLocalDir, 'tests'), '.test.ts');
if (!existsSync(join(qvacLocalDir, 'node_modules')) || !qvacLocalTsx || qvacLocalTests.length === 0) {
  record({
    name: 'optional-qvac-local-tests',
    required: false,
    status: 'SKIPPED',
    detail: 'Dependencias locales de qvac-local no instaladas (módulo opcional separado del núcleo)',
    output: '',
  });
} else {
  const testRes = runTool(qvacLocalTsx, ['--test', ...qvacLocalTests], REPO_ROOT);
  const tscRes = qvacLocalTsc
    ? runTool(qvacLocalTsc, ['--noEmit', '-p', join(qvacLocalDir, 'tsconfig.json')], REPO_ROOT)
    : { ok: true, output: '' };
  record({
    name: 'optional-qvac-local-tests',
    required: false,
    status: testRes.ok && tscRes.ok ? 'PASS' : 'FAIL',
    detail: summarizeNodeTestOutput(testRes.output) ?? `${qvacLocalTests.length} archivo(s)`,
    output: `${testRes.output}\n${tscRes.output}`.trim(),
  });
}

// 9. Optional Vision worker tests (deps FastAPI + OpenCV + PyTorch/YOLO)
const visionTestPath = join(REPO_ROOT, 'apps', 'vision', 'test_vision_worker.py');
if (!pythonCmd || !existsSync(visionTestPath)) {
  record({
    name: 'optional-vision-tests',
    required: false,
    status: 'SKIPPED',
    detail: 'Python o apps/vision/test_vision_worker.py no disponibles',
    output: '',
  });
} else {
  const probe = runCommand(
    pythonCmd,
    ['-c', 'import cv2, fastapi, numpy, pytest, torch, ultralytics'],
    join(REPO_ROOT, 'apps', 'vision')
  );
  if (!probe.ok) {
    record({
      name: 'optional-vision-tests',
      required: false,
      status: 'SKIPPED',
      detail: 'Dependencias Python de apps/vision (cv2/fastapi/numpy/torch/ultralytics/pytest) no instaladas',
      output: '',
    });
  } else {
    const vRes = runCommand(
      pythonCmd,
      ['-m', 'pytest', visionTestPath, '-q'],
      join(REPO_ROOT, 'apps', 'vision')
    );
    record({
      name: 'optional-vision-tests',
      required: false,
      status: vRes.ok ? 'PASS' : 'FAIL',
      detail: vRes.output.split(/\r?\n/).pop() || `${vRes.durationMs}ms`,
      output: vRes.output,
    });
  }
}

// 10. Optional isolated PostgreSQL E2E test (solo opt-in explícito con URL aislada)
const e2ePath = join(apiDir, 'tests', 'e2e-full-circuit.integration.ts');
if (process.env.PULSO_VERIFY_E2E === '1' && existsSync(e2ePath) && apiTsx) {
  if (!process.env.PULSO_E2E_DATABASE_URL) {
    record({
      name: 'optional-e2e-isolated-db',
      required: false,
      status: 'FAIL',
      detail: 'PULSO_VERIFY_E2E=1 requiere PULSO_E2E_DATABASE_URL apuntando a una BD aislada',
      output: '',
    });
  } else {
    const e2eRes = runTool(apiTsx, ['--test', e2ePath], REPO_ROOT, {
      DATABASE_URL: process.env.PULSO_E2E_DATABASE_URL,
    });
    record({
      name: 'optional-e2e-isolated-db',
      required: false,
      status: e2eRes.ok ? 'PASS' : 'FAIL',
      detail: summarizeNodeTestOutput(e2eRes.output) ?? `${e2eRes.durationMs}ms`,
      output: e2eRes.output,
    });
  }
} else {
  record({
    name: 'optional-e2e-isolated-db',
    required: false,
    status: 'SKIPPED',
    detail: 'Opt-in (requiere PR de E2E integrado y PULSO_VERIFY_E2E=1 + PULSO_E2E_DATABASE_URL)',
    output: '',
  });
}

const requiredFailures = results.filter((r) => r.required && r.status === 'FAIL');
const optionalFailures = results.filter((r) => !r.required && r.status === 'FAIL');
const passed = results.filter((r) => r.status === 'PASS').length;
const skipped = results.filter((r) => r.status === 'SKIPPED').length;
const failed = requiredFailures.length + optionalFailures.length;

console.log(
  `\nResumen verify_all: ${passed} PASS, ${failed} FAIL, ${skipped} SKIPPED (sin llamadas reales a QVAC/SMS/Telegram/Sepolia).`
);

if (failed > 0) {
  process.exitCode = 1;
}
