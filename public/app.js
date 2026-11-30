const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TOPIC = { company: 'Your company', competitors: 'Competitors', regulation: 'Regulation', geopolitics: 'Geopolitics', industry: 'Industry' };
const TOPIC_COLOR = { company: 'var(--co)', competitors: 'var(--comp)', regulation: 'var(--reg)', geopolitics: 'var(--geo)', industry: 'var(--ind)' };
let cfg, current = null, areaFilter = null;
const sel = { industries: [], markets: [], companies: [] };

const opt = (v, label = v) => `<option value="${esc(v)}">${esc(label)}</option>`;

// ---------- the form: multi-select dropdowns + a "Your brief covers" strip ----------
const SHORT = { Semiconductors: 'Semis', 'Fintech/Banking': 'Fintech', 'Kaynes Technology': 'Kaynes', 'Tata Electronics': 'Tata Elec.' };
const NOUN = { industries: 'industries', markets: 'markets', companies: 'companies' };
function companyOptions() { return sel.industries.flatMap(i => Object.keys(cfg.industries[i].companies)); }
function optionsOf(g) { return g === 'industries' ? Object.keys(cfg.industries) : g === 'markets' ? cfg.markets : companyOptions(); }
const ALL = '__all', LABEL = { [ALL]: 'All companies (industry view)', Global: 'Global (no country filter)' };
function boxLabel(g) {
  const v = sel[g];
  if (!v.length) return g === 'companies' ? 'All companies' : 'Choose';
  if (v.length === 1) return v[0];
  const two = v.map(x => SHORT[x] || x).join(', ');
  return two.length <= 18 ? two : `${SHORT[v[0]] || v[0]} +${v.length - 1}`;
}
function drawForm() {
  sel.companies = sel.companies.filter(c => companyOptions().includes(c));
  document.querySelectorAll('.dd').forEach(dd => {
    const g = dd.dataset.g, max = cfg.selectLimits[g], full = sel[g].length >= max, open = dd.classList.contains('open');
    dd.innerHTML = `<button type="button" class="dd-btn" aria-haspopup="true" aria-expanded="${open}">${esc(boxLabel(g))}</button>
      <div class="dd-panel"${open ? '' : ' hidden'}>${(g === 'companies' ? [ALL, ...optionsOf(g)] : optionsOf(g)).map(o => {
        const on = o === ALL ? !sel.companies.length : sel[g].includes(o);
        // Global swaps with the countries, so it never counts against the limit.
        const off = !on && full && o !== ALL && o !== 'Global' && !sel[g].includes('Global');
        return `<label class="dd-opt${off ? ' off' : ''}${o === ALL || o === 'Global' ? ' sep' : ''}"><input type="checkbox" data-v="${esc(o)}"${on ? ' checked' : ''}${off ? ' disabled' : ''}><span>${esc(LABEL[o] || o)}</span></label>`;
      }).join('')}<div class="dd-note">Up to ${max} ${NOUN[g]}${g === 'companies' ? ' (optional)' : ''}</div></div>`;
  });
  const pills = [...sel.industries, ...sel.markets, ...sel.companies];
  $('#covers').innerHTML = `<span class="covers-l">Your brief covers</span>${pills.map(p => `<span class="cpill">${esc(p)}</span>`).join('')}`;
}
const closeAll = except => document.querySelectorAll('.dd.open').forEach(d => { if (d !== except) { d.classList.remove('open'); d.querySelector('.dd-panel').hidden = true; d.querySelector('.dd-btn').setAttribute('aria-expanded', 'false'); } });
document.addEventListener('click', e => {
  const btn = e.target.closest('.dd-btn');
  if (btn) {
    const dd = btn.parentElement; closeAll(dd);
    const open = !dd.classList.contains('open');
    dd.classList.toggle('open', open); dd.querySelector('.dd-panel').hidden = !open; btn.setAttribute('aria-expanded', String(open));
    return;
  }
  if (!e.target.closest('.dd')) closeAll();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
document.addEventListener('change', e => {
  const cb = e.target.closest('.dd-opt input');
  if (!cb) return;
  const g = cb.closest('.dd').dataset.g, v = cb.dataset.v, i = sel[g].indexOf(v);
  if (v === ALL) { sel.companies = []; drawForm(); return; }
  if (g === 'markets' && cb.checked) { if (v === 'Global') sel.markets = []; else sel.markets = sel.markets.filter(m => m !== 'Global'); }
  if (cb.checked && i < 0 && sel[g].length < cfg.selectLimits[g]) sel[g].push(v);
  if (!cb.checked && i >= 0) {
    if (g !== 'companies' && sel[g].length === 1) cb.checked = true; // one industry and one market are required
    else sel[g].splice(i, 1);
  }
  drawForm();
});

async function init() {
  const h = new Date().getHours();
  $('#greet').textContent = h < 12 ? 'Good morning.' : h < 17 ? 'Good afternoon.' : 'Good evening.';
  cfg = await fetch('/api/config').then(r => r.json());
  $('#role').innerHTML = cfg.roles.map(r => opt(r)).join('');
  // First visit: Global market and all companies (industry view); the reader narrows it down if they want. Returning visitors get their last choice.
  const DEFAULT = { role: 'CEO', industries: ['AI', 'Fintech/Banking'], markets: ['Global'], companies: [] };
  const saved = JSON.parse(localStorage.getItem('fr-form3') || 'null') || DEFAULT;
  $('#role').value = cfg.roles.includes(saved.role) ? saved.role : DEFAULT.role;
  sel.industries = (saved.industries || []).filter(i => cfg.industries[i]).slice(0, 2);
  sel.markets = (saved.markets || []).filter(m => cfg.markets.includes(m)).slice(0, 2);
  if (!sel.industries.length) sel.industries = [...DEFAULT.industries];
  if (!sel.markets.length) sel.markets = [...DEFAULT.markets];
  sel.companies = (saved.companies || []).slice(0, 3);
  drawForm();

  const q = new URLSearchParams(location.search);
  if (q.get('id')) {
    const b = await fetch('/api/brief?id=' + encodeURIComponent(q.get('id'))).then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (b) { areaFilter = q.get('area'); render(b); return; }
    $('#err').textContent = 'That brief has expired. Prepare a new one below.'; $('#err').hidden = false;
  }
  const last = sessionStorage.getItem('fr-last2');
  if (last) render(JSON.parse(last));
}

const FUNNEL = [['fetched', 'Articles read'], ['afterHard', 'Passed source and freshness rules'], ['afterNoise', 'After removing ads, PR and noise'], ['events', 'Distinct stories'], ['picked', 'Picked for you']];
const STEP_TEXT = { 'Fetching live sources': 'Reading today\'s news', Filtering: 'Filtering', 'Checking earlier coverage': 'Checking how these stories developed', Summarising: 'Writing summaries', 'Using today': 'Using today\'s analysis' };
function progress(name) {
  const k = Object.keys(STEP_TEXT).find(s => name.startsWith(s));
  $('#stepText').textContent = k ? STEP_TEXT[k] : name.startsWith('Personalising') ? `Tailoring it for a ${$('#role').value}` : name;
}
function resetFunnel() {
  $('#lf').innerHTML = FUNNEL.map(([k, l]) => `<div class="lf-row" data-k="${k}"><span class="lf-n">·</span><span class="lf-l">${l}</span><span class="lf-bar"><i></i></span></div>`).join('');
}
const countUp = (el, to, ms) => new Promise(res => {
  const t0 = performance.now();
  const tick = t => { const p = Math.min(1, (t - t0) / ms); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('en-IN'); p < 1 ? requestAnimationFrame(tick) : res(); };
  requestAnimationFrame(tick);
});
async function showFunnel(c) {
  const max = Math.log((c.fetched || 1) + 1);
  for (const [k] of FUNNEL) {
    const row = document.querySelector(`.lf-row[data-k="${k}"]`); if (!row) continue;
    row.classList.add('on');
    row.querySelector('.lf-bar i').style.width = `${Math.max(3, (Math.log((c[k] || 0) + 1) / max) * 100)}%`;
    await countUp(row.querySelector('.lf-n'), c[k] || 0, k === 'fetched' ? 700 : 380);
  }
}

$('#form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const body = { role: $('#role').value, industries: sel.industries, markets: sel.markets, companies: sel.companies };
  localStorage.setItem('fr-form3', JSON.stringify(body));
  closeAll(); $('#go').disabled = true; $('#err').hidden = true;
  resetFunnel(); $('#status').hidden = false; $('#stepText').textContent = 'Starting'; stopListening();
  let funnelShown = Promise.resolve();
  try {
    const r = await fetch('/api/brief', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!(r.headers.get('content-type') || '').includes('ndjson')) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.error || `The server returned an error (${r.status}). Try again in a minute.`);
    }
    const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = ''; let done = false;
    while (!done) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.type === 'step') progress(msg.name);
        else if (msg.type === 'funnel') funnelShown = showFunnel(msg.counts);
        else if (msg.type === 'error') throw new Error(msg.message);
        else if (msg.type === 'done') { await funnelShown; await new Promise(r => setTimeout(r, 350)); sessionStorage.setItem('fr-last2', JSON.stringify(msg.brief)); areaFilter = null; history.replaceState(null, '', '/'); render(msg.brief); done = true; }
      }
    }
    if (!done) throw new Error('The connection closed before the brief was ready. Try again.');
  } catch (e) {
    $('#err').textContent = e.message; $('#err').hidden = false;
  } finally {
    $('#go').disabled = false; $('#status').hidden = true;
  }
});

