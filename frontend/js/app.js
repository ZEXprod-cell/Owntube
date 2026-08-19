(async()=>{
'use strict';
 
// ══════════════════════════════════════════
// ОСНОВНОЙ КОД (с исправлениями из ДСВ)
// ══════════════════════════════════════════
 
const Mem={
  obs:new Set(),blobs:new Set(),
  trackObs(o){this.obs.add(o);return o;},
  cleanup(){this.obs.forEach(o=>o.disconnect());this.obs.clear();this.blobs.forEach(u=>URL.revokeObjectURL(u));}
};
 
const VS={
  MAX:48,FILES:new Map(),RAM:new Map(),_sz:0,_ord:[],
  add(id,f){this.FILES.set(id,f);},
  get(id){return this.FILES.get(id)||null;},
  has(id){return this.FILES.has(id);},
  load(id){
    const f=this.get(id);if(!f)return null;
    // Раньше здесь blob-URL для больших файлов (>50MB, т.е. длинные видео)
    // отзывался принудительно через 8 секунд таймером — если видео не
    // успевало полностью догрузиться/забуфериться за это время (обычное
    // дело для длинных видео), URL становился невалидным прямо во время
    // просмотра и плеер намертво зависал. Отзыв URL для больших файлов
    // уже корректно выполняется в switchVid/resetApp/showDlPage при
    // реальном закрытии/смене видео — досрочный таймер не нужен.
    if(f.size>50*1024*1024){const u=URL.createObjectURL(f);return{url:u,type:'large'};}
    if(this.RAM.has(id)){this._ord=this._ord.filter(x=>x!==id);this._ord.push(id);return{url:this.RAM.get(id),type:'small'};}
    const u=URL.createObjectURL(f);
    // ДОБАВЛЕНО: никогда не вытесняем из кэша blob-URL ТЕКУЩЕГО открытого
    // видео. Раньше цикл ниже отзывал (revoke) самую старую запись только
    // по размеру кэша — если это оказывалось видео, которое прямо сейчас
    // играет в плеере, его URL становился невалидным на лету. В Firefox
    // это выглядит ровно как "Некорректный URI. Не удалось загрузить
    // медиаресурс." — плеер внезапно ломается без явной причины.
    let guard=0;
    while(this._sz+f.size>this.MAX*1024*1024&&this._ord.length&&guard<this._ord.length){
      const o=this._ord[0];
      if(o===curVidId){ this._ord.push(this._ord.shift()); guard++; continue; } // отложить, попробовать следующую
      this._ord.shift();
      const ou=this.RAM.get(o);
      if(ou){URL.revokeObjectURL(ou);this._sz-=(this.get(o)||{}).size||0;this.RAM.delete(o);}
    }
    this.RAM.set(id,u);this._sz+=f.size;this._ord.push(id);return{url:u,type:'small'};
  },
  clear(){for(const u of this.RAM.values())URL.revokeObjectURL(u);this.RAM.clear();this._sz=0;this._ord=[];},
  ids(){return Array.from(this.FILES.keys());}
};
 
const IS_FF=navigator.userAgent.includes('Firefox');
const HAS_FS=!!window.showDirectoryPicker;

// ===== Векторные иконки вместо эмодзи =====
const ICONS = {
  play:     '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  pause:    '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>',
  prev:     '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>',
  next:     '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M16 6h2v12h-2zM6 6l8.5 6L6 18z"/></svg>',
  shuffle:  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h4l6 12h4M3 18h4l2.5-5M17 6h4M17 6l3-3M17 6l3 3M17 18l3 3M17 18l3-3"/></svg>',
  loop:     '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  download: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>',
  menu:     '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  dice:     '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/><circle cx="16" cy="8" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8" cy="16" r="1.2" fill="currentColor"/><circle cx="16" cy="16" r="1.2" fill="currentColor"/></svg>',
  check:    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  like:     '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  likeFilled:'<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  dislike:  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>',
  dislikeFilled:'<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>',
  // ДОБАВЛЕНО: перевод emoji-элементов интерфейса на SVG.
  close:    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  volumeOn: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  volumeOff:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M23 9l-6 6M17 9l6 6"/></svg>',
  note:     '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  playlist: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15V6M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/><path d="M12 12H3M16 6H3M12 18H3"/></svg>',
  plus:     '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  comment:  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
};
function setIcon(el, name){
  if(!el) return;
  const label = el.getAttribute('data-label');
  el.innerHTML = ICONS[name] + (label ? ` <span>${label}</span>` : '');
}
const DB_NAME='owntube_v29';
let db,curPage='home',curVidId=null,curTab='all',thumbObs=null,rendering=false;
let videoPage=0;const VIDEO_PAGE_SIZE=60;
const curVid={id:null,url:null,type:null};
let dirHandle=null;
let dynCover=localStorage.getItem('ot_dyn_cover')==='1';
let animCoversEnabled=localStorage.getItem('ot_anim_covers')==='1';
let normalizationEnabled=localStorage.getItem('ot_normalization')!=='0'; // включена по умолчанию
let mbarVisible=false;
let tpVisible = false;
let tpAlbum = null; // альбом открытый в trackPanel (artist|album)
// ДОБАВЛЕНО: отличаем "настоящий" альбом/исполнителя от сгенерированной
// подборки (например, "Случайная подборка") — нужно для фикса ниже.
let tpIsGeneratedMix = false;
 
// ====================== SERVER INTEGRATION ======================
// ИСПРАВЛЕНИЕ: раньше был жёстко прописан 'http://localhost:3001'. При заходе
// на фронтенд по IP из локальной сети (с другого устройства) 'localhost'
// в браузере ЭТОГО устройства означает его собственную машину, а не сервер —
// запросы к API вообще не доходили бы туда, куда нужно. Теперь адрес API
// берётся от того же хоста/IP, с которого открыта сама страница.
const SERVER_API = `http://${location.hostname}:3001`;
// ⚠️ Токен больше не хранится статически — используется window.owntubeAuthHeader()
// (предоставляется auth-gate.js)

let serverOnline = false;
let serverLatency = 0;
let wasOffline = false;

async function fetchWithTimeout(url, opts = {}, timeoutMs = 5000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function updatePingUI() {
  const pingEl = document.getElementById('serverPing');
  if (!pingEl) return;
  pingEl.style.color = serverOnline ? '#0f0' : '#f44';
  pingEl.textContent = serverOnline ? `● ${serverLatency}ms` : '● offline';
}

async function checkServerStatus() {
  const start = Date.now();
  try {
    const res = await fetchWithTimeout(`${SERVER_API}/health`, { cache: 'no-cache' }, 4000);
    serverOnline = res.ok;
    serverLatency = Date.now() - start;
    if (wasOffline && serverOnline) {
      videoLibCache = null; videoLibCacheAt = 0;
      musicLibCache = null; musicLibCacheAt = 0;
      refreshCurrentView();
    }
    wasOffline = !serverOnline;
    updatePingUI();
    return serverOnline;
  } catch (e) {
    serverOnline = false;
    wasOffline = true;
    updatePingUI();
    return false;
  }
}

async function fetchJsonWithRetry(url, { attempts = 3, timeouts = [8000, 15000, 25000], opts = {} } = {}) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetchWithTimeout(url, opts, timeouts[Math.min(i, timeouts.length - 1)]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (i < attempts - 1) await new Promise(r => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

const LS_VIDEO_LIB_KEY = 'ot_video_lib_cache';
const LS_MUSIC_LIB_KEY = 'ot_music_lib_cache';
function saveLibToLS(key, items) {
  try { localStorage.setItem(key, JSON.stringify({ items, at: Date.now() })); } catch(e) {}
}
function loadLibFromLS(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw).items || null;
  } catch(e) { return null; }
}

// ──────────────────────────────────────────────
// БЛОК 1: IndexedDB / кэш / хэлперы хранилища
// ──────────────────────────────────────────────
function openDB(){
  return new Promise((ok,fail)=>{
    ['owntube_db','owntube_v5','owntube_v7','owntube_v8','owntube_v10','owntube_v12','owntube_v15','owntube_v28'].forEach(n=>{try{indexedDB.deleteDatabase(n);}catch(e){}});
    const req=indexedDB.open(DB_NAME,1);
    req.onupgradeneeded=e=>{
      const d=e.target.result;
      if(!d.objectStoreNames.contains('videos')){const s=d.createObjectStore('videos',{keyPath:'id'});s.createIndex('fullName','fullName');s.createIndex('dateAdded','dateAdded');}
      if(!d.objectStoreNames.contains('handles'))d.createObjectStore('handles',{keyPath:'id'});
      if(!d.objectStoreNames.contains('tracks')){const ts=d.createObjectStore('tracks',{keyPath:'id'});ts.createIndex('artist','artist');ts.createIndex('dateAdded','dateAdded');}
    };
    req.onsuccess=e=>{db=e.target.result;ok();};
    req.onerror=e=>fail(e.target.error);
  });
}
 
const dbPut=(st,o)=>new Promise((y,n)=>{const t=db.transaction(st,'readwrite');t.objectStore(st).put(o);t.oncomplete=y;t.onerror=e=>n(e.target.error);});
const dbAll=(st)=>new Promise((y,n)=>{const t=db.transaction(st,'readonly');const r=t.objectStore(st).getAll();r.onsuccess=()=>y(r.result);r.onerror=e=>n(e.target.error);});
const dbGet=(st,k)=>new Promise((y,n)=>{const t=db.transaction(st,'readonly');const r=t.objectStore(st).get(k);r.onsuccess=()=>y(r.result);r.onerror=e=>n(e.target.error);});
const dbClear=(st)=>new Promise((y,n)=>{const t=db.transaction(st,'readwrite');t.objectStore(st).clear();t.oncomplete=y;t.onerror=e=>n(e.target.error);});
 
const TC=new Map();
const TC_MAX=30;
function cacheThumb(id,t){
  if(TC.size>=TC_MAX)TC.delete(TC.keys().next().value);
  TC.set(id,t);
}
 
const COLORS=['#e94560','#ff6b6b','#0ff','#9b59b6','#e67e22','#3498db','#1abc9c','#f1c40f','#2ecc71','#e74c3c'];
function hsh(s){let h=0;for(let i=0;i<s.length;i++)h=((h<<5)-h+s.charCodeAt(i))|0;return h;}
const fmtD=s=>(!s||isNaN(s))?'—':Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const fmtSz=b=>!b?'':b<1048576?(b/1024).toFixed(0)+' КБ':b<1073741824?(b/1048576).toFixed(1)+' МБ':(b/1073741824).toFixed(2)+' ГБ';
const fmtDt=ts=>new Date(ts).toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric'});
 
const _defThumbCache=new Map();
// ДОБАВЛЕНО: экранирование HTML для данных с диска (имена видео/треков,
// теги ID3, названия артистов) перед вставкой через innerHTML.
// Раньше эти строки шли в разметку как есть. Источник данных — не только
// "свои" файлы: имя видео/трека формируется из ID3-тегов или из заголовка/
// автора при скачивании через yt-dlp с произвольного URL (см. download.js,
// шаблон именования "%(artist,uploader)s - %(title)s"), то есть содержимое
// частично приходит из интернета. Сервер слушает 0.0.0.0 (доступен всем в
// локальной сети) — вредоносное имя одного файла выполнилось бы в браузере
// у КАЖДОГО, кто откроет библиотеку, а не только у скачавшего.
// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: произвольный поиск — раньше поиск искал точную
// подстроку целиком, теперь каждое слово запроса проверяется по
// отдельности (и должно найтись хоть где-то в тексте), поэтому порядок
// слов больше не важен: "кибитка тето" находит "Тето — Кибитка.mp3".
// ══════════════════════════════════════════════════════════════
function matchesQuery(text,query){
  if(!query)return true;
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if(!words.length)return true;
  const t=(text||'').toLowerCase();
  return words.every(w=>t.includes(w));
}

function esc(s){
  return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function defThumb(name){
  if(_defThumbCache.has(name))return _defThumbCache.get(name);
  const c=document.createElement('canvas');c.width=160;c.height=90;
  const x=c.getContext('2d');x.fillStyle=COLORS[Math.abs(hsh(name))%COLORS.length];x.fillRect(0,0,160,90);
  x.fillStyle='#fff';x.font='bold 36px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(name.charAt(0).toUpperCase(),80,45);
  const d=c.toDataURL('image/jpeg',.4);
  if(_defThumbCache.size>50)_defThumbCache.delete(_defThumbCache.keys().next().value);
  _defThumbCache.set(name,d);return d;
}
function isPlaceholder(d){return d&&d.startsWith('data:image/jpeg;base64,')&&d.length<9000;}
 
function showMbar(){mbarVisible=true;document.getElementById('mbar').classList.add('active');document.getElementById('mbarTab').classList.add('active');document.getElementById('mbarTab').innerHTML=ICONS.note;}
function hideMbar(){mbarVisible=false;document.getElementById('mbar').classList.remove('active');document.getElementById('mbarTab').classList.remove('active');}
function toggleMbar(){if(mbarVisible)hideMbar();else showMbar();}
 
async function genThumb(id){
  const v=await dbGet('videos',id);if(!v)return null;
  const file=VS.get(id);if(!file)return null;
  return new Promise(res=>{
    const vid=document.createElement('video');vid.muted=true;vid.playsInline=true;vid.preload='metadata';
    const url=URL.createObjectURL(file);vid.src=url;let done=false;
    const fin=(d,iv=false)=>{if(done)return;done=true;URL.revokeObjectURL(url);vid.src='';vid.load();res({data:d||defThumb(v.name),vertical:iv});};
    const cap=()=>{try{const w=vid.videoWidth,h=vid.videoHeight;if(!w||!h){fin(null);return;}const iv=h>w*1.33;const c=document.createElement('canvas');c.width=iv?120:220;c.height=iv?220:124;c.getContext('2d').drawImage(vid,0,0,c.width,c.height);fin(c.toDataURL('image/jpeg',.6),iv);}catch(e){fin(null);}};
    vid.onloadeddata=()=>{const s=Math.min(vid.duration*.1,1);vid.currentTime=isFinite(s)&&s>0?s:.01;};
    vid.onseeked=cap;vid.onloadedmetadata=()=>{if(!vid.duration||!isFinite(vid.duration))vid.currentTime=.01;};
    vid.onerror=()=>fin(null);setTimeout(()=>{if(!done)fin(null);},12000);
  });
}
async function updateThumb(id){
  const r=await genThumb(id);
  if(r?.data){const rec=await dbGet('videos',id);if(rec){rec.thumbnail=r.data;if(r.vertical!==undefined)rec.vertical=r.vertical;await dbPut('videos',rec);cacheThumb(id,r.data);const img=document.getElementById('thumb-'+id);if(img)img.src=r.data;return true;}}
  return false;
}
async function regenAll(){
  const all=await dbAll('videos');const pgb=document.getElementById('pgb');let n=0;
  const rel=all.filter(v=>VS.has(v.id));if(!rel.length){alert('Нет подключённых видео.');return;}
  for(const v of rel){if(await updateThumb(v.id))n++;pgb.style.transform=`scaleX(${n/rel.length})`;await new Promise(r=>setTimeout(r,80));}
  pgb.style.transform='scaleX(0)';alert(`Перегенерировано: ${n}`);await renderPage();
}
async function regenMissing(){
  const all=await dbAll('videos');
  const missing=all.filter(v=>isPlaceholder(v.thumbnail)&&VS.has(v.id));
  for(let i=0;i<missing.length;i++){
    await updateThumb(missing[i].id);
    if(i%5===4)await new Promise(r=>setTimeout(r,200));
  }
}
 
 
// ── АНИМИРОВАННЫЕ ОБЛОЖКИ (всё через сервер) ──
function getAnimSrc(item){
  if(!animCoversEnabled||!item) return null;
  if(!item.animCoverUrl) return null;
  const url=item.animCoverUrl.startsWith('/')?SERVER_API+item.animCoverUrl:item.animCoverUrl;
  const mime=item.animCoverType||'image/gif';
  return {url,mime};
}

function animCoverHtml(url,mime,autoplay=true){
  if(!url) return '';
  const isVideo = mime && (mime.startsWith('video/') || mime === 'video/webm');
  const style = 'width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit;';
  const busted = url + (url.includes('?') ? '&' : '?') + '_acv=' + animCoversCacheAt;
  if(isVideo) return `<video class="anim-cover" src="${busted}" ${autoplay?'autoplay ':''}loop muted playsinline style="${style}"></video>`;
  return `<img class="anim-cover" src="${busted}" style="${style}" alt="">`;
}

function applyAnimCover(container,item,selector){
  const ac=getAnimSrc(item);
  if(!ac) return;
  const el=container.querySelector(selector);
  if(el) el.outerHTML=animCoverHtml(ac.url,ac.mime);
}

// Управление модалкой — только просмотр с сервера
async function openAnimCoversModal(){
  document.getElementById('animCoversMo').classList.add('on');
  await renderAcmList();
}

function closeAnimCoversModal(){
  document.getElementById('animCoversMo').classList.remove('on');
}

async function renderAcmList(query=''){
  const list=document.getElementById('acmList');
  let items=[];
  try{
    // Используем window.owntubeAuthHeader() для авторизации
    const res=await fetchWithTimeout(`${SERVER_API}/library/anim-covers`, { headers: window.owntubeAuthHeader() }, 8000);
    const data=await res.json();
    items=data.items||[];
  }catch(e){
    list.innerHTML='<div class="acm-empty">Сервер недоступен</div>';
    return;
  }
  if(query){
    items=items.filter(i=>matchesQuery(
      [i.name,i.filename,(i.matchedAlbums||[]).join(' '),(i.matchedArtists||[]).join(' ')].filter(Boolean).join(' '),
      query
    ));
  }
  if(!items.length){
    list.innerHTML='<div class="acm-empty">Нет аним. обложек на сервере</div>';
    return;
  }
  list.innerHTML=items.map(it=>{
    const src=it.streamUrl.startsWith('/')?SERVER_API+it.streamUrl:it.streamUrl;
    const thumb=it.type==='video/webm'
      ?`<video class="anim-cover" src="${src}" muted style="width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit;"></video>`
      :`<img class="anim-cover" src="${src}" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit;" alt="">`;
    let matchHtml='';
    if(it.matchedTrackCount>0){
      const artists=(it.matchedArtists||[]).slice(0,2).join(', ');
      const albums=(it.matchedAlbums||[]).slice(0,2).join(', ');
      const typeLabels=(it.matchTypes||[]).map(t=>t==='album'?'альбом':t==='title'?'трек':'файл').join(', ');
      matchHtml=`<div style="font-size:11px;color:var(--a);margin-top:3px;display:flex;align-items:center;gap:4px"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> ${typeLabels}${artists?' — '+artists:''}${albums?' — '+albums:''} (${it.matchedTrackCount} тр.)</div>`;
    }else{
      matchHtml='<div style="font-size:11px;color:#e94560;margin-top:3px;display:flex;align-items:center;gap:4px"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 1 21h22z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> нет совпадений</div>';
    }
    return `<div class="acm-item">
      <div class="acm-item-thumb">${thumb}</div>
      <div class="acm-item-info">
        <div class="acm-item-name">${it.name}<span class="acm-badge on">${it.type==='video/webm'?'WebM':'GIF'}</span></div>
        <div class="acm-item-type">${it.filename}</div>
        ${matchHtml}
      </div>
    </div>`;
  }).join('');
}

// БЛОК 2: Работа с папками (видео), сканирование, импорт/экспорт
// ──────────────────────────────────────────────
async function scanFolder(handle){
  const pgb=document.getElementById('pgb');const files=[];
  async function walk(d){for await(const e of d.values()){if(e.kind==='file'){const f=await e.getFile();if(/\.(mp4|webm|ogg|mkv|avi|mov|m4v|flv)$/i.test(f.name))files.push(f);}else if(e.kind==='directory')await walk(e);}}
  await walk(handle);if(!files.length)return 0;
  const ex=await dbAll('videos');const em=new Map();ex.forEach(v=>em.set(v.relativePath,v));
  let n=0;
  for(let i=0;i<files.length;i++){
    const f=files[i];pgb.style.transform=`scaleX(${(i+1)/files.length})`;
    const rp=f.webkitRelativePath||f.name;
    if(em.has(rp)){VS.add(em.get(rp).id,f);continue;}
    const id=crypto.randomUUID();
    await dbPut('videos',{id,name:f.name.replace(/\.[^/.]+$/,''),fullName:f.name,relativePath:rp,size:f.size,vertical:false,thumbnail:defThumb(f.name),dateAdded:Date.now(),duration:0});
    VS.add(id,f);updateThumb(id);n++;
  }
  await dbPut('handles',{id:'folder',handle});dirHandle=handle;pgb.style.transform='scaleX(0)';return n;
}
 
async function onFolderSel(e){
  const files=e.target?Array.from(e.target.files||[]):Array.from(e.dataTransfer?.files||[]);
  const vids=files.filter(f=>/\.(mp4|webm|ogg|mkv|avi|mov|m4v|flv)$/i.test(f.name));if(!vids.length)return;
  const pgb=document.getElementById('pgb');const ex=await dbAll('videos');const em=new Map();ex.forEach(v=>em.set(v.relativePath,v));
  let n=0;
  for(let i=0;i<vids.length;i++){
    const f=vids[i];pgb.style.transform=`scaleX(${(i+1)/vids.length})`;
    const rp=f.webkitRelativePath||f.name;
    if(em.has(rp)){VS.add(em.get(rp).id,f);continue;}
    const id=crypto.randomUUID();
    await dbPut('videos',{id,name:f.name.replace(/\.[^/.]+$/,''),fullName:f.name,relativePath:rp,size:f.size,vertical:false,thumbnail:defThumb(f.name),dateAdded:Date.now(),duration:0});
    VS.add(id,f);updateThumb(id);n++;
  }
  pgb.style.transform='scaleX(0)';if(e.target)e.target.value='';updateNotice();await renderPage();
}
 
async function connectFolder(){
  if(!useLocalFolders) return;
  if(HAS_FS){try{const h=await window.showDirectoryPicker();await scanFolder(h);updateNotice();await renderPage();return;}catch(e){if(e.name==='AbortError'||e.name==='SecurityError')return;}}
  document.getElementById('folderInput').click();
}
 
async function restoreHandle(){
  if(!useLocalFolders) return false;
  if(!HAS_FS)return false;
  const rec=await dbGet('handles','folder');if(!rec?.handle?.requestPermission)return false;
  try{if(await rec.handle.requestPermission({mode:'read'})!=='granted')return false;}catch(e){return false;}
  dirHandle=rec.handle;const all=await dbAll('videos');const im=new Map();all.forEach(v=>im.set(v.relativePath,v));
  const pgb=document.getElementById('pgb');let n=0;
  async function walk(d){for await(const e of d.values()){if(e.kind==='file'){const f=await e.getFile();const r=im.get(f.webkitRelativePath||f.name);if(r){VS.add(r.id,f);n++;pgb.style.transform=`scaleX(${n/all.length})`;}}else if(e.kind==='directory')await walk(e);}}
  await walk(rec.handle);pgb.style.transform='scaleX(0)';return true;
}
 
async function buildJson(){return(await dbAll('videos')).map(v=>({id:v.id,name:v.name,fullName:v.fullName,relativePath:v.relativePath,size:v.size,vertical:v.vertical,duration:v.duration,dateAdded:v.dateAdded}));}
async function exportJson(){const b=new Blob([JSON.stringify(await buildJson(),null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='owntube_library.json';a.click();}
async function importJson(file){
  const data=JSON.parse(await file.text());if(!Array.isArray(data))return;
  const ex=await dbAll('videos');const em=new Map();ex.forEach(v=>em.set(v.relativePath,v));
  for(const item of data){if(!item.relativePath||em.has(item.relativePath))continue;await dbPut('videos',{id:item.id||crypto.randomUUID(),name:item.name||item.fullName.replace(/\.[^/.]+$/,''),fullName:item.fullName||item.name,relativePath:item.relativePath,size:item.size||0,vertical:item.vertical||false,thumbnail:defThumb(item.fullName||item.name),dateAdded:item.dateAdded||Date.now(),duration:0});}
  await renderPage();
}
 
 
// ──────────────────────────────────────────────
// БЛОК 3: Рендер страниц / навигация / плеер видео
// ──────────────────────────────────────────────
function updateNotice(){}
 
function initObs(){
  if(thumbObs)return;
  thumbObs=Mem.trackObs(new IntersectionObserver(entries=>{
    for(const e of entries){if(!e.isIntersecting)continue;const id=e.target.dataset.id;if(id&&!TC.has(id)&&VS.has(id))updateThumb(id);thumbObs.unobserve(e.target);}
  },{rootMargin:'250px'}));
}
 
function orderedHome(list){
  const h=list.filter(v=>!v.vertical).sort((a,b)=>b.dateAdded-a.dateAdded);
  const v=list.filter(v=>v.vertical).sort((a,b)=>b.dateAdded-a.dateAdded);
  const r=[];let hi=0,vi=0;
  while(hi<h.length||vi<v.length){for(let i=0;i<5&&hi<h.length;i++,hi++)r.push(h[hi]);for(let i=0;i<9&&vi<v.length;i++,vi++)r.push(v[vi]);}
  return r;
}
 
const LIB_CACHE_TTL = 60000;
let videoLibCache = null;
let videoLibCacheAt = 0;
async function fetchVideoLibrary() {
  const now = Date.now();
  if (videoLibCache && (now - videoLibCacheAt) < LIB_CACHE_TTL) return videoLibCache;
  if (!serverOnline) return videoLibCache || loadLibFromLS(LS_VIDEO_LIB_KEY) || [];
  try {
    // Используем window.owntubeAuthHeader() через opts
    const data = await fetchJsonWithRetry(`${SERVER_API}/library/video`, { opts: { headers: window.owntubeAuthHeader() } });
    videoLibCache = (data.items && Array.isArray(data.items)) ? data.items : [];
    videoLibCacheAt = now;
    saveLibToLS(LS_VIDEO_LIB_KEY, videoLibCache);
    return videoLibCache;
  } catch(e) {
    console.warn('fetchVideoLibrary failed:', e.message);
    serverOnline = false; updatePingUI();
    return videoLibCache || loadLibFromLS(LS_VIDEO_LIB_KEY) || [];
  }
}

async function renderPage(){
  if(curPage==='music'){refreshCurrentView();return;}
  if(curPage==='downloader'){showDlPage();return;}
  if(rendering)return;rendering=true;
  try{
    if(curVidId){rendering=false;return;}
    const g=document.getElementById('vg');g.replaceChildren();
    const q=document.getElementById('searchIn').value;
    let list=await dbAll('videos');const isSrc=!!q;
    const localVFp=new Set(list.filter(v=>VS.has(v.id)).map(v=>`${(v.fullName||v.name||'').toLowerCase()}|${v.size||0}`));
 
    if (serverOnline) {
      try {
        const rawItems = await fetchVideoLibrary();
        rawItems.forEach(raw => {
          const fp=`${(raw.fullName||raw.name||'').toLowerCase()}|${raw.size||0}`;
          if(localVFp.has(fp))return;
          const it = { ...raw };
          const id = 'srv-v-' + Math.abs(hsh(it.relativePath)).toString(36);
          it.id = id;
          it.isServer = true;
          it.streamUrl = SERVER_API + raw.streamUrl;
          it.name = it.name || it.fullName || 'Серверное видео';
          it.dateAdded = it.mtime || Date.now();
          serverVideoMap.set(id, it);
          if (raw.animCoverUrl) { it.animCoverUrl = SERVER_API + raw.animCoverUrl; it.animCoverType = raw.animCoverType; }
          // ДОБАВЛЕНО: обложка видео с диска (см. VIDEO_COVERS_DIR / "vid cover" в backend)
          if (raw.coverUrl) { it.coverUrl = SERVER_API + raw.coverUrl; }
          list.unshift(it);
        });
      } catch(e){ console.warn('Server video failed', e); }
    }
 
    if(q){list=list.filter(v=> matchesQuery(v.name,q));}
    if(curTab==='vert'||curPage==='vertical'){
      g.innerHTML='<div class="not-found"><h3>Определяем ориентацию видео...</h3></div>';
      await ensureServerOrientations(list);
    }
    if(curTab==='vert')list=list.filter(v=>v.vertical);
    else if(curTab==='horiz')list=list.filter(v=>!v.vertical);
    if(curPage==='vertical')list=list.filter(v=>v.vertical);
    if(curPage==='history'){const h=JSON.parse(localStorage.getItem('ot_hist')||'[]');list=h.map(id=>list.find(v=>v.id===id)).filter(Boolean);}
 
    if(!isSrc)list.sort((a,b)=>b.dateAdded-a.dateAdded);
    if(curPage==='home'&&curTab==='all'&&!isSrc)list=fisherYates(orderedHome(list));
 
    const total = (await dbAll('videos')).length;
    if(total === 0 && !serverOnline){
      g.innerHTML=`<div class="welcome"><h2>Сервер недоступен</h2><p>Проверьте, что backend запущен на :3001</p></div>`;
      return;
    }
    if(!list.length){g.innerHTML=`<div class="not-found"><h3>Ничего не найдено</h3><p>Попробуйте изменить запрос</p></div>`;return;}

    if(curPage==='home'&&curTab==='all')list=list.filter(v=>!v.vertical);
    updateShortsPromoBannerVisibility(); // ДОБАВЛЕНО

    initObs();
    const hist=JSON.parse(localStorage.getItem('ot_hist')||'[]');
    for(const v of list){
      const card=document.createElement('div');card.className='vc'+(v.vertical?' vert':'');card.dataset.id=v.id;card.onclick=()=>openVid(v.id);
      const thumb=TC.get(v.id)||v.thumbnail||v.coverUrl||defThumb(v.name);
      const badge=v.isServer ? `<div class="ct-badge ok">● сервер</div>` : (VS.has(v.id)?`<div class="ct-badge ok">● подключено</div>`:'');
      const ri=hist.includes(v.id)?`<div class="replay-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.67"/></svg></div>`:'';
      card.innerHTML=`<div class="ct${v.vertical?' vert':''}">${animCoversEnabled&&v.animCoverUrl?animCoverHtml(v.animCoverUrl.startsWith('/')?SERVER_API+v.animCoverUrl:v.animCoverUrl,v.animCoverType):`<img src="${thumb}" alt="${esc(v.name)}" loading="lazy" id="thumb-${v.id}">`}<div class="cd">${fmtD(v.duration)}</div>${badge}${ri}</div><div class="ci"><div class="cit">${esc(v.name)}</div><div class="cm">${fmtSz(v.size)} • ${fmtDt(v.dateAdded)}</div></div>`;
      const ric=card.querySelector('.replay-icon');if(ric)ric.addEventListener('click',e=>{e.stopPropagation();openVid(v.id);});
      g.appendChild(card);if(thumbObs)thumbObs.observe(card);
    }
  }finally{rendering=false;}
}
 
function showDlPage(){
  curPage='downloader';
  document.getElementById('mainC').style.display='none';
  if (curVidId) {
    const p = document.getElementById('player');
    p.pause(); p.src = '';
    document.getElementById('endScreen').classList.remove('show');
    curVidId = null;
    setVideoUrl(null); // ДОБАВЛЕНО: очищаем ссылку при закрытии видео
  }
  document.getElementById('vp').classList.remove('on');
  document.getElementById('musicPage').classList.remove('on');
  document.getElementById('dlPage').classList.add('on');
  document.getElementById('searchIn').placeholder='Поиск...';
}
function hideDlPage(){
  document.getElementById('dlPage').classList.remove('on');
}
 
async function openVid(id) {
  let v, url;

  let localV = await dbGet('videos', id);
  if (localV) {
    const file = VS.get(id);
    if (!file) { alert('Файл не подключён.'); return; }
    const res = VS.load(id);
    if (!res) return;
    v = localV;
    url = res.url;
  } else {
    const serverItem = serverVideoMap.get(id);
    if (serverItem) {
      v = {
        name: serverItem.name,
        isServer: true,
        duration: serverItem.duration || 0,
        size: serverItem.size || 0,
        dateAdded: serverItem.dateAdded || Date.now()
      };
      url = serverItem.streamUrl;
    } else {
      alert('Видео не найдено');
      return;
    }
  }

  curVidId = id;
  setVideoUrl(id); // ДОБАВЛЕНО: своя ссылка на видео
  curVid.id = id;
  curVid.url = url;
  curVid.type = 'large';
  document.getElementById('mainC').style.display = 'none';
  document.getElementById('musicPage').classList.remove('on');
  document.getElementById('dlPage').classList.remove('on');
  document.getElementById('vp').classList.add('on');
  document.getElementById('vp').classList.toggle('vp-vertical', !!v.vertical);
  document.getElementById('vpTitle').textContent = v.name;
  document.getElementById('vpDur').textContent = '' + fmtD(v.duration || 0);
  document.getElementById('vpSize').textContent = '' + fmtSz(v.size || 0);
  document.getElementById('vpDate').textContent = '' + fmtDt(v.dateAdded || Date.now());
  const player = document.getElementById('player');
  player.src = '';
  player.src = url;
  player.preload = 'auto';
  player.play().catch(() => {});
  updateMediaSession({title:v.name,artist:'Owntube',coverUrl:v.coverUrl||null}); // ДОБАВЛЕНО
  document.getElementById('endScreen').classList.remove('show');
  const hist = JSON.parse(localStorage.getItem('ot_hist') || '[]');
  const idx = hist.indexOf(id);
  if (idx !== -1) hist.splice(idx, 1);
  hist.unshift(id);
  if (hist.length > 100) hist.length = 100;
  localStorage.setItem('ot_hist', JSON.stringify(hist));
  renderRec(id);
  loadCmts(id);
}
 
async function switchVid(id){
  const player=document.getElementById('player');player.pause();player.src='';
  document.getElementById('endScreen').classList.remove('show');
  if(curVid.type==='large'&&curVid.url){URL.revokeObjectURL(curVid.url);curVid.url=null;curVid.type=null;}
  curVidId=null;await openVid(id);
}
 
async function showEnd(){
  const all=[...await dbAll('videos'),...serverVideoMap.values()];
  const recs=fisherYates(all.filter(v=>v.id!==curVidId)).slice(0,6);
  const grid=document.getElementById('endGrid');grid.innerHTML='';
  for(const v of recs){
    const t=v.isServer?(v.coverUrl||defThumb(v.name)):(TC.get(v.id)||v.thumbnail||defThumb(v.name));
    const d=document.createElement('div');d.className='end-card';
    d.innerHTML=`<img src="${t}" onerror="this.src='${defThumb(v.name)}'"><h4>${esc(v.name)}</h4>`;
    d.onclick=()=>{document.getElementById('endScreen').classList.remove('show');switchVid(v.id);};
    grid.appendChild(d);
  }
  document.getElementById('endScreen').classList.add('show');
}
 
async function renderRec(ex){
  const all=[...await dbAll('videos'),...serverVideoMap.values()];
  const recs=fisherYates(all.filter(v=>v.id!==ex)).slice(0,10);
  const rl=document.getElementById('recList');rl.innerHTML='';
  for(const v of recs){
    const t=v.isServer?(v.coverUrl||defThumb(v.name)):(TC.get(v.id)||v.thumbnail||defThumb(v.name));
    const d=document.createElement('div');d.className='rc';
    d.innerHTML=`<img class="rc-thumb" src="${t}" onerror="this.src='${defThumb(v.name)}'"><div class="ri"><h4>${esc(v.name)}</h4><p>${v.vertical?'↕':'↔'} ${fmtSz(v.size)}</p></div>`;
    d.onclick=()=>switchVid(v.id);rl.appendChild(d);
  }
}
 
function loadCmts(id){
  const data=JSON.parse(localStorage.getItem('ot_cmt_'+id)||'[]');
  document.getElementById('cmtList').innerHTML=data.length
    ?data.map(x=>`<div class="cmt"><div class="cmt-av" style="background:${COLORS[Math.abs(hsh(x.user))%COLORS.length]}">${esc(x.user[0].toUpperCase())}</div><div class="cmt-body"><div class="cmt-hdr"><strong>${esc(x.user)}</strong><small>${new Date(x.date).toLocaleString('ru-RU')}</small></div><div class="cmt-txt">${esc(x.text)}</div></div></div>`).join('')
    :'<p style="color:var(--t2)">Нет комментариев</p>';
}
function addCmt(){
  const inp=document.getElementById('cmtIn');const text=inp.value.trim();if(!text||!curVidId)return;
  const user=localStorage.getItem('owntube_username')||localStorage.getItem('ot_user')||'Аноним';
  const cmts=JSON.parse(localStorage.getItem('ot_cmt_'+curVidId)||'[]');cmts.push({user,text,date:Date.now()});
  localStorage.setItem('ot_cmt_'+curVidId,JSON.stringify(cmts));inp.value='';loadCmts(curVidId);
}
 
function resetApp(skipRender=false){
  hideMusicPage();
  hideDlPage();
  tpVisible = false;
  if(curVidId){
    const p=document.getElementById('player');p.pause();p.src='';
    document.getElementById('vp').classList.remove('on');
    document.getElementById('endScreen').classList.remove('show');
    curVidId=null;
    setVideoUrl(null); // ДОБАВЛЕНО: очищаем ссылку при закрытии видео
  }
  if(curVid.type==='large'&&curVid.url)URL.revokeObjectURL(curVid.url);
  curVid.url=null;curVid.type=null;curVid.id=null;
  VS.clear();Mem.cleanup();thumbObs=null;
  document.getElementById('mainC').style.display='';
  curPage='home';
  document.querySelectorAll('.si').forEach(x=>x.classList.remove('on'));
  document.querySelector('[data-p="home"]').classList.add('on');
  document.getElementById('searchIn').value='';
  document.getElementById('searchIn').placeholder='Поиск видео...';
  if(!skipRender)renderPage();
}
 
function showMusicPage(q=''){
  const panelWasVisible = tpVisible;
  resetApp(true);
  curPage='music';
  curVidId=null;
  setVideoUrl(null); // ДОБАВЛЕНО: очищаем ссылку при закрытии видео
  document.querySelectorAll('.si').forEach(item=>item.classList.toggle('on',item.dataset.p==='music'));
  document.getElementById('mainC').style.display='none';
  document.getElementById('vp').classList.remove('on');
  document.getElementById('dlPage').classList.remove('on');
  document.getElementById('musicPage').classList.add('on');
  document.getElementById('searchIn').placeholder='Поиск по названию, исполнителю или альбому...';
  if(panelWasVisible && MP.queue.length){
    const panel = document.getElementById('trackPanel');
    panel.classList.add('show');
    panel.classList.remove('collapsed');
    tpVisible = true;
  }
  renderMusicPage('artists', null, null, q || document.getElementById('searchIn').value.trim());
}
function hideMusicPage(){
  tpAlbum = null;
  tpIsGeneratedMix = false;
  pauseAnimCovers();
  document.getElementById('musicPage').classList.remove('on');
  if(!curVidId)document.getElementById('mainC').style.display='';
  if(curPage==='music')curPage='home';
  for(const u of coverCache.values())URL.revokeObjectURL(u);
  coverCache.clear();
}
 
 
// ──────────────────────────────────────────────
// БЛОК 4: Обработчики событий UI (клики, поиск)
// ──────────────────────────────────────────────
function fmtTime(s){
  if(!isFinite(s)||s<0)s=0;
  s=Math.floor(s);
  const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sec=s%60;
  const mm=h>0?String(m).padStart(2,'0'):m;
  return (h>0?h+':':'')+mm+':'+String(sec).padStart(2,'0');
}
function initPlayerControls(){
  const player=document.getElementById('player');
  const pb=player.closest('.pb');
  const pc=document.getElementById('playerControls');
  const progress=document.getElementById('pcProgress');
  const buf=document.getElementById('pcBuf');
  const played=document.getElementById('pcPlayed');
  const dot=document.getElementById('pcDot');
  const btnPlay=document.getElementById('pcPlay');
  const icPlay=btnPlay.querySelector('.ic-play');
  const icPause=btnPlay.querySelector('.ic-pause');
  const btnVol=document.getElementById('pcVol');
  const volSlider=document.getElementById('pcVolSlider');
  const timeEl=document.getElementById('pcTime');
  const btnPip=document.getElementById('pcPip');
  const btnFs=document.getElementById('pcFs');

  let hideTimer=null;
  function showControls(){
    pc.classList.add('show');
    pb.classList.remove('no-cursor');
    clearTimeout(hideTimer);
    if(!player.paused){
      hideTimer=setTimeout(()=>{
        pc.classList.remove('show');
        pb.classList.add('no-cursor');
      },2500);
    }
  }
  pb.addEventListener('mousemove',showControls);
  pb.addEventListener('mouseleave',()=>{if(!player.paused){pc.classList.remove('show');}});
  pc.addEventListener('mousemove',e=>e.stopPropagation());

  function updatePlayIcon(){
    icPlay.style.display=player.paused?'':'none';
    icPause.style.display=player.paused?'none':'';
  }
  function togglePlay(){player.paused?player.play().catch(()=>{}):player.pause();}
  btnPlay.onclick=togglePlay;
  player.addEventListener('click',togglePlay);

  // ── Watchdog от "мёртвых" зависаний на длинных видео ──
  // Раньше при обрыве/подвисании сети во время буферизации длинного видео
  // плеер мог зависнуть навсегда без единого признака ошибки. Здесь ловим
  // 'error' и длительный 'waiting' без прогресса и пробуем восстановиться
  // однократным reload с той же позиции; если не помогает — сообщаем.
  //
  // ИСПРАВЛЕНИЕ: раньше таймер перевзводился только по 'waiting' и ждал
  // ровно 15 сек, даже если байты в этот момент реально текли — просто
  // медленно (обычное дело на мобильном Wi-Fi/LTE). Медленное, но РАБОЧЕЕ
  // соединение через 15 сек всё равно попадало под "восстановление":
  // player.load() сбрасывал уже накопленный буфер и качал заново — на
  // медленной сети это создавало порочный круг перезапусков, что и
  // выглядело как "зависание больших файлов на мобиле". Теперь таймер
  // перевзводится ещё и по 'progress' (данные реально идут) — срабатывает,
  // только если за всё окно не пришло вообще ни байта, то есть при
  // настоящем клине. Окно увеличено до 30 сек для мобильных сетей.
  // Восстановление ограничено 2 попытками подряд на одной позиции, дальше —
  // одно сообщение вместо повторяющихся alert'ов.
  let stallTimer=null;
  let lastStallTime=-1;
  let recoverAttempts=0;
  function clearStallTimer(){clearTimeout(stallTimer);stallTimer=null;}
  // ИСПРАВЛЕНИЕ: "видео на миг пропадает и снова появляется, продолжая с
  // того же места" — это и был сам вотчдог, срабатывающий ложно. Условие
  // "30 сек без 'progress'" неверно приравнивалось к "зависанию": если
  // браузер уже накачал большой буфер вперёд, он совершенно нормально
  // перестаёт качать новые байты, пока не доиграет накопленное — 'progress'
  // может не быть долго, а воспроизведение при этом идёт без проблем.
  // Раньше в этот момент всё равно срабатывал player.load() — секундная
  // "пропажа" картинки с последующим возвратом на ту же секунду ровно то,
  // что вы видите. Теперь перед восстановлением явно проверяем реальный
  // запас буфера (player.buffered): если впереди текущей позиции ещё есть
  // добрый запас — это не зависание, а здоровая буферизация, просто
  // перевзводим таймер и ничего не трогаем.
  function bufferedAheadSeconds(){
    try{
      const t=player.currentTime;
      for(let i=0;i<player.buffered.length;i++){
        if(player.buffered.start(i)<=t+0.5 && player.buffered.end(i)>t){
          return player.buffered.end(i)-t;
        }
      }
    }catch(e){}
    return 0;
  }
  function armStallTimer(){
    clearStallTimer();
    stallTimer=setTimeout(()=>{
      if(player.paused||!curVidId)return;
      // ДОБАВЛЕНО: readyState — собственная оценка браузера, может ли он
      // играть дальше прямо сейчас. >=3 (HAVE_FUTURE_DATA) значит браузер
      // сам уверен, что данных достаточно — это надёжнее, чем только
      // вручную парсить player.buffered, и снижает шанс ложной тревоги.
      if(player.readyState>=3||bufferedAheadSeconds()>2){ armStallTimer(); return; } // ложная тревога
      recoverFromStall();
    },30000);
  }
  function recoverFromStall(){
    const t=player.currentTime;
    if(t===lastStallTime){recoverAttempts++;}else{lastStallTime=t;recoverAttempts=1;}
    if(recoverAttempts>2){
      alert('Видео зависло из-за проблем с сетью/сервером. Попробуйте переключить видео заново.');
      recoverAttempts=0;lastStallTime=-1;
      return;
    }
    // ДОБАВЛЕНО: первая попытка — "мягкая", без player.load(). Многие
    // зависания снимаются простым повторным play() (например, пауза из-за
    // политики автовоспроизведения), а полный load() гарантированно даёт
    // видимую чёрную вспышку — оставляем его только на вторую попытку,
    // если мягкая не помогла.
    if(recoverAttempts===1){
      player.play().catch(()=>{});
    }else{
      player.load();
      player.currentTime=t;
      player.play().catch(()=>{});
    }
    armStallTimer();
  }
  player.addEventListener('waiting',armStallTimer);
  player.addEventListener('progress',armStallTimer);
  player.addEventListener('playing',()=>{clearStallTimer();recoverAttempts=0;});
  player.addEventListener('timeupdate',()=>{if(!player.paused)recoverAttempts=0;});
  player.addEventListener('error',()=>{
    // ИСПРАВЛЕНИЕ: "перед проигрыванием говорит что формат неверен и
    // проигрывает" — сама openVid() делает player.src=''; затем
    // player.src=url; чтобы сбросить состояние. Пустой src сам по себе
    // мгновенно вызывает 'error' с кодом 4 ("формат не поддерживается") —
    // ЭТО и ловил обработчик, показывая тревогу за миг до того, как
    // реальное видео преспокойно начинало играть. Вместо мгновенного
    // alert ждём немного и проверяем, не разрешилось ли всё само —
    // так гасятся любые подобные переходные ошибки, а не только эта.
    const code=player.error&&player.error.code;
    if(code===3||code===4){
      setTimeout(()=>{
        if(player.readyState===0 && player.error){
          alert('Этот браузер не может воспроизвести данный файл (не поддерживается формат/кодек). Попробуйте открыть на компьютере или переконвертировать видео.');
        }
      },800);
      return;
    }
    if(!player.paused||curVidId)recoverFromStall();
  });

  player.addEventListener('play',()=>{updatePlayIcon();showControls();});
  player.addEventListener('pause',()=>{updatePlayIcon();pc.classList.add('show');pb.classList.remove('no-cursor');clearTimeout(hideTimer);});

  player.addEventListener('timeupdate',()=>{
    const pct=player.duration?player.currentTime/player.duration*100:0;
    played.style.width=pct+'%';
    dot.style.left=pct+'%';
    timeEl.textContent=`${fmtTime(player.currentTime)} / ${fmtTime(player.duration)}`;
  });
  player.addEventListener('progress',()=>{
    if(player.buffered.length&&player.duration){
      const end=player.buffered.end(player.buffered.length-1);
      buf.style.width=(end/player.duration*100)+'%';
    }
  });

  let seeking=false;
  function seekTo(e){
    const r=progress.getBoundingClientRect();
    const pct=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));
    if(player.duration)player.currentTime=pct*player.duration;
  }
  progress.addEventListener('mousedown',e=>{seeking=true;seekTo(e);});
  window.addEventListener('mousemove',e=>{if(seeking)seekTo(e);});
  window.addEventListener('mouseup',()=>{seeking=false;});
  progress.addEventListener('click',seekTo);

  function updateVolIcon(){
    btnVol.innerHTML = (player.muted||player.volume===0)
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 12A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM19 12c0 1.19-.29 2.31-.8 3.3l1.5 1.5A8.9 8.9 0 0 0 21 12a8.9 8.9 0 0 0-1.3-4.8l-1.5 1.5c.51.99.8 2.11.8 3.3zM3 10v4h4l5 5V5L7 10H3z"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3 10v4h4l5 5V5L7 10H3z"/></svg>';
  }
  btnVol.onclick=()=>{player.muted=!player.muted;updateVolIcon();};
  volSlider.oninput=()=>{player.volume=+volSlider.value;player.muted=player.volume===0;updateVolIcon();};
  player.addEventListener('volumechange',()=>{volSlider.value=player.muted?0:player.volume;updateVolIcon();});

  btnPip.onclick=async()=>{
    try{
      if(document.pictureInPictureElement){await document.exitPictureInPicture();}
      else{await player.requestPictureInPicture();}
    }catch(e){console.warn('PIP не поддерживается',e);}
  };
  if(!('pictureInPictureEnabled' in document))btnPip.style.display='none';

  // ИСПРАВЛЕНИЕ: "не врубается фуллскрин" на мобильных. Раньше здесь был
  // только стандартный document.fullscreenElement / pb.requestFullscreen() —
  // на iOS Safari у произвольных контейнеров (div) Fullscreen API не
  // поддерживается вообще (в отличие от десктопных браузеров), запрос тихо
  // проваливался в .catch(()=>{}) и ничего не происходило. Единственный
  // рабочий способ на iOS — нативный полноэкранный режим самого <video>
  // через webkitEnterFullscreen(). Заодно добавлены вендорные префиксы
  // (webkit/moz/ms) для старых WebKit-браузеров и Android WebView.
  function fsElement(){
    return document.fullscreenElement||document.webkitFullscreenElement||
           document.mozFullScreenElement||document.msFullscreenElement||null;
  }
  function requestFs(el){
    const fn=el.requestFullscreen||el.webkitRequestFullscreen||el.webkitRequestFullScreen||el.mozRequestFullScreen||el.msRequestFullscreen;
    if(fn)return fn.call(el);
    return Promise.reject(new Error('Fullscreen API недоступен для этого элемента'));
  }
  function exitFs(){
    const fn=document.exitFullscreen||document.webkitExitFullscreen||document.webkitCancelFullScreen||document.mozCancelFullScreen||document.msExitFullscreen;
    if(fn)return fn.call(document);
  }
  btnFs.onclick=()=>{
    if(fsElement()){exitFs();return;}
    requestFs(pb).catch(()=>{
      // Фолбэк для iOS Safari — фуллскрин только у самого <video>.
      if(typeof player.webkitEnterFullscreen==='function'){player.webkitEnterFullscreen();}
    });
  };

  document.addEventListener('keydown',e=>{
    if(!document.getElementById('vp').classList.contains('on'))return;
    if(['INPUT','TEXTAREA'].includes(document.activeElement.tagName))return;
    if(e.code==='Space'){e.preventDefault();togglePlay();showControls();}
    else if(e.code==='ArrowRight'){player.currentTime=Math.min(player.duration||0,player.currentTime+5);showControls();}
    else if(e.code==='ArrowLeft'){player.currentTime=Math.max(0,player.currentTime-5);showControls();}
    else if(e.code==='KeyF'){btnFs.click();}
    else if(e.code==='KeyM'){btnVol.click();}
  });

  updatePlayIcon();updateVolIcon();
  showControls();
}

// Универсальное обновление текущего представления (без сброса навигации)
async function refreshCurrentView(){
  if(curPage==='music'){
    if(MS.mode==='artist_page'&&MS.artist){
      const all=await buildAllTracks();renderArtistPage(MS.artist,all);
    }else{
      renderMusicPage(MS.mode,MS.artist,MS.album);
    }
  }else if(curPage==='downloader'){
    // ничего
  }else{
    renderPage();
  }
}

function initEvents(){
  document.getElementById('exportBtn').onclick=exportJson;
  document.getElementById('importBtn').onclick=()=>document.getElementById('jsonInput').click();
  document.getElementById('jsonInput').onchange=async e=>{if(e.target.files.length){await importJson(e.target.files[0]);e.target.value='';}};
  document.getElementById('regenerateThumbsBtn').onclick=regenAll;
 
  document.getElementById('settingsBtn').onclick=()=>{
    document.getElementById('toggleDynCover').checked=dynCover;
    document.getElementById('toggleAnimCovers').checked=animCoversEnabled;
    buildJson().then(d=>{document.getElementById('jsonPreview').textContent=JSON.stringify(d,null,2);});
    document.getElementById('setMo').classList.add('on');
  };
 
  document.getElementById('searchBtn').onclick=()=>{
    const q=document.getElementById('searchIn').value.trim();
    if(curPage==='music')renderMusicPage(MS.mode,MS.artist,MS.album,q);
    else if(curPage==='downloader'){}
    else renderPage();
  };
 
  document.getElementById('logoBtn').onclick=()=>resetApp(false);
 
  document.getElementById('cmtBtn').onclick=addCmt;
  document.getElementById('cmtIn').addEventListener('keypress',e=>{if(e.key==='Enter')addCmt();});
 
  const player=document.getElementById('player');
  player.addEventListener('ended',showEnd);
  player.addEventListener('play',()=>document.getElementById('endScreen').classList.remove('show'));
  player.addEventListener('seeked',()=>{if(player.currentTime<player.duration)document.getElementById('endScreen').classList.remove('show');});
 
  document.querySelectorAll('.si').forEach(el => {
    el.addEventListener('click', () => {
      const page = el.dataset.p;
      if (!page) return;
 
      document.querySelectorAll('.si,.snav').forEach(e => e.classList.remove('on'));
      el.classList.add('on');
 
      curPage = page;
 
      document.getElementById('mainC').style.display = (page === 'home' || page === 'vertical' || page === 'history') ? 'block' : 'none';
      if (curVidId) {
        const p = document.getElementById('player');
        p.pause(); p.src = '';
        document.getElementById('endScreen').classList.remove('show');
        curVidId = null;
        setVideoUrl(null); // ДОБАВЛЕНО: очищаем ссылку при закрытии видео
      }
      document.getElementById('vp').classList.remove('on');
      document.getElementById('musicPage').classList.toggle('on', page === 'music');
      document.getElementById('dlPage').classList.toggle('on', page === 'downloader');
 
      if (page === 'music') {
        showMusicPage();
      } else if (page === 'downloader') {
        showDlPage();
      } else if (page === 'vertical') {
        openShortsFeed(); // ДОБАВЛЕНО: полноэкранная лента вместо сетки
      } else {
        renderPage();
      }
    });
  });
 
  document.querySelectorAll('.tab').forEach(el=>{
    el.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.remove('on'));el.classList.add('on');curTab=el.dataset.f;videoPage=0;renderPage();});
  });
 
  document.getElementById('setMo').addEventListener('click',e=>{if(e.target===e.currentTarget)e.target.classList.remove('on');});
  document.getElementById('closeModal').onclick=()=>document.getElementById('setMo').classList.remove('on');
  document.getElementById('toggleDynCover').addEventListener('change',e=>{
    dynCover=e.target.checked;localStorage.setItem('ot_dyn_cover',dynCover?'1':'0');
    if(curPage==='music'&&MP.trackId){resolveTrackObj(MP.trackId).then(t=>updateBar(t));}
  });
  document.getElementById('toggleAnimCovers').addEventListener('change',async e=>{
    animCoversEnabled=e.target.checked;localStorage.setItem('ot_anim_covers',animCoversEnabled?'1':'0');
    if(animCoversEnabled){animCoversCacheAt=0;await ensureAnimCoversCache();}
    if(curPage==='music'&&MP.trackId){const t=await resolveTrackObj(MP.trackId);updateBar(t);syncAnimCovers();}
  });
  document.getElementById('manageAnimCoversBtn').onclick=openAnimCoversModal;
  document.getElementById('acmClose').onclick=closeAnimCoversModal;
  document.getElementById('animCoversMo').addEventListener('click',e=>{if(e.target===e.currentTarget)closeAnimCoversModal();});
  document.getElementById('acmSearch').addEventListener('input',e=>{renderAcmList(e.target.value.trim());});
 
  document.getElementById('clearBtn').onclick=async()=>{
    if(!confirm('Удалить ВСЕ данные?'))return;
    await dbClear('videos');await dbClear('handles');await dbClear('tracks');
    VS.FILES.clear();VS.RAM.clear();TC.clear();dirHandle=null;resetApp(false);
  };
 
  document.getElementById('mbarTab').onclick=toggleMbar;
  document.getElementById('mbarTab').innerHTML=ICONS.note; // ДОБАВЛЕНО: переопределяем ♪ из HTML на SVG
}
 
function initSearch(){
  const inp = document.getElementById('searchIn');
  
  inp.addEventListener('input', () => {
    const q = inp.value.trim();
    
    if (curPage === 'music') {
      if (q) {
        renderMusicPage('tracks_all', null, null, q);
      } else {
        if (MS.artist && MS.album) {
          renderMusicPage('tracks', MS.artist, MS.album);
        } else if (MS.artist) {
          renderMusicPage('albums', MS.artist);
        } else {
          renderMusicPage('artists');
        }
      }
    } else if (curPage !== 'downloader') {
      videoPage=0;renderPage();
    }
  });
 
  inp.addEventListener('keypress', e => {
    if (e.key !== 'Enter') return;
    const q = inp.value.trim();
    if (curPage === 'music') {
      renderMusicPage(q ? 'tracks_all' : MS.mode, MS.artist, MS.album, q);
    } else if (curPage !== 'downloader') {
      videoPage=0;renderPage();
    }
  });
}
 
 
// ══════════════════════════════════════════════════════════════
// БЛОК 5: МУЗЫКАЛЬНЫЙ МОДУЛЬ (ID3, плеер, библиотека, панель трека, эквалайзер)
// ══════════════════════════════════════════════════════════════
const MusicStore={FILES:new Map(),add(id,f){this.FILES.set(id,f);},get(id){return this.FILES.get(id)||null;},has(id){return this.FILES.has(id);}};
const coverCache=new Map();
const MAX_COVER_CACHE=40;

function getCover(t) {
  if (!t) return null;
  if (t.coverUrl) return t.coverUrl.startsWith('/') ? (SERVER_API + t.coverUrl) : t.coverUrl;
  if (t.coverData && t.coverData.byteLength) {
    if (coverCache.has(t.id)) return coverCache.get(t.id);
    if (coverCache.size >= MAX_COVER_CACHE) {
      const firstKey = coverCache.keys().next().value;
      const oldUrl = coverCache.get(firstKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      coverCache.delete(firstKey);
    }
    try {
      const u = URL.createObjectURL(new Blob([t.coverData], { type: t.coverMime || 'image/jpeg' }));
      coverCache.set(t.id, u);
      return u;
    } catch(e) { return null; }
  }
  return null;
}

function getAlbumCover(tracks) {
  if (!tracks || !tracks.length) return null;
  const sorted = [...tracks].sort((a, b) => effectiveTrackNumber(a) - effectiveTrackNumber(b));
  for (const t of sorted) {
    const cu = getCover(t);
    if (cu) return cu;
  }
  return null;
}

const streamCoverCache = new Map();
async function fetchCoverFromStream(streamUrl) {
  if (!streamUrl) return null;
  if (streamCoverCache.has(streamUrl)) return streamCoverCache.get(streamUrl);
  try {
    const res = await fetchWithTimeout(streamUrl, { headers: { Range: 'bytes=0-1048575' } }, 10000);
    if (!res.ok && res.status !== 206) {
      console.warn('[cover] сервер отказал', streamUrl, res.status);
      streamCoverCache.set(streamUrl, null); return null;
    }
    const blob = await res.blob();
    const file = new File([blob], 'chunk.mp3', { type: blob.type || 'audio/mpeg' });
    const tags = await parseID3(file);
    if (tags.coverData && tags.coverData.byteLength) {
      const u = URL.createObjectURL(new Blob([tags.coverData], { type: tags.coverMime || 'image/jpeg' }));
      streamCoverCache.set(streamUrl, u);
      console.log('[cover] найдена обложка в ID3', streamUrl);
      return u;
    }
    console.warn('[cover] ID3 без обложки (APIC) в первом мегабайте', streamUrl);
    streamCoverCache.set(streamUrl, null);
    return null;
  } catch (e) {
    console.warn('[cover] ошибка запроса', streamUrl, e);
    streamCoverCache.set(streamUrl, null);
    return null;
  }
}

async function getAlbumCoverAsync(tracks) {
  if (!tracks || !tracks.length) return null;
  const sorted = [...tracks].sort((a, b) => effectiveTrackNumber(a) - effectiveTrackNumber(b));
  for (const t of sorted) {
    const cu = getCover(t);
    if (cu) return cu;
  }
  console.log('[cover] обложек нет ни у одного трека, пробуем вытянуть из потока', sorted.map(t=>({id:t.id,isServer:t.isServer,streamUrl:t.streamUrl})));
  for (const t of sorted) {
    if (t.isServer && t.streamUrl) {
      const cu = await fetchCoverFromStream(t.streamUrl);
      if (cu) return cu;
    }
  }
  return null;
}

function remUnsync(d){const o=new Uint8Array(d.length);let j=0;for(let i=0;i<d.length;i++){if(d[i]===0xFF&&i+1<d.length&&d[i+1]===0x00){o[j++]=0xFF;i++;}else o[j++]=d[i];}return o.slice(0,j);}
function readStr(d,enc){try{if(enc===1||enc===2){const le=d.length>=2&&d[0]===0xFF&&d[1]===0xFE;const be=!le&&d.length>=2&&d[0]===0xFE&&d[1]===0xFF;return new TextDecoder(le?'utf-16le':'utf-16be').decode(d.slice(le||be?2:0)).replace(/\0/g,'');}return(enc===3?new TextDecoder('utf-8'):new TextDecoder('iso-8859-1')).decode(d).replace(/\0/g,'');}catch(e){return'';}}
function gMime(b){if(b[0]===0xFF&&b[1]===0xD8)return'image/jpeg';if(b[0]===0x89&&b[1]===0x50)return'image/png';return'image/jpeg';}
async function parseID3(file){
  const r={title:null,artist:null,album:null,trackNumber:null,coverData:null,coverMime:null};
  try{
    const hb=await file.slice(0,10).arrayBuffer();const h=new Uint8Array(hb);
    if(!(h[0]===0x49&&h[1]===0x44&&h[2]===0x33))return r;
    const ver=h[3];const flags=h[5];const hasU=!!(flags&0x80);const hasE=!!(flags&0x40);
    const ss=(b0,b1,b2,b3)=>((b0&0x7f)<<21)|((b1&0x7f)<<14)|((b2&0x7f)<<7)|(b3&0x7f);
    const tagSz=ss(h[6],h[7],h[8],h[9]);
    const fb=await file.slice(0,Math.min(10+tagSz,5*1024*1024)).arrayBuffer();
    let data=new Uint8Array(fb);let off=10;
    if(hasE){let es=ver>=4?ss(data[off],data[off+1],data[off+2],data[off+3]):((data[off]<<24)|(data[off+1]<<16)|(data[off+2]<<8)|data[off+3]);off+=es+4;}
    const end=Math.min(10+tagSz,data.length);let raw=data.slice(off,end);if(hasU)raw=remUnsync(raw);
    const dl=new TextDecoder('iso-8859-1');let pos=0;
    while(pos<raw.length-10){
      const id=String.fromCharCode(raw[pos],raw[pos+1],raw[pos+2],raw[pos+3]);if(id.charCodeAt(0)===0)break;
      let sz=ver>=4?ss(raw[pos+4],raw[pos+5],raw[pos+6],raw[pos+7]):((raw[pos+4]<<24)|(raw[pos+5]<<16)|(raw[pos+6]<<8)|raw[pos+7]);
      if(sz<=0||pos+10+sz>raw.length)break;
      const fd=raw.slice(pos+10,pos+10+sz);const enc=fd[0]||0;
      if(id==='TIT2'&&!r.title)r.title=readStr(fd.slice(1),enc);
      else if(id==='TPE1'&&!r.artist)r.artist=readStr(fd.slice(1),enc);
      else if(id==='TALB'&&!r.album)r.album=readStr(fd.slice(1),enc);
      else if((id==='TRCK'||id==='TPOS')&&r.trackNumber===null){const n=parseInt(readStr(fd.slice(1),enc).split('/')[0]);if(!isNaN(n))r.trackNumber=n;}
      else if((id==='APIC'||id==='PIC')&&!r.coverData){let p=1;let ms=p;while(p<fd.length&&fd[p]!==0)p++;let mime=dl.decode(fd.slice(ms,p));p++;if(id==='APIC'){p++;while(p<fd.length&&fd[p]!==0)p++;p++;}if(p<fd.length){r.coverData=new Uint8Array(fd.slice(p)).buffer.slice(0);r.coverMime=(mime&&mime.startsWith('image/'))?mime:gMime(new Uint8Array(r.coverData));}}
      pos+=10+sz;
    }
  }catch(e){}return r;
}
 
const MP={audio:new Audio(),trackId:null,queue:[],queueIdx:-1,shuffle:false,loop:false,shuffled:[],blobUrl:null};
MP.audio.crossOrigin='anonymous';
MP.audio.volume=0.8;
const MS={mode:'artists',artist:null,album:null};
function mFmt(s){if(!s||isNaN(s))return'0:00';return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');}

function updateBar(track){
  if (!track) return;
  document.getElementById('mbarTitle').textContent = track.title || track.name || '—';
  document.getElementById('mbarArtist').textContent = track.artist || track.album || '—';
  const art = document.getElementById('mbarArt');
  const cu = getCover(track);

  // Бар плеера — только статичная обложка (анимация в баре отключена)
  {
    const ph = `<div class="mbar-art-ph"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div>`;
    art.innerHTML = cu
      ? `<img src="${cu}" alt="" onerror="this.parentElement.innerHTML='${ph.replace(/'/g, "\\'")}'"`
      : ph;
  }

  // Динамическая обложка в панели — анимация ТЕКУЩЕГО ТРЕКА при проигрывании
  if (dynCover) {
    const panel = document.getElementById('trackPanel');
    if (panel?.classList.contains('show')) {
      const cw = document.getElementById('trackPanelInner')?.querySelector('.tp-cover-wrap');
      if (cw) {
        if (animCoversEnabled && track.animCoverUrl) {
          const acUrl2 = track.animCoverUrl.startsWith('/') ? (SERVER_API + track.animCoverUrl) : track.animCoverUrl;
          // Не перезапускаем анимацию если уже играет та же самая
          const existingV = cw.querySelector('video.anim-cover');
          const existingSrc = existingV ? (existingV.src || existingV.getAttribute('src') || '') : '';
          const isSameAnim = existingSrc && (existingSrc === acUrl2 || existingSrc.split('?')[0] === acUrl2.split('?')[0]);
          if (!isSameAnim) {
            cw.innerHTML = animCoverHtml(acUrl2, track.animCoverType, true);
            const v = cw.querySelector('video.anim-cover');
            if (v && !MP.audio.paused) v.play().catch(() => {});
          }
          // Если та же анимация — просто убеждаемся что она играет/паузит в такт аудио
        } else if (cu) {
          // ИСПРАВЛЕНИЕ: "в случайной подборке анимированные обложки не
          // исчезают". Правило "не заменять анимацию статичной картинкой"
          // верно ТОЛЬКО для настоящего альбома (там анимация — обложка
          // всего альбома, логично не мигать ею между треками). В
          // сгенерированной подборке (tpIsGeneratedMix) треки — из разных
          // альбомов/исполнителей, и анимация предыдущего трека не имеет
          // отношения к текущему — её нужно честно менять на каждом треке.
          if (tpIsGeneratedMix || !cw.querySelector('.anim-cover')) {
            const existingImg = cw.querySelector('img.track-panel-cover');
            if (!existingImg || existingImg.src !== cu) {
              cw.innerHTML = `<img class="track-panel-cover" src="${cu}" alt="">`;
            }
          }
        } else {
          // ИСПРАВЛЕНИЕ: тот же принцип — если у трека вообще нет обложки
          // (ни анимированной, ни статичной), в подборке нужно честно
          // показать заглушку, а не оставлять чужую анимацию с прошлого
          // трека висеть на экране.
          if (tpIsGeneratedMix || (!cw.querySelector('.track-panel-cover-ph') && !cw.querySelector('.anim-cover'))) {
            cw.innerHTML = `<div class="track-panel-cover-ph"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#444" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg></div>`;
          }
        }
      }
    }
  }
  syncAnimCovers();
}

// ─── ЛАЙКИ ТРЕКОВ ────────────────────────────────────────────
// ДОБАВЛЕНО: лайки теперь привязаны к аккаунту (backend /library/likes),
// а не только к браузеру. Раньше состояние лайка жило исключительно в
// localStorage/IndexedDB — при заходе с другого браузера или устройства
// под тем же логином лайки "пропадали". localStorage здесь оставлен как
// оффлайн-кэш (чтобы UI мгновенно откликался и работал без сервера),
// но источником истины при наличии сервера и логина является аккаунт.
const TRACK_LIKES_KEY='ot_track_likes';
function loadTrackLikes(){try{return JSON.parse(localStorage.getItem(TRACK_LIKES_KEY)||'{}');}catch(e){return{};}}
function saveTrackLikes(o){try{localStorage.setItem(TRACK_LIKES_KEY,JSON.stringify(o));}catch(e){}}
let trackLikesCache=loadTrackLikes();

function getTrackLikeStateSync(id){return trackLikesCache[id]||0;}

// Подтягивает лайки из аккаунта на сервере и подмешивает их в локальный
// кэш (аккаунт — источник истины, если сервер доступен и есть логин).
// Вызывается один раз при старте (см. init()).
async function hydrateLikesFromAccount(){
 if(!serverOnline)return;
 try{
 const headers=window.owntubeAuthHeader?window.owntubeAuthHeader():{};
 if(!headers.Authorization)return;
 const res=await fetch(`${SERVER_API}/library/likes`,{headers});
 if(!res.ok)return;
 const data=await res.json();
 const music=(data&&data.likes&&data.likes.music)||{};
 for(const id in music){trackLikesCache[id]=music[id];}
 saveTrackLikes(trackLikesCache);
 }catch(e){console.warn('Не удалось загрузить лайки аккаунта:',e.message);}
}

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: плейлисты. Хранятся на сервере, привязаны к аккаунту (см.
// backend /library/playlists). playlistsCache — локальное зеркало для
// синхронного рендера, обновляется после каждой операции.
// ══════════════════════════════════════════════════════════════
let playlistsCache = {};

async function hydratePlaylistsFromAccount(){
  if(!serverOnline)return;
  try{
    const headers=window.owntubeAuthHeader?window.owntubeAuthHeader():{};
    // ИСПРАВЛЕНИЕ: без авторизации кэш надо ПОЧИСТИТЬ, а не просто
    // пропустить загрузку — иначе после выхода из аккаунта на странице
    // плейлистов продолжали отображаться чужие плейлисты из кэша.
    if(!headers.Authorization){playlistsCache={};return;}
    const res=await fetch(`${SERVER_API}/library/playlists`,{headers});
    if(!res.ok)return;
    const data=await res.json();
    playlistsCache=(data&&data.playlists)||{};
  }catch(e){console.warn('Не удалось загрузить плейлисты аккаунта:',e.message);}
}

async function createPlaylistOnAccount(name){
  const headers=window.owntubeAuthHeader?window.owntubeAuthHeader():{};
  if(!headers.Authorization){alert('Войдите в аккаунт, чтобы создавать плейлисты.');return null;}
  try{
    const res=await fetch(`${SERVER_API}/library/playlists`,{
      method:'POST',headers:{'Content-Type':'application/json',...headers},
      body:JSON.stringify({name})
    });
    const data=await res.json();
    if(!res.ok){alert(data.error||'Не удалось создать плейлист');return null;}
    playlistsCache[data.playlist.id]=data.playlist;
    return data.playlist;
  }catch(e){alert('Сервер недоступен');return null;}
}

async function deletePlaylistOnAccount(id){
  const headers=window.owntubeAuthHeader?window.owntubeAuthHeader():{};
  try{
    const res=await fetch(`${SERVER_API}/library/playlists/${encodeURIComponent(id)}`,{method:'DELETE',headers});
    if(res.ok)delete playlistsCache[id];
    return res.ok;
  }catch(e){return false;}
}

async function renamePlaylistOnAccount(id,name){
  const headers=window.owntubeAuthHeader?window.owntubeAuthHeader():{};
  try{
    const res=await fetch(`${SERVER_API}/library/playlists/${encodeURIComponent(id)}`,{
      method:'PATCH',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({name})
    });
    const data=await res.json();
    if(res.ok)playlistsCache[id]=data.playlist;
    return res.ok;
  }catch(e){return false;}
}

async function togglePlaylistTrack(playlistId,trackId,add){
  const headers=window.owntubeAuthHeader?window.owntubeAuthHeader():{};
  if(!headers.Authorization){alert('Войдите в аккаунт, чтобы управлять плейлистами.');return false;}
  try{
    const res=await fetch(`${SERVER_API}/library/playlists/${encodeURIComponent(playlistId)}/tracks`,{
      method:'POST',headers:{'Content-Type':'application/json',...headers},
      body:JSON.stringify({action:add?'add':'remove',trackId})
    });
    const data=await res.json();
    if(res.ok)playlistsCache[playlistId]=data.playlist;
    return res.ok;
  }catch(e){return false;}
}

async function getTrackLikeState(track){
 if(!track)return 0;
 if(trackLikesCache[track.id]!==undefined)return trackLikesCache[track.id];
 if(!track.isServer){
 try{const rec=await dbGet('tracks',track.id);if(rec&&rec.likeState){trackLikesCache[track.id]=rec.likeState;return rec.likeState;}}catch(e){}
 }
 return 0;
}
async function setTrackLikeState(track,state){
 if(!track)return;
 trackLikesCache[track.id]=state;saveTrackLikes(trackLikesCache);
 if(!track.isServer){
 try{const rec=await dbGet('tracks',track.id);if(rec){rec.likeState=state;await dbPut('tracks',rec);}}catch(e){}
 }
 // Синхронизация с аккаунтом на сервере — лайки привязаны к аккаунту,
 // а не к конкретному браузеру.
 try{
 const headers=window.owntubeAuthHeader?window.owntubeAuthHeader():{};
 if(serverOnline&&headers.Authorization){
 await fetch(`${SERVER_API}/library/likes`,{
 method:'POST',
 headers:{'Content-Type':'application/json',...headers},
 body:JSON.stringify({type:'music',id:track.id,state})
 });
 }
 }catch(e){console.warn('Не удалось сохранить лайк на сервере:',e.message);}
}
function refreshTrackCardLikeUI(id){
 document.querySelectorAll(`.mc[data-id="${id}"] .mc-like-btn`).forEach(btn=>{
 const st=getTrackLikeStateSync(id);
 btn.classList.toggle('liked',st===1);btn.classList.toggle('disliked',st===-1);
 btn.innerHTML=st===1?ICONS.likeFilled:(st===-1?ICONS.dislikeFilled:ICONS.like);
 });
 document.querySelectorAll(`#tpTrackList .tp-track[data-tid="${id}"]`).forEach(el=>{
 el.classList.toggle('liked',getTrackLikeStateSync(id)===1);
 });
}
async function updateLikeButtons(track){
 const state=await getTrackLikeState(track);
 const likeBtn=document.getElementById('mLike');
 const dislikeBtn=document.getElementById('mDislike');
 if(likeBtn){likeBtn.classList.toggle('liked',state===1);likeBtn.innerHTML=state===1?ICONS.likeFilled:ICONS.like;}
 if(dislikeBtn){dislikeBtn.classList.toggle('disliked',state===-1);dislikeBtn.innerHTML=state===-1?ICONS.dislikeFilled:ICONS.dislike;}
}
async function resolveTrackObj(id){
  const track = (await dbGet('tracks',id)) || serverMusicMap.get(id) || {id,isServer:true};
  // Обогащаем локальный трек anim-данными из серверного мёржа
  if(track && !track.animCoverUrl){
    const ad=localAnimMap.get(id);
    if(ad){track.animCoverUrl=ad.animCoverUrl;track.animCoverType=ad.animCoverType;}
    else{
      const srv=serverMusicMap.get(id);
      if(srv&&srv.animCoverUrl){track.animCoverUrl=srv.animCoverUrl;track.animCoverType=srv.animCoverType;}
    }
  }
  // Клиентский матчинг — загрузка по требованию
  if (track && !track.animCoverUrl && animCoversEnabled) {
    if (!animCoversCache || !animCoversCache.length) await ensureAnimCoversCache();
    if (animCoversCache && animCoversCache.length) {
      const m = matchAnimForTrack(track);
      if (m) {
        track.animCoverUrl = m.animCoverUrl;
        track.animCoverType = m.animCoverType;
        localAnimMap.set(id, { animCoverUrl: m.animCoverUrl, animCoverType: m.animCoverType });
      }
    }
  }
  return track;
}
// ─── КОНЕЦ БЛОКА ЛАЙКОВ ─────────────────────────────────────

// 4.5 – новая mPlay с полным fallback и проверкой HEAD
async function mPlay(id) {
  let track = await dbGet('tracks', id);
  let file = MusicStore.get(id);
  let audioSrc;

  if (file && !file.isServer) {
    if (MP.blobUrl) { URL.revokeObjectURL(MP.blobUrl); MP.blobUrl = null; }
    try {
      audioSrc = URL.createObjectURL(file);
      MP.blobUrl = audioSrc;
    } catch(e) {
      alert('Не удалось открыть файл');
      return;
    }
  } else if (file && file.isServer) {
    audioSrc = file.streamUrl;
    track = track || serverMusicMap.get(id) || {
      id, title: file.name, artist: '—', album: '', coverUrl: file.coverUrl || null
    };
  } else {
    const serverItem = serverMusicMap.get(id);
    if (serverItem) {
      audioSrc = serverItem.streamUrl;
      track = track || {
        id, title: serverItem.title, artist: serverItem.artist || '—',
        album: serverItem.album || '', coverUrl: serverItem.coverUrl || null
      };
    } else if (localFallbackStreamUrl.has(id)) {
      audioSrc = localFallbackStreamUrl.get(id);
    } else if (track && track.relativePath && serverOnline) {
      const url = `${SERVER_API}/stream/music/${encodeURIComponent(track.relativePath).replace(/%2F/g, '/')}`;
      try {
        const check = await fetchWithTimeout(url, { method: 'HEAD' }, 3000);
        if (check.ok) audioSrc = url;
      } catch(e) {}
    }
  }

  if (!audioSrc) {
    alert('Трек не найден. Переподключите папку с музыкой или проверьте сервер.');
    return;
  }
  if (!track) track = { id, title: 'Неизвестный трек', artist: '—', album: '', coverUrl: null };

  // Обогащаем трек anim-данными из localAnimMap / serverMusicMap + клиентский матчинг
  if(!track.animCoverUrl){
    const ad=localAnimMap.get(id);
    if(ad){track.animCoverUrl=ad.animCoverUrl;track.animCoverType=ad.animCoverType;}
    else{
      const srv=serverMusicMap.get(id);if(srv&&srv.animCoverUrl){track.animCoverUrl=srv.animCoverUrl;track.animCoverType=srv.animCoverType;}
      else if(animCoversEnabled){
        if(!animCoversCache||!animCoversCache.length) await ensureAnimCoversCache();
        if(animCoversCache&&animCoversCache.length){
        const m=matchAnimForTrack(track);
        if(m){track.animCoverUrl=m.animCoverUrl;track.animCoverType=m.animCoverType;localAnimMap.set(id,{animCoverUrl:m.animCoverUrl,animCoverType:m.animCoverType});}}
      }
    }
  }

  MP.audio.src = audioSrc;
  MP.audio.load();
  MP.trackId = id;
  // ИСПРАВЛЕНИЕ: метаданные Media Session теперь выставляются ДО play(),
  // а не после. iOS Safari решает, разрешать ли фоновое аудио, в момент
  // самого вызова play() внутри пользовательского жеста — если метаданных
  // ещё нет, сессия может не засчитаться как "настоящий" медиаплеер.
  updateMediaSession(track);
  MP.audio.play().catch(e => console.warn('play() rejected:', e));
  // Нормализация — запускаем асинхронно, не блокируем воспроизведение
  applyNormalization(audioSrc, track);

  const qIdx = MP.queue.indexOf(id);
  if (qIdx !== -1) MP.queueIdx = qIdx;

  updateBar(track);
  updateLikeButtons(track);
  setIcon(document.getElementById('mPlay'), 'pause');
  showMbar();
  hlTrack(id);
  refreshPlayingCards(id);
  playAnimCovers();
}

function refreshPlayingCards(id){
  document.querySelectorAll('.mc').forEach(card=>{
    const isCurrent=card.dataset.id===id;
    card.classList.toggle('playing',isCurrent);
    const ov=card.querySelector('.mc-play-ov span');
    if(ov) ov.innerHTML=ICONS[(isCurrent&&!MP.audio.paused)?'pause':'play'];
  });
}
function pauseAnimCovers(){document.querySelectorAll('.tp-cover-wrap video.anim-cover').forEach(v=>v.pause());}
function playAnimCovers(){
  // Анимация в панели играет только если текущий трек из того же альбома
  const shouldPlay = _tpTrackInPanel();
  document.querySelectorAll('.tp-cover-wrap video.anim-cover').forEach(v=>{
    if(shouldPlay) v.play().catch(()=>{});
    else v.pause();
  });
}
function _tpTrackInPanel(){
  if(!tpAlbum || !MP.trackId) return false;
  // Раньше здесь было сравнение "artist|album" строк для серверных треков,
  // но t.album у трека и albumFilter, из которого строился tpAlbum, могли
  // отличаться (trim, регистр, пустая строка vs 'Без альбома') — из-за этого
  // сравнение почти всегда проваливалось и анимация не запускалась.
  // Список #tpTrackList всегда содержит data-tid для всех треков текущей
  // панели (локальных и серверных), поэтому надёжнее проверять через DOM.
  return !!document.querySelector(`#tpTrackList .tp-track[data-tid="${MP.trackId}"]`);
}
function syncAnimCovers(){
  const sel='.tp-cover-wrap video.anim-cover';
  const canPlay = !MP.audio.paused && _tpTrackInPanel();
  document.querySelectorAll(sel).forEach(v=>{if(canPlay)v.play().catch(()=>{});else v.pause();});
}

function mPause(){MP.audio.pause();setIcon(document.getElementById('mPlay'),'play');pauseAnimCovers();refreshPlayingCards(MP.trackId);}
async function mNext(){
  const q=MP.shuffle?MP.shuffled:MP.queue;if(!q.length)return;
  let idx=MP.queueIdx+1;
  if(idx>=q.length){MP.audio.pause();setIcon(document.getElementById('mPlay'),'play');return;}
  MP.queueIdx=idx;openTrackPanelIfLoaded();await mPlay(q[idx]);
}
async function mPrev(){
  const q=MP.shuffle?MP.shuffled:MP.queue;if(!q.length)return;
  let idx=MP.queueIdx-1;if(idx<0)idx=q.length-1;
  MP.queueIdx=idx;openTrackPanelIfLoaded();await mPlay(q[idx]);
}
function openTrackPanelIfLoaded(){const panel=document.getElementById('trackPanel');if(panel.classList.contains('show')&&panel.classList.contains('collapsed')){panel.classList.remove('collapsed');tpVisible=true;}}
function fisherYates(arr){const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function mShuffleArr(arr){return fisherYates(arr);}

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: Media Session API — чтобы музыка не обрывалась при
// блокировке экрана/сворачивании браузера на телефоне.
//
// Диагноз: в коде нигде не было explicit-паузы по visibilitychange/blur —
// значит воспроизведение останавливала сама ОС/браузер, а не приложение.
// Мобильные браузеры (и Android, и iOS) считают вкладку без Media Session
// "обычной вкладкой" и вправе прибить её аудио-поток при блокировке
// экрана ради экономии батареи. Media Session API — это официальный
// способ сказать системе "это легитимный фоновый плеер": он даёт
// элементы управления на экране блокировки/в шторке уведомлений и
// заметно снижает шанс, что система оборвёт воспроизведение.
// ══════════════════════════════════════════════════════════════
function updateMediaSession(track){
  if(!('mediaSession' in navigator))return;
  try{
    const artUrl=track.coverUrl?(track.coverUrl.startsWith('http')?track.coverUrl:SERVER_API+track.coverUrl):null;
    navigator.mediaSession.metadata=new MediaMetadata({
      title: track.title||track.name||'Без названия',
      artist: track.artist||'—',
      album: track.album||'',
      artwork: artUrl?[{src:artUrl,sizes:'512x512',type:'image/jpeg'}]:[]
    });
    navigator.mediaSession.playbackState='playing';
  }catch(e){console.warn('[mediaSession] не удалось обновить метаданные:',e.message);}
}
let mediaSessionHandlersReady=false;
function setupMediaSessionHandlers(){
  if(!('mediaSession' in navigator)||mediaSessionHandlersReady)return;
  mediaSessionHandlersReady=true;
  try{
    navigator.mediaSession.setActionHandler('play',()=>{
      // ДОБАВЛЕНО: "не останавливается, но звука нет" — MP.audio всегда
      // проходит через AudioContext (см. initEQ/applyNormalization для
      // нормализации громкости). iOS подвешивает AudioContext при уходе
      // в фон/блокировке экрана — сам <audio> продолжает считать, что
      // играет (paused=false), а реального звука на выходе через
      // подвешенный контекст нет. Тап "play" на экране блокировки — это
      // легитимный пользовательский жест, самое надёжное место, чтобы
      // попробовать разбудить контекст.
      if(typeof aCtx!=='undefined'&&aCtx&&aCtx.state==='suspended')aCtx.resume().catch(()=>{});
      MP.audio.play().catch(()=>{});
    });
    navigator.mediaSession.setActionHandler('pause',()=>mPause());
    navigator.mediaSession.setActionHandler('previoustrack',()=>mPrev());
    navigator.mediaSession.setActionHandler('nexttrack',()=>mNext());
    navigator.mediaSession.setActionHandler('seekto',(d)=>{if(d.seekTime!=null)MP.audio.currentTime=d.seekTime;});
  }catch(e){console.warn('[mediaSession] действия недоступны в этом браузере:',e.message);}

  // ДОБАВЛЕНО: MP.audio создавался как new Audio() и никогда не вставлялся
  // в реальный DOM — это известная тонкость именно для iOS: медиа-элемент
  // вне живого дерева документа может ненадёжно передаваться в системную
  // медиа-сессию при уходе в фон/блокировке экрана. Прикрепляем его к
  // документу (визуально за пределами экрана, не display:none — некоторые
  // реализации агрессивнее ужимают/приостанавливают именно скрытые через
  // display:none медиаэлементы ради экономии энергии).
  if(!MP.audio.isConnected){
    MP.audio.style.cssText='position:fixed;left:-9999px;top:-9999px;width:0;height:0;opacity:0;pointer-events:none;';
    document.body.appendChild(MP.audio);
  }

  // ДОБАВЛЕНО: заново выставляем состояние Media Session ровно в момент
  // ухода страницы в фон (блокировка экрана/сворачивание) — именно в эту
  // секунду iOS решает, отдавать ли странице привилегию фонового аудио.
  // "Освежаем" метаданные и playbackState на случай, если между стартом
  // трека и уходом в фон прошло много времени и состояние протухло.
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='hidden'&&!MP.audio.paused&&'mediaSession' in navigator){
      try{
        navigator.mediaSession.playbackState='playing';
        if(navigator.mediaSession.metadata){
          // Пересоздаём тот же объект метаданных — некоторые версии WebKit
          // требуют "свежего" MediaMetadata, а не переиспользованного.
          navigator.mediaSession.metadata=new MediaMetadata({
            title:navigator.mediaSession.metadata.title,
            artist:navigator.mediaSession.metadata.artist,
            album:navigator.mediaSession.metadata.album,
            artwork:navigator.mediaSession.metadata.artwork,
          });
        }
      }catch(e){console.warn('[mediaSession] не удалось освежить состояние при сворачивании:',e.message);}
    }
    // ДОБАВЛЕНО: возврат из фона — самый ранний надёжный момент вернуть
    // звук. Пока страница в фоне/экран заблокирован, AudioContext обычно
    // не разбудить (iOS требует активный передний план/жест), поэтому
    // звук мог молчать всё это время, даже если плеер честно считал, что
    // играет. Как только страница снова видима — пробуем разбудить сразу.
    if(document.visibilityState==='visible'&&typeof aCtx!=='undefined'&&aCtx&&aCtx.state==='suspended'){
      aCtx.resume().catch(()=>{});
    }
  });
}

MP.audio.addEventListener('play',()=>{playAnimCovers();refreshPlayingCards(MP.trackId);if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing';});
MP.audio.addEventListener('pause',()=>{pauseAnimCovers();refreshPlayingCards(MP.trackId);if('mediaSession' in navigator)navigator.mediaSession.playbackState='paused';});
MP.audio.addEventListener('ended',()=>{if(MP.loop){MP.audio.currentTime=0;MP.audio.play().catch(()=>{});}else mNext();});
MP.audio.addEventListener('timeupdate',()=>{
  const a=MP.audio;if(!a.duration)return;
  const pct=(a.currentTime/a.duration)*100;
  const fill=document.getElementById('mProgFill');const thumb=document.getElementById('mProgThumb');
  if(fill)fill.style.width=pct+'%';if(thumb)thumb.style.left=pct+'%';
  const cur=document.getElementById('mCurTime');const dur=document.getElementById('mDurTime');
  if(cur)cur.textContent=mFmt(a.currentTime);if(dur)dur.textContent=mFmt(a.duration);
});
 
function initMusicCtrl(){
  const pt=document.getElementById('mProgTrack');let drag=false;
  const scrub=e=>{const r=pt.getBoundingClientRect();const p=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));if(MP.audio.duration)MP.audio.currentTime=p*MP.audio.duration;};
  pt.addEventListener('mousedown',e=>{drag=true;scrub(e);});document.addEventListener('mousemove',e=>{if(drag)scrub(e);});document.addEventListener('mouseup',()=>{drag=false;});
  const vt=document.getElementById('mVolTrack');let vd=false;
  const setVol=e=>{const r=vt.getBoundingClientRect();const p=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));MP.audio.volume=p;document.getElementById('mVolFill').style.width=(p*100)+'%';};
  vt.addEventListener('mousedown',e=>{vd=true;setVol(e);});document.addEventListener('mousemove',e=>{if(vd)setVol(e);});document.addEventListener('mouseup',()=>{vd=false;});vt.addEventListener('click',setVol);
  document.getElementById('mPlay').onclick=()=>{if(MP.audio.paused){if(!MP.trackId&&MP.queue.length)mPlay(MP.queue[0]);else{MP.audio.play().catch(()=>{});setIcon(document.getElementById('mPlay'),'pause');}}else mPause();};
  document.getElementById('mNext').onclick=mNext;
  document.getElementById('mPrev').onclick=mPrev;
  document.getElementById('mShuf').onclick=()=>{MP.shuffle=!MP.shuffle;document.getElementById('mShuf').classList.toggle('active',MP.shuffle);if(MP.shuffle)MP.shuffled=mShuffleArr(MP.queue);};
  document.getElementById('mLoop').onclick=()=>{MP.loop=!MP.loop;document.getElementById('mLoop').classList.toggle('active',MP.loop);};
 
  const mLike = document.getElementById('mLike');
  const mDislike = document.getElementById('mDislike');
  if (mLike) {
    mLike.onclick = async () => {
      if (!MP.trackId) return;
      const track = await resolveTrackObj(MP.trackId);
      const cur = await getTrackLikeState(track);
      await setTrackLikeState(track, cur === 1 ? 0 : 1);
      updateLikeButtons(track);
      refreshTrackCardLikeUI(MP.trackId);
    };
    mLike.innerHTML = ICONS.like;
  }
  if (mDislike) {
    mDislike.onclick = async () => {
      if (!MP.trackId) return;
      const track = await resolveTrackObj(MP.trackId);
      const cur = await getTrackLikeState(track);
      await setTrackLikeState(track, cur === -1 ? 0 : -1);
      updateLikeButtons(track);
      refreshTrackCardLikeUI(MP.trackId);
    };
    mDislike.innerHTML = ICONS.dislike;
  }

  document.getElementById('musicRandomMixBtn').onclick=playRandomMix;
}
 
const AEXT=/\.(mp3|flac|ogg|wav|m4a|aac|opus|wma)$/i;

async function scanMusic(files){
  const pgb=document.getElementById('pgb');const ex=await dbAll('tracks');const em=new Map();ex.forEach(t=>em.set(t.relativePath,t));
  for(let i=0;i<files.length;i++){
    const f=files[i];pgb.style.transform=`scaleX(${(i+1)/files.length})`;
    const rp=f.webkitRelativePath||f.name;if(em.has(rp)){MusicStore.add(em.get(rp).id,f);continue;}
    const id=crypto.randomUUID();let tags={title:null,artist:null,album:null,trackNumber:null,coverData:null,coverMime:null};
    try{tags=await parseID3(f);}catch(e){}
    await dbPut('tracks',{
      id,
      name:f.name.replace(/\.[^/.]+$/,''),
      fullName:f.name,
      relativePath:rp,
      size:f.size,
      title:tags.title,
      artist:tags.artist,
      album:tags.album,
      trackNumber:tags.trackNumber,
      coverData:tags.coverData,
      coverMime:tags.coverMime,
      coverUrl: null,
      dateAdded:Date.now()
    });
    MusicStore.add(id,f);
  }
  pgb.style.transform='scaleX(0)';
}

async function onMusicSel(e){if(!e.target.files.length)return;const files=Array.from(e.target.files).filter(f=>AEXT.test(f.name));if(!files.length)return;await scanMusic(files);e.target.value='';await renderMusicPage('artists');}
 
async function connectMusic(){
  if(!useLocalFolders)return;
  if(HAS_FS){
    try{
      const handle=await window.showDirectoryPicker();
      const files=[];
      async function walk(d){
        for await(const e of d.values()){
          if(e.kind==='file'){
            const f=await e.getFile();
            if(AEXT.test(f.name)) files.push(f);
          } else if(e.kind==='directory') await walk(e);
        }
      }
      await walk(handle);
      await scanMusic(files);
      await dbPut('handles',{id:'musicFolder',handle});
      await renderMusicPage('artists');
      return;
    } catch(e){
      if(e.name==='AbortError'||e.name==='SecurityError') return;
    }
  }
  document.getElementById('musicFolderInput').click();
}
 
async function restoreMusic(){
  if(!useLocalFolders)return false;
  if(!HAS_FS)return false;const rec=await dbGet('handles','musicFolder');if(!rec?.handle?.requestPermission)return false;
  try{if(await rec.handle.requestPermission({mode:'read'})!=='granted')return false;}catch(e){return false;}
  const tracks=await dbAll('tracks');const im=new Map();tracks.forEach(t=>im.set(t.relativePath,t));
  async function walk(d){for await(const e of d.values()){if(e.kind==='file'){const f=await e.getFile();const r=im.get(f.webkitRelativePath||f.name);if(r)MusicStore.add(r.id,f);}else if(e.kind==='directory')await walk(e);}}
  await walk(rec.handle);return true;
}
 
let musicLibCache = null;
let musicLibCacheAt = 0;
async function fetchMusicLibrary() {
  const now = Date.now();
  if (musicLibCache && (now - musicLibCacheAt) < LIB_CACHE_TTL) return musicLibCache;
  if (!serverOnline) return musicLibCache || loadLibFromLS(LS_MUSIC_LIB_KEY) || [];
  try {
    // Используем window.owntubeAuthHeader() через opts
    const data = await fetchJsonWithRetry(`${SERVER_API}/library/music`, {
      timeouts: [10000, 20000, 30000],
      opts: { headers: window.owntubeAuthHeader() }
    });
    musicLibCache = (data.items && Array.isArray(data.items)) ? data.items : [];
    musicLibCacheAt = now;
    saveLibToLS(LS_MUSIC_LIB_KEY, musicLibCache);
    return musicLibCache;
  } catch(e) {
    console.warn('fetchMusicLibrary failed:', e.message);
    serverOnline = false; updatePingUI();
    return musicLibCache || loadLibFromLS(LS_MUSIC_LIB_KEY) || [];
  }
}

let musicRenderGen = 0;
async function buildAllTracks() {
  let all=await dbAll('tracks');
  const localByFp=new Map(all.map(t=>[`${(t.fullName||t.name||'').toLowerCase()}|${t.size||0}`,t]));

  if (serverOnline) {
    try {
      const rawItems = await fetchMusicLibrary();
      rawItems.forEach(raw => {
        const it = { ...raw };
        const fp=`${(it.fullName||it.name||'').toLowerCase()}|${it.size||0}`;
        const local=localByFp.get(fp);
        const streamUrl = SERVER_API + raw.streamUrl;
        const coverUrl = it.coverUrl || null;
        if (local) {
          local.artist = it.artist || local.artist;
          local.title = it.title || local.title;
          local.album = it.album || local.album;
          local.trackNumber = it.trackNumber || local.trackNumber;
          localFallbackStreamUrl.set(local.id, streamUrl);
          local.coverUrl = coverUrl || local.coverUrl;
          local.streamUrl = streamUrl;
          if (raw.animCoverUrl) {
            local.animCoverUrl = SERVER_API + raw.animCoverUrl;
            local.animCoverType = raw.animCoverType;
            localAnimMap.set(local.id, { animCoverUrl: local.animCoverUrl, animCoverType: local.animCoverType });
          }
          if (!(local.coverData && local.coverData.byteLength)) {
            local.isServer = true;
          }
          if (!MusicStore.has(local.id)) {
            MusicStore.add(local.id, { name: local.name, isServer: true, streamUrl, coverUrl: local.coverUrl });
          }
          return;
        }
        const id = 'srv-m-' + Math.abs(hsh(it.relativePath)).toString(36);
        it.id = id;
        it.isServer = true;
        it.streamUrl = streamUrl;
        it.title = it.title || it.name;
        it.artist = it.artist || 'Неизвестный';
        it.album = it.album || '';
        it.trackNumber = it.trackNumber || null;
        it.coverUrl = coverUrl;
        it.dateAdded = it.mtime || Date.now();
        if (raw.animCoverUrl) { it.animCoverUrl = SERVER_API + raw.animCoverUrl; it.animCoverType = raw.animCoverType; }
        serverMusicMap.set(id, it);
        MusicStore.add(id, {
          name: it.name,
          isServer: true,
          streamUrl: it.streamUrl,
          coverUrl: it.coverUrl
        });
        all.push(it);
      });
    } catch(e){ console.warn('Server music failed', e); }
  }
  // Клиентский матчинг анимаций для треков без animCoverUrl (загрузка по требованию)
  if (animCoversEnabled && serverOnline) {
    if (!animCoversCache || !animCoversCache.length) await ensureAnimCoversCache();
    if (animCoversCache && animCoversCache.length) {
      let matched = 0;
      for (const t of all) {
        if (!t.animCoverUrl) {
          const m = matchAnimForTrack(t);
          if (m) {
            t.animCoverUrl = m.animCoverUrl;
            t.animCoverType = m.animCoverType;
            localAnimMap.set(t.id, { animCoverUrl: m.animCoverUrl, animCoverType: m.animCoverType });
            matched++;
          }
        }
      }
      if (matched) console.log(`[anim] Клиентский матчинг: +${matched} анимаций`);
    }
  }
  return all;
}

// ДОБАВЛЕНО: честная взвешенная случайная выборка без повторов (алгоритм
// A-Res) — каждому треку присваивается случайный ключ random()^(1/вес),
// берутся N треков с наибольшим ключом. Лайкнутые получают вес 3 (втрое
// выше шанс попасть в подборку, но НЕ гарантированно и не блоком в
// начале), дизлайкнутые исключены совсем, остальные — вес 1.
function weightedRandomPick(tracks, count){
  const scored = tracks.map(t=>{
    const st = getTrackLikeStateSync(t.id);
    if(st===-1) return null; // дизлайкнутые в подборку не идут
    const weight = st===1 ? 3 : 1;
    return { t, key: Math.random() ** (1/weight) };
  }).filter(Boolean);
  scored.sort((a,b)=>b.key-a.key);
  return scored.slice(0,count).map(s=>s.t);
}

async function playRandomMix(){
  const btn=document.getElementById('musicRandomMixBtn');
  const oldHtml=btn?btn.innerHTML:null;
  if(btn){btn.disabled=true;btn.innerHTML=ICONS.dice+' Собираю...';}
  try{
    const all=await buildAllTracks();
    if(!all.length){alert('Треков нет — подождите загрузку с сервера.');return;}

    const RANDOM_MIX_LIMIT=50;
    // ИСПРАВЛЕНИЕ: раньше это была не столько "случайная", сколько
    // "сначала все лайки одним блоком" подборка — если лайкнутых треков
    // было много, вся подборка целиком состояла из них, и та же самая
    // при каждом нажатии. Теперь — настоящая взвешенная случайная выборка,
    // каждый вызов даёт новый состав.
    const limited=weightedRandomPick(all,RANDOM_MIX_LIMIT);
    const likedCount=limited.filter(t=>getTrackLikeStateSync(t.id)===1).length;

    const ids=limited.map(t=>t.id);
    MP.queue=ids;
    MP.shuffle=true;
    MP.shuffled=ids;
    document.getElementById('mShuf').classList.add('active');
    MP.queueIdx=0;
    showTP('Случайная подборка',`${limited.length} треков${likedCount?' • лайки в приоритете':''}`,limited,playRandomMix);
    openTrackPanelIfLoaded();
    await mPlay(ids[0]);
  } finally {
    if(btn){btn.disabled=false;btn.innerHTML=oldHtml;}
  }
}

function effectiveTrackNumber(t){
  if(t.trackNumber!=null && !isNaN(t.trackNumber) && t.trackNumber>0) return t.trackNumber;
  return 999999;
}

async function renderMusicPage(mode='artists', artistFilter=null, albumFilter=null, query=''){
  const myGen = ++musicRenderGen;
  musicTrackPage=0;
  if (!query) {
    MS.mode = mode;
    MS.artist = artistFilter;
    MS.album = albumFilter;
    if (mode !== 'artist_page') setArtistUrl(null); // ДОБАВЛЕНО: очищаем ссылку вне страницы исполнителя
  }
  const grid=document.getElementById('musicGrid');grid.innerHTML='';
  updateBreadcrumb(mode,artistFilter,albumFilter);
  let all=await buildAllTracks();
  if (myGen !== musicRenderGen) return;
  if (myGen !== musicRenderGen) return;
 
  if(!all.length){grid.innerHTML=`<div class="music-empty"><h3>Треков нет</h3><p>Подключите папку с музыкой</p></div>`;MP.queue=[];MP.shuffled=[];return;}
  if(query){const f=all.filter(t=>matchesQuery([t.title,t.artist,t.album,t.name].filter(Boolean).join(' '),query));renderTracks(f.sort((a,b)=>b.dateAdded-a.dateAdded),grid);return;}
  if(mode==='artists'){
    document.getElementById('musicPageTitle').textContent='Музыка';
    const am=new Map();
    all.forEach(t=>{const raw=(t.artist||'Неизвестный').trim();const key=raw.toLowerCase().replace(/\s+/g,' ');if(!am.has(key))am.set(key,{displayName:raw,count:0});am.get(key).count++;});
    const sorted=[...am.entries()].sort((a,b)=>b[1].count-a[1].count);
    const cont=document.createElement('div');cont.style.cssText='display:flex;flex-wrap:wrap;gap:16px;';
    for(const [key,art] of sorted){
      const card=document.createElement('div');card.className='artist-card';
      const av=document.createElement('div');av.className='artist-avatar';
      const profileUrl=getArtistCoverUrl(art.displayName,'profile');
      if(profileUrl){const img=document.createElement('img');img.src=profileUrl;img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%';img.onerror=()=>{img.remove();av.textContent=art.displayName.charAt(0).toUpperCase();};av.appendChild(img);}
      else{av.textContent=art.displayName.charAt(0).toUpperCase();}
      card.innerHTML=`<div class="artist-name">${esc(art.displayName)}</div><div class="artist-count">${art.count} тр.</div>`;
      card.insertBefore(av,card.firstChild);card.onclick=()=>renderArtistPage(art.displayName,all);cont.appendChild(card);
    }
    grid.appendChild(cont);return;
  }

  if(mode==='albums'&&artistFilter){
    document.getElementById('musicPageTitle').textContent=`${artistFilter}`;
    const ak=artistFilter.toLowerCase().replace(/\s+/g,' ');
    const at=all.filter(t=>(t.artist||'Неизвестный').trim().toLowerCase().replace(/\s+/g,' ')===ak);
    const alMap=new Map();at.forEach(t=>{const alb=(t.album||'Без альбома').trim();if(!alMap.has(alb))alMap.set(alb,[]);alMap.get(alb).push(t);});
    const cont=document.createElement('div');cont.style.cssText='display:flex;flex-wrap:wrap;gap:16px;';
    [...alMap.keys()].sort().forEach(album=>{
      const tracks=alMap.get(album);
      const card=document.createElement('div');card.className='artist-card';
      const u = getAlbumCover(tracks);
      const artDiv=document.createElement('div');
      artDiv.style.cssText='width:100%;max-width:160px;aspect-ratio:1;border-radius:12px;margin-bottom:12px;overflow:hidden;background:#1e1e1e;display:flex;align-items:center;justify-content:center;font-size:48px;flex-shrink:0;';
      const placeholderSvg=`<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#444" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/></svg>`;
      if(u){artDiv.innerHTML=`<img src="${u}" style="width:100%;height:100%;object-fit:cover;object-position:center" alt="">`;}
      else{
        artDiv.innerHTML=placeholderSvg;
        getAlbumCoverAsync(tracks).then(cu=>{if(cu)artDiv.innerHTML=`<img src="${cu}" style="width:100%;height:100%;object-fit:cover;object-position:center" alt="">`;});
      }
      const nameDiv=document.createElement('div');nameDiv.className='artist-name';nameDiv.textContent=album;
      const countDiv=document.createElement('div');countDiv.className='artist-count';countDiv.textContent=`${tracks.length} треков`;
      card.append(artDiv,nameDiv,countDiv);card.onclick=()=>showAlbum(artistFilter,album,tracks);cont.appendChild(card);
    });
    grid.appendChild(cont);return;
  }

  if(mode==='tracks'&&artistFilter&&albumFilter){
    document.getElementById('musicPageTitle').textContent=`${artistFilter} — ${albumFilter}`;
    const ak=artistFilter.toLowerCase().replace(/\s+/g,' ');
    let at=all.filter(t=>(t.artist||'Неизвестный').trim().toLowerCase().replace(/\s+/g,' ')===ak&&(t.album||'Без альбома').trim()===albumFilter);
    at.sort((a,b)=>effectiveTrackNumber(a)-effectiveTrackNumber(b));
    renderTracks(at,grid);showTP(artistFilter,albumFilter,at);return;
  }
  if(mode==='tracks_all'){
    document.getElementById('musicPageTitle').textContent='Все треки';
    renderTracks([...all].sort((a,b)=>b.dateAdded-a.dateAdded),grid);return;
  }
  if(mode==='artist_page'&&artistFilter){
    renderArtistPage(artistFilter,all);return;
  }
}
 
function initTP(){document.getElementById('trackPanelTab').onclick=toggleTP;}
function toggleTP(){const p=document.getElementById('trackPanel');if(!p.classList.contains('show'))return;tpVisible=!tpVisible;p.classList.toggle('collapsed',!tpVisible);}

function showTP(artist,album,tracks,onReshuffle){
  tpAlbum = (artist||'')+'|' +(album||'');
  tpIsGeneratedMix = !!onReshuffle; // ДОБАВЛЕНО: см. фикс в updateBar()
  const p=document.getElementById('trackPanel');const inner=document.getElementById('trackPanelInner');

  // 1. Ищем анимацию по названию АЛЬБОМА (не по текущему треку)
  let albumAnim = null;
  if (animCoversEnabled) {
    albumAnim = matchAnimForAlbum(album, artist);
  }

  // 2. Ищем статическую обложку среди треков альбома
  let cu = null;
  for (const t of tracks) {
    cu = getCover(t);
    if (cu) break;
  }

  // 3. Формируем HTML обложки
  let coverHtml;
  if (animCoversEnabled && albumAnim) {
    const acUrl = albumAnim.animCoverUrl.startsWith('/') ? (SERVER_API + albumAnim.animCoverUrl) : albumAnim.animCoverUrl;
    coverHtml = animCoverHtml(acUrl, albumAnim.animCoverType, false);
  } else if (cu) {
    coverHtml = `<img class="track-panel-cover" src="${cu}" alt="">`;
  } else {
    coverHtml = `<div class="track-panel-cover-ph"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#444" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="19" x2="12" y2="22"/></svg></div>`;
    // асинхронно догружаем статическую обложку
    (async()=>{
      const cu2 = await getAlbumCoverAsync(tracks);
      if (cu2) {
        const cw3 = inner.querySelector('.tp-cover-wrap');
        if (cw3 && cw3.innerHTML.includes('cover-ph')) cw3.innerHTML = `<img class="track-panel-cover" src="${cu2}" alt="">`;
      }
    })();
  }

  inner.innerHTML='';
  const cw=document.createElement('div');cw.className='tp-cover-wrap';
  cw.style.cssText='border-radius:10px;overflow:hidden;';
  cw.innerHTML=coverHtml;
  inner.appendChild(cw);

  const meta=document.createElement('div');meta.innerHTML=`<div class="tp-title">${album}</div><div class="tp-artist">${artist}</div>`;
  // ДОБАВЛЕНО: кнопка "Новая подборка" — только когда панель открыта из
  // рандомайзера (передан onReshuffle), в остальных случаях (альбом,
  // исполнитель) её нет и быть не должно.
  if(onReshuffle){
    const rb=document.createElement('button');
    rb.innerHTML=ICONS.shuffle+' <span>Новая подборка</span>';
    rb.style.display='inline-flex';rb.style.alignItems='center';rb.style.gap='6px';
    rb.style.cssText='margin-top:8px;padding:6px 12px;border-radius:8px;border:1px solid var(--b);background:#1e1e1e;color:#eee;font-size:12px;cursor:pointer;';
    rb.onclick=onReshuffle;
    meta.appendChild(rb);
  }
  inner.appendChild(meta);
  const div=document.createElement('div');div.style.cssText='height:1px;background:var(--b);margin:10px 0';inner.appendChild(div);
  const list=document.createElement('div');list.id='tpTrackList';
  
  // Получаем актуальную очередь для проверки текущего трека
  const activeQ = MP.shuffle ? MP.shuffled : MP.queue;
  
  tracks.forEach(t => {
    const item=document.createElement('div');
    item.className='tp-track'+(MP.trackId===t.id?' playing':'')+(getTrackLikeStateSync(t.id)===1?' liked':'');
    item.dataset.tid=t.id;
    const etn=effectiveTrackNumber(t);
    item.innerHTML=`<span class="tp-track-num">${etn<999999?etn:'—'}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">${esc(t.title||t.name)}</span><button class="tp-playlist-btn" title="Добавить в плейлист">${ICONS.playlist}</button>`;
    
    // Устанавливаем очередь ТОЛЬКО при клике на трек
    item.onclick = () => {
      // Устанавливаем очередь из текущего списка треков
      MP.queue = tracks.map(x => x.id);
      if (MP.shuffle) MP.shuffled = mShuffleArr(MP.queue);
      const q = MP.shuffle ? MP.shuffled : MP.queue;
      MP.queueIdx = q.indexOf(t.id);
      if (MP.queueIdx === -1) MP.queueIdx = 0;
      mPlay(t.id);
    };
    item.querySelector('.tp-playlist-btn').addEventListener('click', async e=>{
      e.stopPropagation();
      // ИСПРАВЛЕНИЕ: e.currentTarget обнуляется браузером сразу после
      // синхронной фазы обработки события — после await он уже null.
      // Из-за этого openPlaylistPicker падал (getBoundingClientRect на
      // null), попап никогда не открывался, и трек нельзя было добавить.
      const btn=e.currentTarget;
      const track=await resolveTrackObj(t.id);
      openPlaylistPicker(track,btn);
    });

    list.appendChild(item);
  });
  inner.appendChild(list);
  syncAnimCovers(); // вызываем после построения tpTrackList, чтобы _tpTrackInPanel() нашёл элементы
  tpVisible=true;p.classList.add('show');p.classList.remove('collapsed');
}

function hlTrack(id){document.querySelectorAll('#tpTrackList .tp-track').forEach(el=>el.classList.toggle('playing',el.dataset.tid===id));}
function showAlbum(artist,album,tracks){
  const sorted=[...tracks].sort((a,b)=>effectiveTrackNumber(a)-effectiveTrackNumber(b));
  showTP(artist,album,sorted);
}

function updateBreadcrumb(mode,artist,album,playlistName){
  const nav=document.getElementById('musicNav');nav.innerHTML='';
  const add=(l,fn)=>{const s=document.createElement('span');s.className='crumb';s.textContent=l;if(fn)s.onclick=fn;nav.appendChild(s);};
  const sep=()=>{const s=document.createElement('span');s.className='sep';s.textContent=' › ';nav.appendChild(s);};
  if(mode==='artists')return;
  if(mode==='playlists')return;
  if(mode==='playlist_detail'){add('Плейлисты',()=>renderPlaylistsPage());sep();const s=document.createElement('span');s.textContent=playlistName||'';nav.appendChild(s);return;}
  add('Исполнители',()=>renderMusicPage('artists'));sep();
  if(mode==='albums'&&artist){const s=document.createElement('span');s.textContent=artist;nav.appendChild(s);}
  if(mode==='tracks'&&artist&&album){add(artist,()=>renderMusicPage('albums',artist));sep();const s=document.createElement('span');s.textContent=album;nav.appendChild(s);}
  if(mode==='tracks_all'){const s=document.createElement('span');s.textContent='Все треки';nav.appendChild(s);}
  if(mode==='artist_page'&&artist){const s=document.createElement('span');s.textContent=artist;nav.appendChild(s);}
}
 
const BANNER_ROTATE_HOURS = 6;
function bannerBust(){return Math.floor(Date.now()/(BANNER_ROTATE_HOURS*3600*1000));}

const COVERS_BASE = `${SERVER_API}/covers`;
function getArtistCoverUrl(name,type='profile'){
  return `${COVERS_BASE}/${encodeURIComponent(name)}_${type}.jpg?_rot=${bannerBust()}`;
}

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: страницы плейлистов — список плейлистов и просмотр одного.
// ══════════════════════════════════════════════════════════════
// ИСПРАВЛЕНИЕ: «1 тр.» / «21 тр.» — склонение слова «трек» под число.
function pluralTracks(n){
  const m10=n%10,m100=n%100;
  if(m10===1&&m100!==11)return 'трек';
  if(m10>=2&&m10<=4&&(m100<12||m100>14))return 'трека';
  return 'треков';
}

async function renderPlaylistsPage(){
  const grid=document.getElementById('musicGrid');grid.innerHTML='';
  MS.mode='playlists';MS.artist=null;MS.album=null;
  setArtistUrl(null); // ДОБАВЛЕНО: плейлисты — не страница исполнителя
  updateBreadcrumb('playlists');
  document.getElementById('musicPageTitle').textContent='Плейлисты';

  await hydratePlaylistsFromAccount();
  const wrap=document.createElement('div');
  wrap.style.cssText='display:flex;flex-wrap:wrap;gap:16px;';

  const createCard=document.createElement('div');
  createCard.className='artist-card';createCard.style.cursor='pointer';
  createCard.style.cssText='cursor:pointer;';
  createCard.innerHTML=`<div class="artist-avatar" style="display:flex;align-items:center;justify-content:center;background:#1a1a1a;color:var(--a);border:2px dashed #333;"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div><div class="artist-name">Новый плейлист</div>`;
  createCard.onclick=async()=>{
    const name=await askTextModal('Название плейлиста','','Создать');
    if(!name)return;
    const pl=await createPlaylistOnAccount(name);
    if(pl)renderPlaylistsPage();
  };
  wrap.appendChild(createCard);

  for(const id of Object.keys(playlistsCache)){
    const pl=playlistsCache[id];
    const card=document.createElement('div');
    card.className='artist-card';card.style.cursor='pointer';
    card.innerHTML=`<div class="artist-avatar" style="display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#1a1a2a,#242438);color:var(--a)"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15V6M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/><path d="M12 12H3M16 6H3M12 18H3"/></svg></div><div class="artist-name">${esc(pl.name)}</div><div class="artist-count">${pl.trackIds.length} ${pluralTracks(pl.trackIds.length)}</div>`;
    card.onclick=async()=>{const all=await buildAllTracks();renderPlaylistDetail(id,all);};
    wrap.appendChild(card);
  }
  grid.appendChild(wrap);
}

async function renderPlaylistDetail(playlistId,allTracks){
  const pl=playlistsCache[playlistId];
  if(!pl){renderPlaylistsPage();return;}
  const grid=document.getElementById('musicGrid');grid.innerHTML='';
  MS.mode='playlist_detail';MS.artist=null;MS.album=null;MS.playlistId=playlistId;
  updateBreadcrumb('playlist_detail',null,null,pl.name);
  document.getElementById('musicPageTitle').textContent=pl.name;

  const tracks=pl.trackIds.map(id=>allTracks.find(t=>t.id===id)).filter(Boolean);

  const header=document.createElement('div');
  header.style.cssText='padding:16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;';
  const mkBtn=(html,onClick)=>{const b=document.createElement('button');b.innerHTML=html;b.style.cssText='display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:8px;border:1px solid var(--b);background:#1e1e1e;color:#eee;font-size:13px;cursor:pointer;';b.onclick=onClick;return b;};

  header.appendChild(mkBtn(`${ICONS.play} <span>Слушать</span>`,()=>{
    if(!tracks.length)return;
    // ИСПРАВЛЕНИЕ: раньше кнопка принудительно выключала shuffle
    // (MP.shuffle=false), не синхронизируя это с UI — индикатор
    // перемешивания продолжал гореть, а очередь строилась немешаная.
    // Теперь уважаем текущий режим: если перемешивание включено —
    // играем перемешанную очередь, начиная с первого трека плейлиста.
    MP.queue=tracks.map(t=>t.id);
    if(MP.shuffle)MP.shuffled=mShuffleArr(MP.queue);
    const q=MP.shuffle?MP.shuffled:MP.queue;
    MP.queueIdx=Math.max(0,q.indexOf(tracks[0].id));
    mPlay(tracks[0].id);
  }));
  header.appendChild(mkBtn('<span>Переименовать</span>',async()=>{
    const name=await askTextModal('Новое название плейлиста',pl.name,'Сохранить');
    if(!name)return;
    if(await renamePlaylistOnAccount(playlistId,name))renderPlaylistDetail(playlistId,allTracks);
  }));
  header.appendChild(mkBtn(`${ICONS.close} <span>Удалить плейлист</span>`,async()=>{
    if(!confirm(`Удалить плейлист «${pl.name}»?`))return;
    if(await deletePlaylistOnAccount(playlistId))renderPlaylistsPage();
  }));

  const listContainer=document.createElement('div');
  grid.append(header,listContainer);
  if(!tracks.length){
    listContainer.innerHTML='<div class="music-empty"><h3>В плейлисте пока нет треков</h3><p style="color:var(--t2);font-size:13px">Добавляйте треки кнопкой со значком плейлиста на карточке трека.</p></div>';
  }else{
    renderTracks(tracks,listContainer);
  }
}

// ДОБАВЛЕНО: попап выбора/создания плейлиста — открывается с кнопки
// "добавить в плейлист" на карточке трека.
// ИСПРАВЛЕНИЕ: обработчик "клик вне попапа" теперь один на всё время
// работы — раньше при каждом перерисовывании попапа (после добавления/
// удаления трека) старый обработчик оставался висеть на document и они
// накапливались.
let playlistPickerOutsideHandler=null;
function dismissPlaylistPickerOutsideHandler(){
  if(playlistPickerOutsideHandler){
    document.removeEventListener('click',playlistPickerOutsideHandler);
    playlistPickerOutsideHandler=null;
  }
}
async function openPlaylistPicker(track,anchorEl){
  dismissPlaylistPickerOutsideHandler();
  document.querySelectorAll('.playlist-picker').forEach(p=>p.remove());
  await hydratePlaylistsFromAccount();

  const pop=document.createElement('div');
  pop.className='playlist-picker';
  pop.style.cssText='position:fixed;z-index:99997;background:#1a1a1a;border:1px solid var(--b);border-radius:10px;padding:8px;min-width:200px;max-height:280px;overflow-y:auto;box-shadow:0 10px 30px rgba(0,0,0,.6);';
  const rect=(anchorEl&&anchorEl.isConnected)?anchorEl.getBoundingClientRect():{left:16,bottom:80};
  // ИСПРАВЛЕНИЕ: на узких/низких экранах (телефоны) попап мог уехать за
  // край окна — снизу/слева ограничиваем рамкой экрана, сверху не даём
  // стать отрицательным.
  pop.style.top=Math.max(8,Math.min(rect.bottom+6,window.innerHeight-300))+'px';
  pop.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-220))+'px';

  const ids=Object.keys(playlistsCache);
  if(!ids.length){
    pop.innerHTML='<div style="padding:8px;color:var(--t2);font-size:13px">Плейлистов пока нет</div>';
  }else{
    for(const id of ids){
      const pl=playlistsCache[id];
      const inIt=pl.trackIds.includes(track.id);
      const row=document.createElement('div');
      row.style.cssText='display:flex;align-items:center;gap:8px;padding:8px;border-radius:6px;cursor:pointer;font-size:13px;';
      row.onmouseenter=()=>row.style.background='#252525';
      row.onmouseleave=()=>row.style.background='transparent';
      row.innerHTML=`<span style="width:16px;height:16px;border-radius:4px;border:1px solid var(--b);display:flex;align-items:center;justify-content:center;background:${inIt?'var(--a)':'transparent'};color:#000">${inIt?ICONS.check:''}</span><span style="flex:1;color:#eee">${esc(pl.name)}</span>`;
      row.onclick=async()=>{
        await togglePlaylistTrack(id,track.id,!inIt);
        openPlaylistPicker(track,anchorEl); // перерисовать с обновлённым состоянием
      };
      pop.appendChild(row);
    }
  }
  const newRow=document.createElement('div');
  newRow.style.cssText='display:flex;align-items:center;gap:8px;padding:8px;border-radius:6px;cursor:pointer;font-size:13px;color:var(--a);border-top:1px solid var(--b);margin-top:4px;padding-top:10px;';
  newRow.innerHTML=`${ICONS.plus} <span>Новый плейлист</span>`;
  newRow.onclick=async()=>{
    const name=await askTextModal('Название плейлиста','','Создать');
    if(!name)return;
    const pl=await createPlaylistOnAccount(name);
    if(pl){await togglePlaylistTrack(pl.id,track.id,true);openPlaylistPicker(track,anchorEl);}
  };
  pop.appendChild(newRow);

  document.body.appendChild(pop);
  setTimeout(()=>{
    dismissPlaylistPickerOutsideHandler();
    playlistPickerOutsideHandler=(e)=>{
      if(!pop.contains(e.target)){
        pop.remove();
        dismissPlaylistPickerOutsideHandler();
      }
    };
    document.addEventListener('click',playlistPickerOutsideHandler);
  },0);
}

