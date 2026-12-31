const LS_KEY = 'photoSorterV3';

let DATA = null;
let assignments = {};   // filename -> jalali year (number) or null
let positions = {};     // filename -> within-year order (number)
let dragName = null;
let modalName = null;   // photo currently open in preview
let yearsDesc = false;  // ascending by default (1329 first)

const $ = (id) => document.getElementById(id);

function toPersian(n) {
  return String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

function normYear(v) {
  return (v === null || v === undefined || v === '') ? null : Number(v);
}

function isBefore(e, el) {
  const rect = el.getBoundingClientRect();
  const dx = e.clientX - rect.left;
  const rtl = document.documentElement.dir === 'rtl';
  return rtl ? dx > rect.width / 2 : dx < rect.width / 2;
}

async function init() {
  let resp;
  try {
    resp = await fetch('data.json');
  } catch (_) {
    document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif;font-size:16px">' +
      'خطا در بارگذاری data.json. این صفحه باید از طریق وب‌سرور باز شود (GitHub Pages یا <code>python -m http.server</code>).</div>';
    return;
  }
  if (!resp.ok) {
    document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif">خطا در دریافت data.json (کد ' + resp.status + ').</div>';
    return;
  }
  DATA = await resp.json();
  initState();
  populateJump();
  populateModalYears();
  bind();
  render();
}

function initState() {
  assignments = {};
  positions = {};
  for (const p of DATA.photos) {
    assignments[p.name] = p.year;
    positions[p.name] = p.pos != null ? Number(p.pos) : 0;
  }
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LS_KEY)); } catch (_) {}
  if (saved && typeof saved === 'object') {
    if (saved.years) for (const k in saved.years) if (k in assignments) assignments[k] = normYear(saved.years[k]);
    if (saved.pos) for (const k in saved.pos) if (k in positions) positions[k] = Number(saved.pos[k]);
  }
}

function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify({ years: assignments, pos: positions })); } catch (_) {}
}

function buildYearList() {
  const arr = [];
  for (let y = DATA.yearFrom; y <= DATA.yearTo; y++) arr.push(y);
  if (yearsDesc) arr.reverse();
  return arr;
}

function populateJump() {
  const sel = $('yearJump');
  sel.innerHTML = '<option value="">پرش به سال…</option>';
  for (const y of buildYearList()) {
    const o = document.createElement('option');
    o.value = String(y);
    o.textContent = toPersian(y) + ' (' + (y + 621) + ')';
    sel.appendChild(o);
  }
}

function populateModalYears() {
  const sel = $('modalYear');
  sel.innerHTML = '';
  const blank = document.createElement('option');
  blank.value = '';
  blank.textContent = 'بدون تاریخ';
  sel.appendChild(blank);
  for (let y = DATA.yearFrom; y <= DATA.yearTo; y++) {
    const o = document.createElement('option');
    o.value = String(y);
    o.textContent = toPersian(y) + ' (' + (y + 621) + ')';
    sel.appendChild(o);
  }
}

/* ---------------- ordering ---------------- */

function photosInYear(year) {
  return DATA.photos
    .filter((p) => assignments[p.name] === year)
    .sort((a, b) => positions[a.name] - positions[b.name]);
}

function orderedPhotos() {
  return [...DATA.photos].sort((a, b) => {
    const ya = assignments[a.name], yb = assignments[b.name];
    if (ya === null && yb === null) return positions[a.name] - positions[b.name];
    if (ya === null) return 1;
    if (yb === null) return -1;
    if (ya !== yb) return ya - yb;
    return positions[a.name] - positions[b.name];
  });
}

/* ---------------- rendering ---------------- */

function matchesSearch(name) {
  const q = ($('search').value || '').trim().toLowerCase();
  if (!q) return true;
  return name.toLowerCase().includes(q);
}

function photoEl(p) {
  const div = document.createElement('div');
  div.className = 'photo';
  div.draggable = true;
  div.dataset.name = p.name;
  const img = document.createElement('img');
  img.src = p.thumb;
  img.loading = 'lazy';
  img.alt = p.name;
  const cap = document.createElement('div');
  cap.className = 'cap';
  cap.textContent = p.name;
  div.appendChild(img);
  div.appendChild(cap);
  if (p.guessed) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.title = 'سال این عکس حدس زده شده (بدون تاریخ ثبت)';
    badge.textContent = '؟';
    div.appendChild(badge);
  }
  if (!matchesSearch(p.name)) div.classList.add('hidden');
  return div;
}

