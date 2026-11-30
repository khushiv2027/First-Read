const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TOPIC = { company: 'Tracked company', competitors: 'Competitors', regulation: 'Regulation', geopolitics: 'Geopolitics', industry: 'Industry' };
const TOPIC_COLOR = { company: 'var(--co)', competitors: 'var(--comp)', regulation: 'var(--reg)', geopolitics: 'var(--geo)', industry: 'var(--ind)' };
let cfg, current = null, areaFilter = null;
const sel = { industries: [], markets: [], companies: [] };

// Small line icons (inline SVG, no library). Markets other than Global get a two-letter badge.
const SVG = {
  AI: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>',
  'Fintech/Banking': '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18"/>',
  Semiconductors: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  Global: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  company: '<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M8 8h3M8 12h3M8 16h3M3 21h18"/>',
  all: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  role: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
};
const CC = { India: 'IN', US: 'US', EU: 'EU' };
const svg = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${SVG[k]}</svg>`;
function iconFor(g, v) {
  if (g === 'markets') return CC[v] ? `<b class="cc" aria-hidden="true">${CC[v]}</b>` : svg('Global');
  if (g === 'industries') return SVG[v] ? svg(v) : '';
  if (g === 'role') return svg('role');
  return svg(v === '__all' ? 'all' : 'company');
}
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
// Prepare button: idle -> 'Preparing…' -> green 'Brief ready' (tick); back to idle as soon as the selection changes.
function goState(mode) {
  const g = $('#go'); if (!g) return;
  g.classList.toggle('ready', mode === 'ready'); g.disabled = mode === 'busy';
  g.innerHTML = mode === 'busy' ? 'Preparing…' : mode === 'ready' ? '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Brief ready' : 'Prepare my brief';
}
function drawForm() {
  goState('idle');
  sel.companies = sel.companies.filter(c => companyOptions().includes(c));
  document.querySelectorAll('.dd').forEach(dd => {
    const g = dd.dataset.g, max = cfg.selectLimits[g], full = sel[g].length >= max, open = dd.classList.contains('open');
    dd.innerHTML = `<button type="button" class="dd-btn" aria-haspopup="true" aria-expanded="${open}">${esc(boxLabel(g))}</button>
      <div class="dd-panel"${open ? '' : ' hidden'}>${(g === 'companies' ? [ALL, ...optionsOf(g)] : optionsOf(g)).map(o => {
        const on = o === ALL ? !sel.companies.length : sel[g].includes(o);
        // Global swaps with the countries, so it never counts against the limit.
        const off = !on && full && o !== ALL && o !== 'Global' && !sel[g].includes('Global');
        return `<label class="dd-opt${off ? ' off' : ''}${o === ALL || o === 'Global' ? ' sep' : ''}"><input type="checkbox" data-v="${esc(o)}"${on ? ' checked' : ''}${off ? ' disabled' : ''}>${iconFor(g, o)}<span>${esc(LABEL[o] || o)}</span></label>`;
      }).join('')}<div class="dd-note">Up to ${max} ${NOUN[g]}${g === 'companies' ? ' (optional)' : ''}</div></div>`;
  });
  const pills = [['role', $('#role').value], ...sel.industries.map(v => ['industries', v]), ...sel.markets.map(v => ['markets', v]), ...(sel.companies.length ? sel.companies.map(v => ['companies', v]) : [['companies', '__all']])];
  $('#covers').innerHTML = `<span class="covers-l">Your brief covers</span>${pills.filter(p => p[1]).map(([g, v]) => `<span class="cpill">${iconFor(g, v)}${esc(v === '__all' ? 'All companies' : v)}</span>`).join('')}`;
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
  $('#role').addEventListener('change', drawForm);
  // First visit: CEO · Fintech/Banking · Global · All companies. Returning visitors get their last choice.
  const DEFAULT = { role: 'CEO', industries: ['Fintech/Banking'], markets: ['Global'], companies: [] };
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
  const last = sessionStorage.getItem('fr-last3');
  if (last) render(JSON.parse(last));
  if (!current) document.body.classList.remove('has-brief');
}

const STEP_TEXT = { 'Fetching live sources': 'Reading today\'s news', Filtering: 'Filtering', 'Checking earlier coverage': 'Checking how these stories developed', Summarising: 'Writing summaries', 'Using today': 'Using today\'s analysis' };
let fetchedLine = '';
const STAGE = n => /^(Fetching|Using)/.test(n) ? 'read' : n.startsWith('Filtering') ? 'filter' : /^(Checking|Summarising)/.test(n) ? 'write' : n.startsWith('Personalising') ? 'tailor' : null;
// Stages: idle (hollow), running (done + active), complete (all filled, kept while a brief is on screen).
function stagesState(mode) {
  const ol = $('#stages'); if (!ol) return;
  ol.classList.toggle('complete', mode === 'complete');
  ol.querySelectorAll('li').forEach(x => { x.classList.remove('on'); x.classList.toggle('done', mode === 'complete'); });
}
function setStage(s) {
  const li = [...document.querySelectorAll('#stages li')], k = li.findIndex(x => x.dataset.s === s);
  if (k < 0) return;
  li.forEach((x, i) => { x.classList.toggle('done', i < k); x.classList.toggle('on', i === k); });
}
function progress(name) {
  if (STAGE(name)) setStage(STAGE(name));
  const k = Object.keys(STEP_TEXT).find(x => name.startsWith(x));
  const t = k ? STEP_TEXT[k] : name.startsWith('Personalising') ? `Tailoring it for a ${$('#role').value}` : name;
  $('#stepText').textContent = (fetchedLine ? fetchedLine + ' · ' : '') + t + '…';
}

$('#form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const body = { role: $('#role').value, industries: sel.industries, markets: sel.markets, companies: sel.companies };
  localStorage.setItem('fr-form3', JSON.stringify(body));
  closeAll(); goState('busy'); $('#err').hidden = true;
  fetchedLine = ''; $('#status').hidden = false; $('#stepText').textContent = 'Starting…'; stopListening();
  stagesState('idle'); setStage('read'); window.frHero?.busy(true); document.body.classList.add('loading');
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
        else if (msg.type === 'funnel') { fetchedLine = `Fetched ${Number(msg.counts.fetched).toLocaleString('en-IN')} articles`; $('#stepText').textContent = fetchedLine + ' · Filtering…'; }
        else if (msg.type === 'error') throw new Error(msg.message);
        else if (msg.type === 'done') { sessionStorage.setItem('fr-last3', JSON.stringify(msg.brief)); areaFilter = null; history.replaceState(null, '', '/'); render(msg.brief); done = true; }
      }
    }
    if (!done) throw new Error('The connection closed before the brief was ready. Try again.');
  } catch (e) {
    $('#err').textContent = e.message; $('#err').hidden = false;
  } finally {
    if ($('#go').disabled) goState('idle'); $('#status').hidden = true; window.frHero?.busy(false); document.body.classList.remove('loading');
    stagesState(current ? 'complete' : 'idle'); // a brief on screen = all four stages done
  }
});

// ---------- the brief ----------
const ago = t => { const h = Math.round((Date.now() - t) / 3600e3); return h < 1 ? 'in the last hour' : h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`; };
const fbHtml = (b, i, label = '') => `<div class="fb" data-b="${b}" data-i="${i}">${label}<button type="button" data-v="up">Useful</button><button type="button" data-v="down">Not for me</button><span></span></div>`;
// Bold money, percentages and big numbers so the key figure jumps out (text is already escaped).
const hiNum = t => t.replace(/(?:₹|\$|€|£|Rs\.?\s?|US\$)\s?\d[\d,.]*(?:\s?(?:crore|lakh|billion|million|trillion|bn|mn|cr))?|\d[\d,.]*\s?(?:%|per cent|percent|bps|basis points)|\d[\d,.]*\s(?:crore|lakh|billion|million|trillion)|\d{1,3}(?:,\d{2,3})+/gi, m => `<b class="num">${m}</b>`);