async function renderArtistPage(artistName,allTracks){
  const grid=document.getElementById('musicGrid');grid.innerHTML='';
  MS.mode='artist_page';MS.artist=artistName;MS.album=null;
  setArtistUrl(artistName); // ДОБАВЛЕНО: своя ссылка на страницу исполнителя
  updateBreadcrumb('artist_page',artistName,null);
  document.getElementById('musicPageTitle').textContent=artistName;
 
  const ak=artistName.toLowerCase().replace(/\s+/g,' ');
  const at=allTracks.filter(t=>(t.artist||'Неизвестный').trim().toLowerCase().replace(/\s+/g,' ')===ak);
  const alMap=new Map();
  at.forEach(t=>{const alb=(t.album||'Без альбома').trim();if(!alMap.has(alb))alMap.set(alb,[]);alMap.get(alb).push(t);});
 
  const page=document.createElement('div');page.className='artist-page on';
 
  const bannerWrap=document.createElement('div');bannerWrap.className='artist-banner-wrap';
  const banner=document.createElement('div');banner.className='artist-banner';
  const bannerImg=document.createElement('img');
  bannerImg.onerror=()=>bannerImg.remove();
  const bRot=bannerBust();
  const tryBannerUrls=[
    `${COVERS_BASE}/${encodeURIComponent(artistName)}_banner%20(1).jpg?_rot=${bRot}`,
    `${COVERS_BASE}/${encodeURIComponent(artistName)}_banner%20(2).jpg?_rot=${bRot}`,
    `${COVERS_BASE}/${encodeURIComponent(artistName)}_banner.jpg?_rot=${bRot}`,
  ];
  let bannerIdx=0;
  let heroCopy=null;
  const tryNextBanner=()=>{
    if(bannerIdx<tryBannerUrls.length){bannerImg.src=tryBannerUrls[bannerIdx++];bannerImg.onerror=tryNextBanner;}
    else{
      bannerWrap.style.display='none';
      heroCopy=document.createElement('div');
      heroCopy.className='artist-hero';
      heroCopy.style.cssText='position:static;padding:20px 24px 0;margin-bottom:0;';
      heroCopy.innerHTML=hero.innerHTML;
      page.insertBefore(heroCopy,page.children[1]||null);
    }
  };
  tryNextBanner();
  const overlay=document.createElement('div');overlay.className='artist-banner-overlay';
  banner.append(bannerImg,overlay);

  const hero=document.createElement('div');hero.className='artist-hero';
  const heroAv=document.createElement('div');heroAv.className='artist-hero-avatar';
  const avImg=document.createElement('img');
  const tryProfileUrls=[
    `${COVERS_BASE}/${encodeURIComponent(artistName)}_profile%20(1).jpg?_rot=${bRot}`,
    `${COVERS_BASE}/${encodeURIComponent(artistName)}_profile%20(2).jpg?_rot=${bRot}`,
    `${COVERS_BASE}/${encodeURIComponent(artistName)}_profile.jpg?_rot=${bRot}`,
  ];
  let profIdx=0;
  const tryNextProfile=()=>{if(profIdx<tryProfileUrls.length){avImg.src=tryProfileUrls[profIdx++];avImg.onerror=tryNextProfile;}else{avImg.remove();heroAv.textContent=artistName.charAt(0).toUpperCase();}};
  tryNextProfile();
  heroAv.appendChild(avImg);
  const heroInfo=document.createElement('div');heroInfo.className='artist-hero-info';
  heroInfo.innerHTML=`<div class="artist-hero-name">${artistName}</div><div class="artist-hero-stats">${at.length} треков · ${alMap.size} альбомов</div>`;
  hero.append(heroAv,heroInfo);
  banner.appendChild(hero);
  bannerWrap.appendChild(banner);


  const secTitle=document.createElement('div');secTitle.className='artist-section-title';secTitle.textContent='Альбомы';
  const albumsRow=document.createElement('div');albumsRow.className='artist-albums-row';
  [...alMap.keys()].sort().forEach(album=>{
    const tracks=alMap.get(album);
    const card=document.createElement('div');card.className='artist-card';
    const u = getAlbumCover(tracks);
    const artDiv=document.createElement('div');
    artDiv.style.cssText='width:100%;max-width:160px;aspect-ratio:1;border-radius:12px;margin-bottom:12px;overflow:hidden;background:#1e1e1e;display:flex;align-items:center;justify-content:center;flex-shrink:0;';
    const placeholderSvg2=`<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#444" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/></svg>`;
    if(u){artDiv.innerHTML=`<img src="${u}" style="width:100%;height:100%;object-fit:cover;object-position:center" alt="">`;}
    else{
      artDiv.innerHTML=placeholderSvg2;
      getAlbumCoverAsync(tracks).then(cu=>{if(cu)artDiv.innerHTML=`<img src="${cu}" style="width:100%;height:100%;object-fit:cover;object-position:center" alt="">`;});
    }
    const nameDiv=document.createElement('div');nameDiv.className='artist-name';nameDiv.textContent=album;
    const countDiv=document.createElement('div');countDiv.className='artist-count';countDiv.textContent=`${tracks.length} треков`;
    card.append(artDiv,nameDiv,countDiv);card.onclick=()=>showAlbum(artistName,album,tracks);albumsRow.appendChild(card);
  });
 
  page.append(bannerWrap,secTitle,albumsRow);
  grid.appendChild(page);
}

