const API_BASE = "https://onrender.com";
const audio = new Audio();
audio.preload = "auto";

const sp = document.getElementById('sparkles');
for (let i = 0; i < 30; i++) {
  const s = document.createElement('div');
  s.className = 'sparkle';
  const sz = Math.random() * 4 + 2;
  s.style.width = sz + 'px'; s.style.height = sz + 'px';
  s.style.left = (10 + Math.random() * 80) + '%';
  s.style.top = (15 + Math.random() * 70) + '%';
  s.style.animationDuration = (2.5 + Math.random() * 3.5) + 's';
  s.style.animationDelay = (Math.random() * 4) + 's';
  sp.appendChild(s);
}

let queue = [];
let liked = JSON.parse(localStorage.getItem('wr_liked') || '[]');
let curIdx = -1;
let curSong = null;
let curTotal = 180;
let lyricData = [];
let activeLyricIdx = -1;
let loadingSong = false, showCoverInstead = false, isDragging = false, dragTargetSec = 0;
let typeTimer = null, beatPhase = 0;

document.getElementById('likedCount').innerText = liked.length;

function playFantasyIntro() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    [293.66, 349.23, 440.00, 523.25, 659.25, 880.00].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.0001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.14 + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 1.4);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + i * 0.14); osc.stop(now + i * 0.14 + 1.5);
    });
  } catch (e) {}
}