// Signal strength: five small bars for the item's score; green when it clears the materiality bar. Numbers only in the tooltip.
function sigHtml(it, b) {
  const n = Math.max(1, Math.min(5, Math.round((it.score || 0) * 5))), ok = it.material !== false;
  const bar = b.materiality?.bar ?? 0.55, word = n >= 4 ? 'Strong' : n === 3 ? 'Solid' : 'Weak';
  return `<span class="sig${ok ? ' ok' : ''}" title="${word} signal: score ${it.score} vs bar ${bar}" aria-label="${word} signal">${[1, 2, 3, 4, 5].map(k => `<i${k <= n ? ' class="f"' : ''}></i>`).join('')}</span>`;
}
function itemHtml(it, b, minor) {
  const outlets = new Set(it.sources.map(s => s.source)).size;
  const basis = it.trust.primaryDocument ? 'official source' : outlets > 1 ? `${outlets} outlets` : `reported by ${esc(it.sources[0]?.source)}`;
  const links = it.sources.slice(0, 4).map(s => `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.source)}</a>`).join(', ');
  // Company and competitor news is tracked globally, so it is tagged by industry only; markets scope regulation, geopolitics and industry news.
  const global = ['company', 'competitors'].includes(it.bucket);
  const inGlobal = (it.areas[0] || '').endsWith('Global');
  const tags = [...(b.multi ? [global || inGlobal ? it.areas[0].split(' · ')[0] : it.areas[0]] : []), ...(inGlobal && it.country ? [it.country] : []), ...(it.companies || [])];
  const doms = [...new Map(it.sources.filter(s => s.domain).map(s => [s.domain, s])).values()].slice(0, 4);
  const favs = doms.length ? `<span class="favs">${doms.map(s => `<img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(s.domain)}&sz=64" alt="" title="${esc(s.source)}" loading="lazy" onerror="this.remove()">`).join('')}</span>` : '';
  return `<li class="item${minor ? ' minor' : ''}" id="it-${it.id}"><details>
    <summary>
      <span class="topic">${sigHtml(it, b)}<i style="background:${TOPIC_COLOR[it.bucket]}"></i>${esc(TOPIC[it.bucket] || it.bucket)}, ${favs}${basis}, ${ago(it.published)}${tags.map(t => `<b class="tag">${esc(t)}</b>`).join('')}</span>
      <h3 class="headline">${esc(it.headline)}</h3>
      ${it.why_it_matters ? `<p class="why">${hiNum(esc(it.why_it_matters))}</p>` : ''}
      <span class="more" aria-hidden="true">+</span>
    </summary>
    <div class="detail">
      <p>${hiNum(esc(it.what_happened))}</p>
      ${it.previously ? `<p class="prev">${hiNum(esc(it.previously))}</p>` : ''}
      ${it.disagreement ? `<p class="diff"><span class="k">Outlets differ.</span> ${esc(it.disagreement)}</p>` : ''}
      ${it.what_to_watch ? `<p><span class="k">Watch for:</span> ${esc(it.what_to_watch)}</p>` : ''}
      ${it.areas?.length > 1 ? `<p class="also"><span class="k">Also relevant to:</span> ${esc(it.areas.slice(1).join(', '))}</p>` : ''}
      <p class="src">Read it at ${links}</p>
      ${fbHtml(b.id, it.id)}
    </div>
  </details></li>`;
}