let musicTrackPage=0;const MUSIC_PAGE_SIZE=100;
function renderTracks(tracks,container){
  container.innerHTML='';
  if(!tracks.length){container.innerHTML='<div class="music-empty"><h3>Треков не найдено</h3></div>';return;}
  
  // Сохраняем отображаемые треки для пагинации
  const totalPages=Math.max(1,Math.ceil(tracks.length/MUSIC_PAGE_SIZE));
  if(musicTrackPage>=totalPages)musicTrackPage=totalPages-1;
  if(musicTrackPage<0)musicTrackPage=0;
  const vis=tracks.slice(musicTrackPage*MUSIC_PAGE_SIZE,(musicTrackPage+1)*MUSIC_PAGE_SIZE);
  
  for(const t of vis){
    const card=document.createElement('div');card.className='mc'+(MP.trackId===t.id?' playing':'');card.dataset.id=t.id;
    const cu=getCover(t);let artHtml;
    if(cu)artHtml=`<img src="${cu}" alt="">`;else{const clr=COLORS[Math.abs(hsh(t.id))%COLORS.length];artHtml=`<div class="mc-art-placeholder" style="background:linear-gradient(135deg,${clr}22,#1a1a2a)"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="${clr}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div>`;}
    const isP=MP.trackId===t.id&&!MP.audio.paused;
    const etn=effectiveTrackNumber(t);
    const num=etn<999999?`${etn}. `:'';
    const likeState=getTrackLikeStateSync(t.id);
    const likeBtnHtml=`<button class="mc-like-btn${likeState===1?' liked':''}${likeState===-1?' disliked':''}" data-id="${t.id}" title="Нравится">${likeState===1?ICONS.likeFilled:(likeState===-1?ICONS.dislikeFilled:ICONS.like)}</button>`;
    const plBtnHtml=`<button class="mc-playlist-btn" data-id="${t.id}" title="Добавить в плейлист">${ICONS.playlist}</button>`;
    card.innerHTML=`<div class="mc-art">${artHtml}<div class="mc-play-ov"><span>${ICONS[isP?'pause':'play']}</span></div>${likeBtnHtml}${plBtnHtml}</div><div class="mc-info"><div class="mc-title">${num}${esc(t.title||t.name)}</div><div class="mc-artist">${esc(t.artist||t.album||'—')}</div></div>`;
    
    // Устанавливаем очередь ТОЛЬКО при клике на трек
    card.onclick = () => {
      if (MP.trackId === t.id) {
        if (MP.audio.paused) {
          MP.audio.play().catch(() => {});
          setIcon(document.getElementById('mPlay'), 'pause');
          playAnimCovers();
          refreshPlayingCards(t.id);
        } else {
          mPause();
        }
      } else {
        // Устанавливаем очередь из текущего списка треков
        MP.queue = tracks.map(x => x.id);
        if (MP.shuffle) MP.shuffled = mShuffleArr(MP.queue);
        const q = MP.shuffle ? MP.shuffled : MP.queue;
        MP.queueIdx = q.indexOf(t.id);
        if (MP.queueIdx === -1) MP.queueIdx = 0;
        mPlay(t.id);
      }
    };
    
    card.querySelector('.mc-like-btn').addEventListener('click', async e=>{
      e.stopPropagation();
      const track=await resolveTrackObj(t.id);
      const cur=await getTrackLikeState(track);
      const next=cur===1?0:1;
      await setTrackLikeState(track,next);
      refreshTrackCardLikeUI(t.id);
      if(MP.trackId===t.id)updateLikeButtons(track);
    });
    card.querySelector('.mc-playlist-btn').addEventListener('click', async e=>{
      e.stopPropagation();
      const btn=e.currentTarget; // ИСПРАВЛЕНИЕ: см. комментарий у tp-playlist-btn выше
      const track=await resolveTrackObj(t.id);
      openPlaylistPicker(track,btn);
    });
    container.appendChild(card);
  }
  
  if(totalPages>1){
    const pager=document.createElement('div');
    pager.style.cssText='grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:14px;padding:20px 0;color:var(--t2);width:100%;';
    const mkBtn=(label,disabled,onClick)=>{const b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.style.cssText=`background:${disabled?'#1a1a1a':'var(--a)'};color:${disabled?'#666':'#000'};border:none;padding:8px 16px;border-radius:8px;font-weight:600;cursor:${disabled?'default':'pointer'};`;if(!disabled)b.onclick=onClick;return b;};
    
    // Пагинация НЕ трогает очередь
    pager.appendChild(mkBtn('← Назад',musicTrackPage===0,()=>{
      musicTrackPage--;
      renderTracks(tracks,container);
    }));
    
    const info=document.createElement('span');info.textContent=`Страница ${musicTrackPage+1} из ${totalPages} (${tracks.length} треков)`;pager.appendChild(info);
    
    pager.appendChild(mkBtn('Вперёд →',musicTrackPage>=totalPages-1,()=>{
      musicTrackPage++;
      renderTracks(tracks,container);
    }));
    container.appendChild(pager);
  }
}
 
