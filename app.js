
// ─── STATO ────────────────────────────────────────────────────────────────────
const CARDS = [];          // [{ name, color, transactions[] }]
let allTx = [];
let filteredTx = [];
let period = 'all';
let dateFrom = null, dateTo = null;
let currentPage = 1;
const PAGE_SIZE = 20;
let sortKey = 'date', sortDir = 'desc';
let searchQ = '';
let catChart = null, monthChart = null;
let _catPickerIdx = -1;
let selectedCats = new Set();
let customCats   = (function() {
  try { return JSON.parse(localStorage.getItem('spese-custom-cats') || '[]'); } catch { return []; }
})();

function getAllCats() {
  return [...CATEGORY_RULES, ...customCats, { name: 'Altro', emoji: '📦' }];
}
function saveCustomCats(cats) {
  localStorage.setItem('spese-custom-cats', JSON.stringify(cats));
}

const CAT_COLORS = [
  '#3aba8a','#4a8fd6','#dba244','#e05a5a','#9b72d6',
  '#3bbfda','#d64a8a','#72d63b','#da8b3b','#6e6e6e'
];

// ─── COSTANTI CARTE ───────────────────────────────────────────────────────────
const CARD_COLORS = ['#3aba8a', '#4a8fd6', '#dba244'];
const CARD_NAMES  = ['BPR', 'POSTEPAY EVOLUTION', 'POSTEPAY'];
const CARD_FILES  = ['bpr.json', 'postepay-evolution.json', 'postepay.json'];

// ─── CATEGORIE ────────────────────────────────────────────────────────────────
const CATEGORY_RULES = [
  { name: 'Supermercati',       emoji: '🛒', keywords: ['supermercato','esselunga','conad','coop','eurospin','penny','lidl','aldi','carrefour','pam','despar','bennet','iper','md ','mercatone','il gigante','grocery','superstore','alimentari','frutta e verdura'] },
  { name: 'Ristoranti & Bar',   emoji: '🍕', keywords: ['ristorante','pizzeria','trattoria','osteria','bar ','caffè','caffe','mcdonald','burger','subway','pizza','sushi','kebab','pasticceria','gelateria','cafe','restaurant','dining','just eat','deliveroo','glovo','uber eat'] },
  { name: 'Trasporti',          emoji: '🚗', keywords: ['eni','agip','q8','tamoil','ip ','shell','esso','benzina','gasolio','autostrada','telepass','atm ','atac','trenord','trenitalia','italo','ryanair','easyjet','flixbus','taxi','uber','blablacar','parking','parcheggio','stazione','aeroporto','airport','fuel','petrol','train','bus ','metro '] },
  { name: 'Moto',               emoji: '🏍️', keywords: ['scooter','yamaha','kawasaki','ducati','ktm','vespa','piaggio','aprilia','benelli','triumph','motofficina','officina moto','assicurazione moto','revisione moto','casco'] },
  { name: 'Shopping',           emoji: '👗', keywords: ['zara','h&m','mango','pull&bear','primark','uniqlo','nike','adidas','decathlon','amazon','ebay','zalando','asos','shein','abbigliamento','moda','scarpe','borsa','gioielleria','ottica','feltrinelli','mondadori','ikea','leroy merlin','bricocenter','bricoman','euronics','mediaworld','unieuro','apple store','samsung'] },
  { name: 'Salute & Farmacia',  emoji: '💊', keywords: ['farmacia','parafarmacia','medico','dentista','dottore','clinica','ospedale','analisi','otorino','fisioterapia','droghe','farmaci','pillole','lloyds','doc','laboratory','pharmacy','health','doctor'] },
  { name: 'Abbonamenti',        emoji: '📱', keywords: ['netflix','spotify','amazon prime','apple','google','microsoft','adobe','dropbox','tim ','vodafone','windtre','fastweb','iliad','enel','a2a','hera','iren','gas','acqua','condominio','assicurazione','telecom','subscription','premium'] },
  { name: 'Casa',               emoji: '🏠', keywords: ['ikea','leroy','bricofer','bricoman','obi ','castorama','arredamento','materasso','divano','tende','mobili','cucina','elettrodomestici','bosch','lavatrice','lavastoviglie'] },
  { name: 'Sport & Benessere',  emoji: '🏋️', keywords: ['palestra','gym','fitness','sport','calcio','tennis','nuoto','piscina','parrucchiere','barbiere','estetista','spa','massaggio','salon','beauty','acconciature'] },
  { name: 'Cultura',            emoji: '📚', keywords: ['libreria','libro','corso','formazione','università','scuola','museum','museo','teatro','cinema','concerti','kindle','audible','education'] },
  { name: 'Viaggi',             emoji: '✈️', keywords: ['hotel','b&b','airbnb','booking','trivago','expedia','hostel','albergo','agriturismo','camping','resort','ryanair','easyjet','alitalia','ita','wizz','vacanza','holiday'] },
  { name: 'Accrediti',          emoji: '💰', keywords: ['stipendio','accredito','rimborso','bonifico','salary','income','refund','cashback','restituzione'] },
];

