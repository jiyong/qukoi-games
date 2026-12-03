#!/usr/bin/env node
// Scans sub-directories for games, captures in-game thumbnails, writes games.json.
// Screenshots drive a headless Chrome over CDP: dismiss menus, inject demo pointer
// input, then capture the live gameplay canvas (falls back to a plain screenshot).
// Usage: node tools/build.js [--no-shots] [--force]
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const GAMES_DIR = path.join(ROOT, 'games');
const THUMB_DIR = path.join(ROOT, 'thumbs');
const SKIP = new Set(['.DS_Store']);
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const args = new Set(process.argv.slice(2));
const takeShots = !args.has('--no-shots');
const force = args.has('--force');

function findChrome() {
  return CHROME_CANDIDATES.find((p) => fs.existsSync(p));
}

function pick(html, re) {
  const m = html.match(re);
  return m ? m[1].replace(/\s+/g, ' ').trim() : '';
}

function readOverride(dir) {
  const file = path.join(dir, 'game.json');
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.warn(`[warn] invalid ${file}: ${err.message}`);
    return {};
  }
}

function latestMtime(dir) {
  let latest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const t = entry.isDirectory() ? latestMtime(full) : fs.statSync(full).mtimeMs;
    if (t > latest) latest = t;
  }
  return latest;
}

// 从 git 历史取日期（%cs 提交日期 YYYY-MM-DD），非 git 环境回退空串
function gitDate(name, first) {
  const gitArgs = first
    ? ['log', '--diff-filter=A', '--format=%cs', '--', `games/${name}`]
    : ['log', '-1', '--format=%cs', '--', `games/${name}`];
  try {
    const out = execFileSync('git', gitArgs, { cwd: ROOT, encoding: 'utf8' }).trim();
    if (!first) return out;
    const lines = out.split('\n').filter(Boolean);
    return lines.length ? lines[lines.length - 1] : ''; // 首次提交在最后一行
  } catch {
    return '';
  }
}

function existingThumb(name) {
  for (const ext of ['jpg', 'png', 'webp']) {
    if (fs.existsSync(path.join(THUMB_DIR, `${name}.${ext}`))) return `thumbs/${name}.${ext}`;
  }
  return '';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 注入页面的演示引导：关闭开场弹层、在画布上周期模拟鼠标，弹层再现时继续确认
const DEMO_BOOTSTRAP = `(() => {
  if (window.__capBootstrap) return 'already';
  window.__capBootstrap = true;
  function visibleOverlay() {
    const nodes = document.querySelectorAll('.overlay, [role="dialog"], dialog');
    for (const n of nodes) {
      if (n.tagName === 'DIALOG') { if (n.open) return n; continue; }
      if (n.classList.contains('hidden')) continue;
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      return n;
    }
    return null;
  }
  function clickPrimary() {
    const ov = visibleOverlay();
    if (!ov) return false;
    const b = ov.querySelector('.btn-primary, button:not([disabled])');
    if (b) { b.click(); return true; }
    return false;
  }
  clickPrimary();
  // 兜底 canvas 内开始菜单（如空战英豪按 Enter 出击）：前 2 秒派发少量确认键
  function pressEnter() {
    for (const target of [document, window]) {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      target.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
    }
  }
  pressEnter();
  setTimeout(pressEnter, 450);
  setTimeout(pressEnter, 950);
  setInterval(() => {
    if (visibleOverlay()) { clickPrimary(); return; }
    const cv = document.querySelector('canvas');
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    if (r.width < 10) return;
    const t = Date.now() / 1000;
    const fx = 0.18 + 0.64 * (0.5 + 0.5 * Math.sin(t * 1.3));
    const fy = 0.2 + 0.6 * Math.abs(Math.sin(t * 1.9));
    const x = r.left + r.width * fx, y = r.top + r.height * fy;
    cv.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }));
    cv.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true }));
    if (Math.floor(t * 4) % 3 === 0) {
      cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, bubbles: true }));
      cv.dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y, bubbles: true }));
      // 配对派发抬起，避免“一直按住”态让按住连发类游戏火力失真
      setTimeout(() => {
        cv.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, bubbles: true }));
        cv.dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y, bubbles: true }));
      }, 60);
    }
  }, 200);
  return 'ok';
})();`;

// ---------------- CDP 会话 ----------------
async function startChrome(chrome) {
  const profileDir = '/tmp/chrome-headless-build';
  fs.rmSync(profileDir, { recursive: true, force: true });
  const proc = spawn(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--mute-audio',
    `--user-data-dir=${profileDir}`, '--remote-debugging-port=0',
    '--window-size=1280,800', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('chrome devtools timeout')), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
      if (m) { clearTimeout(timer); resolve(Number(m[1])); }
    });
    proc.on('exit', (code) => reject(new Error(`chrome exited early (${code})`)));
  });
  await sleep(300);
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    }
  });
  function send(method, params = {}) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'evaluate failed');
    return r.result.value;
  }
  await send('Page.enable');
  await send('Runtime.enable');
  return {
    async capture(htmlFile) {
      await send('Page.navigate', { url: `file://${htmlFile}` });
      await sleep(900);
      await evaluate(DEMO_BOOTSTRAP).catch(() => {});
      // 演示期：弹层可能多层，引导脚本会持续处理；等待真实游戏运行一段时间
      await sleep(4200);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      return Buffer.from(shot.data, 'base64');
    },
    close() {
      try { ws.close(); } catch { /* noop */ }
      proc.kill('SIGTERM');
    },
  };
}

