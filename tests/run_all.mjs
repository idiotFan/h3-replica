// 统一运行全部冒烟 + 端到端测试（顺序执行避免 CDP 端口冲突）
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const TESTS = [
  ['homm_smoke.mjs', ['http://localhost:8000/?smoke=map', '40']],
  ['homm_e2e.mjs', []],
  ['homm_e2e2.mjs', []],
  ['homm_e2e3.mjs', []],
  ['homm_e2e4.mjs', []],
  ['homm_e2e5.mjs', []],
  ['homm_e2e6.mjs', []],
  ['homm_e2e7.mjs', []],
  ['homm_e2e8.mjs', []],
  ['homm_e2e9.mjs', []],
  ['homm_e2e10_steam.mjs', []],
  ['homm_e2e11_rig_polish.mjs', []],
];

const only = process.argv.slice(2);
const list = only.length ? TESTS.filter(([f]) => only.some(k => f.includes(k))) : TESTS;

function runOne(file, args) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, [path.join(DIR, file), ...args], { stdio: 'pipe' });
    let out = '', err = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('close', code => {
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      const smokeFail = file === 'homm_smoke.mjs' && !out.includes('SMOKE_RESULT: OK');
      const e2eFail = /✘|失败:\s*[1-9]|FAIL:/.test(out + err);
      const ok = code === 0 && !smokeFail && !e2eFail;
      resolve({ file, ok, code, sec, out, err });
    });
  });
}

let passed = 0, failed = 0;
for (const [file, args] of list) {
  process.stdout.write(`Running ${file} ... `);
  const r = await runOne(file, args);
  if (r.ok) {
    passed++;
    console.log(`PASS (${r.sec}s)`);
  } else {
    failed++;
    console.log(`FAIL (code=${r.code}, ${r.sec}s)`);
    console.log(r.out.trim());
    if (r.err.trim()) console.error(r.err.trim());
  }
}

console.log(`\n=== SUMMARY: ${passed}/${list.length} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