let aCtx,analyser,gainNode,eqCvs,eqCtx,eqData,eqAnim;
function initEQ(){
  if(aCtx)return;
  aCtx=new(window.AudioContext||window.webkitAudioContext)();
  gainNode=aCtx.createGain();gainNode.gain.value=1.0;
  analyser=aCtx.createAnalyser();analyser.fftSize=256;analyser.smoothingTimeConstant=0.8;
  eqData=new Uint8Array(analyser.frequencyBinCount);
  // граф: src → gainNode → analyser → destination
  const src=aCtx.createMediaElementSource(MP.audio);
  src.connect(gainNode);gainNode.connect(analyser);analyser.connect(aCtx.destination);
  eqCvs=document.getElementById('eqCanvas');if(!eqCvs)return;eqCtx=eqCvs.getContext('2d');
}
function drawEQ(){
  if(!analyser||!eqCtx)return;
  analyser.getByteFrequencyData(eqData);eqCtx.clearRect(0,0,eqCvs.width,eqCvs.height);
  const bars=12,bw=7,gap=4,total=eqData.length;
  for(let i=0;i<bars;i++){
    const s=Math.floor((i/bars)*total*.8);const end=Math.floor(((i+1)/bars)*total*.8);
    let sum=0,cnt=0;for(let j=s;j<=end&&j<total;j++){sum+=eqData[j];cnt++;}
    const avg=cnt?sum/cnt:0;const h=Math.max(2,(avg/255)*(eqCvs.height-2));
    eqCtx.fillStyle='#00ff85';eqCtx.fillRect(i*(bw+gap),eqCvs.height-h,bw,h);
  }
  eqAnim=requestAnimationFrame(drawEQ);
}
function startEQ(){initEQ();if(aCtx.state==='suspended')aCtx.resume();drawEQ();}
function stopEQ(){if(eqAnim)cancelAnimationFrame(eqAnim);if(eqCtx&&eqCvs)eqCtx.clearRect(0,0,eqCvs.width,eqCvs.height);}

