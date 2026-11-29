const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TOPIC = { company: 'Your company', competitors: 'Competitors', regulation: 'Regulation', geopolitics: 'Geopolitics', industry: 'Industry' };
const TOPIC_COLOR = { company: 'var(--co)', competitors: 'var(--comp)', regulation: 'var(--reg)', geopolitics: 'var(--geo)', industry: 'var(--ind)' };
const STEPS = ['Planning searches', 'Fetching live sources', 'Filtering', 'Funnel', 'Checking earlier coverage', 'Summarising', 'Personalising', 'Emailing'];
let cfg;

const opt = (v, label = v) => `<option value="${esc(v)}">${esc(label)}</option>`;
// Each dropdown is as wide as its chosen words, so the sentence reads naturally.
function fit() {
  let m = document.querySelector('.measure');
  if (!m) { m = document.createElement('span'); m.className = 'measure'; document.body.appendChild(m); }
  document.querySelectorAll('.pick select').forEach(sel => {
    const cs = getComputedStyle(sel);
    m.style.font = cs.font; m.style.letterSpacing = cs.letterSpacing;
    m.textContent = sel.options[sel.selectedIndex]?.text || '';
    sel.style.width = `calc(${m.offsetWidth}px + 1.15em)`;
  });
}
function fillCompanies() {
  const comps = cfg.industries[$('#industry').value].companies;
  $('#company').innerHTML = opt('', 'the whole industry') + Object.keys(comps).map(c => opt(c)).join('');
}

async function init() {
  const h = new Date().getHours();
  $('#greet').textContent = h < 12 ? 'Good morning.' : h < 17 ? 'Good afternoon.' : 'Good evening.';
  cfg = await fetch('/api/config').then(r => r.json());
  $('#role').innerHTML = cfg.roles.map(r => opt(r)).join('');
  $('#industry').innerHTML = Object.keys(cfg.industries).map(i => opt(i)).join('');
  $('#market').innerHTML = cfg.markets.map(m => opt(m)).join('');
  const saved = JSON.parse(localStorage.getItem('fr-form') || '{}');
  for (const k of ['role', 'industry', 'market']) if (saved[k]) $('#' + k).value = saved[k];
  fillCompanies();
  if (saved.company) $('#company').value = saved.company;
  $('#strict').checked = !!saved.strict;
  $('#industry').onchange = () => { fillCompanies(); fit(); };
  ['#role', '#market', '#company'].forEach(id => { $(id).onchange = fit; });
  document.fonts?.ready.then(fit); fit();
  const last = sessionStorage.getItem('fr-last');
  if (last) render(JSON.parse(last));
}

function progress(name, detail) {
  const i = STEPS.findIndex(s => name.startsWith(s));
  if (i >= 0) $('#bar').style.width = `${Math.round(((i + 1) / STEPS.length) * 100)}%`;
  if (name !== 'Funnel') $('#stepText').textContent = name === 'Fetching live sources' ? 'Reading live sources' : name;
}

$('#form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const body = { role: $('#role').value, industry: $('#industry').value, market: $('#market').value, company: $('#company').value, strict: $('#strict').checked };
  localStorage.setItem('fr-form', JSON.stringify(body));
  $('#go').disabled = true; $('#err').hidden = true;
  $('#status').hidden = false; $('#bar').style.width = '4%'; $('#stepText').textContent = 'Starting';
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
        if (msg.type === 'step') progress(msg.name, msg.detail);
        else if (msg.type === 'funnel') $('#stepText').textContent = `Kept ${msg.counts.events} stories from ${msg.counts.fetched} articles`;
        else if (msg.type === 'error') throw new Error(msg.message);
        else if (msg.type === 'done') { sessionStorage.setItem('fr-last', JSON.stringify(msg.brief)); render(msg.brief); done = true; }
      }
    }
    if (!done) throw new Error('The connection closed before the brief was ready. Try again.');
  } catch (e) {
    $('#err').textContent = e.message; $('#err').hidden = false;
  } finally {
    $('#go').disabled = false; $('#status').hidden = true;
  }
});

