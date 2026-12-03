// Meow Intercept (喵喵截击) - WeChat mini game
// Derived from nexu-io/opengame template "lane-turret" (Apache-2.0). See NOTICE.
const W = 360, H = 640;
const START_HP = 5, MAX_HP = 8, CARD_EVERY = 14;
const SECTORS = [
  { name: '外环星域', tint: 'rgba(52,116,235,0.16)', lane: '#43849a', star: '#a3c7e5', deck: 'rgba(18,64,82,0.20)' },
  { name: '陨石带', tint: 'rgba(142,86,235,0.20)', lane: '#6a5aa8', star: '#c4b0ea', deck: 'rgba(64,38,102,0.22)' },
  { name: '敌舰群', tint: 'rgba(235,72,72,0.18)', lane: '#a85555', star: '#e5b0b0', deck: 'rgba(102,36,44,0.22)' },
  { name: '母舰核心', tint: 'rgba(235,168,56,0.16)', lane: '#a88955', star: '#e8d6a3', deck: 'rgba(102,74,28,0.22)' },
];
function sectorOf(w) { return Math.max(0, Math.min(3, Math.floor((w - 1) / 5))); }

const info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync());
const DPR = Math.min(2, info.pixelRatio || 1);
const SW = info.windowWidth, SH = info.windowHeight;
const canvas = wx.createCanvas();
canvas.width = Math.round(SW * DPR);
canvas.height = Math.round(SH * DPR);
const c = canvas.getContext('2d');
const view = { scale: 1, ox: 0, oy: 0 };
function fit() {
  const sw = canvas.width, sh = canvas.height;
  view.scale = Math.min(sw / W, sh / H);
  view.ox = (sw - W * view.scale) / 2;
  view.oy = (sh - H * view.scale) / 2;
}
fit();

const store = {
  get(k, d) { try { const v = wx.getStorageSync(k); return (v === '' || v === undefined || v === null) ? d : v; } catch (e) { return d; } },
  set(k, v) { try { wx.setStorageSync(k, v); } catch (e) { } },
};
let muted = store.get('muted', false) === true;
let bestScore = Number(store.get('bestScore', 0)) || 0;
let runs = store.get('runs', []);
if (!Array.isArray(runs)) runs = [];
let medals = store.get('medals', []);
if (!Array.isArray(medals)) medals = [];

const ART_BASE = (wx.__assetBase || '') + 'assets/';
const ART_FILES = {
  bg: '00.jpg', deck: '01.jpg', pilot: '02.png', meteor: '03.png',
  octo: '04.png', hedge: '05.png', beetle: '06.png', chest: '07.png',
  plaque: '12.png', hand: '13.png', bossflag: '14.png', bossclaw: '15.png',
};
const art = {};
for (const k in ART_FILES) {
  const im = wx.createImage();
  im.__ok = false;
  im.onload = () => { im.__ok = true; };
  im.src = ART_BASE + ART_FILES[k];
  art[k] = im;
}
function readyImg(im) { return !!im && (im.__ok === true || (im.width > 0 && im.height > 0) || (im.complete && im.naturalWidth > 0)); }

const reduced = false;
let phase = 'ready', elapsed = 0, clock = 0, score = 0, last = 0, shake = 0, audio = null, activePointer = null, px = 180;
let flash = 0, hidden = false, newBest = false, banner = null, bossSpawned = false, eventArmed = false, eventAt = 1e9;
let particles = [], labels = [], result = '', lbOpen = false, lbMode = 'local', shared = null, odcRef = null, lastRank = -1;