function yearSection(y, photos) {
  const sec = document.createElement('section');
  sec.className = 'year-section drop-zone' + (photos.length ? '' : ' empty');
  sec.dataset.year = String(y);
  sec.innerHTML =
    '<div class="year-head">' +
      '<span class="jy">' + toPersian(y) + '</span>' +
      '<span class="count">' + toPersian(photos.length) + '</span>' +
      '<span class="greg">' + (y + 621) + '–' + (y + 622) + '</span>' +
    '</div>' +
    '<div class="year-strip"></div>';
  const strip = sec.querySelector('.year-strip');
  if (photos.length) {
    for (const p of photos) strip.appendChild(photoEl(p));
  } else {
    strip.innerHTML = '<div class="empty-note">خالی</div>';
  }
  return sec;
}

function render() {
  const byYear = new Map();
  const unsorted = [];
  for (const p of DATA.photos) {
    const y = assignments[p.name];
    if (y === null || y === undefined) unsorted.push(p);
    else {
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(p);
    }
  }
  for (const [y, arr] of byYear) arr.sort((a, b) => positions[a.name] - positions[b.name]);

  const grid = $('unsortedGrid');
  grid.innerHTML = '';
  for (const p of unsorted) grid.appendChild(photoEl(p));
  $('unsortedCount').textContent = toPersian(unsorted.length);

  const yearsGrid = $('yearsGrid');
  yearsGrid.innerHTML = '';
  for (const y of buildYearList()) {
    yearsGrid.appendChild(yearSection(y, byYear.get(y) || []));
  }

  updateStats();
}

function updateStats() {
  const total = DATA.photos.length;
  const unsorted = DATA.photos.filter((p) => assignments[p.name] === null || assignments[p.name] === undefined).length;
  $('stats').innerHTML =
    'کل عکس‌ها: <b>' + toPersian(total) + '</b>' +
    ' &nbsp;·&nbsp; مرتب‌شده: <b>' + toPersian(total - unsorted) + '</b>' +
    ' &nbsp;·&nbsp; بدون تاریخ: <b>' + toPersian(unsorted) + '</b>';
}

/* ---------------- actions ---------------- */

function assignYear(name, year, silentPos) {
  assignments[name] = year;
  if (year !== null && silentPos == null) {
    // append to end of that year (excluding the photo itself)
    const list = DATA.photos.filter((p) => assignments[p.name] === year && p.name !== name);
    const maxPos = list.length ? Math.max(...list.map((p) => positions[p.name])) : 0;
    positions[name] = maxPos + 1;
  }
  save();
  render();
  if (modalName === name) updateModal();
}

function reorder(name, targetName, before) {
  const targetYear = assignments[targetName];
  const list = photosInYear(targetYear);
  const ti = list.findIndex((p) => p.name === targetName);
  const prev = before ? list[ti - 1] : list[ti];
  const next = before ? list[ti] : list[ti + 1];
  let newPos;
  if (before) {
    newPos = prev ? (positions[prev.name] + positions[targetName]) / 2 : positions[targetName] - 1;
  } else {
    newPos = next ? (positions[next.name] + positions[targetName]) / 2 : positions[targetName] + 1;
  }
  assignments[name] = targetYear;
  positions[name] = newPos;
  save();
  render();
}

/* ---------------- modal ---------------- */

function openModal(name) {
  modalName = name;
  updateModal();
  $('modal').classList.remove('hidden');
}

function closeModal() {
  modalName = null;
  $('modal').classList.add('hidden');
}

function updateModal() {
  const p = DATA.photos.find((x) => x.name === modalName);
  if (!p) return;
  $('modalImg').src = p.thumb;
  $('modalName').textContent = p.name;
  const src = p.yearSource || (p.guessed ? 'guessed' : (p.exif ? 'exif' : 'assigned'));
  const labels = {
    exif: 'دارای تاریخ ثبت (EXIF)',
    name: 'سال شمسی از نام فایل',
    assigned: 'سال توسط شما تعیین شده (بدون تاریخ ثبت)',
    guessed: '⚠ سال حدس زده شده (بدون تاریخ ثبت)',
  };
  $('modalBadge').textContent = labels[src] || labels.assigned;
  $('modalBadge').classList.toggle('warn', src === 'guessed');
  $('modalYear').value = assignments[p.name] === null ? '' : String(assignments[p.name]);
}

function stepModal(dir) {
  const list = orderedPhotos();
  const i = list.findIndex((p) => p.name === modalName);
  if (i < 0) return;
  const j = (i + dir + list.length) % list.length;
  modalName = list[j].name;
  updateModal();
}