// CDP 不可用时的保底：一次性命令行截图（截到的通常是开场菜单）
function legacyCapture(chrome, htmlFile) {
  const png = path.join(THUMB_DIR, '.__legacy.png');
  execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--mute-audio',
    '--user-data-dir=/tmp/chrome-headless-build',
    '--window-size=1280,800', '--virtual-time-budget=4000',
    `--screenshot=${png}`, `file://${htmlFile}`,
  ], { stdio: 'ignore', timeout: 60000 });
  const buf = fs.readFileSync(png);
  fs.rmSync(png, { force: true });
  return buf;
}

function encodeJpg(name, pngBuf) {
  const png = path.join(THUMB_DIR, `${name}.png`);
  const jpg = path.join(THUMB_DIR, `${name}.jpg`);
  fs.writeFileSync(png, pngBuf);
  try {
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80',
      '-Z', '720', png, '--out', jpg], { stdio: 'ignore' });
    fs.unlinkSync(png);
    return `thumbs/${name}.jpg`;
  } catch {
    return `thumbs/${name}.png`;
  }
}

async function main() {
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  const chrome = takeShots ? findChrome() : null;
  if (takeShots && !chrome) console.warn('[warn] Chrome not found, skipping screenshots');
  const session = chrome ? await startChrome(chrome).catch((err) => {
    console.warn(`[warn] CDP session failed, using legacy screenshots: ${err.message}`);
    return null;
  }) : null;

  const games = [];
  for (const entry of fs.readdirSync(GAMES_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || SKIP.has(entry.name)) continue;
    const dir = path.join(GAMES_DIR, entry.name);
    const htmlFile = path.join(dir, 'index.html');
    if (!fs.existsSync(htmlFile)) {
      console.log(`[skip] ${entry.name} (no index.html)`);
      continue;
    }
    const html = fs.readFileSync(htmlFile, 'utf8');
    const meta = readOverride(dir);
    const mtimeDate = new Date(latestMtime(dir)).toISOString().slice(0, 10);
    const gitFirst = gitDate(entry.name, true);
    const gitLast = gitDate(entry.name, false);
    const createdAt = meta.createdAt || gitFirst || mtimeDate; // 完成/开发时间
    const updated = gitLast || mtimeDate;                     // 最近更新时间
    let thumb = meta.thumb ? `games/${entry.name}/${meta.thumb}` : existingThumb(entry.name);
    const thumbFile = thumb && path.join(ROOT, thumb);
    const stale = !thumb || (thumbFile && fs.statSync(thumbFile).mtimeMs < updated);
    if (chrome && !meta.thumb && (force || stale)) {
      try {
        const pngBuf = session
          ? await session.capture(htmlFile)
          : legacyCapture(chrome, htmlFile);
        thumb = encodeJpg(entry.name, pngBuf);
        console.log(`[shot] ${entry.name}${session ? '' : ' (legacy)'}`);
      } catch (err) {
        console.warn(`[warn] screenshot failed for ${entry.name}: ${err.message}`);
      }
    }
    games.push({
      id: entry.name,
      url: `games/${entry.name}/`,
      title: meta.title || pick(html, /<title[^>]*>([^<]*)<\/title>/i) || entry.name,
      desc: meta.desc || pick(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i),
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      thumb,
      createdAt,
      updated,
      order: Number.isFinite(meta.order) ? meta.order : 0,
    });
  }
  if (session) session.close();
  // 手动 order 置顶优先；其余按完成时间倒序（新游戏在上），再按更新时间、id 稳定兜底
  games.sort((a, b) =>
    b.order - a.order ||
    b.createdAt.localeCompare(a.createdAt) ||
    b.updated.localeCompare(a.updated) ||
    a.id.localeCompare(b.id)
  );
  const out = { generated: new Date().toISOString(), games };
  fs.writeFileSync(path.join(ROOT, 'games.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(`[done] ${games.length} games -> games.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