// ── Нормализация громкости ──────────────────────────────────────────────────
// Целевой RMS уровень (~-14 LUFS). Gain ограничен до 3× чтобы не перегружать тихие треки.
const NORM_MAX_GAIN   = 3.0;
const NORM_MIN_GAIN   = 0.25;

async function calcNormGain(audioUrl) {
  const TARGET_RMS = 0.20; // ~-14 LUFS
  // initEQ уже вызван до нас, aCtx гарантированно существует

  // Пробуем: сначала весь файл (до 8MB), потом если упало — без Range (полный файл)
  const head = await fetch(audioUrl, { method: 'HEAD' }).catch(() => null);
  const total = head ? parseInt(head.headers.get('content-length') || '0') : 0;
  const limit = 8 * 1024 * 1024;

  const attempts = [];
  if (total > 0 && total <= limit) {
    attempts.push({}); // файл влезает — без Range
  } else if (total > limit) {
    attempts.push({ Range: `bytes=0-${limit - 1}` }); // обрезаем
    attempts.push({}); // fallback — полный файл
  } else {
    attempts.push({}); // размер неизвестен — пробуем без Range
  }

  for (const headers of attempts) {
    try {
      const resp = await fetch(audioUrl, { headers });
      if (!resp.ok) continue;
      const buf = await resp.arrayBuffer();
      if (buf.byteLength < 16384) continue;

      // slice(0) — копируем буфер т.к. decodeAudioData его потребляет
      const decoded = await aCtx.decodeAudioData(buf.slice(0));
      const ch = decoded.getChannelData(0);

      const skip = Math.min(Math.floor(decoded.sampleRate * 0.5), ch.length >> 1);
      let sum = 0;
      const count = ch.length - skip;
      for (let i = skip; i < ch.length; i++) sum += ch[i] * ch[i];
      const rms = count > 0 ? Math.sqrt(sum / count) : 0;

      if (rms < 0.0001) return 1.0;
      const g = TARGET_RMS / rms;
      const clamped = Math.min(NORM_MAX_GAIN, Math.max(NORM_MIN_GAIN, g));
      console.debug(`[normalization] rms=${rms.toFixed(4)} gain=${clamped.toFixed(3)} (${(buf.byteLength/1024/1024).toFixed(1)}MB)`);
      return clamped;
    } catch(e) {
      console.debug(`[normalization] attempt failed: ${e.message}`);
    }
  }
  console.warn('[normalization] не удалось декодировать, gain=1.0');
  return 1.0;
}

