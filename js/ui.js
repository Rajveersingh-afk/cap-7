// Small helpers every screen shares: building elements, dates, the message at the bottom, the pop-up form.
const $ = id => document.getElementById(id);

// el('button', {class: 'x', onclick: fn}, 'text', child). Text is always set as text.
const el = (tag, props = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return node;
};
const fill = (node, ...kids) => node.replaceChildren(...kids.flat(Infinity).filter(k => k != null && k !== false));
const icon = name => {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), use = document.createElementNS(NS, 'use');
  svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true'); use.setAttribute('href', '#i-' + name); svg.append(use);
  return svg;
};
const button = (text, onclick, props = {}) => el('button', { type: 'button', ...props, onclick }, text);
const plural = (n, word, many = word + 's') => n.toLocaleString('en-CA') + ' ' + (n === 1 ? word : many);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

// Days are written '2026-12-30' and always mean the local day.
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const day = text => { const [y, m, d] = String(text).split('-'); return new Date(+y, m - 1, +d, 12); };
const shift = (text, n) => { const d = day(text); d.setDate(d.getDate() + n); return iso(d); };
const between = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const today = () => iso(new Date());
const onDay = (text, how = { month: 'long', day: 'numeric' }) => day(text).toLocaleDateString('en-CA', how);
const longDay = text => onDay(text, { month: 'long', day: 'numeric', year: 'numeric' });
const inFrench = text => {
  const d = day(text);
  return (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + d.toLocaleDateString('fr-CA', { month: 'long' }) + ' ' + d.getFullYear();
};
const hours = n => (Math.round(n * 10) / 10).toLocaleString('en-CA') + ' ' + (Math.round(n * 10) / 10 === 1 ? 'hour' : 'hours');

let toastTimer;
function toast(text, act, does) {
  const box = $('toast');
  fill(box, el('span', {}, text), act && button(act, () => { box.hidden = true; does(); }, { class: 'link' }));
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, act ? 9000 : 5500);
}

// openForm({title, body: [nodes], action, save: () => 'problem' or nothing, extra: [buttons]})
let form = null;
function openForm(f) {
  form = f;
  $('form-title').textContent = f.title;
  fill($('form-body'), f.body);
  fill($('form-extra'), f.extra || []);
  $('form-save').textContent = f.action || 'Save';
  $('form-save').hidden = !f.save;
  $('form-close').textContent = f.save ? 'Cancel' : 'Close';
  $('form-problem').textContent = '';
  if (!$('form').open) $('form').showModal();
}
const field = (id, label, props = {}, hint) => el('div', { class: 'field' },
  el('label', { for: id }, label),
  props.options ? el('select', { id }, props.options.map(([value, text]) => el('option', { value, selected: value === props.value }, text)))
    : el('input', { id, autocomplete: 'off', ...props }),
  hint && el('p', { class: 'hint' }, hint));
// A row of either/or choices
const choice = (name, label, options, picked) => el('fieldset', {}, el('legend', {}, label),
  el('div', { class: 'chips' }, options.map(([value, text]) => el('label', { class: 'chip' },
    el('input', { type: 'radio', name, value, checked: String(value) === String(picked) }), el('span', {}, text)))));
const picked = name => document.querySelector(`input[name="${name}"]:checked`)?.value;

$('form-close').onclick = () => $('form').close();
$('form').addEventListener('close', () => { form = null; });
$('form').firstElementChild.onsubmit = e => {
  e.preventDefault();
  const wrong = form?.save?.();
  if (wrong) $('form-problem').textContent = wrong; else $('form').close();
};