function categorize(desc) {
  const d = (desc || '').toLowerCase();
  for (const cat of CATEGORY_RULES) {
    if (cat.keywords.some(k => d.includes(k))) return cat;
  }
  return { name: 'Altro', emoji: '📦' };
}

// ─── PERSISTENZA — File System Access API ────────────────────────────────────
// La cartella "data" viene selezionata una volta dall'utente via picker.
// L'handle viene memorizzato in IndexedDB per riaprirlo nelle sessioni successive.
// Chrome/Edge: funziona aprendo l'HTML direttamente (file://) o via server.
// Firefox: non supporta showDirectoryPicker — mostrare avviso.

let dirHandle = null;

async function openHandleDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('spese-v2', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('h');
    r.onsuccess  = () => res(r.result);
    r.onerror    = () => rej(r.error);
  });
}

async function saveHandle(h) {
  try {
    const db = await openHandleDB();
    await new Promise((res, rej) => {
      const tx = db.transaction('h', 'readwrite');
      tx.objectStore('h').put(h, 'dir');
      tx.oncomplete = res;
      tx.onerror    = () => rej(tx.error);
    });
  } catch {}
}

async function loadHandle() {
  try {
    const db = await openHandleDB();
    return await new Promise(res => {
      const r = db.transaction('h', 'readonly').objectStore('h').get('dir');
      r.onsuccess = () => res(r.result || null);
      r.onerror   = () => res(null);
    });
  } catch { return null; }
}

// ─── BANNER CARTELLA ─────────────────────────────────────────────────────────
function showFolderBanner(reconnect) {
  const b   = document.getElementById('folderBanner');
  const msg = document.getElementById('folderMsg');
  const btn = document.getElementById('folderBtn');
  if (!b) return;
  b.style.display = 'flex';
  if (reconnect) {
    msg.textContent = '🔄 Riconnetti la cartella dati per riprendere il salvataggio automatico';
    btn.textContent = 'Riconnetti';
    btn.onclick     = reconnectFolder;
  } else {
    msg.textContent = '📁 Seleziona la cartella "data" per salvare le transazioni nei file JSON';
    btn.textContent = 'Seleziona cartella';
    btn.onclick     = selectFolder;
  }
}

function hideFolderBanner() {
  const b = document.getElementById('folderBanner');
  if (b) b.style.display = 'none';
}

// Deve essere chiamata direttamente da un click utente
async function selectFolder() {
  if (!window.showDirectoryPicker) {
    showToast('⚠️ Usa Chrome o Edge — Firefox non supporta la scrittura di file locali');
    return;
  }
  try {
    dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    await saveHandle(dirHandle);
    hideFolderBanner();
    await loadAllCards();
    showToast('✅ Cartella collegata — i CSV verranno salvati automaticamente');
  } catch (e) {
    if (e.name !== 'AbortError') showToast('⚠️ Selezione annullata');
  }
}

async function reconnectFolder() {
  const stored = await loadHandle();
  if (!stored) { await selectFolder(); return; }
  try {
    const perm = await stored.requestPermission({ mode: 'readwrite' });
    if (perm === 'granted') {
      dirHandle = stored;
      hideFolderBanner();
      await loadAllCards();
      showToast('✅ Cartella ricollegata');
    } else {
      showToast('⚠️ Permesso negato — riprova');
    }
  } catch { await selectFolder(); }
}