function sprite(i, x, y, w, h, alpha = 1) {
  const im = art[i];
  if (!readyImg(im)) return false;
  c.save(); c.globalAlpha = alpha; c.imageSmoothingEnabled = true; c.drawImage(im, x, y, w, h); c.restore();
  return true;
}
function rr(x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
  c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
  c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
  c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r);
  c.closePath();
}
function panel(x, y, w, h, color = '#17243e') { c.fillStyle = color; rr(x, y, w, h, 12); c.fill(); }
function rect(x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }
function circle(x, y, r, color) { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
function text(s, x, y, size = 18, color = '#f8f5e7', align = 'center') {
  c.save(); c.fillStyle = color; c.font = `800 ${size}px sans-serif`; c.textAlign = align; c.lineJoin = 'round';
  c.strokeStyle = '#132131'; c.lineWidth = Math.max(2, size * .14); c.strokeText(s, x, y); c.fillText(s, x, y); c.restore();
}
const MEDALS = [
  { edge: '#9a6a10', body: '#ffd76e', ribbon: '#d94b52' },
  { edge: '#5f7080', body: '#dbe6ef', ribbon: '#4a83d6' },
  { edge: '#8a4a24', body: '#e8a272', ribbon: '#59a05f' },
];
function medallion(x, y, place) {
  const m = MEDALS[place] || MEDALS[0];
  c.save();
  c.fillStyle = m.ribbon;
  c.beginPath(); c.moveTo(x - 7, y - 18); c.lineTo(x + 7, y - 18); c.lineTo(x + 3.5, y - 9); c.lineTo(x - 3.5, y - 9); c.closePath(); c.fill();
  circle(x, y, 10, m.edge);
  circle(x, y, 8, m.body);
  c.fillStyle = m.edge; c.font = '800 11px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(String(place + 1), x, y + .5);
  c.restore();
}
function impact(x, y, color = '#fff4b0', amount = 24) { burst(x, y, color, amount); flash = .11; shake = Math.max(shake, 4); }
function burst(x, y, color = '#ffe296', n = 14) {
  for (let i = 0; i < n; i++) particles.push({ x, y, vx: (Math.random() - .5) * 170, vy: (Math.random() - .7) * 160, t: .65, color });
  if (particles.length > 220) particles.splice(0, particles.length - 220);
}
function pop(t, x = 180, y = 330, color = '#fff0a8') {
  let bump = 0;
  for (const l of labels) if (l.t > .6 && Math.abs(l.x - x) < 160) bump += 32;
  labels.push({ text: t, x, y: y + Math.min(bump, 96), color, t: 1 });
  tone();
}
function hit() { shake = 10; flash = .16; tone(130); }
function end(win, t) {
  phase = win ? 'won' : 'lost';
  result = t;
  activePointer = null;
  labels = [];
  tone(win ? 780 : 140);
  recordRun();
}
function announceSector(i) {
  banner = { title: '第' + ['一', '二', '三', '四'][i] + '星区', sub: SECTORS[i].name, t: 2.6, life: 2.6 };
}
function start() { if (phase === 'ready') { phase = 'playing'; announceSector(0); } }
function restart() {
  phase = 'ready'; elapsed = 0; score = 0; particles = []; labels = []; shake = 0; flash = 0; result = '';
  activePointer = null; px = 180; lbOpen = false; newBest = false; lastRank = -1; init();
}

function wake() {
  if (!audio) {
    try { if (wx.createWebAudioContext) audio = wx.createWebAudioContext(); } catch (e) { audio = null; }
  }
  if (audio && audio.state === 'suspended' && audio.resume) { try { audio.resume(); } catch (e) { } }
}
function tone(f = 520) {
  if (muted || !audio || (audio.state && audio.state !== 'running')) return;
  try {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, audio.currentTime);
    o.frequency.exponentialRampToValueAtTime(f * .5, audio.currentTime + .16);
    g.gain.setValueAtTime(.045, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .18);
    o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + .2);
  } catch (e) { }
}

function medalCounts() {
  const cnt = [0, 0, 0];
  for (const m of medals) if (m && m.place >= 0 && m.place < 3) cnt[m.place]++;
  return cnt;
}
function submitCloud() {
  if (!wx.setUserCloudStorage) return;
  const KVDataList = [{ key: 'score', value: JSON.stringify({ wxgame: { score: bestScore, update_time: Math.floor(Date.now() / 1000) } }) }];
  if (medals.length) {
    KVDataList.push({ key: 'medal', value: JSON.stringify({ v: 1, m: medals.slice(0, 10).map(m => [m.place, m.score, m.wave, m.ts]) }) });
  }
  try { wx.setUserCloudStorage({ KVDataList, fail() { } }); } catch (e) { }
}
function fanfare() {
  [784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f), i * 150));
}
function recordRun() {
  const prevBest = bestScore;
  newBest = score > prevBest;
  if (newBest) {
    bestScore = score;
    store.set('bestScore', bestScore);
  }
  const entry = { score, wave, win: phase === 'won', ts: Date.now() };
  runs.push(entry);
  runs.sort((a, b) => b.score - a.score);
  runs = runs.slice(0, 5);
  lastRank = runs.indexOf(entry);
  store.set('runs', runs);
  const awarded = lastRank >= 0 && lastRank < 3;
  if (awarded) {
    medals.unshift({ place: lastRank, score, wave, ts: entry.ts });
    medals = medals.slice(0, 20);
    store.set('medals', medals);
    fanfare();
  }
  if (newBest || awarded) submitCloud();
}

const RANK_BTN = { x: 14, y: 565, w: 96, h: 58 };
const FACE_BTN = { x: 14, y: 524, w: 96, h: 34 };
const END_RANK_BTN = { x: 100, y: 432, w: 160, h: 40 };
function inRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

