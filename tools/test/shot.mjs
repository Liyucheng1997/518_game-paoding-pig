// 无头截图：node tools/test/shot.mjs <脚本.mjs> [宽 高]。脚本导出 default async(page, shot)
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs';
const [, , script, w = 1600, h = 900] = process.argv; const out = process.env.SHOTS || 'shots'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launchPersistentContext(process.env.PROFILE || path.join(os.tmpdir(), 'paoding-prof'), { viewport: { width: +w, height: +h }, channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = b.pages()[0] || await b.newPage();
await page.addInitScript(() => { let el = null; const fire = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => el }); Element.prototype.requestPointerLock = function () { el = this; fire(); return Promise.resolve(); }; Document.prototype.exitPointerLock = function () { if (el) { el = null; fire(); } }; });
const seen = new Set(); page.on('console', (m) => { const s = m.text(); if (['error', 'warning'].includes(m.type()) && !seen.has(s)) { seen.add(s); console.log('[' + m.type() + ']', s.slice(0, 1800)); } }); page.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack?.split('\n')[1]));
try { await page.goto(process.env.URL || 'http://localhost:5518/', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  const shot = async (n) => { await page.screenshot({ path: path.join(out, n + '.jpg'), type: 'jpeg', quality: 88 }); console.log('shot', n); };
  await (await import(pathToFileURL(path.resolve(script)))).default(page, shot); } catch (e) { console.log('FAIL', e.message); process.exitCode = 1; } finally { await b.close(); }