async function applyNormalization(audioUrl, track) {
  initEQ(); // убеждаемся что gainNode создан
  if (!normalizationEnabled) {
    gainNode.gain.setTargetAtTime(1.0, aCtx.currentTime, 0.1);
    return;
  }

  // Если gain уже посчитан ранее и сохранён в метаданных — берём его сразу
  if (track && track.normGain && track.normGain > 0) {
    gainNode.gain.setTargetAtTime(track.normGain, aCtx.currentTime, 0.1);
    console.debug(`[normalization] cached gain=${track.normGain.toFixed(3)} for ${audioUrl.split('/').pop()}`);
    return;
  }

  // Считаем gain впервые
  const g = await calcNormGain(audioUrl);
  gainNode.gain.setTargetAtTime(g, aCtx.currentTime, 0.1);
  console.debug(`[normalization] computed gain=${g.toFixed(3)} for ${audioUrl.split('/').pop()}`);

  // Сохраняем в метаданные трека на сервере чтобы не пересчитывать
  if (track && track.id && g !== 1.0) {
    try {
      await fetch(SERVER_API + '/library/music/meta', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...window.owntubeAuthHeader() },
        body: JSON.stringify({ id: track.id, normGain: g })
      });
      // Обновляем локальный кэш
      if (serverMusicMap.has(track.id)) serverMusicMap.get(track.id).normGain = g;
    } catch(e) {
      console.warn('[normalization] не удалось сохранить gain:', e.message);
    }
  }
}

function setNormalization(enabled) {
  normalizationEnabled = enabled;
  localStorage.setItem('ot_normalization', enabled ? '1' : '0');
  if (gainNode) {
    if (!enabled) {
      gainNode.gain.setTargetAtTime(1.0, aCtx.currentTime, 0.1);
    } else if (MP.trackId) {
      // пересчитываем для текущего трека
      const t = serverMusicMap.get(MP.trackId);
      if (t && t.streamUrl) applyNormalization(t.streamUrl.startsWith('/') ? SERVER_API + t.streamUrl : t.streamUrl);
    }
  }
}
// ───────────────────────────────────────────────────────────────────────────

MP.audio.addEventListener('play',startEQ);
MP.audio.addEventListener('pause',stopEQ);
MP.audio.addEventListener('ended',stopEQ);
 
const useLocalFolders = false;

const serverVideoMap = new Map();
function detectServerOrientation(streamUrl, timeoutMs = 8000) {
  return new Promise(resolve => {
    // ДОБАВЛЕНО: если streamUrl вообще отсутствует/пуст — не пытаемся его
    // проигрывать. Раньше при отсутствующем streamUrl браузер получал
    // v.src = undefined/пустая строка и ругался в консоль "Некорректный
    // URI. Не удалось загрузить медиаресурс." — это внутреннее сообщение
    // движка, JS-обработчиком onerror оно не гасится.
    if (!streamUrl || typeof streamUrl !== 'string') { resolve(null); return; }
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    let done = false;
    const finish = (val) => { if(done)return; done=true; v.src=''; v.removeAttribute('src'); v.load(); resolve(val); };
    const timer = setTimeout(() => finish(null), timeoutMs);
    v.onloadedmetadata = () => { clearTimeout(timer); finish(v.videoHeight > v.videoWidth); };
    v.onerror = () => { clearTimeout(timer); finish(null); };
    v.src = streamUrl;
  });
}
async function ensureServerOrientations(items, concurrency = 4) {
  const pending = items.filter(it => it.isServer && it.vertical === undefined);
  let idx = 0;
  async function worker() {
    while (idx < pending.length) {
      const it = pending[idx++];
      const res = await detectServerOrientation(it.streamUrl);
      it.vertical = res === null ? false : res;
    }
  }
  await Promise.all(Array.from({length: Math.min(concurrency, pending.length)}, worker));
}
const serverMusicMap = new Map();
const localFallbackStreamUrl = new Map();
const localAnimMap = new Map();  // localTrackId → { animCoverUrl, animCoverType }
 

// ══════════════════════════════════════════════════════════════
// КЛИЕНТСКИЙ МАТЧИНГ АНИМИРОВАННЫХ ОБЛОЖЕК
// Если сервер не сопоставил анимацию с треком — ищем сами
// по названию альбома, исполнителя или трека
// ══════════════════════════════════════════════════════════════
let animCoversCache = null;
let animCoversCacheAt = 0;
const ANIM_CACHE_TTL = 120000; // 2 минуты

async function ensureAnimCoversCache() {
  const now = Date.now();
  if (animCoversCache && (now - animCoversCacheAt) < ANIM_CACHE_TTL) return animCoversCache;
  if (!serverOnline) return animCoversCache || [];
  try {
    // Используем window.owntubeAuthHeader() для авторизации
    const res = await fetchWithTimeout(`${SERVER_API}/library/anim-covers`, { headers: window.owntubeAuthHeader() }, 8000);
    const data = await res.json();
    animCoversCache = (data.items && Array.isArray(data.items)) ? data.items : [];
    animCoversCacheAt = now;
    return animCoversCache;
  } catch(e) {
    return animCoversCache || [];
  }
}

function matchAnimForTrack(track) {
  if (!track || !animCoversCache || !animCoversCache.length) return null;

  // Только название трека (title / name) — альбом и исполнитель намеренно исключены.
  // Анимация с matchTypes только 'album' к треку не применяется.
  const titleKeys = [];
  if (track.title) titleKeys.push(track.title.toLowerCase().trim());
  if (track.name)  titleKeys.push(track.name.toLowerCase().trim());
  if (!titleKeys.length) return null;

  const tryFind = (onlyWebM) => {
    for (const ac of animCoversCache) {
      const isWebM = (ac.type || '').toLowerCase() === 'video/webm';
      if (onlyWebM && !isWebM) continue;
      if (!onlyWebM && isWebM) continue;

      // Пропускаем анимации, которые сервер разметил только как альбомные
      const types = ac.matchTypes || [];
      if (types.length && !types.includes('title')) continue;

      const acName = (ac.name || '').toLowerCase().trim();
      // Только точное совпадение по названию трека
      for (const key of titleKeys) {
        if (acName === key) {
          return { animCoverUrl: ac.streamUrl.startsWith('/') ? SERVER_API + ac.streamUrl : ac.streamUrl, animCoverType: ac.type || 'image/gif' };
        }
      }
    }
    return null;
  };

  return tryFind(true) || tryFind(false);
}

function matchAnimForAlbum(album, artist) {
  if (!album || album === 'Без альбома' || !animCoversCache || !animCoversCache.length) return null;
  const q = album.toLowerCase().trim();

  const tryFind = (onlyWebM) => {
    for (const ac of animCoversCache) {
      const isWebM = (ac.type || '').toLowerCase() === 'video/webm';
      if (onlyWebM && !isWebM) continue;
      if (!onlyWebM && isWebM) continue;

      // Пропускаем анимации, которые сервер разметил только как трековые
      const types = ac.matchTypes || [];
      if (types.length && !types.includes('album')) continue;

      const acName = (ac.name || '').toLowerCase().trim();
      // Только точное совпадение: имя анимации === название альбома
      if (acName === q) {
        return { animCoverUrl: ac.streamUrl.startsWith('/') ? SERVER_API + ac.streamUrl : ac.streamUrl, animCoverType: ac.type || 'image/gif' };
      }
      // Или сервер явно сопоставил альбом в matchedAlbums
      if (ac.matchedAlbums && ac.matchedAlbums.some(a => a.toLowerCase().trim() === q)) {
        return { animCoverUrl: ac.streamUrl.startsWith('/') ? SERVER_API + ac.streamUrl : ac.streamUrl, animCoverType: ac.type || 'image/gif' };
      }
    }
    return null;
  };

  return tryFind(true) || tryFind(false);
}

// Загрузка по требованию (вызывается только из buildAllTracks / mPlay / resolveTrackObj)
async function preloadAnimCovers() {
  if (animCoversEnabled && serverOnline) {
    await ensureAnimCoversCache();
    console.log(`[anim] Загружено ${animCoversCache ? animCoversCache.length : 0} анимированных обложек`);
  }
}

// ── Init ──
 
// ДОБАВЛЕНО: тихий обработчик "неважных" ошибок — раньше любая необработанная
// ошибка (в т.ч. случайная, во время быстрой навигации между вкладками/
// страницами) либо молча терялась в консоли, либо (если попадала в init())
// сносила весь интерфейс на экран "Ошибка". Теперь такие ошибки просто
// логируются и не мешают работе сайта.
window.addEventListener('error', e => console.warn('[неважная ошибка]', e.message));
window.addEventListener('unhandledrejection', e => console.warn('[неважная ошибка promise]', e.reason && e.reason.message || e.reason));

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: фикс CSS для фуллскрина.
//
// Диагноз: в index.html (инлайн <style>, НЕ в style.css — консольная
// ошибка "localhost:3000:67:5" указывала именно на встроенный тег)
// есть правила ".pb:-webkit-full-screen{...}" — псевдокласс, которого
// не существует в Firefox и других стандартных браузерах. Когда браузер
// не понимает селектор, ВСЁ правило целиком отбрасывается ("Rule set
// ignored due to bad selector") — то есть на Firefox контейнер плеера
// в полноэкранном режиме вообще не растягивался на весь экран. Правим
// добавлением современных ":fullscreen"-правил рядом (по условию не
// трогаем index.html/style.css напрямую). Каждый селектор — ОТДЕЛЬНОЕ
// правило, не через запятую, — иначе один неподдерживаемый селектор в
// списке через запятую точно так же обнулит все остальные (это и была
// исходная ошибка).
// ══════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: полноэкранная бесконечная лента шортсов (как в ТТ).
//
// Раньше "Шортсы" — это была та же самая сетка карточек, что и на
// главной, просто отфильтрованная по вертикальной ориентации; клик по
// карточке открывал обычный одиночный плеер. Никакого свайпа/ленты не
// было вообще. Теперь это полноэкранный вертикальный скролл с нативным
// scroll-snap (та же плавность и инерция, что у нативного свайпа — без
// самодельной обработки touch-жестов) и автовоспроизведением ровно того
// видео, что сейчас в кадре.
// ══════════════════════════════════════════════════════════════
let shortsPool=[];
let shortsPoolIdx=0;
let shortsObserver=null;
// ДОБАВЛЕНО: история уже показанных id в текущей сессии — не даём ленте
// повторяться, пока пул не закончится по-настоящему.
let shortsShownHistory=[];

