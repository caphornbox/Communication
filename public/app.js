// ─── API helpers ────────────────────────────────────────────────────────────
const api = {
  async get(url) { return (await fetch(url)).json(); },
  async send(url, method, body) {
    const res = await fetch(url, {
      method, headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
    return data;
  },
  post(u, b) { return this.send(u, 'POST', b); },
  put(u, b) { return this.send(u, 'PUT', b); },
  del(u) { return this.send(u, 'DELETE'); },
};

const PLATFORMS = [
  { id: 'instagram', label: 'Instagram', icon: '📸' },
  { id: 'linkedin', label: 'LinkedIn', icon: '💼' },
];
const SPECIALTIES = [
  ['esthetique', 'Esthétique'], ['ophtalmologie', 'Ophtalmologie'],
  ['medical', 'Médical'], ['dentaire', 'Dentaire'], ['default', 'Autre'],
];
const STATUS_LABEL = {
  draft: 'Brouillon', pending_review: 'À valider', approved: 'Approuvé',
  scheduled: 'Planifié', published: 'Publié', rejected: 'Rejeté',
};

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const esc = (s) => (s ?? '').toString().replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const platformIcon = (id) => (PLATFORMS.find((p) => p.id === id) || {}).icon || '🌐';

function toast(msg, kind = 'ok') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = `toast ${kind}`;
  setTimeout(() => t.classList.add('hidden'), 3200);
}
function openModal(html) {
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modal').classList.remove('hidden');
}
function closeModal() { document.getElementById('modal').classList.add('hidden'); }

// ─── State & router ──────────────────────────────────────────────────────────
let state = { view: 'clinics', clinics: [], posts: [] };

async function refreshData() {
  state.clinics = await api.get('/api/clinics');
  state.posts = await api.get('/api/posts');
  const pending = state.posts.filter((p) => p.status === 'pending_review').length;
  document.getElementById('reviewBadge').textContent = pending;
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    state.view = tab.dataset.view;
    render();
  });
});

async function render() {
  await refreshData();
  const app = document.getElementById('app');
  app.innerHTML = '';
  ({ clinics: viewClinics, studio: viewStudio, review: viewReview, queue: viewQueue }[state.view] || viewClinics)(app);
}

// ─── Vue : Cliniques ─────────────────────────────────────────────────────────
function viewClinics(app) {
  const head = el(`<div class="section-head">
    <h2>Cliniques &amp; structures</h2><div class="spacer"></div>
    <button class="btn" id="addClinic">+ Ajouter une structure</button></div>`);
  head.querySelector('#addClinic').onclick = () => clinicForm();
  app.appendChild(head);

  if (!state.clinics.length) {
    app.appendChild(el(`<div class="empty">Aucune structure pour l'instant.<br>Ajoutez votre première clinique pour démarrer.</div>`));
    return;
  }
  const grid = el('<div class="grid"></div>');
  for (const c of state.clinics) {
    const card = el(`<div class="card">
      <span class="specialty">${esc((SPECIALTIES.find(s=>s[0]===c.specialty)||[])[1]||c.specialty)}</span>
      <h3>${esc(c.name)}</h3>
      <div class="muted">${esc(c.city || '')} · ${esc(c.brand_tone || '')}</div>
      <div class="card-meta"><span>📱 ${c.accounts} compte(s)</span><span>📝 ${c.posts} post(s)</span></div>
      <div class="btn-row">
        <button class="btn sm accent" data-act="studio">Créer du contenu</button>
        <button class="btn sm ghost" data-act="accounts">Comptes</button>
        <button class="btn sm ghost" data-act="edit">Éditer</button>
        <button class="btn sm danger" data-act="del">×</button>
      </div></div>`);
    card.querySelector('[data-act="studio"]').onclick = () => { state.view = 'studio'; state.studioClinic = c.id; switchTab('studio'); };
    card.querySelector('[data-act="accounts"]').onclick = () => accountsModal(c.id);
    card.querySelector('[data-act="edit"]').onclick = () => clinicForm(c);
    card.querySelector('[data-act="del"]').onclick = async () => {
      if (!confirm(`Supprimer ${c.name} ? (posts et comptes liés supprimés)`)) return;
      await api.del(`/api/clinics/${c.id}`); toast('Structure supprimée'); render();
    };
    grid.appendChild(card);
  }
  app.appendChild(grid);
}

