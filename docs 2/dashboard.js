'use strict';

const layoutsKey = 'trade-atlas.dashboard-order.v1';
const dashboardPages = ['overview', 'macro', 'compare', 'lab'];
let dashboardEditing = false;
let currentBlocks = [];
let drag = null;
let mapTimer = null;
let mapResumeYear = null;
let savedLayouts = {};
try {
  const saved = JSON.parse(window.localStorage.getItem(layoutsKey));
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) savedLayouts = saved;
} catch { /* Storage is optional for the current session. */ }

function orderedBlocks(page, blocks) {
  const saved = savedLayouts[page];
  if (!Array.isArray(saved)) return blocks;
  const order = [...new Set(saved)].map(key => blocks.find(b => b.id === key)).filter(Boolean);
  return [...order, ...blocks.filter(b => !order.includes(b))];
}

function saveBlockOrder(ids) {
  savedLayouts[S.page] = ids;
  try { window.localStorage.setItem(layoutsKey, JSON.stringify(savedLayouts)); } catch {}
}

function layoutToggle() {
  if (!dashboardPages.includes(S.page)) return '';
  return '<button class="pill layout-toggle" data-layout-toggle aria-pressed="' + dashboardEditing + '">' +
    icon(dashboardEditing ? 'check' : 'layout-dashboard') + (dashboardEditing ? 'Готово' : 'Раскладка') + '</button>';
}

// A full-width block starts a new row. Neighbouring smaller blocks share the available width.
function dashboardLayout(blocks) {
  currentBlocks = blocks.map(({id}) => id);
  const ordered = orderedBlocks(S.page, blocks);
  if (dashboardEditing) {
    return '<section class="layout-editor panel" aria-label="Порядок блоков"><div class="panelhead"><div><h2>Порядок блоков</h2>' +
      '<p>Перетащите блок за точки или воспользуйтесь кнопками перемещения.</p></div>' +
      '<button class="pill" data-layout-reset>' + icon('rotate-ccw') + 'По умолчанию</button></div>' +
      '<ol class="sort-list">' + ordered.map((b, i) =>
        '<li class="sort-row" data-block="' + b.id + '"><span class="sort-grip" data-grip aria-hidden="true"></span>' +
        '<span class="sort-label">' + icon(b.icon) + esc(b.title) + '</span><div class="sort-controls">' +
        moveControl(b, 'earlier', 'Выше', i === 0) + moveControl(b, 'later', 'Ниже', i === ordered.length - 1) +
        '</div></li>').join('') + '</ol><div class="layout-announcement" role="status"></div></section>';
  }
  if (S.page === 'overview' && ordered.every((block, i) => block.id === currentBlocks[i])) {
    return '<div class="dashboard-blocks overview-grid">' + ordered.map(blockMarkup).join('') + '</div>';
  }
  let html = '';
  for (let i = 0; i < ordered.length; i++) {
    const a = ordered[i], b = ordered[i + 1];
    if (a.weight && b?.weight) {
      html += '<div class="dashboard-pair" style="--left:' + a.weight + 'fr;--right:' + b.weight + 'fr">' +
        blockMarkup(a) + blockMarkup(b) + '</div>';
      i++;
    } else html += blockMarkup(a);
  }
  return '<div class="dashboard-blocks">' + html + '</div>';
}