async function buildShortsPool(preferredFirstId){
  const local=await dbAll('videos');
  const server=[...serverVideoMap.values()];
  let list=[...local,...server];
  await ensureServerOrientations(list);
  list=list.filter(v=>v.vertical);
  list=fisherYates(list);
  // ДОБАВЛЕНО: если открыли по прямой ссылке на конкретный шортс — он
  // должен быть первым в ленте, а не случайным.
  if(preferredFirstId){
    const idx=list.findIndex(v=>v.id===preferredFirstId);
    if(idx>0){const [item]=list.splice(idx,1);list.unshift(item);}
  }
  return list;
}

async function resolveShortSrc(v){
  if(v.isServer)return v.streamUrl; // уже абсолютный URL (SERVER_API + ...)
  const res=VS.load(v.id);
  return res?res.url:null;
}

function shortsCssOnce(){
  if(document.getElementById('shortsFeedStyle'))return;
  const style=document.createElement('style');
  style.id='shortsFeedStyle';
  style.textContent=`
    #shortsFeed{position:fixed;inset:0;z-index:99990;background:#000;
      overflow-y:scroll;scroll-snap-type:y mandatory;scrollbar-width:none;}
    #shortsFeed::-webkit-scrollbar{display:none;}
    #shortsFeed .sf-slide{position:relative;width:100%;height:100vh;height:100dvh;
      scroll-snap-align:start;scroll-snap-stop:always;display:flex;align-items:center;justify-content:center;
      background:#000;overflow:hidden;}
    #shortsFeed .sf-slide video{width:100%;height:100%;object-fit:contain;background:#000;}
    #shortsFeed .sf-progress{position:absolute;top:0;left:0;right:0;height:3px;background:rgba(255,255,255,.2);}
    #shortsFeed .sf-progress-fill{height:100%;width:0;background:#fff;transition:width .1s linear;}
    #shortsFeed .sf-cap{position:absolute;left:14px;right:70px;bottom:calc(24px + env(safe-area-inset-bottom,0px));
      color:#fff;font-size:14px;font-weight:500;text-shadow:0 1px 4px rgba(0,0,0,.8);pointer-events:none;}
    #shortsFeed .sf-actions{position:absolute;right:12px;bottom:calc(24px + env(safe-area-inset-bottom,0px));
      display:flex;flex-direction:column;gap:16px;align-items:center;}
    #shortsFeed .sf-actions button{width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.12);color:#fff;
      display:flex;align-items:center;justify-content:center;border:none;backdrop-filter:blur(6px);}
    #shortsFeed .sf-close{position:fixed;top:calc(14px + env(safe-area-inset-top,0px));right:14px;z-index:99991;
      width:36px;height:36px;border-radius:50%;background:rgba(0,0,0,.5);color:#fff;
      display:flex;align-items:center;justify-content:center;font-size:18px;border:1px solid rgba(255,255,255,.25);}
    #shortsFeed .sf-empty{color:#888;text-align:center;padding:40px;}

    /* ДОБАВЛЕНО: панель комментариев — выезжает СНИЗУ и занимает МЕНЬШЕ
       половины экрана, чтобы видео оставалось видно и слышно поверх неё —
       это и есть "эргономично", а не модалка на весь экран. */
    #shortsCommentsPanel{position:fixed;left:0;right:0;bottom:0;z-index:99992;
      max-height:48vh;background:#16161c;border-radius:16px 16px 0 0;
      display:flex;flex-direction:column;transform:translateY(100%);
      transition:transform .25s cubic-bezier(.2,.8,.2,1);
      padding-bottom:env(safe-area-inset-bottom,0px);}
    #shortsCommentsPanel.open{transform:translateY(0);}
    #shortsCommentsPanel .sfc-handle{width:36px;height:4px;border-radius:2px;background:#444;margin:10px auto 4px;}
    #shortsCommentsPanel .sfc-header{display:flex;align-items:center;justify-content:space-between;
      padding:6px 16px 10px;font-size:14px;font-weight:600;color:#eee;border-bottom:1px solid #262626;}
    #shortsCommentsPanel .sfc-header button{background:transparent;border:none;color:#999;width:28px;height:28px;
      display:flex;align-items:center;justify-content:center;border-radius:50%;}
    #shortsCommentsPanel .sfc-list{overflow-y:auto;padding:10px 16px;flex:1;}
    #shortsCommentsPanel .sfc-input-row{display:flex;gap:8px;padding:10px 16px;border-top:1px solid #262626;}
    #shortsCommentsPanel .sfc-input-row input{flex:1;background:#0f0f13;border:1px solid #2a2a30;border-radius:20px;
      padding:9px 14px;color:#eee;font-size:13px;outline:0;}
    #shortsCommentsPanel .sfc-input-row button{width:36px;height:36px;border-radius:50%;background:var(--a);
      color:#000;border:none;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
  `;
  document.head.appendChild(style);
}

function makeShortSlide(v,url){
  const slide=document.createElement('div');
  slide.className='sf-slide';
  slide.innerHTML=`
    <video src="${url}" playsinline loop preload="auto"></video>
    <div class="sf-progress"><div class="sf-progress-fill"></div></div>
    <div class="sf-cap">${esc(v.name||'')}</div>
    <div class="sf-actions">
      <button class="sf-cmt-btn" title="Комментарии">${ICONS.comment}</button>
      <button class="sf-mute">${ICONS.volumeOn}</button>
    </div>
  `;
  const vid=slide.querySelector('video');
  const muteBtn=slide.querySelector('.sf-mute');
  const fill=slide.querySelector('.sf-progress-fill');
  muteBtn.onclick=(e)=>{e.stopPropagation();vid.muted=!vid.muted;};
  // ИСПРАВЛЕНИЕ: "теряется звук, надо нажимать дважды". Автовоспроизведение
  // со звуком браузер часто блокирует (особенно для слайдов, подгруженных
  // сами по себе при скролле, без прямого тапа пользователя) — код молча
  // откатывался на vid.muted=true (см. ниже, catch у play()), но иконка
  // кнопки при этом не обновлялась и продолжала показывать "звук включён".
  // Слушаем 'volumechange' — событие срабатывает при ЛЮБОМ изменении
  // vid.muted, откуда бы оно ни пришло, и держим иконку синхронной всегда.
  vid.addEventListener('volumechange',()=>{muteBtn.innerHTML=vid.muted?ICONS.volumeOff:ICONS.volumeOn;});
  slide.dataset.videoName=v.name||'';
  slide.dataset.videoId=v.id;
  slide.querySelector('.sf-cmt-btn').onclick=(e)=>{e.stopPropagation();openShortsComments(v.id);};

  vid.addEventListener('timeupdate',()=>{
    if(vid.duration)fill.style.width=(vid.currentTime/vid.duration*100)+'%';
  });
  // ДОБАВЛЕНО: "в случае ошибки кодировки бросает в начало" — раньше
  // ошибка декодирования просто зависала без реакции. Теперь при ошибке
  // тихо пропускаем это видео и сразу скроллим к следующему слайду, а не
  // оставляем ленту в непонятном состоянии.
  vid.addEventListener('error',()=>{
    console.warn('[шортсы] ошибка воспроизведения, пропускаем:',v.name);
    const next=slide.nextElementSibling;
    if(next)next.scrollIntoView({behavior:'smooth'});
  });
  return slide;
}

function nextShortsVideo(){
  if(shortsPool.length===0)return null;
  if(shortsPoolIdx>=shortsPool.length){
    // Пул закончился — тасуем заново, но следим, чтобы первым не оказалось
    // то же самое видео, что было показано последним (иначе — заметный
    // повтор подряд на стыке кругов).
    const lastId=shortsShownHistory[shortsShownHistory.length-1];
    shortsPool=fisherYates(shortsPool);
    if(shortsPool.length>1&&shortsPool[0].id===lastId){
      [shortsPool[0],shortsPool[1]]=[shortsPool[1],shortsPool[0]];
    }
    shortsPoolIdx=0;
  }
  const v=shortsPool[shortsPoolIdx++];
  shortsShownHistory.push(v.id);
  return v;
}

async function appendShortsSlides(container,count){
  for(let i=0;i<count;i++){
    const v=nextShortsVideo();
    if(!v)return;
    const url=await resolveShortSrc(v);
    if(!url)continue;
    const slide=makeShortSlide(v,url);
    container.appendChild(slide);
    shortsObserver.observe(slide);
  }
}

async function openShortsFeed(preferredFirstId){
  shortsCssOnce();
  document.getElementById('mainC').style.display='none';
  document.getElementById('musicPage').classList.remove('on');
  document.getElementById('dlPage').classList.remove('on');
  document.getElementById('vp').classList.remove('on');
  // ДОБАВЛЕНО: лента шортсов теперь полноценное состояние страницы
  // (curPage='shorts'), а не просто наложенный поверх всего оверлей —
  // остальной код приложения (подсветка сайдбара, синхронизация с мобильной
  // нижней навигацией) видит её как настоящую страницу.
  curPage='shorts';
  // ИСПРАВЛЕНИЕ: "название теряется под нижним баром на мобиле" —
  // #mobileBottomNav рисуется ПОВЕРХ ленты шортсов (z-index 99998 против
  // 99990 у самой ленты), перекрывая подпись снизу экрана. У полноэкранной
  // ленты и так есть своя кнопка закрытия — нижняя навигация тут просто не
  // нужна, прячем её на время просмотра.
  const mobileNav=document.getElementById('mobileBottomNav');
  if(mobileNav)mobileNav.style.display='none';

  let feed=document.getElementById('shortsFeed');
  if(feed)feed.remove();
  feed=document.createElement('div');
  feed.id='shortsFeed';
  feed.innerHTML=`<button class="sf-close">${ICONS.close}</button>`;
  document.body.appendChild(feed);
  feed.querySelector('.sf-close').onclick=()=>{
    feed.querySelectorAll('video').forEach(v=>{try{v.pause();}catch(e){}});
    feed.remove();
    setShortUrl(null);
    if(mobileNav)mobileNav.style.display='';
    document.querySelector('[data-p="home"]')?.click();
  };

  shortsShownHistory=[];
  shortsPool=await buildShortsPool(preferredFirstId);
  shortsPoolIdx=0;
  if(!shortsPool.length){
    feed.insertAdjacentHTML('beforeend','<div class="sf-empty">Вертикальных видео пока нет</div>');
    return;
  }

  if(shortsObserver)shortsObserver.disconnect();
  shortsObserver=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      const vid=entry.target.querySelector('video');
      if(!vid)return;
      if(entry.isIntersecting&&entry.intersectionRatio>0.6){
        vid.play().catch(()=>{vid.muted=true;vid.play().catch(()=>{});});
        updateMediaSession({title:entry.target.dataset.videoName,artist:'Owntube — Шортсы',coverUrl:null});
        setShortUrl(entry.target.dataset.videoId); // ДОБАВЛЕНО: своя ссылка на активный шортс
        // Бесконечная подгрузка: почти доскроллили до конца — добавляем ещё
        const slides=[...feed.querySelectorAll('.sf-slide')];
        if(slides.indexOf(entry.target)>=slides.length-2){appendShortsSlides(feed,3);}
      }else{
        vid.pause();
        // ДОБАВЛЕНО: "при повторном просмотре должны начинаться с начала" —
        // раньше слайд просто ставился на паузу и при возврате продолжал
        // с той же позиции. Теперь сбрасываем на 0 при выходе из вида.
        vid.currentTime=0;
      }
    });
  },{root:feed,threshold:[0,0.6,1]});

  await appendShortsSlides(feed,4);
}

// ДОБАВЛЕНО: у каждого шортса тоже своя ссылка — ?s=<id>, отдельный
// параметр от обычных видео (?v=<id>), чтобы не путать один тип с другим.
// ДОБАВЛЕНО: комментарии для шортсов — выезжающая снизу панель (не на весь
// экран, чтобы видео оставалось видно и слышно) с тем же хранилищем
// комментариев, что и у обычного видео (тот же id — те же комментарии).
function openShortsComments(videoId){
  document.getElementById('shortsCommentsPanel')?.remove();
  const panel=document.createElement('div');
  panel.id='shortsCommentsPanel';
  panel.innerHTML=`
    <div class="sfc-handle"></div>
    <div class="sfc-header">Комментарии<button class="sfc-close">${ICONS.close}</button></div>
    <div class="sfc-list" id="sfcList"></div>
    <div class="sfc-input-row">
      <input id="sfcIn" type="text" placeholder="Написать комментарий..." />
      <button id="sfcSend">${ICONS.check}</button>
    </div>
  `;
  document.getElementById('shortsFeed').appendChild(panel);
  requestAnimationFrame(()=>panel.classList.add('open'));

  const renderList=()=>{
    const data=JSON.parse(localStorage.getItem('ot_cmt_'+videoId)||'[]');
    document.getElementById('sfcList').innerHTML=data.length
      ?data.map(x=>`<div class="cmt"><div class="cmt-av" style="background:${COLORS[Math.abs(hsh(x.user))%COLORS.length]}">${esc(x.user[0].toUpperCase())}</div><div class="cmt-body"><div class="cmt-hdr"><strong>${esc(x.user)}</strong><small>${new Date(x.date).toLocaleString('ru-RU')}</small></div><div class="cmt-txt">${esc(x.text)}</div></div></div>`).join('')
      :'<p style="color:var(--t2);text-align:center;padding:20px">Пока нет комментариев</p>';
  };
  renderList();

  const close=()=>{panel.classList.remove('open');setTimeout(()=>panel.remove(),250);};
  panel.querySelector('.sfc-close').onclick=close;
  panel.addEventListener('click',e=>{if(e.target===panel)close();});

  const send=()=>{
    const inp=document.getElementById('sfcIn');
    const text=inp.value.trim();
    if(!text)return;
    const user=localStorage.getItem('owntube_username')||localStorage.getItem('ot_user')||'Аноним';
    const cmts=JSON.parse(localStorage.getItem('ot_cmt_'+videoId)||'[]');
    cmts.push({user,text,date:Date.now()});
    localStorage.setItem('ot_cmt_'+videoId,JSON.stringify(cmts));
    inp.value='';
    renderList();
  };
  panel.querySelector('#sfcSend').onclick=send;
  panel.querySelector('#sfcIn').addEventListener('keydown',e=>{if(e.key==='Enter')send();});
}

function setShortUrl(id){
  try{
    const url = id ? (location.pathname + '?s=' + encodeURIComponent(id)) : location.pathname;
    if (location.pathname + location.search === url) return;
    history.replaceState({ shortId: id || null }, '', url); // replaceState — не засоряем историю на каждом свайпе
  }catch(e){console.warn('[url] не удалось обновить адрес шортса:',e.message);}
}
function getShortIdFromUrl(){
  try{ return new URLSearchParams(location.search).get('s'); }catch(e){ return null; }
}

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: мета-теги для режима "На экране Домой" (iOS).
//
// Сайты, которые реально держат музыку в фоне на iPhone (Spotify,
// SoundCloud и т.п.), полагаются именно на это: если открыть их через
// "Добавить на экран Домой", страница запускается в отдельном автономном
// режиме (без интерфейса Safari) — и получает заметно больше свободы от
// iOS для фонового аудио, чем обычная вкладка браузера. Safari считывает
// текущее состояние <head>, включая теги, добавленные JS, в момент нажатия
// "Добавить на экран Домой" — поэтому вставить их можно и отсюда, без
// правки index.html.
// ══════════════════════════════════════════════════════════════
function applyIosHomeScreenMeta(){
  if(document.querySelector('meta[name="apple-mobile-web-app-capable"]'))return;

  // ИСПРАВЛЕНИЕ: viewport без viewport-fit=cover — env(safe-area-inset-*),
  // которым посчитаны отступы под чёлку/индикатор Home по всему мобильному
  // CSS в этом файле, БЕЗ ЭТОГО ФЛАГА ВСЕГДА РАВНЫ 0. Правим существующий
  // <meta name="viewport"> через JS, раз сам index.html редактировать
  // нельзя, а не создаём дублирующий тег.
  const viewportMeta=document.querySelector('meta[name="viewport"]');
  if(viewportMeta&&!viewportMeta.content.includes('viewport-fit')){
    viewportMeta.content=viewportMeta.content+', viewport-fit=cover';
  }

  const tags=[
    {name:'apple-mobile-web-app-capable',content:'yes'},
    {name:'apple-mobile-web-app-status-bar-style',content:'black-translucent'},
    {name:'apple-mobile-web-app-title',content:'Owntube'},
    {name:'mobile-web-app-capable',content:'yes'}, // тот же смысл для Android/Chrome
    {name:'theme-color',content:'#0b0b0e'},
  ];
  for(const t of tags){
    const m=document.createElement('meta');
    m.name=t.name;m.content=t.content;
    document.head.appendChild(m);
  }

  // ДОБАВЛЕНО: иконка на экране "Домой" — SVG data URI, без отдельного
  // файла картинки (тот же плей-треугольник, что и в окне входа).
  const iconSvg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180">
    <rect width="180" height="180" rx="40" fill="#0b0b0e"/>
    <rect x="20" y="20" width="140" height="140" rx="28" fill="#00ff85"/>
    <path d="M70 52v76l62-38z" fill="#0b0b0e"/>
  </svg>`;
  const iconUrl='data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(iconSvg)));
  const iconLink=document.createElement('link');
  iconLink.rel='apple-touch-icon';
  iconLink.href=iconUrl;
  document.head.appendChild(iconLink);

  // ДОБАВЛЕНО: настоящий Web App Manifest — через Blob-URL, без создания
  // физического manifest.json на диске (index.html/новые файлы трогать
  // нельзя). Safari/Chrome читают его точно так же, как обычный файл.
  const manifest={
    name:'Owntube',
    short_name:'Owntube',
    start_url:'./',
    display:'standalone',
    background_color:'#0b0b0e',
    theme_color:'#0b0b0e',
    icons:[{src:iconUrl,sizes:'180x180',type:'image/svg+xml'}],
  };
  const manifestBlob=new Blob([JSON.stringify(manifest)],{type:'application/json'});
  const manifestLink=document.createElement('link');
  manifestLink.rel='manifest';
  manifestLink.href=URL.createObjectURL(manifestBlob);
  document.head.appendChild(manifestLink);
}

// ДОБАВЛЕНО: кнопка "Плейлисты" рядом со "Случайная подборка" в шапке
// музыкальной страницы — через JS, т.к. index.html редактировать нельзя.
function injectPlaylistsNavButton(){
  if(document.getElementById('musicPlaylistsBtn'))return;
  const randomBtn=document.getElementById('musicRandomMixBtn');
  if(!randomBtn)return;
  const btn=document.createElement('button');
  btn.id='musicPlaylistsBtn';
  btn.className='music-connect-btn';
  btn.title='Мои плейлисты';
  btn.style.marginRight='8px';
  btn.innerHTML=`${ICONS.playlist} <span>Плейлисты</span>`;
  btn.onclick=()=>renderPlaylistsPage();
  randomBtn.insertAdjacentElement('afterend',btn);
}

// ДОБАВЛЕНО: стили для кнопки "добавить в плейлист" на карточке трека —
// не мог добавить правило в index.html напрямую, поэтому инжектирую тут.
// Даю явный z-index выше, чем у кнопки лайка (z-index:2), чтобы точно
// исключить проблемы с перехватом клика оверлеем воспроизведения, и тот
// же hover-паттерн появления, что и у лайка (раньше кнопка была видна
// всегда и выбивалась из общего стиля карточек — это и было "стрёмно").
// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: своя модалка ввода текста вместо нативного prompt() —
// раньше выбор названия плейлиста выглядел как системное окно браузера/
// уведомление сервера, а не часть интерфейса сайта.
// ИСПРАВЛЕНИЕ: font-size инпута — 16px, иначе iOS Safari при фокусе
// автоматически приближает страницу (все инпуты <16px зумятся), и
// модалка уезжала при вводе названия плейлиста на iPhone.
// ══════════════════════════════════════════════════════════════
function askTextModal(title,defaultValue,submitLabel){
  return new Promise(resolve=>{
    if(document.getElementById('askTextOverlay'))document.getElementById('askTextOverlay').remove();
    const overlay=document.createElement('div');
    overlay.id='askTextOverlay';
    overlay.style.cssText='position:fixed;inset:0;z-index:999995;background:rgba(8,8,10,.7);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;opacity:0;transition:opacity .2s ease;';
    overlay.innerHTML=`
      <div style="width:320px;max-width:90vw;padding:24px;border-radius:14px;background:#16161c;border:1px solid rgba(0,255,133,.18);box-shadow:0 20px 60px rgba(0,0,0,.55);">
        <div style="font-size:15px;font-weight:600;color:#eee;margin-bottom:14px;">${esc(title)}</div>
        <input id="askTextInput" type="text" value="${esc(defaultValue||'')}" style="width:100%;box-sizing:border-box;padding:11px 13px;border-radius:9px;border:1px solid #2a2a30;background:#0f0f13;color:#eee;font-size:16px;outline:0;margin-bottom:14px;">
        <div style="display:flex;gap:8px;">
          <button id="askTextCancel" style="flex:1;padding:10px;border-radius:9px;border:1px solid #2a2a30;background:transparent;color:#aaa;font-size:13px;cursor:pointer;">Отмена</button>
          <button id="askTextOk" style="flex:1;padding:10px;border-radius:9px;border:none;background:#00ff85;color:#000;font-weight:700;font-size:13px;cursor:pointer;">${esc(submitLabel||'Готово')}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(()=>overlay.style.opacity='1');
    const input=overlay.querySelector('#askTextInput');
    input.focus();input.select();
    const close=(val)=>{overlay.style.opacity='0';setTimeout(()=>overlay.remove(),150);resolve(val);};
    overlay.querySelector('#askTextCancel').onclick=()=>close(null);
    overlay.querySelector('#askTextOk').onclick=()=>close(input.value.trim()||null);
    input.addEventListener('keydown',e=>{
      if(e.key==='Enter')close(input.value.trim()||null);
      if(e.key==='Escape')close(null);
    });
    overlay.addEventListener('click',e=>{if(e.target===overlay)close(null);});
  });
}

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: заметный баннер-ссылка на ленту шортсов над сеткой видео на
// главной. Раньше единственный вход в вертикальную ленту — маленькая
// иконка в сайдбаре среди прочих ("еле пробился до ленточного просмотра").
// Теперь разделение на горизонтальные/вертикальные видео видно сразу на
// главной странице, а не спрятано.
// ══════════════════════════════════════════════════════════════
function injectShortsPromoBanner(){
  const vg=document.getElementById('vg');
  if(!vg||document.getElementById('shortsPromoBanner'))return;
  const banner=document.createElement('div');
  banner.id='shortsPromoBanner';
  banner.style.cssText='display:none;align-items:center;gap:10px;padding:12px 16px;margin:0 0 12px;border-radius:12px;background:linear-gradient(135deg,#1a1a2a,#241a30);border:1px solid #333;cursor:pointer;';
  banner.innerHTML=`
    <div style="width:34px;height:34px;border-radius:9px;background:#2a1a0a;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff6b35" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/></svg>
    </div>
    <div style="flex:1;min-width:0;">
      <div style="font-size:14px;font-weight:600;color:#eee;">Вертикальные видео — отдельно</div>
      <div style="font-size:12px;color:var(--t2);">Здесь только горизонтальные. Для вертикальных — бесконечная лента</div>
    </div>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#888" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
  `;
  banner.onclick=()=>document.querySelector('.si[data-p="vertical"]')?.click();
  vg.parentElement.insertBefore(banner,vg);
}
// Показываем баннер, только когда реально смотрим "Главная" со всеми
// видео (не в поиске, не на других страницах) — вызывается из renderPage().
function updateShortsPromoBannerVisibility(){
  const b=document.getElementById('shortsPromoBanner');
  if(b)b.style.display=(curPage==='home'&&curTab==='all')?'flex':'none';
}