function clinicForm(c = null) {
  const opts = SPECIALTIES.map(([v, l]) => `<option value="${v}" ${c?.specialty===v?'selected':''}>${l}</option>`).join('');
  openModal(`<h2>${c ? 'Éditer' : 'Nouvelle'} structure</h2>
    <label>Nom *</label><input id="f_name" value="${esc(c?.name||'')}" />
    <div class="row"><div><label>Spécialité *</label><select id="f_spec">${opts}</select></div>
    <div><label>Ville</label><input id="f_city" value="${esc(c?.city||'')}" /></div></div>
    <label>Ton de marque</label><input id="f_tone" value="${esc(c?.brand_tone||'')}" placeholder="ex: élégant, premium, rassurant" />
    <div class="row"><div><label>Couleurs</label><input id="f_colors" value="${esc(c?.brand_colors||'')}" placeholder="#0A6E7C, #FFF" /></div>
    <div><label>Audience</label><input id="f_aud" value="${esc(c?.audience||'')}" placeholder="ex: 30-55 ans" /></div></div>
    <hr class="sep"><button class="btn" id="save">Enregistrer</button>`);
  document.getElementById('save').onclick = async () => {
    const body = {
      name: val('f_name'), specialty: val('f_spec'), city: val('f_city'),
      brand_tone: val('f_tone'), brand_colors: val('f_colors'), audience: val('f_aud'),
    };
    if (!body.name) return toast('Le nom est requis', 'err');
    try {
      if (c) await api.put(`/api/clinics/${c.id}`, body); else await api.post('/api/clinics', body);
      closeModal(); toast('Structure enregistrée'); render();
    } catch (e) { toast(e.message, 'err'); }
  };
}

async function accountsModal(clinicId) {
  const c = await api.get(`/api/clinics/${clinicId}`);
  const rows = PLATFORMS.map((p) => {
    const acc = (c.social_accounts || []).find((a) => a.platform === p.id);
    return `<div class="topic-pick"><span class="t">${p.icon} <strong>${p.label}</strong>
      ${acc ? `<span class="muted">— ${esc(acc.handle)}</span>` : '<span class="muted">— non connecté</span>'}</span>
      ${acc ? `<button class="btn sm danger" data-disc="${p.id}">Déconnecter</button>`
            : `<button class="btn sm accent" data-conn="${p.id}">Connecter</button>`}</div>`;
  }).join('');
  openModal(`<h2>Comptes — ${esc(c.name)}</h2>
    <p class="muted">En production : connexion via OAuth (Instagram Graph / LinkedIn Marketing API).
    Ici vous pouvez relier un compte en sandbox.</p>${rows}`);
  document.querySelectorAll('[data-conn]').forEach((b) => b.onclick = () => connectForm(clinicId, b.dataset.conn));
  document.querySelectorAll('[data-disc]').forEach((b) => b.onclick = async () => {
    await api.del(`/api/clinics/${clinicId}/accounts/${b.dataset.disc}`);
    toast('Compte déconnecté'); accountsModal(clinicId);
  });
}

function connectForm(clinicId, platform) {
  const p = PLATFORMS.find((x) => x.id === platform);
  openModal(`<h2>Connecter ${p.icon} ${p.label}</h2>
    <p class="muted">Mode sandbox : saisissez un identifiant. En production, ce bouton lancerait le flux OAuth.</p>
    <label>Identifiant / handle *</label><input id="c_handle" placeholder="${platform==='instagram'?'@maclinique':'Ma Clinique'}" />
    <label>ID externe (${platform==='instagram'?'IG business id':'organization urn'})</label><input id="c_ext" />
    <label>Access token (laisser vide en sandbox)</label><input id="c_tok" />
    <hr class="sep"><button class="btn" id="doConn">Connecter</button>`);
  document.getElementById('doConn').onclick = async () => {
    const handle = val('c_handle'); if (!handle) return toast('Handle requis', 'err');
    await api.post(`/api/clinics/${clinicId}/accounts`, {
      platform, handle, external_id: val('c_ext'), access_token: val('c_tok'),
    });
    toast(`${p.label} connecté`); accountsModal(clinicId);
  };
}

// ─── Vue : Studio de contenu ─────────────────────────────────────────────────
function viewStudio(app) {
  if (!state.clinics.length) {
    app.appendChild(el(`<div class="empty">Ajoutez d'abord une structure dans l'onglet « Cliniques ».</div>`));
    return;
  }
  const sel = state.studioClinic || state.clinics[0].id;
  const opts = state.clinics.map((c) => `<option value="${c.id}" ${c.id==sel?'selected':''}>${esc(c.name)}</option>`).join('');
  const head = el(`<div class="section-head"><h2>Studio de contenu</h2><div class="spacer"></div>
    <select id="studioSel" style="width:auto">${opts}</select>
    <button class="btn accent" id="genStrat">✨ Générer une stratégie</button></div>`);
  head.querySelector('#studioSel').onchange = (e) => { state.studioClinic = +e.target.value; render(); };
  head.querySelector('#genStrat').onclick = () => strategyModal(+val('studioSel'));
  app.appendChild(head);

  app.appendChild(el(`<p class="muted">Générez des sujets de posts conformes, créez les visuels &amp; descriptions, puis envoyez-les en validation.</p>`));

  const drafts = state.posts.filter((p) => p.clinic_id == sel && ['draft','rejected'].includes(p.status));
  if (!drafts.length) {
    app.appendChild(el(`<div class="empty">Aucun brouillon. Cliquez « Générer une stratégie » pour démarrer.</div>`));
    return;
  }
  for (const p of drafts) app.appendChild(postRow(p, 'studio'));
}