// ─── LETTURA / SCRITTURA JSON ─────────────────────────────────────────────────
async function readJson(slotIdx) {
  if (!dirHandle) return [];
  try {
    const fh   = await dirHandle.getFileHandle(CARD_FILES[slotIdx], { create: true });
    const text = await (await fh.getFile()).text();
    if (!text.trim()) return [];
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

async function writeJson(slotIdx, data) {
  if (!dirHandle) return;
  try {
    const fh = await dirHandle.getFileHandle(CARD_FILES[slotIdx], { create: true });
    const w  = await fh.createWritable();
    await w.write(JSON.stringify(data, null, 2));
    await w.close();
  } catch (e) {
    console.error('writeJson error', e);
    showToast('⚠️ Errore salvataggio — controlla i permessi della cartella');
  }
}

// ─── MERGE TRANSAZIONI ────────────────────────────────────────────────────────
function txKey(tx) {
  const d = tx.date instanceof Date ? tx.date : new Date(tx.date);
  const dk = isNaN(d) ? '' :
    `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return `${dk}|${Number(tx.amount).toFixed(2)}|${(tx.desc || '').trim().toLowerCase().substring(0, 30)}`;
}

function mergeTx(existing, incoming) {
  const seen   = new Set(existing.map(txKey));
  const result = [...existing];
  let added = 0;
  for (const tx of incoming) {
    const k = txKey(tx);
    if (!seen.has(k)) { result.push(tx); seen.add(k); added++; }
  }
  return { result, added };
}

// ─── CSV PARSING ──────────────────────────────────────────────────────────────
// Formato atteso:  Data;Importo;Descrizione
// Data:            DD/MM/YYYY  (anche DD-MM-YYYY o YYYY-MM-DD)
// Importo:         numero, . o , come decimale; negativo = spesa
// Separatore:      ; (rilevato automaticamente, funziona anche con , e tab)

function parseDate(s) {
  if (!s) return null;
  s = s.trim().replace(/['"]/g, '');
  let m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (m) {
    let y = parseInt(m[3]); if (y < 100) y += 2000;
    const d = new Date(y, parseInt(m[2]) - 1, parseInt(m[1]));
    return isNaN(d) ? null : d;
  }
  m = s.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/);
  if (m) {
    const d = new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
    return isNaN(d) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function parseAmount(s) {
  if (s == null || s === '') return NaN;
  s = String(s).trim().replace(/[€$£\s'"]/g, '');
  if (/\d\.?\d*,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return parseFloat(s);
}

function parseCSV(text, cardName) {
  const parsed = Papa.parse(text.trim(), {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: false,
  });

  if (!parsed.data.length) return [];

  const rawHeaders = Object.keys(parsed.data[0]);
  const headers    = rawHeaders.map(h => h.trim().toLowerCase().replace(/[^a-z]/g, ''));

  const find = (...candidates) => {
    for (const c of candidates) {
      const i = headers.findIndex(h => h.startsWith(c) || h.includes(c));
      if (i >= 0) return rawHeaders[i];
    }
    return null;
  };

  const dateCol = find('data', 'date', 'datum', 'fecha');
  const amtCol  = find('importo', 'import', 'amount', 'valore', 'totale', 'importu');
  const descCol = find('descrizione', 'descriz', 'descript', 'causale', 'narraz', 'detail', 'memo', 'note', 'oggetto');

  if (!dateCol || !amtCol) return [];

  const txs = [];
  for (const row of parsed.data) {
    const date = parseDate(row[dateCol]);
    if (!date) continue;
    const amount = parseAmount(row[amtCol]);
    if (isNaN(amount)) continue;
    const desc = descCol ? (row[descCol] || '').trim() : '';
    const cat  = categorize(desc);
    txs.push({ date, desc, amount, category: cat.name, emoji: cat.emoji, card: cardName, excluded: false });
  }
  return txs;
}

// ─── CARICAMENTO CARTE DA JSON ────────────────────────────────────────────────
async function loadCard(slotIdx) {
  const raw = await readJson(slotIdx);
  const txs = raw.map(tx => ({ ...tx, date: new Date(tx.date) }));
  while (CARDS.length <= slotIdx) CARDS.push(null);
  CARDS[slotIdx] = { name: CARD_NAMES[slotIdx], color: CARD_COLORS[slotIdx], transactions: txs };
  updateCardUI(slotIdx, txs.length);
}

async function loadAllCards() {
  for (let i = 0; i < CARD_NAMES.length; i++) await loadCard(i);
  if (CARDS.some(c => c && c.transactions.length > 0)) rebuildAll();
}

function updateCardUI(slotIdx, count) {
  const el = document.getElementById('slot' + slotIdx);
  if (!el) return;
  if (count > 0) {
    el.classList.add('has-file');
    el.querySelector('.upload-label').textContent = CARD_NAMES[slotIdx];
    el.querySelector('.upload-sub').textContent   = count + ' transazioni';
    let fn = el.querySelector('.upload-filename');
    if (!fn) { fn = document.createElement('div'); fn.className = 'upload-filename'; el.appendChild(fn); }
    fn.textContent = '✓ ' + count + ' transazioni salvate';
  } else {
    el.classList.remove('has-file');
    el.querySelector('.upload-label').textContent = CARD_NAMES[slotIdx];
    el.querySelector('.upload-sub').textContent   = 'Trascina o clicca per caricare il CSV';
    const fn = el.querySelector('.upload-filename');
    if (fn) fn.remove();
  }
}

// ─── CARICAMENTO CSV ──────────────────────────────────────────────────────────
function loadFile(input, slotIdx) {
  const file = input.files[0];
  if (!file) return;
  input.value = '';   // reset: permette di ricaricare lo stesso file

  const reader = new FileReader();
  reader.onload = async e => {
    const cardName = CARD_NAMES[slotIdx];
    const newTxs   = parseCSV(e.target.result, cardName);

    if (newTxs.length === 0) {
      showToast('⚠️ Nessuna transazione riconosciuta. Formato atteso: Data;Importo;Descrizione');
      return;
    }

    // Leggi dati esistenti dal JSON su disco
    const existingRaw = await readJson(slotIdx);
    const existing    = existingRaw.map(tx => ({ ...tx, date: new Date(tx.date) }));

    // Merge senza duplicati
    const { result: merged, added } = mergeTx(existing, newTxs);

    // Salva JSON aggiornato su disco
    await writeJson(slotIdx, merged);

    // Aggiorna stato in memoria
    while (CARDS.length <= slotIdx) CARDS.push(null);
    CARDS[slotIdx] = { name: cardName, color: CARD_COLORS[slotIdx], transactions: merged };

    updateCardUI(slotIdx, merged.length);
    rebuildAll();
    showToast(`✅ ${cardName}: +${added} nuove transazioni (totale: ${merged.length})`);
  };
  reader.readAsText(file, 'UTF-8');
}

// ─── SVUOTA CARTA ─────────────────────────────────────────────────────────────
async function clearCard(slotIdx) {
  const card = CARDS[slotIdx];
  if (!card || card.transactions.length === 0) {
    showToast('⚠️ La carta è già vuota');
    return;
  }
  if (!confirm(`Eliminare tutte le ${card.transactions.length} transazioni di ${CARD_NAMES[slotIdx]}?`)) return;

  CARDS[slotIdx] = { name: CARD_NAMES[slotIdx], color: CARD_COLORS[slotIdx], transactions: [] };
  await writeJson(slotIdx, []);
  updateCardUI(slotIdx, 0);

  if (CARDS.some(c => c && c.transactions.length > 0)) rebuildAll();
  else resetDashboard();
  showToast(`✅ ${CARD_NAMES[slotIdx]} svuotata`);
}

// ─── INIT ─────────────────────────────────────────────────────────────────────
window.addEventListener('load', async () => {
  const stored = await loadHandle();
  if (stored) {
    const perm = await stored.queryPermission({ mode: 'readwrite' });
    if (perm === 'granted') {
      dirHandle = stored;
      hideFolderBanner();
      await loadAllCards();
    } else {
      showFolderBanner(true);  // mostra "Riconnetti"
    }
  } else {
    showFolderBanner(false);   // mostra "Seleziona cartella"
  }
});

// ─── REBUILD ─────────────────────────────────────────────────────────────────
function rebuildAll(keepPage = false) {
  const active = CARDS.filter(Boolean);
  if (!active.length) return;

  allTx = active.flatMap(c => c.transactions);
  allTx.sort((a, b) => new Date(b.date) - new Date(a.date));

  document.getElementById('filtersRow').style.display  = 'flex';
  document.getElementById('kpiRow').style.display      = 'grid';
  document.getElementById('chartsGrid').style.display  = 'grid';
  document.getElementById('tableFooter').style.display = 'flex';

  updateCatFilters();
  applyFilter(keepPage);
}

function applyFilter(keepPage = false) {
  let txs = [...allTx];
  const now = new Date();

  if (period === '1m') {
    const cut = new Date(now); cut.setMonth(cut.getMonth() - 1);
    txs = txs.filter(t => new Date(t.date) >= cut);
  } else if (period === '3m') {
    const cut = new Date(now); cut.setMonth(cut.getMonth() - 3);
    txs = txs.filter(t => new Date(t.date) >= cut);
  } else if (period === '6m') {
    const cut = new Date(now); cut.setMonth(cut.getMonth() - 6);
    txs = txs.filter(t => new Date(t.date) >= cut);
  } else if (period === 'ytd') {
    txs = txs.filter(t => new Date(t.date).getFullYear() === now.getFullYear());
  } else if (period === 'custom' && dateFrom && dateTo) {
    txs = txs.filter(t => new Date(t.date) >= dateFrom && new Date(t.date) <= dateTo);
  }

  if (selectedCats.size > 0) {
    txs = txs.filter(t => selectedCats.has(t.category));
  }

  filteredTx = txs;
  updateKPIs();
  updateCharts();
  filterTable(keepPage);
}

function updateCatFilters() {
  const cats = [...new Set(allTx.map(t => t.category))].sort();
  const row  = document.getElementById('catFiltersRow');
  const pills = document.getElementById('catFilterPills');
  if (!cats.length) { row.style.display = 'none'; return; }
  row.style.display = 'flex';

  const allActive = selectedCats.size === 0;
  pills.innerHTML =
    `<button class="filter-btn ${allActive ? 'active' : ''}" onclick="clearCatFilter()">Tutte</button>` +
    cats.map(cat => {
      const rule = getAllCats().find(r => r.name === cat) || { emoji: '📦' };
      return `<button class="filter-btn ${selectedCats.has(cat) ? 'active' : ''}" onclick="toggleCatFilter('${cat}')">${rule.emoji} ${cat}</button>`;
    }).join('');
}

function toggleCatFilter(cat) {
  if (selectedCats.has(cat)) selectedCats.delete(cat);
  else selectedCats.add(cat);
  applyFilter();
  updateCatFilters();
}

function clearCatFilter() {
  selectedCats.clear();
  applyFilter();
  updateCatFilters();
}

function setPeriod(btn, p) {
  period = p;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  applyFilter();
}

function setCustomRange() {
  const f = document.getElementById('dateFrom').value;
  const t = document.getElementById('dateTo').value;
  if (!f || !t) return;
  dateFrom = new Date(f); dateTo = new Date(t);
  period = 'custom';
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  applyFilter();
}

// ─── KPI ──────────────────────────────────────────────────────────────────────
function fmt(n) {
  return '€' + Math.abs(n).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function updateKPIs() {
  const activeTx = filteredTx.filter(t => !t.excluded);
  const expenses = activeTx.filter(t => t.amount < 0);
  const total    = expenses.reduce((s, t) => s + Math.abs(t.amount), 0);

  const dates   = filteredTx.map(t => new Date(t.date));
  const minDate = new Date(Math.min(...dates));
  const maxDate = new Date(Math.max(...dates));
  const months  = Math.max(1, (maxDate.getFullYear() - minDate.getFullYear()) * 12 + (maxDate.getMonth() - minDate.getMonth()) + 1);
  const avg     = total / months;

  const catTotals = {};
  expenses.forEach(t => { catTotals[t.category] = (catTotals[t.category] || 0) + Math.abs(t.amount); });
  const topCat     = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];
  const topCatRule = CATEGORY_RULES.find(c => c.name === topCat?.[0]) || { emoji: '📦' };

  document.getElementById('kpiTotal').textContent    = fmt(total);
  document.getElementById('kpiTotalSub').textContent = expenses.length + ' transazioni in uscita';
  document.getElementById('kpiAvg').textContent      = fmt(avg);
  document.getElementById('kpiAvgSub').textContent   = 'su ' + months + ' ' + (months === 1 ? 'mese' : 'mesi');
  document.getElementById('kpiCount').textContent    = activeTx.length;
  document.getElementById('kpiCountSub').textContent = CARDS.filter(Boolean).length + ' carte';
  document.getElementById('kpiTopCat').textContent   = topCat ? topCatRule.emoji + ' ' + topCat[0] : '—';
  document.getElementById('kpiTopCatSub').textContent = topCat ? fmt(topCat[1]) + ' spesi' : '';
}

// ─── GRAFICI ──────────────────────────────────────────────────────────────────
function updateCharts() {
  updateCatChart();
  updateCardBars();
  updateMonthChart();
}

function updateCatChart() {
  const expenses  = filteredTx.filter(t => t.amount < 0 && !t.excluded);
  const catTotals = {};
  expenses.forEach(t => { catTotals[t.category] = (catTotals[t.category] || 0) + Math.abs(t.amount); });
  const sorted = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  const labels = sorted.map(([k]) => k);
  const data   = sorted.map(([, v]) => Math.round(v));
  const total  = data.reduce((s, v) => s + v, 0);
  const colors = CAT_COLORS;

  document.getElementById('catLegend').innerHTML = labels.map((l, i) =>
    `<span class="cat-pill" style="background:${colors[i % colors.length]}22;border-color:${colors[i % colors.length]}44;color:${colors[i % colors.length]}">
      <span class="cat-dot" style="background:${colors[i % colors.length]}"></span>${l}
    </span>`
  ).join('');

  if (catChart) catChart.destroy();
  catChart = new Chart(document.getElementById('catChart'), {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data, backgroundColor: labels.map((_, i) => colors[i % colors.length]), borderWidth: 2, borderColor: '#242422' }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '68%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` ${ctx.label}: €${ctx.raw.toLocaleString('it-IT')} (${Math.round(ctx.raw / total * 100)}%)` } }
      }
    }
  });
}

function updateCardBars() {
  const active = CARDS.filter(Boolean);
  const totals = active.map(c => ({
    name: c.name, color: c.color,
    total: filteredTx.filter(t => t.card === c.name && t.amount < 0 && !t.excluded).reduce((s, t) => s + Math.abs(t.amount), 0)
  }));
  const maxT = Math.max(...totals.map(t => t.total), 1);
  document.getElementById('cardBars').innerHTML = totals.sort((a, b) => b.total - a.total).map(t => `
    <div class="card-bar-row">
      <div class="card-bar-name">${t.name}</div>
      <div class="card-bar-track">
        <div class="card-bar-fill" style="width:${Math.round(t.total / maxT * 100)}%;background:${t.color};color:${t.color}dd">
          ${t.total > 0 ? fmt(t.total) : ''}
        </div>
      </div>
      <div class="card-bar-val">${fmt(t.total)}</div>
    </div>
  `).join('');
}

function updateMonthChart() {
  const active   = CARDS.filter(Boolean);
  const expenses = filteredTx.filter(t => t.amount < 0 && !t.excluded);
  const monthSet = new Set(expenses.map(t => {
    const d = new Date(t.date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }));
  const months = [...monthSet].sort();

  const datasets = active.map(c => ({
    label: c.name,
    data: months.map(m => {
      const [y, mo] = m.split('-').map(Number);
      return Math.round(expenses
        .filter(t => t.card === c.name && new Date(t.date).getFullYear() === y && new Date(t.date).getMonth() + 1 === mo)
        .reduce((s, t) => s + Math.abs(t.amount), 0));
    }),
    borderColor: c.color,
    backgroundColor: c.color + '22',
    fill: true, tension: 0.35, borderWidth: 2, pointRadius: 3,
  }));

  const labels = months.map(m => {
    const [y, mo] = m.split('-');
    return new Date(+y, +mo - 1).toLocaleDateString('it-IT', { month: 'short', year: '2-digit' });
  });

  if (monthChart) monthChart.destroy();
  monthChart = new Chart(document.getElementById('monthChart'), {
    type: 'line', data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: '#898781', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { ticks: { color: '#898781', font: { size: 11 }, callback: v => '€' + v.toLocaleString('it-IT') }, grid: { color: 'rgba(255,255,255,0.04)' } }
      },
      plugins: {
        legend: { display: active.length > 1, labels: { color: '#a8a79f', font: { size: 12 }, usePointStyle: true } },
        tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: €${ctx.raw.toLocaleString('it-IT')}` } }
      }
    }
  });
}