function fmt(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(sec / 60)}:${sec % 60 < 10 ? '0' : ''}${sec % 60}`;
}

function setProgressUI(pos, total) {
  const pct = total > 0 ? Math.min(100, Math.max(0, (pos / total) * 100)) : 0;
  document.getElementById('progFill').style.width = pct + '%';
  document.getElementById('progThumb').style.left = pct + '%';
  document.getElementById('currTime').innerText = fmt(pos);
  document.getElementById('totTime').innerText = fmt(total);
}

function updateDragPosition(clientX) {
  const rect = document.getElementById('progTrack').getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  dragTargetSec = ratio * curTotal;
  setProgressUI(dragTargetSec, curTotal);
}

function startDrag(e) {
  if (!curSong || curTotal <= 0) return;
  isDragging = true;
  document.getElementById('progTrack').classList.add('dragging');
  const clientX = e.touches ? e.touches.at(0).clientX : e.clientX;
  updateDragPosition(clientX);
}

window.addEventListener('mousemove', (e) => { if (isDragging) updateDragPosition(e.clientX); });
window.addEventListener('touchmove', (e) => { if (isDragging) updateDragPosition(e.touches.at(0).clientX); });
window.addEventListener('mouseup', () => {
  if (!isDragging) return;
  isDragging = false;
  document.getElementById('progTrack').classList.remove('dragging');
  audio.currentTime = dragTargetSec;
});
window.addEventListener('touchend', () => {
  if (!isDragging) return;
  isDragging = false;
  document.getElementById('progTrack').classList.remove('dragging');
  audio.currentTime = dragTargetSec;
});

function setDock(idx) {
  document.querySelectorAll('.dock-btn').forEach((btn, i) => btn.classList.toggle('active', i === idx));
}

function toggleMobileLyrics() {
  document.querySelector('.lyrics-panel').classList.toggle('mobile-open');
}

async function openHome() {
  setDock(0);
  document.getElementById('pageHeading').innerText = 'Home';
  document.getElementById('secTitle').innerText = 'Trending Right Now';
  const res = await fetch(`${API_BASE}/api/search?q=Trending+Hits+2026`).then(r => r.json()).catch(() => []);
  queue = res || [];
  if (queue.length > 0) {
    const hero = queue.at(0);
    document.getElementById('heroTitle').innerText = hero.title;
    document.getElementById('heroSub').innerText = `${hero.artist} • Deep cuts. No distractions.`;
    const heroImg = document.getElementById('heroImg');
    heroImg.src = hero.cover;
    heroImg.style.opacity = '0.35';
  }
  renderGrid(queue);
  setTimeout(() => {
    const splash = document.getElementById('splash');
    if (splash) splash.classList.add('hide');
  }, 2100);
}
async function loadHome() {
  setDock(1);
  document.getElementById('pageHeading').innerText = 'Discover';
  document.getElementById('secTitle').innerText = 'Made for you';
  const list = await fetch(`${API_BASE}/api/home`).then(r => r.json()).catch(() => []);
  queue = list || [];
  renderGrid(queue);
}

function setTab(el, query) {
  document.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
  el.classList.add('active');
  if (!query) openHome(); else quickSearch(query);
}

function renderGrid(list) {
  const g = document.getElementById('songGrid');
  g.innerHTML = '';
  list.forEach((s, i) => {
    const c = document.createElement('div');
    c.className = 'mix-card';
    c.innerHTML = `<div class="mix-thumb"><span class="mix-tag">MIX 0${i + 1}</span><img src="${s.cover}"></div><div class="mix-title">${s.title}</div><div class="mix-sub">${s.artist}</div>`;
    c.onclick = () => { queue = list; curIdx = i; playSong(s); };
    g.appendChild(c);
  });
}

function playHero() { if (queue.length > 0) { curIdx = 0; playSong(queue.at(0)); } }

async function playSong(s) {
  document.getElementById('miniPlayer').style.display = 'flex';
  loadingSong = true; curSong = s; curTotal = s.duration || 180;
  lyricData = []; activeLyricIdx = -1; setProgressUI(0, curTotal);

  document.getElementById('nowPlaying').innerText = s.title;
  document.getElementById('nowArtist').innerText = s.artist;
  const barCover = document.getElementById('barCover');
  barCover.src = s.cover; barCover.classList.add('cover-loading');
  document.getElementById('trackSpinner').style.display = 'block';
  document.getElementById('rightCover').src = s.cover;
  updateLike();

  const vid = document.getElementById('canvasVid');
  const img = document.getElementById('rightCover');
  vid.pause(); vid.removeAttribute('src'); vid.style.display = 'none'; img.style.display = 'block';

  audio.src = `${API_BASE}/api/stream?vid=${encodeURIComponent(s.id)}`;
  audio.play().then(() => {
    loadingSong = false;
    document.getElementById('trackSpinner').style.display = 'none';
    barCover.classList.remove('cover-loading');
    document.getElementById('playBtn').innerText = '⏸';
  }).catch(() => {
    loadingSong = false;
    document.getElementById('trackSpinner').style.display = 'none';
  });

  const box = document.getElementById('lyricsBox');
  box.innerHTML = '<div class="lyric-line active">Syncing live lyrics...</div>';
  fetch(`${API_BASE}/api/lyrics?title=${encodeURIComponent(s.title)}&artist=${encodeURIComponent(s.artist)}&vid=${encodeURIComponent(s.id)}`)
    .then(r => r.json()).then((res) => {
      if (!curSong || curSong.id !== s.id) return;
      lyricData = (res && res.lines) ? res.lines : [];
      box.innerHTML = '';
      lyricData.forEach((line, idx) => {
        const div = document.createElement('div');
        div.className = 'lyric-line'; div.id = 'lyr-' + idx; div.innerText = line.text;
        div.onclick = () => { audio.currentTime = line.time; };
        box.appendChild(div);
      });
    });

  fetch(`${API_BASE}/api/video?title=${encodeURIComponent(s.title)}&artist=${encodeURIComponent(s.artist)}`)
    .then(r => r.json()).then((res) => {
      if (!curSong || curSong.id !== s.id || !res.url) return;
      vid.src = res.url;
      if (!showCoverInstead) { img.style.display = 'none'; vid.style.display = 'block'; vid.play().catch(() => {}); }
    });

  fetch(`${API_BASE}/api/upnext?vid=${encodeURIComponent(s.id)}`)
    .then(r => r.json()).then((radioList) => {
      if (!curSong || curSong.id !== s.id || !radioList || !radioList.length) return;
      queue = [s, ...radioList]; curIdx = 0;
    });
}

function updateLiveLyrics(posSec) {
  if (!lyricData.length) return;
  let newIdx = 0;
  for (let i = 0; i < lyricData.length; i++) {
    if (posSec >= lyricData.at(i).time) newIdx = i; else break;
  }
  if (newIdx === activeLyricIdx) return;
  activeLyricIdx = newIdx;
  lyricData.forEach((_, i) => {
    const el = document.getElementById('lyr-' + i);
    if (el) el.className = 'lyric-line' + (i === newIdx ? ' active' : (i < newIdx ? ' past' : ''));
  });
  const activeEl = document.getElementById('lyr-' + newIdx);
  if (activeEl) activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function toggleCanvasMode() {
  showCoverInstead = !showCoverInstead;
  const vid = document.getElementById('canvasVid');
  const img = document.getElementById('rightCover');
  const badge = document.getElementById('canvasBadge');
  if (showCoverInstead || !vid.src) {
    vid.style.display = 'none'; img.style.display = 'block'; badge.innerText = '🖼 COVER ART';
  } else {
    vid.style.display = 'block'; img.style.display = 'none'; badge.innerText = '🎬 LIVE VIDEO'; vid.play().catch(() => {});
  }
}

function showLiked() { setDock(3); document.getElementById('pageHeading').innerText = 'Favorites'; renderGrid(liked); }
function quickSearch(q) { setDock(2); document.getElementById('search').value = q; doSearch(); }

function onType() {
  clearTimeout(typeTimer);
  const q = document.getElementById('search').value.trim();
  if (q.length < 2) return hideSug();
  typeTimer = setTimeout(async () => {
    const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`).then(r => r.json()).catch(() => []);
    const box = document.getElementById('sugBox');
    if (!res || !res.length) return hideSug();
    box.innerHTML = '';
    res.slice(0, 5).forEach((item, idx) => {
      const d = document.createElement('div');
      d.className = 'sug-item'; d.innerText = `${item.title} — ${item.artist}`;
      d.onclick = () => { document.getElementById('search').value = item.title; hideSug(); queue = res; curIdx = idx; renderGrid(res); playSong(item); };
      box.appendChild(d);
    });
    box.style.display = 'block';
  }, 350);
}

