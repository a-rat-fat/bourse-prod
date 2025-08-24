
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));
const API = {
  key: localStorage.getItem('bia_key') || '',
  initiales: localStorage.getItem('bia_initiales') || ''
};
const state = {
  tab: 'capacites',
  data: { capacites: [], besoins: [], agences: [], logs: [] },
  filters: { q:'', ville:'', dpt:'', produit:'', statut:'' },
  loading: true
};

function statusChip(v){
  const s = String(v||'').toUpperCase();
  let cls = 'ok';
  if (['URGENT','EN RETARD','CRITIQUE'].includes(s)) cls='bad';
  else if (['RESERVE','OUVERT','PENDING','EN ATTENTE'].includes(s)) cls='warn';
  return `<span class="chip ${cls}"><span class="dot"></span>${s||'—'}</span>`;
}

async function api(path, method='GET', body){
  const headers = {'Content-Type':'application/json','x-api-key': API.key};
  if (API.initiales) headers['x-initiales'] = API.initiales;
  const res = await fetch(path, {method, headers, body: body? JSON.stringify(body): undefined});
  if (!res.ok) throw new Error((await res.text()) || ('HTTP '+res.status));
  if (res.headers.get('content-type')?.includes('application/json')) return res.json();
  return res.text();
}

async function loadAll(){
  state.loading = true; render();
  const [cap, bes, ag, log] = await Promise.all([
    api('/api/capacites'),
    api('/api/besoins'),
    api('/api/agences'),
    api('/api/logs')
  ]);
  state.data.capacites = cap;
  state.data.besoins = bes;
  state.data.agences = ag;
  state.data.logs = log;
  state.loading = false; render();
}