// ---------- the brief ----------
const ago = t => { const h = Math.round((Date.now() - t) / 3600e3); return h < 1 ? 'in the last hour' : h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`; };
const fbHtml = (b, i, label = '') => `<div class="fb" data-b="${b}" data-i="${i}">${label}<button type="button" data-v="up">Useful</button><button type="button" data-v="down">Not for me</button><span></span></div>`;

function itemHtml(it, b, minor) {
  const outlets = new Set(it.sources.map(s => s.source)).size;
  const basis = it.trust.primaryDocument ? 'official source' : outlets > 1 ? `${outlets} outlets` : `reported by ${esc(it.sources[0]?.source)}`;
  const links = it.sources.slice(0, 4).map(s => `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.source)}</a>`).join(', ');
  // Company and competitor news is tracked globally, so it is tagged by industry only; markets scope regulation, geopolitics and industry news.
  const global = ['company', 'competitors'].includes(it.bucket);
  const inGlobal = (it.areas[0] || '').endsWith('Global');
  const tags = [...(b.multi ? [global || inGlobal ? it.areas[0].split(' · ')[0] : it.areas[0]] : []), ...(inGlobal && it.country ? [it.country] : []), ...(it.companies || [])];
  return `<li class="item${minor ? ' minor' : ''}" id="it-${it.id}"><details>
    <summary>
      <span class="topic"><i style="background:${TOPIC_COLOR[it.bucket]}"></i>${esc(TOPIC[it.bucket] || it.bucket)}, ${basis}, ${ago(it.published)}${tags.map(t => `<b class="tag">${esc(t)}</b>`).join('')}</span>
      <h3 class="headline">${esc(it.headline)}</h3>
      <p class="why">${esc(it.why_it_matters)}</p>
      <span class="more" aria-hidden="true">+</span>
    </summary>
    <div class="detail">
      <p>${esc(it.what_happened)}</p>
      ${it.previously ? `<p class="prev">${esc(it.previously)}</p>` : ''}
      ${it.disagreement ? `<p class="diff"><span class="k">Outlets differ.</span> ${esc(it.disagreement)}</p>` : ''}
      ${it.what_to_watch ? `<p><span class="k">Watch for:</span> ${esc(it.what_to_watch)}</p>` : ''}
      ${it.areas?.length > 1 ? `<p class="also"><span class="k">Also relevant to:</span> ${esc(it.areas.slice(1).join(', '))}</p>` : ''}
      <p class="src">Read it at ${links}</p>
      ${fbHtml(b.id, it.id)}
    </div>
  </details></li>`;
}

function glanceHtml(b) {
  return `<h2 class="sect">At a glance</h2><ul class="glance">${b.glance.map(g => g.headline
    ? `<li><button type="button" class="gl${areaFilter === g.area ? ' on' : ''}" data-area="${esc(g.area)}"><span class="ga">${esc(g.area)}</span><span class="gh">${esc(g.headline)}</span><span class="gc">${g.count} item${g.count > 1 ? 's' : ''}</span></button></li>`
    : `<li><div class="gl quiet"><span class="ga">${esc(g.area)}</span><span class="gh">Nothing material today</span></div></li>`).join('')}</ul>
    <p class="provenance">${areaFilter ? `Showing ${esc(areaFilter)} only. <a href="#" id="clearArea">Show the full brief</a>` : `Tap an area to see just its items.`} <a href="/hood.html?id=${b.id}">See how they were chosen</a></p>`;
}

// ---------- Listen: the browser's own voice reads the brief (no AI call, runs on the device) ----------
const canSpeak = 'speechSynthesis' in window;
let speaking = false;
function script(b) {
  const parts = [`Your First Read for ${b.dateLabel}. ${b.items.length} stories that matter, from ${b.counts.fetched} articles.`];
  if (!b.multi && b.overview) parts.push(b.overview);
  b.items.forEach((it, i) => parts.push({ id: it.id, text: `${i === 0 ? 'First' : i === b.items.length - 1 ? 'And finally' : 'Next'}. ${it.headline}. ${it.why_it_matters}` }));
  parts.push('That is your brief.');
  return parts.map(p => (typeof p === 'string' ? { text: p } : p));
}
const listenMinutes = b => Math.max(1, Math.round(script(b).reduce((n, p) => n + p.text.split(/\s+/).length, 0) / 155));
function pickVoice() {
  const v = speechSynthesis.getVoices().filter(x => /^en/i.test(x.lang));
  return v.find(x => /natural|neural/i.test(x.name)) || v.find(x => /google/i.test(x.name) && /en-(GB|US|IN)/i.test(x.lang)) || v.find(x => /samantha|daniel|karen|moira/i.test(x.name)) || v.find(x => /en-IN/i.test(x.lang)) || v[0];
}
function stopListening() {
  if (!canSpeak) return;
  speaking = false; speechSynthesis.cancel();
  document.querySelectorAll('.item.speaking').forEach(c => c.classList.remove('speaking'));
  const btn = $('#listenBtn'); if (btn) { btn.classList.remove('on'); btn.innerHTML = btn.dataset.label; }
}
function startListening(b) {
  stopListening(); speaking = true;
  const btn = $('#listenBtn'); btn.classList.add('on'); btn.innerHTML = '<span class="eq"><i></i><i></i><i></i></span>Stop';
  const voice = pickVoice(), parts = script(b);
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p.text);
    if (voice) u.voice = voice; u.rate = 1.02;
    u.onstart = () => { document.querySelectorAll('.item.speaking').forEach(c => c.classList.remove('speaking')); if (p.id) { const c = document.getElementById('it-' + p.id); if (c) { c.classList.add('speaking'); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); } } };
    if (i === parts.length - 1) u.onend = () => stopListening();
    speechSynthesis.speak(u);
  });
}

function render(b) {
  if (!b.areas) { sessionStorage.removeItem('fr-last2'); return; } // brief from the old single-area version
  stopListening();
  current = b;
  document.body.classList.add('has-brief');
  if (cfg) {
    $('#role').value = b.input.role;
    sel.industries = [...b.input.industries]; sel.markets = [...b.input.markets]; sel.companies = [...b.input.companies];
    drawForm();
  }
  const items = areaFilter ? b.items.filter(it => it.areas.includes(areaFilter)) : b.items;
  const top = areaFilter ? items : items.slice(0, 3), rest = areaFilter ? [] : items.slice(3);
  const n = b.quiet ? 0 : b.items.length;
  const listenLabel = `<span class="play">▶</span>Listen · ${listenMinutes(b)} min`;
  let html = `<header class="hero">
      <p class="hero-line">${esc(b.dateLabel)} · ${esc(b.input.role)} brief · <b>${Number(b.counts.fetched).toLocaleString('en-IN')}</b> articles read → <b class="acc">${n}</b> ${n === 1 ? 'matters' : 'matter'} to you · ${b.readMinutes} min read</p>
      <div class="tools">${canSpeak && n ? `<button type="button" class="tool listen" id="listenBtn" data-label='${listenLabel}'>${listenLabel}</button>` : ''}<button type="button" class="tool" id="mailBtn">Email me this</button></div>
      <form class="mailbox" id="mailbox" hidden><input type="email" id="mailTo" placeholder="you@company.com" required><button class="tool" type="submit" id="mailSend">Send</button><span id="mailMsg"></span></form>
    </header>`;
  if (b.backupReason) html += `<p class="note">${esc(b.backupReason)}</p>`;
  if (b.models?.summary?.startsWith('backup')) html += `<p class="note">The AI models were unavailable, so this brief uses the original headlines.</p>`;

  if (b.multi) html += glanceHtml(b);
  else html += `<h2 class="sect">The big picture</h2><p class="overview">${esc(b.overview || '')}</p>
    <p class="provenance"><a href="/hood.html?id=${b.id}">See how these stories were chosen</a></p>`;

  if (b.quiet) {
    const m = b.closestMiss;
    if (m && m.headline) html += `<h2 class="sect">The closest call</h2><ul class="items">${itemHtml(m, b, false)}</ul>`;
  } else {
    html += `<h2 class="sect">${areaFilter ? esc(areaFilter) : 'Needs your attention'}</h2><ul class="items">${top.map(it => itemHtml(it, b, false)).join('')}</ul>`;
    if (rest.length) html += `<h2 class="sect">Also on the radar</h2><ul class="items">${rest.map(it => itemHtml(it, b, true)).join('')}</ul>`;
  }
  html += `<div class="closing">${fbHtml(b.id, 'brief', '<span style="color:var(--ink2)">Was this brief useful?</span>')}</div>`;
  $('#brief').innerHTML = html; $('#brief').hidden = false;
  $('#hoodLink').href = `/hood.html?id=${b.id}`;

  const lb = $('#listenBtn'); if (lb) lb.onclick = () => (speaking ? stopListening() : startListening(b));

  const mb = $('#mailBtn');
  mb.onclick = () => { $('#mailbox').hidden = !$('#mailbox').hidden; if (!$('#mailbox').hidden) $('#mailTo').focus(); };
  $('#mailTo').value = localStorage.getItem('fr-mail') || '';
  $('#mailbox').onsubmit = async e => {
    e.preventDefault();
    const email = $('#mailTo').value.trim(); localStorage.setItem('fr-mail', email);
    $('#mailMsg').textContent = ''; $('#mailSend').disabled = true; $('#mailSend').textContent = 'Sending…';
    const r = await fetch('/api/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.id, email }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    $('#mailSend').disabled = false; $('#mailSend').textContent = 'Send again';
    if (r && r.ok) {
      mb.classList.add('sent'); mb.innerHTML = `<span class="tick">✓</span>Sent to ${esc(email)}`; mb.title = 'Click to send again';
      $('#mailbox').hidden = true;
    } else {
      mb.classList.remove('sent'); $('#mailMsg').textContent = j.error || 'Could not send. Try again.';
    }
  };
  const clear = $('#clearArea');
  if (clear) clear.onclick = e => { e.preventDefault(); areaFilter = null; render(current); };
}

document.addEventListener('click', async e => {
  const g = e.target.closest('.gl[data-area]');
  if (g) { areaFilter = areaFilter === g.dataset.area ? null : g.dataset.area; render(current); return; }
  const btn = e.target.closest('.fb button');
  if (!btn) return;
  const box = btn.parentElement;
  box.querySelectorAll('button').forEach(x => x.classList.remove('on'));
  btn.classList.add('on');
  const r = await fetch(`/api/feedback?b=${box.dataset.b}&i=${box.dataset.i}&v=${btn.dataset.v}&ui=1`).catch(() => null);
  box.querySelector('span:last-child').textContent = r && r.ok ? 'Thanks, noted.' : 'Could not save. Try again.';
});

init().catch(() => { $('#err').textContent = 'Could not load settings from the server. Refresh the page.'; $('#err').hidden = false; });

// ---------- dark / light theme (remembered on this device) ----------
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('fr-theme', t); } catch {}
  const b = document.getElementById('themeBtn');
  if (b) { b.textContent = t === 'light' ? '☾' : '☀'; b.title = b.ariaLabel = t === 'light' ? 'Switch to dark theme' : 'Switch to light theme'; }
}
setTheme(document.documentElement.dataset.theme || 'dark');
document.getElementById('themeBtn')?.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