// ─── TABELLA ──────────────────────────────────────────────────────────────────
function filterTable(keepPage = false) {
  searchQ = (document.getElementById('tableSearch')?.value || '').toLowerCase();
  if (!keepPage) currentPage = 1;
  renderTable();
}

function sortTable(key) {
  if (sortKey === key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
  else { sortKey = key; sortDir = key === 'date' ? 'desc' : 'asc'; }
  renderTable();
}

function renderTable() {
  let txs = filteredTx.filter(t =>
    !searchQ ||
    (t.desc || '').toLowerCase().includes(searchQ) ||
    t.category.toLowerCase().includes(searchQ) ||
    t.card.toLowerCase().includes(searchQ)
  );

  txs = txs.slice().sort((a, b) => {
    let av = sortKey === 'date' ? new Date(a.date) : a[sortKey];
    let bv = sortKey === 'date' ? new Date(b.date) : b[sortKey];
    if (av < bv) return sortDir === 'asc' ? -1 : 1;
    if (av > bv) return sortDir === 'asc' ?  1 : -1;
    return 0;
  });

  const total  = txs.length;
  const pages  = Math.ceil(total / PAGE_SIZE);
  currentPage  = Math.min(currentPage, pages || 1);
  const page   = txs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  window._currentPageTx = page;

  const allCatsDef   = getAllCats();
  const getCatColor  = name => { const i = allCatsDef.findIndex(c => c.name === name); return CAT_COLORS[i >= 0 ? i % CAT_COLORS.length : CAT_COLORS.length - 1]; };
  const getCatEmoji  = name => allCatsDef.find(c => c.name === name)?.emoji || '📦';
  const getCardColor = name => { const c = CARDS.find(c => c && c.name === name); return c ? c.color : '#666'; };
  const thStyle      = k    => sortKey === k ? `class="${sortDir === 'asc' ? 'sort-asc' : 'sort-desc'}"` : '';

  const tableHTML = total === 0
    ? '<div class="empty-state"><div class="empty-icon">🔍</div><div class="empty-title">Nessun risultato</div><div class="empty-sub">Prova a cambiare i filtri o la ricerca.</div></div>'
    : `<table>
        <thead><tr>
          <th ${thStyle('date')}   onclick="sortTable('date')">Data</th>
          <th>Descrizione</th>
          <th>Categoria</th>
          <th>Carta</th>
          <th ${thStyle('amount')} onclick="sortTable('amount')" style="text-align:right">Importo</th>
          <th style="width:40px"></th>
        </tr></thead>
        <tbody>
          ${page.map((t, i) => {
            const d    = new Date(t.date);
            const excl = !!t.excluded;
            return `<tr${excl ? ' class="tx-excluded"' : ''}>
              <td class="td-date">${isNaN(d) ? '—' : d.toLocaleDateString('it-IT')}</td>
              <td class="td-desc" title="${t.desc || ''}">${t.desc || '—'}</td>
              <td class="td-cat"><span class="cat-badge cat-badge-edit" style="background:${getCatColor(t.category)}22;color:${getCatColor(t.category)}" onclick="openCatPicker(event,${i})">${getCatEmoji(t.category)} ${t.category} ▾</span></td>
              <td class="td-card"><span style="display:inline-flex;align-items:center;gap:5px"><span style="width:8px;height:8px;border-radius:50%;background:${getCardColor(t.card)};display:inline-block"></span>${t.card}</span></td>
              <td class="td-amount ${t.amount < 0 ? 'amount-neg' : 'amount-pos'}">${t.amount < 0 ? '-' : '+'}€${Math.abs(t.amount).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td class="td-toggle"><button class="btn-exclude" title="${excl ? 'Includi nel conteggio' : 'Escludi dal conteggio'}" onclick="handleExclude(${i})">${excl ? '↩' : '×'}</button></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;

  document.getElementById('tableBody').innerHTML = tableHTML;
  document.getElementById('tableInfo').textContent = `${total} transazioni`;

  const pag   = document.getElementById('pagination');
  if (pages <= 1) { pag.innerHTML = ''; return; }
  let html = `<button class="page-btn" onclick="goPage(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''}>‹</button>`;
  for (let i = 1; i <= pages; i++) {
    if (pages > 7 && Math.abs(i - currentPage) > 2 && i !== 1 && i !== pages) {
      if (i === currentPage - 3 || i === currentPage + 3) html += '<span style="color:var(--text-3);padding:0 4px">…</span>';
      continue;
    }
    html += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="goPage(${i})">${i}</button>`;
  }
  html += `<button class="page-btn" onclick="goPage(${currentPage + 1})" ${currentPage === pages ? 'disabled' : ''}>›</button>`;
  pag.innerHTML = html;
}

function goPage(p) { if (p < 1) return; currentPage = p; renderTable(); }

// ─── ESCLUSIONE TRANSAZIONI ───────────────────────────────────────────────────
async function handleExclude(i) {
  const tx = window._currentPageTx?.[i];
  if (!tx) return;
  await toggleExclude(tx.card, txKey(tx));
}

async function toggleExclude(cardName, key) {
  const slotIdx = CARD_NAMES.indexOf(cardName);
  if (slotIdx < 0) return;
  const card = CARDS[slotIdx];
  if (!card) return;
  const tx = card.transactions.find(t => txKey(t) === key);
  if (!tx) return;
  tx.excluded = !tx.excluded;
  await writeJson(slotIdx, card.transactions);
  rebuildAll(true);
}

// ─── CAMBIO CATEGORIA ────────────────────────────────────────────────────────
function openCatPicker(event, i) {
  event.stopPropagation();
  _catPickerIdx = i;
  const picker = document.getElementById('catPicker');

  picker.innerHTML =
    getAllCats().map(c =>
      `<div class="cat-picker-item" onclick="pickCategory('${c.name}')">
         <span class="cat-picker-emoji">${c.emoji}</span><span>${c.name}</span>
       </div>`
    ).join('') +
    `<div class="cat-picker-divider"></div>
     <div class="cat-picker-item" onclick="showNewCatForm()">
       <span class="cat-picker-emoji">➕</span><span>Nuova categoria…</span>
     </div>
     <div class="cat-picker-form" id="newCatForm">
       <input id="newCatEmoji" class="cat-picker-input cat-picker-input-emoji" type="text" placeholder="🏷️">
       <input id="newCatName"  class="cat-picker-input cat-picker-input-name"  type="text" placeholder="Nome categoria" onkeydown="if(event.key==='Enter')confirmNewCat()">
       <button class="btn cat-picker-confirm" onclick="confirmNewCat()">Crea</button>
     </div>`;

  picker.style.display = 'block';
  const anchor = event.currentTarget;
  const rect   = anchor.getBoundingClientRect();
  picker.style.top  = (rect.bottom + window.scrollY + 4) + 'px';
  picker.style.left = rect.left + 'px';

  requestAnimationFrame(() => {
    const pr = picker.getBoundingClientRect();
    if (pr.right  > window.innerWidth  - 8) picker.style.left = Math.max(8, window.innerWidth  - pr.width  - 8) + 'px';
    if (pr.bottom > window.innerHeight - 8) picker.style.top  = (rect.top + window.scrollY - pr.height - 4) + 'px';
  });
}

async function pickCategory(catName) {
  document.getElementById('catPicker').style.display = 'none';
  const tx = window._currentPageTx?.[_catPickerIdx];
  if (!tx) return;

  const cat     = getAllCats().find(c => c.name === catName) || { name: 'Altro', emoji: '📦' };
  const slotIdx = CARD_NAMES.indexOf(tx.card);
  if (slotIdx < 0) return;
  const card = CARDS[slotIdx];
  if (!card) return;

  const stored = card.transactions.find(t => txKey(t) === txKey(tx));
  if (!stored) return;
  stored.category = cat.name;
  stored.emoji    = cat.emoji;

  await writeJson(slotIdx, card.transactions);
  rebuildAll(true);
}

function showNewCatForm() {
  const form = document.getElementById('newCatForm');
  if (form) { form.style.display = 'flex'; document.getElementById('newCatName').focus(); }
}

function confirmNewCat() {
  const emoji = document.getElementById('newCatEmoji')?.value.trim() || '🏷️';
  const name  = document.getElementById('newCatName')?.value.trim();
  if (!name) { showToast('⚠️ Inserisci un nome per la categoria'); return; }
  if (getAllCats().some(c => c.name.toLowerCase() === name.toLowerCase())) {
    showToast('⚠️ Esiste già una categoria con questo nome'); return;
  }
  customCats.push({ name, emoji });
  saveCustomCats(customCats);
  pickCategory(name);
}

document.addEventListener('click', () => {
  const picker = document.getElementById('catPicker');
  if (picker) picker.style.display = 'none';
});

// ─── EXPORT CSV ───────────────────────────────────────────────────────────────
function exportCSV() {
  if (!filteredTx.length) { showToast('⚠️ Nessun dato da esportare'); return; }
  const rows = [['Data', 'Importo', 'Descrizione', 'Categoria', 'Carta']];
  filteredTx.forEach(t => {
    const d = new Date(t.date);
    rows.push([isNaN(d) ? '' : d.toLocaleDateString('it-IT'), t.amount.toFixed(2).replace('.', ','), t.desc, t.category, t.card]);
  });
  const csv  = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a'); a.href = url; a.download = 'spese.csv'; a.click();
  URL.revokeObjectURL(url);
  showToast('✅ CSV esportato');
}

// ─── RESET DASHBOARD ─────────────────────────────────────────────────────────
function resetDashboard() {
  allTx = []; filteredTx = []; currentPage = 1;
  selectedCats.clear();
  document.getElementById('filtersRow').style.display    = 'none';
  document.getElementById('catFiltersRow').style.display = 'none';
  document.getElementById('kpiRow').style.display      = 'none';
  document.getElementById('chartsGrid').style.display  = 'none';
  document.getElementById('tableFooter').style.display = 'none';
  document.getElementById('tableSearch').value = '';
  document.getElementById('tableBody').innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">📂</div>
      <div class="empty-title">Nessun dato caricato</div>
      <div class="empty-sub">Carica uno o più estratti conto in formato CSV<br>per vedere l'analisi delle tue spese.</div>
    </div>`;
}

// ─── TOAST ───────────────────────────────────────────────────────────────────
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3500);
}