async function strategyModal(clinicId) {
  openModal(`<h2>✨ Génération de stratégie</h2><p class="muted">Analyse en cours…</p>`);
  let data;
  try { data = await api.post('/api/posts/strategy', { clinic_id: clinicId, count: 6 }); }
  catch (e) { return openModal(`<h2>Erreur</h2><p>${esc(e.message)}</p>`); }
  const rows = data.topics.map((t, i) => `<div class="topic-pick">
    <input type="checkbox" data-i="${i}" checked style="width:auto" />
    <span class="t"><strong>${esc(t.topic)}</strong><br><span class="a">${esc(t.angle||'')} · ${esc(t.platform_hint||'')}</span></span>
  </div>`).join('');
  openModal(`<h2>✨ Sujets proposés</h2>
    <p class="muted">Sélectionnez les sujets à transformer en brouillons (visuels + descriptions générés).</p>${rows}
    <hr class="sep"><button class="btn accent" id="createSel">Créer les brouillons sélectionnés</button>`);
  document.getElementById('createSel').onclick = async () => {
    const chosen = [...document.querySelectorAll('[data-i]:checked')].map((c) => data.topics[+c.dataset.i]);
    if (!chosen.length) return toast('Sélectionnez au moins un sujet', 'err');
    openModal(`<h2>Génération…</h2><p class="muted">Création de ${chosen.length} post(s) et de leur contenu.</p>`);
    for (const t of chosen) {
      const platforms = t.platform_hint === 'linkedin' ? ['linkedin'] : ['instagram'];
      const post = await api.post('/api/posts', { clinic_id: clinicId, topic: t.topic, platforms });
      await api.post(`/api/posts/${post.id}/generate`);
    }
    closeModal(); toast(`${chosen.length} brouillon(s) créé(s)`); render();
  };
}

// ─── Vue : Validation ────────────────────────────────────────────────────────
function viewReview(app) {
  app.appendChild(el(`<div class="section-head"><h2>Validation humaine</h2></div>`));
  app.appendChild(el(`<p class="muted">Étape obligatoire avant publication (conformité déontologique &amp; juridique).</p>`));
  const pending = state.posts.filter((p) => p.status === 'pending_review');
  if (!pending.length) { app.appendChild(el(`<div class="empty">Aucun post en attente de validation. 🎉</div>`)); return; }
  for (const p of pending) app.appendChild(postRow(p, 'review'));
}

// ─── Vue : File de publication ───────────────────────────────────────────────
function viewQueue(app) {
  app.appendChild(el(`<div class="section-head"><h2>Publication</h2></div>`));
  const ready = state.posts.filter((p) => ['approved','scheduled'].includes(p.status));
  const done = state.posts.filter((p) => p.status === 'published');
  app.appendChild(el(`<h3 class="muted">Prêts à publier (${ready.length})</h3>`));
  if (!ready.length) app.appendChild(el(`<div class="empty">Aucun post approuvé en attente.</div>`));
  for (const p of ready) app.appendChild(postRow(p, 'queue'));
  if (done.length) {
    app.appendChild(el(`<hr class="sep"><h3 class="muted">Publiés (${done.length})</h3>`));
    for (const p of done) app.appendChild(postRow(p, 'done'));
  }
}

