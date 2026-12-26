const LS_KEY = 'photoSorterAssignmentsV2';

let DATA = null;
let assignments = {};   // filename -> jalali year (number) or null
let selectedName = null;
let dragName = null;
let yearsDesc = false;  // ascending by default (1329 first)

const $ = (id) => document.getElementById(id);

function toPersian(n) {
  return String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

async function init() {
  let resp;
  try {
    resp = await fetch('data.json');
  } catch (_) {
    document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif;font-size:16px">' +
      'خطا در بارگذاری data.json. این صفحه باید از طریق وب‌سرور (مثل GitHub Pages یا <code>python -m http.server</code>) باز شود، نه مستقیم با file://.</div>';
    return;
  }
  if (!resp.ok) {
    document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif">خطا در دریافت data.json (کد ' + resp.status + ').</div>';
    return;
  }
  DATA = await resp.json();
  initAssignments();
  populateJump();
  bind();
  render();
}

function initAssignments() {
  assignments = {};
  for (const p of DATA.photos) assignments[p.name] = p.year; // may be null

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LS_KEY)); } catch (_) {}
  if (saved && typeof saved === 'object') {
    for (const k in saved) {
      if (Object.prototype.hasOwnProperty.call(assignments, k)) {
        const v = saved[k];
        assignments[k] = (v === null || v === undefined || v === '') ? null : Number(v);
      }
    }
  }
}

function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(assignments)); } catch (_) {}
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
    badge.title = 'سال این عکس حدس زده شده (بدون تاریخ ثبت) — لطفاً بررسی کنید';
    badge.textContent = '؟';
    div.appendChild(badge);
  }
  if (p.name === selectedName) div.classList.add('selected');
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
    const y = (assignments[p.name] === null || assignments[p.name] === undefined)
      ? null : assignments[p.name];
    if (y === null) unsorted.push(p);
    else {
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(p);
    }
  }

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
  updateSelectionBar();
}

function updateStats() {
  const total = DATA.photos.length;
  const unsorted = DATA.photos.filter((p) => assignments[p.name] === null || assignments[p.name] === undefined).length;
  $('stats').innerHTML =
    'کل عکس‌ها: <b>' + toPersian(total) + '</b>' +
    ' &nbsp;·&nbsp; مرتب‌شده: <b>' + toPersian(total - unsorted) + '</b>' +
    ' &nbsp;·&nbsp; بدون تاریخ: <b>' + toPersian(unsorted) + '</b>';
}

function updateSelectionBar() {
  const bar = $('selectedBar');
  if (selectedName) {
    bar.classList.remove('hidden');
    $('selectedLabel').textContent = 'انتخاب‌شده: ' + selectedName + ' — روی یک سال کلیک کنید (یا بکشید)';
  } else {
    bar.classList.add('hidden');
  }
}

/* ---------------- selection ---------------- */

function selectPhoto(name) {
  selectedName = (selectedName === name) ? null : name;
  render();
}

function clearSelection() {
  selectedName = null;
  updateSelectionBar();
  document.querySelectorAll('.photo.selected').forEach((el) => el.classList.remove('selected'));
}

function assignYear(name, year) {
  assignments[name] = year;
  selectedName = null;
  save();
  render();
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
    const y = e.target.value;
    if (!y) return;
    const sec = document.querySelector('.year-section[data-year="' + y + '"]');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('exportBtn').addEventListener('click', exportJSON);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) importJSON(e.target.files[0]);
    e.target.value = '';
  });
  $('resetBtn').addEventListener('click', resetAll);
  $('clearSelection').addEventListener('click', clearSelection);

  document.addEventListener('click', (e) => {
    const photo = e.target.closest('.photo');
    const year = e.target.closest('.year-section');
    const unsortedZone = e.target.closest('#unsortedSection');

    if (photo) {
      selectPhoto(photo.dataset.name);
      return;
    }
    if (year) {
      if (selectedName) assignYear(selectedName, Number(year.dataset.year));
      return;
    }
    if (unsortedZone) {
      if (selectedName) assignYear(selectedName, null);
      return;
    }
    clearSelection();
  });

  document.addEventListener('dragstart', (e) => {
    const photo = e.target.closest('.photo');
    if (!photo) return;
    dragName = photo.dataset.name;
    photo.classList.add('dragging');
    try { e.dataTransfer.setData('text/plain', dragName); } catch (_) {}
  });
  document.addEventListener('dragend', () => {
    document.querySelectorAll('.photo.dragging').forEach((el) => el.classList.remove('dragging'));
    document.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
    dragName = null;
  });
  document.addEventListener('dragover', (e) => {
    const zone = e.target.closest('.drop-zone');
    if (!zone) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    zone.classList.add('drop-target');
  });
  document.addEventListener('dragleave', (e) => {
    const zone = e.target.closest('.drop-zone');
    if (zone && !zone.contains(e.relatedTarget)) zone.classList.remove('drop-target');
  });
  document.addEventListener('drop', (e) => {
    const zone = e.target.closest('.drop-zone');
    if (!zone) return;
    e.preventDefault();
    document.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
    const yearRaw = zone.dataset.year;
    const year = (yearRaw === '' || yearRaw === undefined) ? null : Number(yearRaw);
    if (dragName) assignYear(dragName, year);
  });
}

/* ---------------- import / export / reset ---------------- */

function exportJSON() {
  const blob = new Blob([JSON.stringify(assignments, null, 2)], { type: 'application/json' });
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
      for (const k in obj) {
        if (Object.prototype.hasOwnProperty.call(assignments, k)) {
          const v = obj[k];
          assignments[k] = (v === null || v === undefined || v === '') ? null : Number(v);
        }
      }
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
  initAssignments();
  render();
}

init();