function blockMarkup(block) {
  return '<div class="dashboard-block" data-block="' + block.id + '">' + block.html + '</div>';
}
function moveControl(b, direction, label, disabled) {
  return '<button class="sort-step" data-step="' + direction + '" title="' + label + '" aria-label="' + esc(b.title + ' · ' + label) +
    '"' + (disabled ? ' disabled' : '') + '>' + icon('chevron-down') + '</button>';
}
function motionOK() {
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
function animateShift(list, mutate) {
  const before = new Map(Array.from(list.children, node => [node, node.getBoundingClientRect().top]));
  mutate();
  if (!motionOK()) return;
  for (const node of list.children) {
    node.getAnimations?.().forEach(a => a.cancel());
    const dy = before.get(node) - node.getBoundingClientRect().top;
    if (dy && !node.classList.contains('holding'))
      node.animate?.([{transform:'translateY(' + dy + 'px)'}, {transform:'none'}], {duration:170, easing:'ease-out'});
  }
}
function placeBlock(list, node, index) {
  const rows = [...list.children];
  if (rows.indexOf(node) === index || index < 0 || index >= rows.length) return;
  const others = rows.filter(row => row !== node);
  animateShift(list, () => list.insertBefore(node, others[index] || null));
}
function syncOrder(list, moved) {
  const nodes = [...list.children];
  saveBlockOrder(nodes.map(n => n.dataset.block));
  nodes.forEach((n, i) => {
    n.querySelector('[data-step="earlier"]').disabled = i === 0;
    n.querySelector('[data-step="later"]').disabled = i === nodes.length - 1;
  });
  const title = moved.querySelector('.sort-label').textContent;
  $('.layout-announcement').textContent = title + ' · позиция ' + (nodes.indexOf(moved) + 1) + ' из ' + nodes.length;
}
function finishSort(commit) {
  if (!drag) return;
  const {list, row, ghost, pointer, start} = drag;
  drag = null;
  ghost.remove();
  row.classList.remove('holding');
  if (list.hasPointerCapture?.(pointer)) list.releasePointerCapture(pointer);
  if (!list.isConnected) return;
  if (commit) syncOrder(list, row);
  else placeBlock(list, row, start);
}
document.addEventListener('pointerdown', e => {
  const handle = e.target.closest('[data-grip]');
  if (!handle || drag || e.button !== 0 || !e.isPrimary) return;
  const row = handle.closest('.sort-row'), list = row.parentElement, rect = row.getBoundingClientRect();
  const ghost = row.cloneNode(true);
  ghost.removeAttribute('data-block');
  ghost.classList.add('sort-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  Object.assign(ghost.style, {left:rect.left + 'px', top:rect.top + 'px', width:rect.width + 'px'});
  document.body.append(ghost);
  drag = {list, row, ghost, pointer:e.pointerId, start:[...list.children].indexOf(row), y:e.clientY};
  list.setPointerCapture(e.pointerId);
  row.classList.add('holding');
  e.preventDefault();
});
document.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pointer) return;
  const {ghost, list, row, y} = drag;
  ghost.style.transform = 'translateY(' + (e.clientY - y) + 'px)';
  const others = [...list.children].filter(n => n !== row);
  const position = others.findIndex(n => {
    const mid = list.getBoundingClientRect().top + n.offsetTop + n.offsetHeight / 2;
    return e.clientY < mid;
  });
  placeBlock(list, row, position < 0 ? others.length : position);
});
document.addEventListener('pointerup', e => { if (drag?.pointer === e.pointerId) finishSort(true); });
document.addEventListener('pointercancel', e => { if (drag?.pointer === e.pointerId) finishSort(false); });
document.addEventListener('lostpointercapture', e => { if (drag?.pointer === e.pointerId) finishSort(false); });
document.addEventListener('click', e => {
  const control = e.target.closest('[data-layout-toggle],[data-layout-reset],[data-step],[data-map-play]');
  if (!control) return;
  if (control.hasAttribute('data-map-play')) { toggleMapPlayback(); return; }
  if (control.hasAttribute('data-layout-toggle')) {
    stopMapPlayback();
    dashboardEditing = !dashboardEditing;
    render();
    if (!dashboardEditing && motionOK()) {
      document.querySelectorAll('.dashboard-block').forEach((block, i) => {
        block.animate?.([{opacity:.7, transform:'translateY(8px)'}, {opacity:1, transform:'none'}],
          {duration:180, delay:i*24, easing:'ease-out', fill:'backwards'});
      });
    }
    $('[data-layout-toggle]')?.focus({preventScroll:true});
    return;
  }
  const list = $('.sort-list');
  if (!list) return;
  if (control.hasAttribute('data-layout-reset')) {
    animateShift(list, () => currentBlocks.forEach(id => list.append(list.querySelector('[data-block="' + id + '"]'))));
    syncOrder(list, list.firstElementChild);
    $('.layout-announcement').textContent = 'Исходный порядок восстановлен';
    return;
  }
  const row = control.closest('.sort-row');
  const index = [...list.children].indexOf(row) + (control.dataset.step === 'earlier' ? -1 : 1);
  placeBlock(list, row, index);
  syncOrder(list, row);
  (control.disabled ? row.querySelector('[data-step]:not(:disabled)') : control)?.focus({preventScroll:true});
});

function mapFirstYear() { return S.change ? S.start : 1995; }
function playbackYears() {
  const k = S.metric, base = mapFirstYear();
  return years(base, 2024).filter(y => S.change
    ? countries.some(c => finite(ob(c.iso, base)[k]) && finite(ob(c.iso, y)[k]))
    : mean(y, k).n > 0);
}
function playState(frames) {
  if (mapTimer !== null) return {label:'Пауза', title:'Приостановить воспроизведение'};
  if (frames.length < 2) return {label:'По годам', title:'Для воспроизведения нужны данные минимум за два года'};
  if (mapResumeYear === S.year && frames.includes(S.year) && S.year < frames.at(-1))
    return {label:'Продолжить', title:'Продолжить воспроизведение с ' + S.year + ' года'};
  return {label:'По годам', title:'Показать изменения на карте за ' + frames[0] + '–' + frames.at(-1)};
}
function playbackButton() {
  const frames = playbackYears(), state = playState(frames);
  return '<button class="map-play' + (mapTimer === null ? '' : ' is-playing') + '" data-map-play title="' + state.title +
    '" aria-label="' + state.title + '"' + (frames.length < 2 ? ' disabled' : '') + '>' + state.label + '</button>';
}
function paintPlayButton(button) {
  const state = playState(playbackYears());
  button.textContent = state.label;
  button.setAttribute('aria-label', state.title);
  button.title = state.title;
  button.classList.toggle('is-playing', mapTimer !== null);
}
function stopMapPlayback() {
  if (mapTimer === null) return;
  window.clearInterval(mapTimer);
  mapTimer = null;
  mapResumeYear = S.year;
  const button = $('[data-map-play]');
  if (button) paintPlayButton(button);
}
function toggleMapPlayback() {
  if (mapTimer !== null) { stopMapPlayback(); return; }
  if (S.page !== 'overview' || dashboardEditing) return;
  const frames = playbackYears();
  if (frames.length < 2) return;
  let index = mapResumeYear === S.year ? frames.indexOf(S.year) : -1;
  if (index < 0 || index === frames.length - 1) index = 0;
  mapTimer = window.setInterval(() => {
    if (S.page !== 'overview' || document.hidden || $('#dialog').open) { stopMapPlayback(); return; }
    showOverviewYear(frames[++index]);
    if (index === frames.length - 1) stopMapPlayback();
  }, 1100);
  showOverviewYear(frames[index]);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stopMapPlayback(); });
window.addEventListener('pagehide', () => { stopMapPlayback(); finishSort(false); });
