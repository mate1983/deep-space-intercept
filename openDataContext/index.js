const sharedCanvas = wx.getSharedCanvas();
const ctx = sharedCanvas.getContext('2d');
const DW = 360, DH = 640, S = 2;
sharedCanvas.width = DW * S;
sharedCanvas.height = DH * S;

const state = { loading: true, error: false, rows: [] };
const avatars = {};
let selfMedals = null;

function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
function short(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n) + '…' : s;
}
function avatarImg(url) {
  if (!url) return null;
  const a = avatars[url];
  if (a) return a.ok ? a.img : null;
  try {
    const img = wx.createImage();
    const rec = { img, ok: false };
    avatars[url] = rec;
    img.onload = () => { rec.ok = true; draw(); };
    img.src = url;
  } catch (e) { }
  return null;
}
const MEDALS = [
  { edge: '#9a6a10', body: '#ffd76e', ribbon: '#d94b52' },
  { edge: '#5f7080', body: '#dbe6ef', ribbon: '#4a83d6' },
  { edge: '#8a4a24', body: '#e8a272', ribbon: '#59a05f' },
];
function medal(x, y, place) {
  const m = MEDALS[place] || MEDALS[0];
  ctx.save();
  ctx.fillStyle = m.ribbon;
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 17); ctx.lineTo(x + 6, y - 17); ctx.lineTo(x + 3, y - 8); ctx.lineTo(x - 3, y - 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = m.edge;
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = m.body;
  ctx.beginPath(); ctx.arc(x, y, 7.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = m.edge;
  ctx.font = '700 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(place + 1), x, y + .5);
  ctx.restore();
}

function draw() {
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.clearRect(0, 0, DW, DH);
  ctx.fillStyle = 'rgba(6,16,31,0.94)';
  ctx.fillRect(0, 0, DW, DH);

  ctx.fillStyle = '#101d33';
  rr(24, 84, 312, 472, 14);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  if (state.loading) {
    ctx.fillStyle = '#8fb4d9';
    ctx.font = '500 15px sans-serif';
    ctx.fillText('加载中…', 180, 330);
    ctx.font = '400 11px sans-serif';
    ctx.fillText('正在读取好友成绩', 180, 354);
  } else if (state.error) {
    ctx.fillStyle = '#ffb0b0';
    ctx.font = '600 15px sans-serif';
    ctx.fillText('排行榜加载失败', 180, 330);
    ctx.fillStyle = '#8fb4d9';
    ctx.font = '400 11px sans-serif';
    ctx.fillText('请确认微信登录后重试', 180, 354);
  } else if (!state.rows.length) {
    ctx.fillStyle = '#dfe9f5';
    ctx.font = '600 15px sans-serif';
    ctx.fillText('暂无好友成绩', 180, 330);
    ctx.fillStyle = '#8fb4d9';
    ctx.font = '400 11px sans-serif';
    ctx.fillText('邀请好友一起守护防线', 180, 354);
  } else {
    state.rows.forEach((row, i) => {
      const y = 180 + i * 42;
      ctx.fillStyle = i === 0 ? '#1d3d52' : (i % 2 ? '#152741' : '#132338');
      rr(38, y, 284, 38, 8);
      ctx.fill();

      if (i < 3) {
        medal(50, y + 19, i);
      } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#9fb8cf';
        ctx.font = '700 15px sans-serif';
        ctx.fillText(String(i + 1), 52, y + 24);
      }

      const cx = 86, cy = y + 19, r = 13;
      const img = avatarImg(row.avatarUrl);
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = '#26405b';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#9fe7ff';
        ctx.font = '700 12px sans-serif';
        ctx.fillText(String(row.name || '玩').slice(0, 1), cx, cy + 4);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#dfe9f5';
      ctx.font = '500 13px sans-serif';
      ctx.fillText(short(row.name, 7), 106, y + 24);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe299';
      ctx.font = '700 15px sans-serif';
      ctx.fillText(String(row.score), 306, y + 24);
    });
    drawSelfMedals();
  }
}

function drawSelfMedals() {
  if (!selfMedals || !selfMedals.length) return;
  const cnt = [0, 0, 0];
  for (const m of selfMedals) if (Array.isArray(m) && m[0] >= 0 && m[0] < 3) cnt[m[0]]++;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8fb4d9';
  ctx.font = '500 11px sans-serif';
  ctx.fillText('云端奖牌记录  金 ' + cnt[0] + ' · 银 ' + cnt[1] + ' · 铜 ' + cnt[2], 180, 540);
}

function loadSelf() {
  try {
    if (!wx.getUserCloudStorage) return;
    wx.getUserCloudStorage({
      keyList: ['medal'],
      success(res) {
        let raw = null;
        (res.KVDataList || []).forEach(kv => { if (kv.key === 'medal') raw = kv.value; });
        if (!raw) return;
        try {
          const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (v && Array.isArray(v.m)) { selfMedals = v.m; draw(); }
        } catch (e) { }
      },
      fail() { },
    });
  } catch (e) { }
}

function load() {
  state.loading = true;
  state.error = false;
  state.rows = [];
  draw();
  loadSelf();
  if (!wx.getFriendCloudStorage) {
    state.loading = false;
    state.error = true;
    draw();
    return;
  }
  wx.getFriendCloudStorage({
    keyList: ['score'],
    success(res) {
      const rows = [];
      (res.data || []).forEach(d => {
        let raw = null;
        (d.KVDataList || []).forEach(kv => { if (kv.key === 'score') raw = kv.value; });
        let score = 0;
        if (raw !== null) {
          try {
            const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
            score = v && v.wxgame ? v.wxgame.score : v && v.score;
          } catch (e) {
            score = Number(raw) || 0;
          }
        }
        rows.push({ name: d.nickname || '玩家', avatarUrl: d.avatarUrl || '', score: Number(score) || 0 });
      });
      state.rows = rows.filter(r => r.score > 0).sort((a, b) => b.score - a.score).slice(0, 8);
      state.loading = false;
      draw();
    },
    fail() {
      state.loading = false;
      state.error = true;
      draw();
    },
  });
}

wx.onMessage(msg => {
  if (msg && msg.type === 'show') load();
});
draw();