// ─── Composant : ligne de post ───────────────────────────────────────────────
function postRow(p, context) {
  const chips = (p.platforms || []).map((pl) => `<span class="platform-chip">${platformIcon(pl)} ${pl}</span>`).join('');
  const row = el(`<div class="post-row">
    <div class="pmain">
      <div class="ptopic">${esc(p.topic)} <span class="pill ${p.status}">${STATUS_LABEL[p.status]||p.status}</span></div>
      <div class="pcap">${esc((p.caption||'(pas encore de contenu)').replace(/\n/g,' '))}</div>
      <div style="margin-top:6px">${chips}<span class="muted" style="font-size:12px">${esc(p.clinic_name||'')}</span></div>
    </div>
    <div class="btn-row" data-actions></div></div>`);
  const actions = row.querySelector('[data-actions]');

  const view = el(`<button class="btn sm ghost">Aperçu</button>`);
  view.onclick = () => postModal(p.id);
  actions.appendChild(view);

  if (context === 'studio') {
    const send = el(`<button class="btn sm accent">→ Validation</button>`);
    send.onclick = async () => { await api.post(`/api/posts/${p.id}/status`, { status: 'pending_review' }); toast('Envoyé en validation'); render(); };
    actions.appendChild(send);
  }
  if (context === 'review') {
    const ok = el(`<button class="btn sm ok">✓ Approuver</button>`);
    ok.onclick = async () => { await api.post(`/api/posts/${p.id}/status`, { status: 'approved' }); toast('Approuvé'); render(); };
    const no = el(`<button class="btn sm danger">Rejeter</button>`);
    no.onclick = async () => { const n = prompt('Motif du rejet (optionnel) :')||''; await api.post(`/api/posts/${p.id}/status`, { status: 'rejected', review_notes: n }); toast('Rejeté'); render(); };
    actions.append(ok, no);
  }
  if (context === 'queue') {
    const sched = el(`<button class="btn sm ghost">📅 Planifier</button>`);
    sched.onclick = () => scheduleModal(p);
    const pub = el(`<button class="btn sm accent">🚀 Publier</button>`);
    pub.onclick = () => doPublish(p.id);
    actions.append(sched, pub);
  }
  return row;
}

async function postModal(id) {
  const p = await api.get(`/api/posts/${id}`);
  const log = (p.log||[]).map((l)=>`<div class="muted" style="font-size:12px">${platformIcon(l.platform)} ${l.platform} · ${l.status} · ${esc(l.detail||'')}</div>`).join('');
  openModal(`<h2>${esc(p.topic)} <span class="pill ${p.status}">${STATUS_LABEL[p.status]||p.status}</span></h2>
    <div>${(p.platforms||[]).map((pl)=>`<span class="platform-chip">${platformIcon(pl)} ${pl}</span>`).join('')}</div>
    <label>Légende</label><textarea id="m_cap">${esc(p.caption||'')}</textarea>
    <label>Hashtags</label><input id="m_tags" value="${esc(p.hashtags||'')}" />
    <label>Brief visuel</label><textarea id="m_vis">${esc(p.visual_prompt||'')}</textarea>
    <label>URL du visuel (image générée / uploadée)</label><input id="m_url" value="${esc(p.visual_url||'')}" placeholder="https://…" />
    ${p.review_notes?`<p class="muted">📝 Note de revue : ${esc(p.review_notes)}</p>`:''}
    ${log?`<hr class="sep"><strong>Journal de publication</strong>${log}`:''}
    <hr class="sep"><div class="btn-row">
      <button class="btn ghost" id="regen">↻ Régénérer le contenu</button>
      <button class="btn" id="msave">Enregistrer</button></div>`);
  document.getElementById('regen').onclick = async () => { await api.post(`/api/posts/${id}/generate`); toast('Contenu régénéré'); postModal(id); };
  document.getElementById('msave').onclick = async () => {
    await api.put(`/api/posts/${id}`, { caption: val('m_cap'), hashtags: val('m_tags'), visual_prompt: val('m_vis'), visual_url: val('m_url') });
    closeModal(); toast('Enregistré'); render();
  };
}

function scheduleModal(p) {
  openModal(`<h2>📅 Planifier la publication</h2>
    <p class="muted">${esc(p.topic)}</p>
    <label>Date &amp; heure</label><input type="datetime-local" id="sch" />
    <p class="muted">À l'heure dite, le post sera publié automatiquement (il est déjà approuvé).</p>
    <hr class="sep"><button class="btn accent" id="doSch">Planifier</button>`);
  document.getElementById('doSch').onclick = async () => {
    const v = val('sch'); if (!v) return toast('Choisissez une date', 'err');
    const iso = v.replace('T', ' ') + ':00';
    await api.put(`/api/posts/${p.id}`, { scheduled_at: iso });
    await api.post(`/api/posts/${p.id}/status`, { status: 'scheduled' });
    closeModal(); toast('Post planifié'); render();
  };
}

async function doPublish(id) {
  if (!confirm('Publier maintenant sur les réseaux ciblés ?')) return;
  try {
    const r = await api.post(`/api/publish/${id}`);
    if (r.published) toast('Publié avec succès 🚀');
    else toast('Publication partielle — voir le journal', 'err');
    render();
  } catch (e) { toast(e.message, 'err'); }
}

// ─── Utils ───────────────────────────────────────────────────────────────────
function val(id) { return document.getElementById(id).value.trim(); }
function switchTab(view) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  state.view = view; render();
}

async function init() {
  try {
    const h = await api.get('/api/health');
    document.getElementById('status').textContent = `IA: ${h.ai} · Publication: ${h.publish_mode}`;
  } catch {}
  render();
}
init();