function glanceHtml(b) {
  return `<h1 class="big">At a glance</h1><ul class="glance">${b.glance.map(g => g.headline
    ? `<li><button type="button" class="gl${areaFilter === g.area ? ' on' : ''}" data-area="${esc(g.area)}"><span class="ga">${iconFor('industries', g.area.split(' · ')[0])}${esc(g.area)}</span><span class="gh">${esc(g.headline)}</span><span class="gc">${g.count} item${g.count > 1 ? 's' : ''}</span></button></li>`
    : `<li><div class="gl quiet"><span class="ga">${esc(g.area)}</span><span class="gh">Nothing material today</span></div></li>`).join('')}</ul>
    <p class="provenance">${areaFilter ? `Showing ${esc(areaFilter)} only. <a href="#" id="clearArea">Show the full brief</a>` : `Tap an area to see just its items.`} <a href="/hood.html?id=${b.id}">See how they were chosen</a></p>`;
}

// ---------- Listen: the browser's own voice reads the brief (no AI call, runs on the device) ----------
const canSpeak = 'speechSynthesis' in window;
let speaking = false;
function script(b) {
  const strong = b.items.filter(it => it.material !== false);
  const parts = [`First Read for ${b.dateLabel}. ${strong.length} ${strong.length === 1 ? 'story clears' : 'stories clear'} the bar, from ${b.counts.fetched} articles.`];
  strong.forEach((it, i) => parts.push({ id: it.id, text: `${i === 0 ? 'First' : i === strong.length - 1 ? 'And finally' : 'Next'}. ${it.headline}. ${it.why_it_matters || ''}` }));
  parts.push('That is the brief.');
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
  if (!b.areas) { sessionStorage.removeItem('fr-last3'); document.body.classList.remove('has-brief'); return; } // brief from the old single-area version
  stopListening();
  current = b;
  document.body.classList.add('has-brief');
  if (cfg) {
    $('#role').value = b.input.role;
    sel.industries = [...b.input.industries]; sel.markets = [...b.input.markets]; sel.companies = [...b.input.companies];
    drawForm();
  }
  goState('ready');
  const items = areaFilter ? b.items.filter(it => it.areas.includes(areaFilter)) : b.items;
  // The graphic's cards show this brief's own top stories (topic + headline); fewer than 3 -> the rest keep the default text.
  const tops = (b.quiet ? [] : b.items.filter(it => it.material !== false)).slice(0, 3).map(it => ({ topic: TOPIC[it.bucket] || 'Story', line: it.headline }));
  window.frHero?.setCards(tops);
  if (!document.body.classList.contains('loading')) stagesState('complete');
  // Guardrail: items below the materiality bar are not shown as full stories; they go to a compact "Below the bar" list.
  const strong = items.filter(it => it.material !== false), weak = items.filter(it => it.material === false);
  const top = areaFilter ? strong : strong.slice(0, 3), rest = areaFilter ? [] : strong.slice(3);
  const n = b.quiet ? 0 : b.items.filter(it => it.material !== false).length;
  const listenLabel = `<span class="play">▶</span>Listen`;
  let html = `<div class="dateline"><span>${esc(b.dateLabel)}. ${esc(b.input.role)} brief.<br><span class="hero-line"><b class="cnt">${Number(b.counts.fetched).toLocaleString('en-IN')}</b> articles read<span class="arrow">→</span><b class="cnt">${n}</b> cleared the bar for a ${esc(b.input.role)} · About ${b.readMinutes} min</span></span>
    <div class="tools">${canSpeak && n ? `<button type="button" class="tool" id="listenBtn" data-label='${listenLabel}'>${listenLabel}</button>` : ''}<button type="button" class="tool" id="mailBtn">Email me this</button></div></div>
    <form class="mailbox" id="mailbox" hidden><input type="email" id="mailTo" placeholder="you@company.com" required><button class="tool" type="submit" id="mailSend">Send</button><span id="mailMsg"></span></form>`;
  if (b.backupReason) html += `<p class="note">${esc(b.backupReason)}</p>`;
  if (b.models?.summary?.startsWith('backup')) html += `<p class="note">The AI models were unavailable, so this brief uses the original headlines.</p>`;

  if (b.multi) html += glanceHtml(b);
  else html += `<p class="provenance"><a href="/hood.html?id=${b.id}">See how these stories were chosen</a></p>`;

  if (b.quiet) {
    const m = b.closestMiss;
    if (m && m.headline) html += `<h2 class="group">The closest call</h2><ul class="items">${itemHtml(m, b, false)}</ul>`;
  } else {
    if (top.length) html += `<h2 class="group">${areaFilter ? esc(areaFilter) : 'Needs attention'}</h2><ul class="items">${top.map(it => itemHtml(it, b, false)).join('')}</ul>`;
    else html += `<h2 class="group">Nothing material today</h2><p class="note">No story cleared the materiality bar (could change a decision this week). <a href="/hood.html?id=${b.id}">See the closest calls</a></p>`;
    if (rest.length) html += `<h2 class="group">Also on the radar</h2><ul class="items">${rest.map(it => itemHtml(it, b, true)).join('')}</ul>`;
    // Items below the materiality bar are not shown on the main page; they are listed on How it works (Materiality check).
  }
  html += `<div class="closing">${fbHtml(b.id, 'brief', '<span style="color:var(--ink2)">Was this brief useful?</span>')}</div>`;
  $('#brief').innerHTML = html; $('#brief').hidden = false;
  $('#hoodLink').href = `/hood.html?id=${b.id}`;

  const lb = $('#listenBtn'); if (lb) lb.onclick = () => (speaking ? stopListening() : startListening(b));
  const mb = $('#mailBtn');
  mb.onclick = () => { const box = $('#mailbox'); box.hidden = !box.hidden; mb.classList.toggle('on', !box.hidden); if (!box.hidden) $('#mailTo').focus(); };
  $('#mailTo').value = localStorage.getItem('fr-mail') || '';
  $('#mailTo').oninput = () => { const sb = $('#mailSend'); if (sb.classList.contains('sent')) { sb.classList.remove('sent'); sb.textContent = 'Send'; } };
  $('#mailbox').onsubmit = async e => {
    e.preventDefault();
    const email = $('#mailTo').value.trim(); localStorage.setItem('fr-mail', email);
    $('#mailMsg').textContent = ''; $('#mailSend').classList.remove('sent'); $('#mailSend').disabled = true; $('#mailSend').textContent = 'Sending…';
    const r = await fetch('/api/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.id, email }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    $('#mailSend').disabled = false; $('#mailSend').textContent = 'Send';
    if (r && r.ok) {
      $('#mailSend').classList.add('sent'); $('#mailSend').innerHTML = '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Sent';
    } else {
      $('#mailMsg').textContent = j.error || 'Could not send. Try again.';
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