const ago = t => { const h = Math.round((Date.now() - t) / 3600e3); return h < 1 ? 'in the last hour' : h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`; };
const fbHtml = (b, i, label = '') => `<div class="fb" data-b="${b}" data-i="${i}">${label}<button type="button" data-v="up">Useful</button><button type="button" data-v="down">Not for me</button><span></span></div>`;

function itemHtml(it, b, minor) {
  const outlets = new Set(it.sources.map(s => s.source)).size;
  const basis = it.trust.primaryDocument ? 'official source' : outlets > 1 ? `${outlets} outlets` : `reported by ${esc(it.sources[0]?.source)}`;
  const links = it.sources.slice(0, 4).map(s => `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.source)}</a>`).join(', ');
  return `<li class="item${minor ? ' minor' : ''}"><details>
    <summary>
      <span class="topic"><i style="background:${TOPIC_COLOR[it.bucket]}"></i>${esc(TOPIC[it.bucket] || it.bucket)}, ${basis}, ${ago(it.published)}</span>
      <h3 class="headline">${esc(it.headline)}</h3>
      <p class="why">${esc(it.why_it_matters)}</p>
      <span class="more" aria-hidden="true">+</span>
    </summary>
    <div class="detail">
      <p>${esc(it.what_happened)}</p>
      ${it.previously ? `<p class="prev">${esc(it.previously)}</p>` : ''}
      ${it.disagreement ? `<p class="diff"><span class="k">Outlets differ.</span> ${esc(it.disagreement)}</p>` : ''}
      ${it.what_to_watch ? `<p><span class="k">Watch for:</span> ${esc(it.what_to_watch)}</p>` : ''}
      <p class="src">Read it at ${links}</p>
      ${fbHtml(b.id, it.id)}
    </div>
  </details></li>`;
}

function render(b) {
  document.body.classList.add('has-brief');
  if (cfg) { $('#role').value = b.input.role; $('#industry').value = b.input.industry; fillCompanies(); $('#market').value = b.input.market; $('#company').value = b.input.company || ''; $('#strict').checked = !!b.strict; }
  fit();
  const subject = b.input.company || b.input.industry;
  const top = b.items.slice(0, 3), rest = b.items.slice(3);
  let html = `<div class="dateline"><span>${esc(b.dateLabel)}. ${esc(b.input.role)} brief on ${esc(subject)}, ${esc(b.input.market)}. About ${b.readMinutes} min.</span>
    <div class="tools"><button type="button" class="tool" id="mailBtn">Email me this</button></div></div>
    <form class="mailbox" id="mailbox" hidden><input type="email" id="mailTo" placeholder="you@company.com" required><button class="tool" type="submit">Send</button><span id="mailMsg"></span></form>`;
  if (b.backupReason) html += `<p class="note">${esc(b.backupReason)}</p>`;
  if (b.models?.summary?.startsWith('backup')) html += `<p class="note">The AI models were unavailable, so this brief uses the original headlines.</p>`;

  html += `<h1 class="big">The big picture</h1><p class="overview">${esc(b.overview || '')}</p>
    <p class="provenance">Distilled from ${b.counts.fetched} articles${b.strict ? ', strict mode on' : ''}. <a href="/hood.html?id=${b.id}">See how it was chosen</a></p>`;

  if (b.quiet) {
    const m = b.closestMiss;
    if (m && m.headline) html += `<h2 class="group">The closest call</h2><ul class="items">${itemHtml(m, b, false)}</ul>`;
    else if (m) html += `<h2 class="group">The closest call</h2><ul class="items"><li class="item"><p class="headline" style="padding:20px 0">${esc(m.title)}</p></li></ul>`;
  } else {
    html += `<h2 class="group">Needs your attention</h2><ul class="items">${top.map(it => itemHtml(it, b, false)).join('')}</ul>`;
    if (rest.length) html += `<h2 class="group">Also on the radar</h2><ul class="items">${rest.map(it => itemHtml(it, b, true)).join('')}</ul>`;
  }
  html += `<div class="closing">${fbHtml(b.id, 'brief', '<span style="color:var(--ink2)">Was this brief useful?</span>')}</div>`;
  $('#brief').innerHTML = html; $('#brief').hidden = false;
  $('#hoodLink').href = `/hood.html?id=${b.id}`;

  $('#mailBtn').onclick = () => { $('#mailbox').hidden = !$('#mailbox').hidden; if (!$('#mailbox').hidden) $('#mailTo').focus(); };
  $('#mailTo').value = localStorage.getItem('fr-mail') || '';
  $('#mailbox').onsubmit = async e => {
    e.preventDefault();
    const email = $('#mailTo').value.trim(); localStorage.setItem('fr-mail', email);
    $('#mailMsg').textContent = 'Sending…';
    const r = await fetch('/api/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.id, email }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    $('#mailMsg').textContent = r && r.ok ? `Sent to ${email}.` : (j.error || 'Could not send. Try again.');
  };
}

document.addEventListener('click', async e => {
  const btn = e.target.closest('.fb button');
  if (!btn) return;
  const box = btn.parentElement;
  box.querySelectorAll('button').forEach(x => x.classList.remove('on'));
  btn.classList.add('on');
  const r = await fetch(`/api/feedback?b=${box.dataset.b}&i=${box.dataset.i}&v=${btn.dataset.v}&ui=1`).catch(() => null);
  box.querySelector('span:last-child').textContent = r && r.ok ? 'Thanks, noted.' : 'Could not save. Try again.';
});

init().catch(() => { $('#err').textContent = 'Could not load settings from the server. Refresh the page.'; $('#err').hidden = false; });