function applyPlaylistButtonCssFix(){
  if(document.getElementById('playlistBtnCssFix'))return;
  const style=document.createElement('style');
  style.id='playlistBtnCssFix';
  style.textContent=`
    .mc-playlist-btn{
      position:absolute;bottom:6px;left:6px;background:rgba(0,0,0,.55);border:none;
      width:26px;height:26px;border-radius:50%;display:flex;align-items:center;
      justify-content:center;color:#fff;cursor:pointer;opacity:0;
      transition:opacity .15s,color .15s,background .15s;z-index:3;
    }
    .mc:hover .mc-playlist-btn{opacity:1;}
    .mc-playlist-btn:hover{background:var(--a);color:#000;}
    .tp-playlist-btn{
      margin-left:auto;flex-shrink:0;background:transparent;border:none;color:var(--t2);
      width:24px;height:24px;border-radius:6px;display:flex;align-items:center;justify-content:center;
      cursor:pointer;opacity:0;transition:opacity .12s,color .12s,background .12s;
    }
    .tp-track:hover .tp-playlist-btn{opacity:1;}
    .tp-playlist-btn:hover{background:var(--a);color:#000;}
    /* ИСПРАВЛЕНИЕ (плейлисты на телефоне): кнопки «добавить в плейлист»
       были видны только по :hover, а на тач-экранах hover не наступает
       никогда — на iPhone кнопку было физически не видно, трек нельзя
       было добавить в плейлист. На устройствах без курсора показываем
       их всегда (чуть полупрозрачными, чтобы не кричали). */
    @media (hover:none),(pointer:coarse){
      .mc-playlist-btn{opacity:.75;}
      .mc-playlist-btn:active{opacity:1;background:var(--a);color:#000;}
      .tp-playlist-btn{opacity:.7;}
      .tp-playlist-btn:active{opacity:1;background:var(--a);color:#000;}
    }
  `;
  document.head.appendChild(style);
}

function applyFullscreenCssFix(){
  if(document.getElementById('fullscreenCssFix'))return;
  const style=document.createElement('style');
  style.id='fullscreenCssFix';
  style.textContent=`
    .pb:fullscreen{border-radius:0;width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;}
    .pb:fullscreen video{width:100%;height:100%;object-fit:contain;}
    video:fullscreen{width:100%;height:100%;object-fit:contain;}
  `;
  document.head.appendChild(style);
}

// ══════════════════════════════════════════════════════════════
// ИСПРАВЛЕНИЕ: «чёлка» iPhone (notch / Dynamic Island).
//
// Приложение ставится на экран «Домой» как PWA (см. applyIosHomeScreenMeta:
// apple-mobile-web-app-capable + viewport-fit=cover уже добавляются),
// а значит рисуется ПОД системную строку состояния и вырез экрана.
// Но шапка (.hdr) прибита к top:0 без учёта безопасной зоны — логотип
// и строка поиска залезали прямо под чёлку/остров, а контент прятался
// за неё.
//
// Решение без правки index.html: переопределяем переменную --hdr-h,
// включив в неё env(safe-area-inset-top) — и ВСЕ правила, которые на неё
// ссылаются (height шапки, top сайдбара и панели треков, margin-top
// .main/.vp/.music-page/.dl-page, высота .music-page), автоматически
// отъезжают вниз. Плюс padding-top самой шапке, чтобы её содержимое
// центрировалось в оставшихся 56px ПОД вырезом, а не в нём.
// На устройствах без выреза env(...) = 0 и ничего визуально не меняется.
//
// Важна точка вызова: ПОСЛЕ applyMobileEnhancements, чтобы этот <style>
// оказался в <head> позже и его правила победили при конфликте.
// ══════════════════════════════════════════════════════════════
function applyNotchSafeAreaFix(){
  if(document.getElementById('notchSafeAreaStyle'))return;
  const style=document.createElement('style');
  style.id='notchSafeAreaStyle';
  style.textContent=`
    :root{--hdr-h:calc(56px + env(safe-area-inset-top,0px));}
    .hdr{padding-top:env(safe-area-inset-top,0px);}

    /* Ландшафт iPhone: вырез уходит на боковую сторону экрана */
    @media (orientation:landscape){
      .hdr{padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));}
      .main,.vp,.dl-page{padding-left:max(24px,env(safe-area-inset-left,0px));padding-right:max(24px,env(safe-area-inset-right,0px));}
      .music-lib{padding-left:max(20px,env(safe-area-inset-left,0px));padding-right:max(24px,env(safe-area-inset-right,0px));}
      .mbar{padding-left:max(12px,env(safe-area-inset-left,0px));padding-right:max(12px,env(safe-area-inset-right,0px));}
      #mobileBottomNav{padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);}
      .track-panel{padding-right:env(safe-area-inset-right,0px);}
    }

    /* Мини-плеер и нижняя навигация уже считают safe-area-inset-bottom
       в applyMobileEnhancements; здесь дублируем нижний отступ для
       десктопного .mbar на случай PWA-режима без браузерного UI. */
    .mbar{padding-bottom:env(safe-area-inset-bottom,0px);}
  `;
  document.head.appendChild(style);
}

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: мобильная адаптация интерфейса.
//
// Диагноз: в style.css на ширине ≤640px сайдбар полностью скрывается
// (".side{display:none}"), но замены ему не было — на телефоне
// физически нечем переключаться между Главная/Музыка/Скачать/История.
// Это и есть главная причина "дизайн не оптимизирован под мобильные
// устройства". По условию редактируем только .js (без новых файлов,
// без правок index.html/style.css) — поэтому нужные стили и нижняя
// навигация добавляются здесь через JS (создание <style> и DOM-узла),
// по тому же принципу, что и профиль в шапке (см. auth-gate.js).
// ══════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: вынос .track-panel-tab из DOM .track-panel.
//
// Язычок был вложен ВНУТРЬ панели в HTML — а CSS-трансформация родителя
// (transform:translateX при .collapsed) создаёт новый containing block
// даже для position:fixed потомков, так что язычок физически едет вместе
// с панелью при любой анимации и улетает за экран вместе с ней при
// закрытии. Единственный надёжный способ починить это, не трогая
// index.html — переставить язычок в DOM так, чтобы он стал СЛЕДУЮЩИМ
// СОСЕДОМ панели, а не её потомком (тогда трансформация панели на него
// не действует), и переключить CSS-селекторы с потомка (" ") на
// "соседа" (~) — см. applyMobileEnhancements ниже.
// ══════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: у каждого видео теперь своя ссылка — как на YouTube.
//
// Реализовано через query-параметр (?v=<id>), а НЕ через путь вида
// /watch/<id>: сайт раздаётся через `npx serve -l 3000` БЕЗ флага -s
// (SPA-fallback, см. start.bat) — а значит любой путь, кроме реально
// существующих файлов на диске, при прямом переходе по ссылке или
// обновлении страницы даст 404. Ссылка вида .../?v=xxx всегда безопасна:
// она физически указывает на тот же самый index.html, просто с
// параметром, который читает уже сам JS.
// ══════════════════════════════════════════════════════════════
function setVideoUrl(id){
  try{
    const url = id ? (location.pathname + '?v=' + encodeURIComponent(id)) : location.pathname;
    if (location.pathname + location.search === url) return; // уже такой адрес — лишний шаг истории не нужен
    history.pushState({ videoId: id || null }, '', url);
  }catch(e){console.warn('[url] не удалось обновить адрес:',e.message);}
}
function getVideoIdFromUrl(){
  try{ return new URLSearchParams(location.search).get('v'); }catch(e){ return null; }
}
// Кнопки "назад"/"вперёд" в браузере — открываем или закрываем видео по
// адресной строке, без полной перезагрузки страницы.
window.addEventListener('popstate', () => {
  const id = getVideoIdFromUrl();
  if (id) {
    if (id !== curVidId) openVid(id);
  } else if (curVidId) {
    const p = document.getElementById('player');
    p.pause(); p.src = '';
    document.getElementById('vp').classList.remove('on');
    document.getElementById('endScreen').classList.remove('show');
    curVidId = null;
  }
  const artist = getArtistFromUrl();
  if (artist) {
    if (artist !== MS.artist || MS.mode !== 'artist_page') {
      showMusicPage();
      buildAllTracks().then(all => renderArtistPage(artist, all)).catch(e=>console.warn('[popstate artist]',e));
    }
  } else if (MS.mode === 'artist_page') {
    renderMusicPage('artists');
  }
});

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: у каждого исполнителя тоже своя ссылка (?artist=<имя>),
// по тому же принципу, что и у видео выше.
// ══════════════════════════════════════════════════════════════
function setArtistUrl(name){
  try{
    const url = name ? (location.pathname + '?artist=' + encodeURIComponent(name)) : location.pathname;
    if (location.pathname + location.search === url) return;
    history.pushState({ artist: name || null }, '', url);
  }catch(e){console.warn('[url] не удалось обновить адрес:',e.message);}
}
function getArtistFromUrl(){
  try{ return new URLSearchParams(location.search).get('artist'); }catch(e){ return null; }
}

function repositionTrackPanelTab(){
  // ИСПРАВЛЕНИЕ: эта функция раньше вызывалась безусловно на ЛЮБОМ экране.
  // Но вынос язычка из .track-panel в DOM ломает десктопную раскладку —
  // там .track-panel-tab обязан оставаться ДОЧЕРНИМ элементом .track-panel
  // (position:absolute:left:-28px рассчитан именно на позиционирование
  // относительно родителя с position:fixed). На десктопе язычок после
  // выноса зависал в чужом контексте позиционирования и пропадал/уезжал
  // не туда. Теперь функция реально что-то делает только на мобильной
  // ширине; на десктопе — no-op, DOM остаётся как в оригинальном index.html.
  if(!window.matchMedia('(max-width:640px)').matches)return;
  const tab=document.getElementById('trackPanelTab');
  const panel=document.getElementById('trackPanel');
  if(!tab||!panel)return;
  if(tab.previousElementSibling===panel)return; // уже переставлен
  panel.insertAdjacentElement('afterend',tab);
}

function applyMobileEnhancements(){
  if(document.getElementById('mobileEnhanceStyle'))return;

  // ДОБАВЛЕНО: см. комментарий в CSS выше про .track-panel-tab — вынести
  // язычок из DOM панели, иначе он едет вместе с ней при translateX и
  // улетает за экран при закрытии.
  repositionTrackPanelTab();

  const style=document.createElement('style');
  style.id='mobileEnhanceStyle';
  style.textContent=`
    @media (max-width:640px){
      /* ИСПРАВЛЕНИЕ: .side скрывается на ≤640px (см. style.css), но контент
         (.main/.vp/.music-page/.dl-page) и музыкальный бар (.mbar) по-прежнему
         сдвигались на margin-left/left:var(--side-w) (240px) — весь сайт был
         сжат в узкую полоску у правого края экрана. Отступа под скрытый
         сайдбар больше нет. */
      .main,.vp,.music-page,.dl-page{margin-left:0!important;}
      .mbar{left:0!important;}

      /* ИСПРАВЛЕНИЕ: мини-плеер музыки (.mbar, bottom:0 при .active) и его
         "таб"-ручка висели на той же высоте, что и новая нижняя навигация —
         буквально друг на друге. Поднимаем их над панелью навигации. */
      .mbar.active{bottom:calc(56px + env(safe-area-inset-bottom,0px))!important;}
      .mbar-tab.active{bottom:calc(var(--mbar-h) + 56px + env(safe-area-inset-bottom,0px))!important;}

      /* ИСПРАВЛЕНИЕ: "не видно имени файла" — в оригинальном CSS уже было
         правило ".mbar-meta{display:none}" на этом брейкпоинте: название
         трека и артист были скрыты вообще без какой-либо альтернативы.
         Плюс сам .mbar рассчитан на десктопную ширину — обложка + полный
         блок кнопок (шаффл/prev/play/next/повтор/дизлайк) + прогресс-бар
         с таймкодами + канвас-эквалайзер + громкость одновременно физически
         не помещаются в 320-390px. Возвращаем название (главное, что нужно
         видеть) и убираем наименее важное для тач-экрана — эквалайзер и
         громкость (регулируется железными кнопками телефона), прогресс-бар
         (время видно в развёрнутой панели треков). Из кнопок оставляем
         только prev/play/next. Тап по обложке/названию открывает полную
         панель со всеми остальными органами управления (см. JS ниже). */
      .mbar{padding:8px 12px;gap:10px;height:auto;min-height:64px;}
      .mbar-meta{display:flex!important;flex-direction:column;justify-content:center;flex:1;min-width:0;}
      .mbar-right,.mbar-prog{display:none!important;}
      .mbar-center{flex:0 0 auto!important;max-width:none;}
      .mbar-btns{gap:4px;}
      .mbar-btns .mbtn{width:34px;height:34px;}
      #mShuf,#mLoop,#mDislike{display:none!important;}

      /* ИСПРАВЛЕНИЕ: панель треков (.track-panel) — фиксированные 300px,
         на экране ~320-390px это либо съезжало за край, либо перекрывало
         почти весь остальной интерфейс. На мобиле — во всю ширину. */
      .track-panel{width:100vw!important;}
      /* ИСПРАВЛЕНИЕ: "закрывается не полностью". Анимация закрытия — это
         translateX(<ширина панели>), чтобы панель полностью ушла за экран.
         Правило выше меняет ширину на 100vw, но оригинальное правило
         ".track-panel.show.collapsed{transform:translateX(200px)}" на этом
         же брейкпоинте так и осталось со старым числом — панель "закрывалась"
         сдвигом всего на 200px, а не на всю свою (уже 100vw) ширину, и
         оставалась частично видна. Синхронизируем сдвиг с реальной шириной. */
      .track-panel.show.collapsed{transform:translateX(100vw)!important;}
      /* ИСПРАВЛЕНИЕ: "флажок съебнул за экран". .track-panel-tab был
         ВЛОЖЕН внутрь .track-panel в HTML — а значит ехал ВМЕСТЕ с ней при
         анимации translateX(100vw) (закрытие) и улетал за экран заодно с
         панелью. На десктопе это случайно работало из-за узкой ширины
         панели (300px) и смещения язычка на -28px — арифметика сходилась
         так, что после сдвига он оказывался у правого края экрана. На
         100vw-панели так не выходит: сдвиг на всю ширину экрана уносит
         вместе с ней и язычок, независимо от его смещения.
         CSS-трансформация родителя создаёт новый containing block даже для
         position:fixed потомков — так что "просто сделать fixed" не
         помогает, пока язычок остаётся ВНУТРИ .track-panel. Единственное
         решение — вынести его из DOM панели (см. функцию repositionTrackPanelTab
         ниже, вызывается из applyMobileEnhancements), чтобы он вообще не
         зависел от transform родителя, и управлять им через селектор
         "соседа" (~), а не потомка. */
      .track-panel-tab{
        display:none!important;
        position:fixed!important;left:0!important;right:auto!important;top:50%!important;
        transform:translateY(-50%) scaleX(-1)!important;
        transition:transform .25s ease!important;
        z-index:100!important;
      }
      #trackPanel.show ~ .track-panel-tab{display:flex!important;}
      .track-panel-tab svg{transform:scaleX(-1);} /* иконку возвращаем в нормальный вид */
      #trackPanel.collapsed ~ .track-panel-tab{transform:translateY(-50%) scaleX(1)!important;}
      #trackPanel.collapsed ~ .track-panel-tab svg{transform:scaleX(1);}

      body{padding-bottom:calc(58px + env(safe-area-inset-bottom,0px));}
      #mobileBottomNav{
        position:fixed;left:0;right:0;bottom:0;z-index:99998;
        display:flex;justify-content:space-around;align-items:stretch;
        height:calc(56px + env(safe-area-inset-bottom,0px));
        padding-bottom:env(safe-area-inset-bottom,0px);
        background:#101014;border-top:1px solid #232329;
      }
      #mobileBottomNav .mbn-item{
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        gap:3px;color:#888;font-size:10px;flex:1;
        -webkit-tap-highlight-color:transparent;user-select:none;
      }
      #mobileBottomNav .mbn-item.on{color:#00ff85;}
      #mobileBottomNav .mbn-dot{width:5px;height:5px;border-radius:50%;background:currentColor;opacity:0;}
      #mobileBottomNav .mbn-item.on .mbn-dot{opacity:1;}
      /* Увеличенные зоны нажатия для контролов плеера — палец толще курсора */
      .pc-btn,#pcFs,#pcPip,#pcVol{min-width:42px;min-height:42px;}

      /* ИСПРАВЛЕНИЕ: раньше здесь был flex-wrap — шапка переносилась на
         вторую строку, но .main/.vp/.music-page/.dl-page отступают от неё
         на ФИКСИРОВАННЫЙ var(--hdr-h) (56px), не зависящий от реальной
         высоты шапки. Вторая строка шапки при переносе просто оказывалась
         ПОД контентом — то самое наслаивание. Вместо переноса — шапка
         остаётся в одну строку и сжимается: логотип теряет подпись,
         зазоры и отступы уменьшены.
      */
      .hdr{padding:0 10px;gap:8px;flex-wrap:nowrap;}
      .logo{min-width:auto!important;gap:6px;}
      .logo span{display:none;}
      #authProfileBar{margin-left:auto;}
      #authProfileBar span{max-width:70px!important;}

      /* Панель быстрой загрузки в шапке — без ширины по умолчанию, на узком
         экране могла вылезать за края вместо переноса полей. */
      .dl-inline{max-width:94vw!important;flex-wrap:wrap;}
    }
    @media (min-width:641px){ #mobileBottomNav{display:none!important;} }
  `;
  document.head.appendChild(style);

  const items=[
    {p:'home',label:'Главная'},
    {p:'vertical',label:'Шортсы'},
    {p:'music',label:'Музыка'},
    {p:'downloader',label:'Качать'},
    {p:'history',label:'История'},
  ];
  const nav=document.createElement('div');
  nav.id='mobileBottomNav';
  nav.innerHTML=items.map(it=>`<div class="mbn-item" data-mp="${it.p}"><div class="mbn-dot"></div><span>${it.label}</span></div>`).join('');
  document.body.appendChild(nav);

  // Переиспользуем существующие пункты сайдбара — не дублируем логику
  // переключения страниц, просто "нажимаем" за пользователя нужный .si.
  nav.querySelectorAll('.mbn-item').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const target=document.querySelector(`.si[data-p="${btn.dataset.mp}"]`);
      if(target)target.click();
    });
  });

  const syncActive=()=>{
    const activeSi=document.querySelector('.si.on');
    const p=activeSi?activeSi.dataset.p:null;
    nav.querySelectorAll('.mbn-item').forEach(x=>x.classList.toggle('on',x.dataset.mp===p));
  };
  syncActive();
  // Подсветка синхронизируется и при переключении из других мест (клавиши,
  // клики по карточкам и т.д.), а не только по клику в самой нижней панели.
  document.querySelectorAll('.si').forEach(si=>{
    new MutationObserver(syncActive).observe(si,{attributes:true,attributeFilter:['class']});
  });

  // ДОБАВЛЕНО: на мобиле компактный мини-плеер прячет часть кнопок
  // (шаффл/повтор/дизлайк/прогресс/громкость), чтобы освоить место под
  // название трека. Тап по обложке или названию открывает полную панель
  // треков — там доступны все спрятанные органы управления.
  const mbarInfoArea=document.getElementById('mbarArt');
  const mbarMeta=document.getElementById('mbar')?.querySelector('.mbar-meta');
  [mbarInfoArea,mbarMeta].forEach(el=>{
    if(!el)return;
    el.style.cursor='pointer';
    el.addEventListener('click',()=>{
      if(!window.matchMedia('(max-width:640px)').matches)return;
      const p=document.getElementById('trackPanel');
      if(p&&p.classList.contains('show'))toggleTP();
    });
  });
}


async function init(){
  // openDB() — единственный по-настоящему фатальный шаг: без локальной базы
  // сайт не может работать вообще, поэтому его ошибка ниже всё ещё показывает
  // экран "Ошибка" с кнопкой сброса базы.
  await openDB();

  if(!localStorage.getItem('ot_user')){
    // Если уже вошли в аккаунт — используем имя аккаунта вместо анонимного
    // prompt() (комментарии теперь тоже привязаны к аккаунту, а не к
    // случайному имени, введённому один раз в браузере).
    const accountName = localStorage.getItem('owntube_username');
    const n = accountName || prompt('Как вас зовут?','Аноним') || 'Аноним';
    localStorage.setItem('ot_user',n);
  }
  dynCover=localStorage.getItem('ot_dyn_cover')==='1';

  try{ initEvents();initMusicCtrl();initSearch();initTP();initPlayerControls(); }
  catch(e){ console.warn('[init] сбой инициализации UI-обработчиков (не критично):', e); }

  try{ applyMobileEnhancements(); }
  catch(e){ console.warn('[init] сбой мобильной адаптации (не критично):', e); }

  try{ applyNotchSafeAreaFix(); } // ИСПРАВЛЕНИЕ: чёлка iPhone — см. комментарий у функции
  catch(e){ console.warn('[init] сбой safe-area фикса (не критично):', e); }

  try{ applyFullscreenCssFix(); }
  catch(e){ console.warn('[init] сбой CSS-фикса фуллскрина (не критично):', e); }

  try{ setupMediaSessionHandlers(); }
  catch(e){ console.warn('[init] сбой Media Session (не критично):', e); }

  try{ applyIosHomeScreenMeta(); }
  catch(e){ console.warn('[init] сбой мета-тегов iOS (не критично):', e); }

  try{ injectPlaylistsNavButton(); }
  catch(e){ console.warn('[init] сбой кнопки плейлистов (не критично):', e); }

  try{ applyPlaylistButtonCssFix(); }
  catch(e){ console.warn('[init] сбой стилей кнопки плейлиста (не критично):', e); }

  try{ injectShortsPromoBanner(); }
  catch(e){ console.warn('[init] сбой баннера шортсов (не критично):', e); }

  try{ await checkServerStatus(); }
  catch(e){ console.warn('[init] сбой проверки статуса сервера (не критично):', e); }

  try{ await hydrateLikesFromAccount(); } // ДОБАВЛЕНО: лайки из аккаунта, не только из браузера
  catch(e){ console.warn('[init] сбой загрузки лайков аккаунта (не критично):', e); }

  try{ await hydratePlaylistsFromAccount(); } // ДОБАВЛЕНО: плейлисты аккаунта
  catch(e){ console.warn('[init] сбой загрузки плейлистов (не критично):', e); }

  setInterval(checkServerStatus, 20000);
  setInterval(()=>{
    if(curPage==='music'&&MS.mode==='artist_page'&&MS.artist){
      buildAllTracks().then(all=>renderArtistPage(MS.artist,all)).catch(e=>console.warn('[artist_page]',e));
    }
  }, BANNER_ROTATE_HOURS*3600*1000);

  try{ updateNotice(); await renderPage(); }
  catch(e){ console.warn('[init] сбой первого рендера страницы (не критично):', e); }

  // ДОБАВЛЕНО: открываем видео прямо со страницы загрузки, если в адресе
  // есть ?v=<id> — это и есть та самая "своя ссылка" в действии: по
  // прямому переходу/шэрингу ссылки видео открывается сразу.
  try{
    const deepLinkId=getVideoIdFromUrl();
    if(deepLinkId)await openVid(deepLinkId);
  }catch(e){ console.warn('[init] сбой открытия видео по ссылке (не критично):', e); }

  // ДОБАВЛЕНО: то же самое для страницы исполнителя (?artist=<имя>).
  try{
    const deepLinkArtist=getArtistFromUrl();
    if(deepLinkArtist){
      showMusicPage();
      const all=await buildAllTracks();
      await renderArtistPage(deepLinkArtist,all);
    }
  }catch(e){ console.warn('[init] сбой открытия исполнителя по ссылке (не критично):', e); }

  // ДОБАВЛЕНО: то же самое для шортса (?s=<id>) — открываем ленту сразу
  // с нужным видео первым.
  try{
    const deepLinkShort=getShortIdFromUrl();
    if(deepLinkShort)await openShortsFeed(deepLinkShort);
  }catch(e){ console.warn('[init] сбой открытия шортса по ссылке (не критично):', e); }

  (async()=>{
    try{
      const restored=await restoreHandle();
      await restoreMusic();
      if(restored){await renderPage();setTimeout(()=>regenMissing(),2000);}
    }catch(e){ console.warn('[init] сбой восстановления локальных папок (не критично):', e); }
  })();
  console.log('Owntube v28 + Server integration');
}
 
try{await init();}
catch(e){
  console.error(e);
  document.body.innerHTML=`<div style="padding:60px;text-align:center;color:#fff"><h1>Ошибка</h1><p style="color:#aaa;margin-top:12px">${e.message}</p><br><button onclick="indexedDB.deleteDatabase('${DB_NAME}');location.reload()" style="background:#00ff85;color:#000;border:none;padding:12px 24px;border-radius:8px;font-size:16px;font-weight:700;cursor:pointer">Сбросить базу</button></div>`;
}
})();