function filterRows(rows){
  const f = state.filters;
  const q = (f.q||'').toLowerCase();
  return rows.filter(r => {
    if (q){
      const hay = Object.values(r).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (f.ville && String(r.Ville||'').toLowerCase() !== f.ville.toLowerCase()) return false;
    if (f.dpt && String(r.Departement||'') !== f.dpt) return false;
    if (f.produit && String(r.Produit||'').toLowerCase() !== f.produit.toLowerCase()) return false;
    if (f.statut && String(r.Statut||'').toLowerCase() !== f.statut.toLowerCase()) return false;
    return true;
  });
}

function unique(list, key){
  const s = new Set(list.map(r => String(r[key]||'').trim()).filter(Boolean));
  return Array.from(s).sort();
}

function table(rows, kind){
  if (!rows.length) return `<div class="empty">Aucune ligne.</div>`;
  const headers = Object.keys(rows[0]);
  const thead = `<thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}${(kind?'<th>Actions</th>':'')}</tr></thead>`;
  const tbody = `<tbody>${
    rows.map(r=>`<tr class="row">${
      headers.map(h=>{
        const v = r[h] ?? '';
        if (h.toLowerCase()==='statut') return `<td>${statusChip(v)}</td>`;
        return `<td>${v}</td>`;
      }).join('')
    }${kind?`<td class="row-actions"><div class="actions">
      <button class="button" data-edit="${kind}:${r.id}">Éditer</button>
      <button class="button" data-del="${kind}:${r.id}">Suppr.</button>
    </div></td>`:''}</tr>`).join('')
  }</tbody>`;
  return `<table class="table">${thead}${tbody}</table>`;
}

function kpis(){
  const c = filterRows(state.data.capacites);
  const b = filterRows(state.data.besoins);
  const ml = list => list.reduce((a, r)=> a + (parseFloat(String(r.ML).replace(',','.'))||0), 0);
  return `
    <div class="kpis">
      <div class="kpi"><div class="label">Capacités</div><div class="value">${c.length}</div><div class="trend">ML dispo: ${ml(c)}</div></div>
      <div class="kpi"><div class="label">Besoins</div><div class="value">${b.length}</div><div class="trend">ML demandés: ${ml(b)}</div></div>
      <div class="kpi"><div class="label">Connexion</div><div class="value">${API.key? '🔒' : '🔓'}</div><div class="trend">${API.initiales||'—'}</div></div>
    </div>
  `;
}

function renderToolbar(kind){
  const rows = kind==='capacites' ? state.data.capacites : state.data.besoins;
  const produits = unique(rows, 'Produit');
  const statuts = unique(rows, 'Statut');
  const dpts    = unique(rows, 'Departement');
  return `
    <div class="toolbar">
      <div class="input"><input id="fQ" placeholder="Rechercher..." value="${state.filters.q||''}"></div>
      <div class="input"><input id="fVille" placeholder="Ville" value="${state.filters.ville||''}"></div>
      <div class="select"><select id="fDpt"><option value="">Département</option>${dpts.map(d=>`<option ${state.filters.dpt===d?'selected':''}>${d}</option>`).join('')}</select></div>
      <div class="select"><select id="fProd"><option value="">Produit</option>${produits.map(p=>`<option ${state.filters.produit===p?'selected':''}>${p}</option>`).join('')}</select></div>
      <div class="select"><select id="fStat"><option value="">Statut</option>${statuts.map(s=>`<option ${state.filters.statut===s?'selected':''}>${s}</option>`).join('')}</select></div>
      <a class="button" href="/api/export/${kind}.csv" target="_blank">Export CSV</a>
      <button class="button primary" id="btnAdd" data-kind="${kind}">Ajouter</button>
    </div>
  `;
}

function layout(){
  return `
  <div class="container">
    <div class="header">
      <div class="brand"><div class="logo"></div><div><div class="title">Bourse Inter-Agence</div><div class="subtitle">Exploitable — PostgreSQL + API Keys</div></div></div>
      <div class="tabs">
        <div class="tab ${state.tab==='capacites'?'active':''}" data-tab="capacites">Capacités</div>
        <div class="tab ${state.tab==='besoins'?'active':''}" data-tab="besoins">Besoins</div>
        <div class="tab ${state.tab==='logs'?'active':''}" data-tab="logs">Journal</div>
        <div class="tab ${state.tab==='agences'?'active':''}" data-tab="agences">Agences</div>
      </div>
    </div>

    <div class="ribbon">${kpis()}</div>

    <div class="panel">
      ${state.tab!=='logs' ? renderToolbar(state.tab) : ''}
      <div id="content">${renderTab()}</div>
      <div class="footer"><div class="small">© 2025 BIA</div><div class="small">Astuce: stocke ta clé → ⚙️</div></div>
    </div>
  </div>

  <div class="modal" id="modal">
    <div class="dialog">
      <h3 id="modaltitle">Ajouter</h3>
      <div class="formgrid">
        <div><label>Date</label><input id="fDate" type="date"></div>
        <div><label>Agence</label><input id="fAgence"></div>
        <div><label>Ville</label><input id="fVille2"></div>
        <div><label>CP</label><input id="fCP"></div>
        <div><label>Département</label><input id="fDpt2"></div>
        <div><label>Produit</label><input id="fProduit"></div>
        <div><label>ML</label><input id="fML" type="number" step="0.1"></div>
        <div><label>Statut</label><input id="fStatut"></div>
        <div class="full"><label>Commentaire</label><textarea id="fCommentaire"></textarea></div>
      </div>
      <div style="display:flex; gap:10px; margin-top:12px; justify-content:flex-end">
        <button class="button" id="btnCancel">Annuler</button>
        <button class="button primary" id="btnSave">Enregistrer</button>
      </div>
    </div>
  </div>

  <div class="modal" id="settings">
    <div class="dialog">
      <h3>Paramètres</h3>
      <div class="formgrid">
        <div><label>API Key</label><input id="sKey" value="${API.key}"></div>
        <div><label>Initiales</label><input id="sInit" value="${API.initiales}"></div>
      </div>
      <div style="display:flex; gap:10px; margin-top:12px; justify-content:flex-end">
        <button class="button" id="sCancel">Fermer</button>
        <button class="button primary" id="sSave">Sauvegarder</button>
      </div>
    </div>
  </div>

  <div class="toast" id="toast"></div>
  <button id="gear" title="Paramètres" style="position:fixed; right:18px; top:18px" class="button">⚙️</button>
  `;
}

function renderTab(){
  if (state.tab==='logs'){
    return state.loading ? '...' : table(state.data.logs, null);
  }
  if (state.tab==='agences'){
    return state.loading ? '...' : table(state.data.agences, null);
  }
  const rows = filterRows(state.data[state.tab]);
  return state.loading ? '...' : table(rows, state.tab);
}

function openModal(title, row){
  $('#modaltitle').textContent = title;
  $('#fDate').value = row?.Date || '';
  $('#fAgence').value = row?.Agence || '';
  $('#fVille2').value = row?.Ville || '';
  $('#fCP').value = row?.CP || '';
  $('#fDpt2').value = row?.Departement || '';
  $('#fProduit').value = row?.Produit || '';
  $('#fML').value = row?.ML || '';
  $('#fStatut').value = row?.Statut || '';
  $('#fCommentaire').value = row?.Commentaire || '';
  $('#modal').style.display = 'flex';
}

function closeModal(){ $('#modal').style.display = 'none'; }
function openSettings(){ $('#settings').style.display = 'flex'; }
function closeSettings(){ $('#settings').style.display = 'none'; }

function toast(msg){
  const t = $('#toast'); t.textContent = msg; t.style.display = 'block';
  setTimeout(()=> t.style.display='none', 2000);
}

function getForm(){
  return {
    Date: $('#fDate').value, Agence: $('#fAgence').value, Ville: $('#fVille2').value,
    CP: $('#fCP').value, Departement: $('#fDpt2').value, Produit: $('#fProduit').value,
    ML: $('#fML').value, Statut: $('#fStatut').value, Commentaire: $('#fCommentaire').value
  };
}

function attachEvents(){
  $$('.tab').forEach(t => t.onclick = () => { state.tab = t.dataset.tab; render(); });
  $('#gear').onclick = openSettings;
  $('#sCancel').onclick = closeSettings;
  $('#sSave').onclick = () => {
    API.key = $('#sKey').value.trim();
    API.initiales = $('#sInit').value.trim();
    localStorage.setItem('bia_key', API.key);
    localStorage.setItem('bia_initiales', API.initiales);
    closeSettings();
    loadAll().catch(e => alert(e.message));
  };
  const fQ = $('#fQ'); if (fQ) fQ.oninput = e => { state.filters.q = e.target.value; render(); };
  const fVille = $('#fVille'); if (fVille) fVille.oninput = e => { state.filters.ville = e.target.value; render(); };
  const fD = $('#fDpt'); if (fD) fD.onchange = e => { state.filters.dpt = e.target.value; render(); };
  const fP = $('#fProd'); if (fP) fP.onchange = e => { state.filters.produit = e.target.value; render(); };
  const fS = $('#fStat'); if (fS) fS.onchange = e => { state.filters.statut = e.target.value; render(); };
  const add = $('#btnAdd'); if (add) add.onclick = () => openModal('Ajouter', null);
  $('#btnCancel')?.addEventListener('click', closeModal);
  $('#btnSave')?.addEventListener('click', async () => {
    try{
      const body = getForm();
      const kind = $('#btnAdd')?.dataset.kind || state.tab;
      await api(`/api/${kind}`, 'POST', body);
      closeModal(); toast('Enregistré ✔'); await loadAll();
    }catch(e){ alert(e.message); }
  });

  // actions edit / delete
  $$("[data-edit]").forEach(b => b.onclick = () => {
    const [kind, id] = b.getAttribute('data-edit').split(':');
    const row = state.data[kind].find(r => r.id === id);
    openModal('Éditer', row);
    $('#btnSave').onclick = async () => {
      try{
        const body = getForm();
        await api(`/api/${kind}/${id}`, 'PUT', body);
        closeModal(); toast('Mis à jour ✔'); await loadAll();
      }catch(e){ alert(e.message); }
    };
  });
  $$("[data-del]").forEach(b => b.onclick = async () => {
    const [kind, id] = b.getAttribute('data-del').split(':');
    if (!confirm('Supprimer la ligne ?')) return;
    try{
      await api(`/api/${kind}/${id}`, 'DELETE');
      toast('Supprimé ✔'); await loadAll();
    }catch(e){ alert(e.message); }
  });
}

function render(){ $('#app').innerHTML = layout(); attachEvents(); }
render();