function moveInYear(dir) {
  if (!modalName) return;
  const y = assignments[modalName];
  if (y === null || y === undefined) return;
  const list = photosInYear(y);
  const i = list.findIndex((p) => p.name === modalName);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  const a = list[i].name, b = list[j].name;
  const tmp = positions[a];
  positions[a] = positions[b];
  positions[b] = tmp;
  save();
  render();
}

/* ---------------- drag & drop helpers ---------------- */

function clearIndicators() {
  document.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
  document.querySelectorAll('.photo.drop-before, .photo.drop-after')
    .forEach((el) => el.classList.remove('drop-before', 'drop-after'));
}

/* ---------------- events ---------------- */

function bind() {
  $('search').addEventListener('input', render);
  $('toggleOrder').addEventListener('click', () => {
    yearsDesc = !yearsDesc;
    $('toggleOrder').textContent = yearsDesc ? 'قدیمی‌ترها اول' : 'جدیدترها اول';
    populateJump();
    render();
  });
  $('yearJump').addEventListener('change', (e) => {
    if (!e.target.value) return;
    const sec = document.querySelector('.year-section[data-year="' + e.target.value + '"]');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('exportBtn').addEventListener('click', exportJSON);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) importJSON(e.target.files[0]);
    e.target.value = '';
  });
  $('resetBtn').addEventListener('click', resetAll);

  // modal
  $('modalClose').addEventListener('click', closeModal);
  $('modalBackdrop').addEventListener('click', closeModal);
  $('modalPrev').addEventListener('click', () => stepModal(-1));
  $('modalNext').addEventListener('click', () => stepModal(1));
  $('modalEarlier').addEventListener('click', () => moveInYear(-1));
  $('modalLater').addEventListener('click', () => moveInYear(1));
  $('modalYear').addEventListener('change', (e) => {
    if (!modalName) return;
    const v = e.target.value;
    assignYear(modalName, v === '' ? null : Number(v));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  // click -> open preview
  document.addEventListener('click', (e) => {
    const photo = e.target.closest('.photo');
    if (photo) { openModal(photo.dataset.name); return; }
    if (e.target.closest('#modal')) return;
  });

  // drag & drop
  document.addEventListener('dragstart', (e) => {
    const photo = e.target.closest('.photo');
    if (!photo) return;
    dragName = photo.dataset.name;
    photo.classList.add('dragging');
    try { e.dataTransfer.setData('text/plain', dragName); } catch (_) {}
  });

  document.addEventListener('dragend', () => {
    document.querySelectorAll('.photo.dragging').forEach((el) => el.classList.remove('dragging'));
    clearIndicators();
    dragName = null;
  });

  document.addEventListener('dragover', (e) => {
    if (!dragName) return;
    const photo = e.target.closest('.photo');
    clearIndicators();
    if (photo && photo.dataset.name !== dragName && photo.closest('.year-section')) {
      e.preventDefault();
      const before = isBefore(e, photo);
      photo.classList.add(before ? 'drop-before' : 'drop-after');
    } else {
      const zone = e.target.closest('.drop-zone');
      if (zone) {
        e.preventDefault();
        zone.classList.add('drop-target');
      }
    }
  });

  document.addEventListener('drop', (e) => {
    if (!dragName) return;
    const photo = e.target.closest('.photo');
    if (photo && photo.dataset.name !== dragName && photo.closest('.year-section')) {
      e.preventDefault();
      const before = isBefore(e, photo);
      reorder(dragName, photo.dataset.name, before);
      clearIndicators();
      return;
    }
    const zone = e.target.closest('.drop-zone');
    if (zone) {
      e.preventDefault();
      const y = zone.dataset.year;
      assignYear(dragName, y === '' || y === undefined ? null : Number(y));
      clearIndicators();
    }
  });
}

/* ---------------- import / export / reset ---------------- */

function exportJSON() {
  const blob = new Blob([JSON.stringify({ years: assignments, pos: positions }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sorting.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const obj = JSON.parse(reader.result);
      if (obj.years) for (const k in obj.years) if (k in assignments) assignments[k] = normYear(obj.years[k]);
      if (obj.pos) for (const k in obj.pos) if (k in positions) positions[k] = Number(obj.pos[k]);
      save();
      render();
    } catch (_) {
      alert('فایل معتبر نیست.');
    }
  };
  reader.readAsText(file);
}

function resetAll() {
  if (!confirm('همه تغییرات پاک و به حالت پیش‌فرض برگردد؟')) return;
  localStorage.removeItem(LS_KEY);
  initState();
  render();
}

init();