function hideSug() { document.getElementById('sugBox').style.display = 'none'; }

async function doSearch() {
  const q = document.getElementById('search').value.trim();
  if (!q) return openHome();
  document.getElementById('secTitle').innerText = `Results for "${q}"`;
  const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`).then(r => r.json()).catch(() => []);
  queue = res || []; renderGrid(queue);
}

function toggleLike() {
  if (!curSong) return;
  const idx = liked.findIndex(x => x.id === curSong.id);
  if (idx === -1) liked.push(curSong); else liked.splice(idx, 1);
  localStorage.setItem('wr_liked', JSON.stringify(liked));
  document.getElementById('likedCount').innerText = liked.length; updateLike();
}

function updateLike() {
  const isL = curSong && liked.some(x => x.id === curSong.id);
  document.getElementById('likeBtn').innerText = isL ? '♥' : '♡';
}

function togglePlay() {
  if (!curSong && queue.length) { curIdx = 0; return playSong(queue.at(0)); }
  if (audio.paused) { audio.play(); document.getElementById('playBtn').innerText = '⏸'; }
  else { audio.pause(); document.getElementById('playBtn').innerText = '▶'; }
}

function nextSong() { if (queue.length) { curIdx = (curIdx + 1) % queue.length; playSong(queue.at(curIdx)); } }
function prevSong() { if (queue.length) { curIdx = (curIdx - 1 + queue.length) % queue.length; playSong(queue.at(curIdx)); } }

function pulseWrLogo(isPlaying) {
  const wr = document.getElementById('wrLogo');
  if (!wr) return;
  if (!isPlaying) { wr.style.opacity = '0.32'; wr.style.transform = 'translate(-50%, -50%) scale(1)'; return; }
  beatPhase += 0.95;
  const wave = Math.abs(Math.sin(beatPhase));
  wr.style.opacity = (0.38 + wave * 0.36).toFixed(2);
  wr.style.transform = `translate(-50%, -50%) scale(${(1 + wave * 0.055).toFixed(3)})`;
}

audio.addEventListener('ended', nextSong);
setInterval(() => {
  if (!curSong || isDragging) return;
  curTotal = audio.duration && !isNaN(audio.duration) ? audio.duration : (curSong.duration || 180);
  const pos = audio.currentTime || 0;
  setProgressUI(pos, curTotal);
  updateLiveLyrics(pos);
  pulseWrLogo(!audio.paused);
}, 220);

playFantasyIntro();
openHome();