let avatarImg = null, avatarReady = false, faceHold = null, faceCv = null;
function faceCanvas() {
  if (faceCv) return faceCv;
  try { if (wx.createOffscreenCanvas) faceCv = wx.createOffscreenCanvas({ width: 192, height: 192, type: '2d' }); } catch (e) { }
  if (!faceCv) {
    try { const cv2 = wx.createCanvas(); if (cv2 && cv2 !== canvas) { cv2.width = 192; cv2.height = 192; faceCv = cv2; } } catch (e) { }
  }
  return faceCv;
}
function setFace(src, persist) {
  const im = wx.createImage();
  im.onload = () => { avatarImg = im; avatarReady = true; };
  im.onerror = () => { avatarImg = null; avatarReady = false; };
  im.src = src;
  if (persist) store.set('pilotFace', src);
}
function normalizeFace(path) {
  const im = wx.createImage();
  im.onload = () => {
    let url = '';
    try {
      const cv2 = faceCanvas();
      const g = cv2 && cv2.getContext('2d');
      const s = Math.min(im.width, im.height) || 0;
      if (g && s > 0) {
        g.clearRect(0, 0, 192, 192);
        g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 192, 192);
        url = cv2.toDataURL('image/jpeg', .85);
      }
    } catch (e) { url = ''; }
    if (url && url.length && url.length < 300000) setFace(url, true);
    else setFace(path, false);
  };
  im.onerror = () => { };
  im.src = path;
}
function pickFace() {
  const ok = res => { const p = res && res.tempFilePaths && res.tempFilePaths[0]; if (p) normalizeFace(p); };
  try {
    if (wx.chooseImage) {
      wx.chooseImage({ count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'], success: ok, fail() { } });
      return;
    }
    if (wx.chooseMedia) {
      wx.chooseMedia({
        count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['compressed'],
        success(r) { const f = r && r.tempFiles && r.tempFiles[0]; if (f && f.tempFilePath) normalizeFace(f.tempFilePath); },
        fail() { },
      });
    }
  } catch (e) { }
}
function resetFace() { avatarReady = false; avatarImg = null; store.set('pilotFace', ''); }
function bootFace() { const v = store.get('pilotFace', ''); if (typeof v === 'string' && v) setFace(v, false); }
function faceSpot() { return { x: turret, y: 545, r: 19 }; }
function drawPilotFace() {
  if (!avatarReady || !readyImg(avatarImg)) return;
  const p = faceSpot();
  c.save();
  c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.closePath(); c.clip();
  c.drawImage(avatarImg, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
  c.restore();
  c.save();
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.beginPath(); c.ellipse(p.x - p.r * .35, p.y - p.r * .42, p.r * .45, p.r * .26, -.6, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#bff3ff'; c.globalAlpha = .85; c.lineWidth = 2;
  c.beginPath(); c.arc(p.x, p.y, p.r - 1, 0, Math.PI * 2); c.stroke();
  c.restore();
}

function getSharedCanvas() {
  if (shared) return shared;
  try {
    if (wx.getOpenDataContext) {
      odcRef = wx.getOpenDataContext();
      if (odcRef && odcRef.getSharedCanvas) shared = odcRef.getSharedCanvas();
    }
  } catch (e) { shared = null; odcRef = null; }
  return shared;
}
function openRank() {
  if (phase === 'playing' || lbOpen) return;
  lbOpen = true;
  tone(660);
  const sc = getSharedCanvas();
  setRankMode(sc && odcRef ? 'friend' : 'local');
}
function setRankMode(m) {
  lbMode = m;
  if (m === 'friend' && odcRef) { try { odcRef.postMessage({ type: 'show' }); } catch (e) { } }
}
function closeRank() {
  if (!lbOpen) return;
  lbOpen = false;
  if (odcRef) { try { odcRef.postMessage({ type: 'hide' }); } catch (e) { } }
}

const RANK_TABS = [
  { x: 40, y: 134, w: 90, h: 28, mode: 'friend', label: '好友榜' },
  { x: 136, y: 134, w: 90, h: 28, mode: 'local', label: '本机榜' },
  { x: 232, y: 134, w: 90, h: 28, mode: 'medal', label: '奖牌' },
];

function drawLocalRuns() {
  if (!runs.length) {
    text('还没有战绩', 180, 300, 18);
    text('先来守一波防线', 180, 332, 13, '#9fb8cf');
    return;
  }
  runs.slice(0, 5).forEach((r, i) => {
    const y = 182 + i * 62;
    panel(40, y, 280, 52, i === 0 ? '#1d3d52' : '#16283f');
    if (i < 3) medallion(64, y + 28, i);
    else text('#' + (i + 1), 64, y + 33, 18, '#9fb8cf');
    text(String(r.score), 140, y + 30, 19, '#fff0a8', 'left');
    text('第 ' + r.wave + ' 波' + (r.win ? ' · 通关' : ''), 140, y + 46, 11, '#8fb4d9', 'left');
    text(r.ts ? new Date(r.ts).toLocaleDateString() : '', 300, y + 33, 10, '#6f8ca6', 'right');
  });
}

function drawMedalRuns() {
  if (!medals.length) {
    text('还没有奖牌', 180, 300, 18);
    text('冲进本机榜前三就能获得奖牌', 180, 332, 12, '#9fb8cf');
    return;
  }
  const cnt = medalCounts();
  for (let i = 0; i < 3; i++) {
    const x = 108 + i * 72;
    medallion(x, 202, i);
    text('×' + cnt[i], x + 15, 207, 13, '#dfe9f5', 'left');
  }
  medals.slice(0, 5).forEach((m, i) => {
    const y = 232 + i * 56;
    panel(40, y, 280, 50, '#16283f');
    medallion(64, y + 26, m.place);
    text(['金牌', '银牌', '铜牌'][m.place] + ' · 第 ' + m.wave + ' 波', 96, y + 21, 12, '#dfe9f5', 'left');
    text(String(m.score), 300, y + 21, 15, '#fff0a8', 'right');
    text(m.ts ? new Date(m.ts).toLocaleDateString() : '', 96, y + 38, 9, '#6f8ca6', 'left');
  });
  if (medals.length > 5) text('仅显示最近 5 枚 · 共 ' + medals.length + ' 枚', 180, 524, 10, '#6f8ca6');
}

function drawRank() {
  rect(0, 0, W, H, '#06101fe8');
  const sc = lbMode === 'friend' ? getSharedCanvas() : null;
  const live = !!(sc && odcRef && sc.width > 0);
  if (live) c.drawImage(sc, 0, 0, sc.width, sc.height, 0, 0, W, H);
  else panel(24, 84, 312, 492, '#101d33');
  c.fillStyle = '#101d33';
  rr(24, 84, 312, 92, 12); c.fill();
  text('排行榜', 180, 118, 21, '#9fe7ff');
  for (const t of RANK_TABS) {
    const on = lbMode === t.mode;
    panel(t.x, t.y, t.w, t.h, on ? '#2b6f8f' : '#16283f');
    text(t.label, t.x + t.w / 2, t.y + 19, 12, on ? '#ffffff' : '#8fb4d9');
  }
  if (lbMode === 'local') drawLocalRuns();
  else if (lbMode === 'medal') drawMedalRuns();
  else if (!live) {
    text('好友排行需在微信内打开', 180, 300, 16, '#9fe7ff');
    text('可以先看看本机榜', 180, 332, 12, '#8fb4d9');
  }
  text('轻触任意处关闭', 180, 552, 13, '#9fe7ff');
}

const touch = {
  pos(t) { return { x: (t.clientX * DPR - view.ox) / view.scale, y: (t.clientY * DPR - view.oy) / view.scale }; },
};
wx.onTouchStart(e => {
  const t = e.changedTouches && e.changedTouches[0];
  if (!t) return;
  wake();
  const p = touch.pos(t);
  if (lbOpen) {
    if (p.y >= 128 && p.y <= 168) {
      for (const tb of RANK_TABS) if (p.x >= tb.x && p.x <= tb.x + tb.w) { setRankMode(tb.mode); return; }
    }
    closeRank();
    return;
  }
  if (phase === 'ready' && inRect(p, RANK_BTN)) { openRank(); return; }
  if (phase === 'ready' && inRect(p, FACE_BTN)) { faceHold = { id: t.identifier, t0: Date.now() }; return; }
  if ((phase === 'won' || phase === 'lost') && inRect(p, END_RANK_BTN)) { openRank(); return; }
  if (p.x > 302 && p.y < 58) { muted = !muted; store.set('muted', muted); return; }
  if (phase === 'won' || phase === 'lost') {
    if (p.y > 370 && p.y < 426) { restart(); start(); }
    return;
  }
  if (activePointer !== null) return;
  activePointer = t.identifier;
  px = p.x; py = p.y;
  start();
  input(p, true);
});
function moveTouch(e) {
  if (activePointer === null) return;
  const list = e.touches || [];
  let t = null;
  for (let i = 0; i < list.length; i++) if (list[i].identifier === activePointer) { t = list[i]; break; }
  if (!t) return;
  const p = touch.pos(t);
  px = p.x; py = p.y;
  if (phase === 'playing') input(p, false);
}
function endTouch(e) {
  if (faceHold) {
    const list = e.changedTouches || [];
    for (let i = 0; i < list.length; i++) if (list[i].identifier === faceHold.id) {
      const long = Date.now() - faceHold.t0 >= 600;
      faceHold = null;
      if (long && avatarReady) resetFace(); else pickFace();
      return;
    }
  }
  if (activePointer === null) return;
  const list = e.changedTouches || [];
  for (let i = 0; i < list.length; i++) if (list[i].identifier === activePointer) { activePointer = null; return; }
}
wx.onTouchMove(moveTouch);
wx.onTouchEnd(endTouch);
if (wx.onTouchCancel) wx.onTouchCancel(e => { faceHold = null; endTouch(e); });
wx.onShow(() => { hidden = false; last = 0; });
wx.onHide(() => { hidden = true; });
if (wx.onWindowResize) {
  wx.onWindowResize(() => {
    try {
      const wi = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      canvas.width = Math.round(wi.windowWidth * DPR);
      canvas.height = Math.round(wi.windowHeight * DPR);
      fit();
    } catch (e) { }
  });
}

let explosions = [], turret, enemies, bullets, cards, choices, wave, waveTime, spawned, fire, health, power, rate, spread, kills, upgrades;

function init() {
  explosions = []; turret = 180; enemies = []; bullets = []; cards = []; choices = false;
  wave = 1; waveTime = 0; spawned = 0; fire = 0; health = START_HP; power = 1; rate = .23; spread = 1;
  kills = 0; upgrades = 0; banner = null; bossSpawned = false;
  planEvent();
}
function waveCount(w) {
  if (w === 10) return 22;
  if (w === 20) return 28;
  if (w % 10 === 0 && w > 20) return Math.min(40, 18 + Math.round(w * .55));
  return Math.min(40, 5 + w + (w >= 9 ? Math.floor((w - 8) * .8) : 0));
}
function spawnGap(w) { return Math.max(.14, .42 - w * .0125); }
function tierOf(w) { return w < 10 ? 0 : Math.floor((w - 5) / 5); }
function enemyHp(w) {
  if (w < 10) return 1 + Math.floor((w - 1) / 3);
  return 4 + (w - 10) + (tierOf(w) - 1) * 4;
}
function planEvent() {
  const chance = wave % 10 === 0 ? 0 : wave >= 26 ? .85 : wave >= 16 ? .75 : wave >= 11 ? .55 : wave >= 6 ? .4 : 0;
  eventArmed = Math.random() < chance;
  eventAt = 2.4 + Math.random() * 2.4;
}
function triggerEvent(force) {
  const r = force === 1 ? .3 : force === 2 ? .8 : force === 3 ? .1 : Math.random();
  if (r < .2) {
    cards.push({ x: 60 + Math.random() * 240, y: 130 });
    banner = { title: '补给空投', sub: '接住掉落的升级卡', t: 2.2, life: 2.2, color: '#8fe6bd' };
    tone(880);
    return;
  }
  if (r < .6) {
    const n = wave >= 16 ? 7 : wave >= 11 ? 6 : wave >= 8 ? 5 : 4;
    for (let i = 0; i < n; i++) {
      const lane = (Math.random() * 3) | 0, laneX = 60 + lane * 120;
      const hp = Math.max(2, enemyHp(wave));
      enemies.push({
        x: laneX, y: 100 - i * 42, hp, max: hp, kind: 0, elite: false, flash: 0,
        speed: Math.min(240, 120 + wave * 6), baseX: laneX, phase: i * 2.3, zig: true,
      });
    }
    banner = { title: '敌机突袭', sub: '高速截击机多路压来', t: 2.2, life: 2.2, color: '#ffb0b0' };
    tone(180);
    return;
  }
  const n = wave >= 16 ? 4 : wave >= 11 ? 3 : 2;
  const mhp = Math.max(4, Math.round(enemyHp(wave) * .35));
  for (let i = 0; i < n; i++) {
    enemies.push({
      x: 40 + Math.random() * 280, y: -30 - i * 70, hp: mhp, max: mhp, speed: 150 + wave * 5,
      flash: 0, meteor: true, rw: 17, rh: 17,
    });
  }
  banner = { title: '陨石来袭', sub: '击碎陨石，漏过会损失 1 点防线', t: 2.2, life: 2.2, color: '#ffcf9b' };
  tone(90);
}

function input(p, down) {
  if (choices) {
    if (down && p.y >= 270 && p.y <= 420) {
      const i = Math.floor((p.x - 12) / 112);
      if (i < 0 || i > 2) return;
      if (i === 0) {
        if (power < 6) power++;
        else { score += 50; pop('+50'); }
      }
      if (i === 1) {
        if (rate > .07) rate = Math.max(.07, rate * .82);
        else { score += 50; pop('+50'); }
      }
      if (i === 2) {
        if (spread < 5) spread++;
        if (health < MAX_HP) health++;
        else if (spread >= 5) { score += 50; pop('+50'); }
      }
      choices = false;
      upgrades++;
      pop('升级完成');
    }
    return;
  }
  turret = Math.max(25, Math.min(335, p.x));
}
function snapshot() {
  return {
    phase, score, elapsed: Number(elapsed.toFixed(2)), muted, avatarReady, assetsReady: Object.keys(art).filter(k => readyImg(art[k])).length,
    wave, tier: tierOf(wave), health, kills, power, fireInterval: rate, spread, upgradeChoices: choices, upgrades,
    enemies: enemies.length, cards: cards.length, bestScore, rankOpen: lbOpen, rankMode: lbMode,
    runs: runs.length, medals: medals.length, medalCounts: medalCounts(), sector: sectorOf(wave), boss: enemies.filter(e => e.boss).length,
    targets: enemies.slice(0, 10).map(e => ({ x: Math.round(e.x), y: Math.round(e.y), hp: e.hp, boss: e.boss || 0, elite: e.elite ? 1 : 0, meteor: e.meteor ? 1 : 0 })),
    cardList: cards.map(a => ({ x: Math.round(a.x), y: Math.round(a.y) })),
  };
}
function hud() { return '波次 ' + wave + '   ♥' + health + '   击杀 ' + kills; }

function update(dt) {
  for (const ex of explosions) ex.t += dt;
  explosions = explosions.filter(ex => ex.t < .4);
  if (choices) return;
  waveTime += dt;
  fire -= dt;
  if (wave % 10 === 0 && !bossSpawned && waveTime >= 1.2) {
    bossSpawned = true;
    const big = wave % 20 === 0;
    const hp = Math.round((big ? 760 : 180) * Math.max(1, 1 + (wave - 20) * .07));
    enemies.push({
      x: 180, y: big ? 185 : 175, hp, max: hp, kind: 2, elite: false, boss: big ? 2 : 1, flash: 0,
      speed: big ? 12 : 16, rw: big ? 62 : 52, rh: big ? 36 : 30,
    });
    banner = { title: '警 告', sub: big ? '母舰核心逼近' : '敌方旗舰来袭', t: 2.4, life: 2.4, color: '#ff9d9d' };
    tone(120);
  }
  const count = waveCount(wave), gap = spawnGap(wave);
  while (spawned < count && waveTime >= spawned * gap) {
    const kind = spawned % 3;
    const every = wave >= 17 ? 3 : wave >= 12 ? 4 : wave >= 7 ? 5 : 6;
    const elite = wave >= 3 && spawned % every === every - 1;
    const lane = (elite ? Math.floor(spawned / every) + wave : spawned + wave) % 3;
    let hp = enemyHp(wave) + (elite ? 2 : 0);
    let speed = 46 + wave * 5 + (wave > 10 ? (wave - 10) * 3 : 0) + (elite ? 8 : 0);
    if (kind === 0) speed += 12;
    if (kind === 2) { hp += 1; speed -= 10; }
    speed = Math.min(220, speed);
    const baseX = 60 + lane * 120;
    enemies.push({
      x: baseX, y: 100, hp, max: hp, kind, elite, flash: 0, speed,
      baseX, phase: spawned * 1.7, zig: wave >= 12 && kind === 0,
    });
    spawned++;
  }
  if (eventArmed && waveTime >= eventAt) {
    eventArmed = false;
    triggerEvent();
  }
  if (fire <= 0) {
    fire = rate;
    for (let i = 0; i < spread; i++) bullets.push({ x: turret, y: 552, vx: (i - (spread - 1) / 2) * 70 });
    tone(190);
  }
  for (const b of bullets) { b.y -= 470 * dt; b.x += b.vx * dt; }
  for (const e of enemies) {
    e.flash = Math.max(0, (e.flash || 0) - dt);
    e.y += e.speed * dt;
    if (e.zig) e.x = e.baseX + Math.sin(elapsed * 1.8 + e.phase) * 12;
    for (const b of bullets) {
      if (b.y > -30 && Math.abs(b.x - e.x) < (e.rw || 21) && Math.abs(b.y - e.y) < (e.rh || 22)) {
        e.hp -= power;
        e.flash = .1;
        b.y = -100;
        burst(e.x, e.y, '#88e0ff', 3);
        if (e.hp <= 0) break;
      }
    }
    if (e.hp <= 0) {
      kills++;
      score += e.boss ? (e.boss === 2 ? 1000 : 300) : e.meteor ? 20 : e.elite ? 30 : 10;
      explosions.push({ x: e.x, y: e.y, t: 0 });
      impact(e.x, e.y, e.boss ? '#ffd76e' : e.meteor ? '#ff9d6a' : '#ffe295', e.boss ? 60 : 22);
      if (e.boss) {
        shake = Math.max(shake, 14);
        cards.push({ x: e.x - 26, y: e.y });
        cards.push({ x: e.x + 26, y: e.y });
        pop(e.boss === 2 ? '母舰击破！' : '旗舰击破！', 180, 300, '#ffd76e');
      } else if (kills % CARD_EVERY === 0) {
        cards.push({ x: e.x, y: e.y });
      }
      e.dead = true;
    } else if (e.y >= 548) {
      health -= e.boss ? 3 : 1;
      e.dead = true;
      hit();
      if (health <= 0) { end(false, '机长撤退 · 守到第 ' + wave + ' 波'); return; }
    }
  }
  enemies = enemies.filter(e => !e.dead);
  bullets = bullets.filter(b => b.y > -25 && b.x > -20 && b.x < 380);
  for (const card of cards) {
    card.y += 125 * dt;
    if (card.y > 515 && Math.abs(card.x - turret) < 48) {
      card.dead = true;
      choices = true;
      labels = [];
    } else if (card.y > 625) card.dead = true;
  }
  cards = cards.filter(a => !a.dead);
  if (waveTime >= 6 && spawned >= count && !enemies.length) {
    score += 25 * wave;
    const prevSector = sectorOf(wave), prevTier = tierOf(wave);
    wave++;
    waveTime = 0;
    spawned = 0;
    bossSpawned = false;
    planEvent();
    if (sectorOf(wave) !== prevSector) announceSector(sectorOf(wave));
    else if (tierOf(wave) !== prevTier) banner = { title: '敌机强化', sub: '危险等级 ' + tierOf(wave), t: 2.2, life: 2.2, color: '#ffcf9b' };
    else pop('新一波 ' + wave);
  }
}

function draw() {
  const sec = sectorOf(wave), S = SECTORS[sec];
  rect(0, 0, W, H, '#10172e');
  if (readyImg(art.bg)) c.drawImage(art.bg, 0, 0, W, H);
  rect(0, 95, W, 545, S.tint);
  for (let i = 0; i < 44; i++) {
    const y = (i * 79 + clock * (i % 3 ? 22 : 45)) % 640;
    rect((i * 83) % 360, y, i % 4 ? 1 : 2, 2, S.star);
  }
  for (const x of [60, 180, 300]) {
    rect(x - 47, 100, 94, 456, '#15233c9c');
    for (let i = 0; i < 11; i++) rect(x - 1, 100 + (i * 46 + clock * 25) % 445, 2, 14, S.lane);
  }
  if (sec === 1) {
    for (let i = 0; i < 5; i++) {
      const ax = (i * 97 + clock * 10) % 400 - 20;
      const ay = (i * 131 + clock * 16) % 460 + 130;
      circle(ax, ay, 7 + i * 1.6, 'rgba(88,76,112,0.26)');
      circle(ax - 2, ay - 2, 2 + i * .4, 'rgba(170,160,195,0.12)');
    }
  }
  if (sec === 3) {
    const g = c.createRadialGradient(180, 150, 20, 180, 150, 190);
    g.addColorStop(0, 'rgba(255,190,90,0.18)');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    c.fillStyle = g;
    c.fillRect(0, 100, 360, 430);
  }
  if (readyImg(art.deck)) {
    c.save(); c.beginPath(); c.rect(0, 559, W, 81); c.clip();
    c.drawImage(art.deck, 0, 559, W, 81);
    c.restore();
  }
  rect(0, 559, W, 81, S.deck);
  rect(0, 558, 360, 3, S.lane);
  for (const e of enemies) {
    if (!e.meteor && e.y < 96) continue;
    if (e.meteor) {
      rect(e.x - 2, e.y - 34, 4, 20, 'rgba(255,140,90,0.25)');
      const g = c.createRadialGradient(e.x, e.y, 3, e.x, e.y, 26);
      g.addColorStop(0, 'rgba(255,244,201,0.9)');
      g.addColorStop(.45, 'rgba(255,150,70,0.6)');
      g.addColorStop(1, 'rgba(255,86,64,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(e.x, e.y, 26, 0, Math.PI * 2); c.fill();
      sprite('meteor', e.x - 22, e.y - 22, 44, 44);
      if (e.flash > 0) circle(e.x, e.y, 14, '#ffffffe0');
      rect(e.x - 12, e.y - 20, 24, 3, '#26334d');
      rect(e.x - 12, e.y - 20, 24 * e.hp / e.max, 3, '#ff9d6a');
      continue;
    }
    let name, w, h;
    if (e.boss) {
      const big = e.boss === 2;
      name = big ? 'bossclaw' : 'bossflag';
      w = big ? 150 : 112; h = big ? 108 : 112;
    } else {
      name = e.kind === 2 ? 'beetle' : e.kind === 1 ? 'hedge' : 'octo';
      w = (e.kind === 2 ? 56 : e.kind === 1 ? 48 : 44) * (e.elite ? 1.22 : 1);
      h = w;
    }
    const top = e.y - h / 2;
    sprite(name, e.x - w / 2, top, w, h);
    if (e.flash > 0) {
      c.save(); c.globalAlpha = e.flash * 5; c.globalCompositeOperation = 'screen';
      sprite(name, e.x - w / 2, top, w, h);
      c.restore();
      circle(e.x, e.y, 9, '#ffffffe0');
    }
    const barW = e.boss ? 0 : e.elite ? 44 : 36;
    if (barW) {
      const barY = top - 8;
      if (e.elite) text('★', e.x, barY - 6, 12, '#ffd76e');
      rect(e.x - barW / 2, barY, barW, 4, '#26334d');
      rect(e.x - barW / 2, barY, barW * e.hp / e.max, 4, e.elite ? '#ffb45e' : '#f3c37d');
    }
  }
  for (const b of bullets) {
    c.save(); c.shadowColor = '#a0fff1'; c.shadowBlur = 8;
    rect(b.x - 2, b.y - 10, 4, 16, '#b0fff4');
    c.restore();
  }
  for (const a of cards) sprite('chest', a.x - 20, a.y - 24, 40, 46);
  for (const ex of explosions) {
    const k = Math.min(1, ex.t / .4), r = 10 + k * 46;
    c.save();
    c.globalAlpha = Math.max(0, 1 - k);
    c.strokeStyle = '#ffd98a';
    c.lineWidth = 1 + 3 * (1 - k);
    c.beginPath(); c.arc(ex.x, ex.y, r, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#fff4c9';
    c.beginPath(); c.arc(ex.x, ex.y, Math.max(2, 14 * (1 - k)), 0, Math.PI * 2); c.fill();
    c.restore();
  }
  sprite('pilot', turret - 48, 514, 96, 96);
  drawPilotFace();

  panel(10, 10, 340, 48, '#101b2d');
  sprite('plaque', 8, 7, 344, 55);
  panel(24, 64, 312, 29, '#17283d');
  text('喵喵截击', 22, 39, 16, '#ffffff', 'left');
  text(S.name + (tierOf(wave) ? ' · 强化' + tierOf(wave) : ''), 180, 39, 11, '#9fb8cf');
  text(muted ? '静音' : '声音', 325, 39, 12);
  text(hud(), 180, 84, 16);
  let bossEnemy = null;
  for (const e of enemies) if (e.boss) { bossEnemy = e; break; }
  if (bossEnemy) {
    panel(28, 98, 304, 24, 'rgba(8,18,34,0.86)');
    text(bossEnemy.boss === 2 ? '母舰核心' : '敌方旗舰', 38, 114, 9, '#ffb0b0', 'left');
    rect(96, 105, 222, 7, '#26334d');
    rect(96, 105, 222 * bossEnemy.hp / bossEnemy.max, 7, '#ff8d6a');
  }
  if (banner) {
    const a = Math.max(0, Math.min(1, banner.t / .45, (banner.life - banner.t) / .25));
    if (a > 0) {
      c.save();
      c.globalAlpha = a;
      panel(52, 205, 256, 76, 'rgba(8,18,34,0.92)');
      text(banner.title, 180, 243, 22, banner.color || '#9fe7ff');
      text(banner.sub, 180, 265, 13, '#d7e6f5');
      c.restore();
    }
  }

  if (phase === 'ready') {
    panel(RANK_BTN.x, RANK_BTN.y, RANK_BTN.w, RANK_BTN.h, '#1d3b57');
    text('排行榜', 62, 591, 13, '#9fe7ff');
    text('最高 ' + bestScore, 62, 610, 10, '#8fb4d9');
    panel(FACE_BTN.x, FACE_BTN.y, FACE_BTN.w, FACE_BTN.h, avatarReady ? '#27523f' : '#1d3b57');
    text(avatarReady ? '换机长形象' : '机长形象', 62, avatarReady ? 542 : 545, 10, '#9fe7ff');
    if (avatarReady) text('长按复原', 62, 554, 8, '#8fb4d9');
    panel(118, 565, 228, 58);
    text('触摸即可开始', 232, 594, 14, '#8fe6bd');
    text('无尽波次 · 每5波敌机强化 · 拖动炮台瞄准', 232, 612, 9, '#8fb4d9');
    if (elapsed < 3) {
      const x = 180 + Math.sin(clock * 3.2) * 40;
      panel(36, 461, 288, 37, '#112236');
      text('左右拖动瞄准，接住卡片三选一升级', 180, 485, 11, '#fff8d4');
      if (sprite('hand', x - 24, 501, 48, 58)) { } else text('☝', x, 540, 40);
      text('↔', 180, 548, 28, '#ffe49c');
    }
  }
  if (phase === 'won' || phase === 'lost') {
    rect(0, 100, 360, 540, '#06101fe8');
    text(phase === 'won' ? '挑战成功' : '挑战结束', 180, 254, 30);
    text(result, 180, 298, 16);
    text('得分 ' + score, 180, 334, 22, '#ffe299');
    if (lastRank >= 0 && lastRank < 3) {
      medallion(124, 356, lastRank);
      text((newBest ? '新纪录 · ' : '') + '获得' + ['金牌', '银牌', '铜牌'][lastRank], 142, 361, 12, '#ffd76e', 'left');
    } else {
      text((newBest ? '新纪录！' : '最高分 ') + (newBest ? '' : bestScore), 180, 358, 12, newBest ? '#ffd76e' : '#8fb4d9');
    }
    panel(65, 370, 230, 56, '#23745b');
    text('再来一局 ↻', 180, 405, 20);
    panel(END_RANK_BTN.x, END_RANK_BTN.y, END_RANK_BTN.w, END_RANK_BTN.h, '#1d3b57');
    text('排行榜', 180, END_RANK_BTN.y + 26, 14, '#9fe7ff');
  }

  if (choices) {
    rect(0, 100, 360, 540, '#091326ed');
    text('选择一张升级卡', 180, 235, 20);
    const titles = ['火力 +1', '射速 +18%', '散射 + 修复'];
    for (let i = 0; i < 3; i++) {
      panel(12 + i * 112, 270, 106, 150, ['#6a4867', '#355f76', '#426d5c'][i]);
      sprite('chest', 28 + i * 112, 280, 74, 92);
      text(['✦', '»', '↟'][i], 65 + i * 112, 322, 32);
      rect(18 + i * 112, 352, 94, 21, 'rgba(8,14,24,0.7)');
      text(titles[i], 65 + i * 112, 367, 12);
      text('点击选择', 65 + i * 112, 402, 12, '#f8e8b9');
    }
  }
  if (lbOpen) drawRank();
}

function frame(ms) {
  const now = typeof ms === 'number' ? ms : Date.now();
  const dt = hidden ? 0 : Math.min(.033, Math.max(0, (now - last) / 1000 || 0));
  last = now;
  clock += dt;
  if (phase === 'playing') { elapsed += dt; update(dt); }
  if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#090f1c';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  c.save();
  if (shake > 0) {
    c.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    shake = Math.max(0, shake - dt * 28);
  }
  draw();
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt;
    if (p.t <= 0) { particles.splice(i, 1); continue; }
    circle(p.x, p.y, 2, p.color);
  }
  for (let i = labels.length - 1; i >= 0; i--) {
    const p = labels[i];
    p.t -= dt; p.y -= dt * 50;
    text(p.text, p.x, p.y, 23 + Math.sin(Math.min(1, (1 - p.t) * 4) * Math.PI) * 8, p.color);
    if (p.t <= 0) labels.splice(i, 1);
  }
  c.restore();
  if (flash > 0) {
    c.save(); c.globalAlpha = Math.min(.38, flash * 2);
    rect(0, 100, 360, 540, '#ffffff');
    c.restore();
    flash = Math.max(0, flash - dt);
  }
  requestAnimationFrame(frame);
}

init();
bootFace();
const root = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
root.__omGame = {
  state: snapshot, start, restart, openRank, closeRank,
  addScore(n) { score += n; },
};
if (wx.__dev) {
  root.__omGame.devJump = n => {
    if (phase !== 'playing') { phase = 'playing'; elapsed = 0; init(); }
    wave = Math.max(1, n | 0);
    waveTime = 1.15; spawned = 0; bossSpawned = false;
    enemies = []; bullets = []; cards = []; choices = false; labels = []; banner = null;
    health = Math.max(health, 6); power = 5; rate = .09; spread = 3;
    planEvent();
    announceSector(sectorOf(wave));
  };
  root.__omGame.devCard = () => { cards.push({ x: turret, y: 514 }); };
  root.__omGame.devEvent = n => { if (phase === 'playing') triggerEvent(n); };
  root.__omGame.devAvatar = url => setFace(url, false);
  root.__omGame.resetAvatar = resetFace;
}
requestAnimationFrame(frame);
