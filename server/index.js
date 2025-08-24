import express from 'express';
import cors from 'cors';
import path from 'path';
import {fileURLToPath} from 'url';
import fetch from 'node-fetch';
import { cfg } from './config.js';
import { migrate, q } from './db.js';
import { requireRead, requireWrite } from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json({limit:'2mb'}));

const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

// ---- Health & migrate ----
await migrate();
app.get('/api/health', async (req, res) => {
  try {
    const rows = await q('select now() as now');
    res.json({ok:true, db:true, now: rows[0].now, mode:'prod'});
  } catch(e){
    res.status(500).json({ok:false, error:String(e)});
  }
});

// ---- Cities & distance ----
let cityCache = { byName: new Map(), loaded: false };
async function ensureCities(){
  if (cityCache.loaded) return;
  cityCache.byName.clear();
  if (cfg.allowExternal) {
    try {
      const url = 'https://geo.api.gouv.fr/communes?fields=nom,code,codesPostaux,centre,departement&boost=population&format=json';
      const resp = await fetch(url);
      const data = await resp.json();
      data.forEach(c => {
        const name = c.nom.normalize('NFD').replace(/\p{Diacritic}/gu,'');
        const key = name.toLowerCase();
        cityCache.byName.set(key, {
          nom: c.nom,
          code: c.code,
          lat: c.centre?.coordinates?.[1] ?? null,
          lon: c.centre?.coordinates?.[0] ?? null,
          dpt: c.departement?.code ?? '',
          cps: c.codesPostaux ?? []
        });
      });
      cityCache.loaded = true;
      return;
    } catch(e) {}
  }
}
app.get('/api/cities', requireRead, async (req, res) => {
  const qy = (req.query.q || '').toString().trim();
  await ensureCities();
  if (!qy) return res.json([]);
  const nq = qy.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const out = [];
  for (const [key, c] of cityCache.byName) {
    if (key.includes(nq)) out.push(c);
    if (out.length >= 25) break;
  }
  res.json(out);
});
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371; const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R*c;
}
app.get('/api/distance', requireRead, async (req, res) => {
  const a = (req.query.from || '').toString();
  const b = (req.query.to || '').toString();
  await ensureCities();
  const ca = cityCache.byName.get(a.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase());
  const cb = cityCache.byName.get(b.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase());
  if (!ca || !cb || ca.lat==null || cb.lat==null) return res.status(404).json({error:'Ville inconnue'});
  const km = haversine(ca.lat, ca.lon, cb.lat, cb.lon);
  res.json({from: ca.nom, to: cb.nom, km: Math.round(km*10)/10});
});

// ---- CRUD helpers ----
function validateRow(body){
  const ok = {};
  ok.date = body.Date || body.date || null;
  ok.agence = body.Agence || body.agence || '';
  ok.ville = body.Ville || body.ville || '';
  ok.cp = body.CP || body.cp || '';
  ok.departement = body.Departement || body.departement || '';
  ok.produit = body.Produit || body.produit || '';
  ok.ml = body.ML || body.ml || null;
  ok.statut = body.Statut || body.statut || '';
  ok.commentaire = body.Commentaire || body.commentaire || '';
  return ok;
}
async function log(req, action, details){
  try {
    await q('insert into logs(initiales, action, details, ip) values ($1,$2,$3,$4)', [
      (req.headers['x-initiales'] || '').toString().slice(0,8),
      action, details, req.ip
    ]);
  } catch(e){}
}

function mapRow(r){
  return {
    id: r.id,
    Date: r.date ? new Date(r.date).toISOString().slice(0,10) : '',
    Agence: r.agence, Ville: r.ville, CP: r.cp, Departement: r.departement,
    Produit: r.produit, ML: r.ml, Statut: r.statut, Commentaire: r.commentaire
  };
}

// ---- Capacites ----
app.get('/api/capacites', requireRead, async (req, res) => {
  const rows = await q('select * from capacites order by created_at desc limit 2000');
  res.json(rows.map(mapRow));
});
app.post('/api/capacites', requireWrite, async (req, res) => {
  const r = validateRow(req.body);
  const rows = await q(`insert into capacites(date, agence, ville, cp, departement, produit, ml, statut, commentaire)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
    [r.date, r.agence, r.ville, r.cp, r.departement, r.produit, r.ml, r.statut, r.commentaire]);
  await log(req, 'CAPACITES_ADD', JSON.stringify(r));
  res.json(mapRow(rows[0]));
});
app.put('/api/capacites/:id', requireWrite, async (req, res) => {
  const id = req.params.id;
  const r = validateRow(req.body);
  const rows = await q(`update capacites set date=$1, agence=$2, ville=$3, cp=$4, departement=$5, produit=$6, ml=$7, statut=$8, commentaire=$9 where id=$10 returning *`,
    [r.date, r.agence, r.ville, r.cp, r.departement, r.produit, r.ml, r.statut, r.commentaire, id]);
  await log(req, 'CAPACITES_EDIT', id);
  if (!rows.length) return res.status(404).json({error:'not found'});
  res.json(mapRow(rows[0]));
});
app.delete('/api/capacites/:id', requireWrite, async (req, res) => {
  const id = req.params.id;
  const rows = await q('delete from capacites where id=$1 returning id', [id]);
  await log(req, 'CAPACITES_DELETE', id);
  if (!rows.length) return res.status(404).json({error:'not found'});
  res.json({ok:true});
});

// ---- Besoins ----
app.get('/api/besoins', requireRead, async (req, res) => {
  const rows = await q('select * from besoins order by created_at desc limit 2000');
  res.json(rows.map(mapRow));
});
app.post('/api/besoins', requireWrite, async (req, res) => {
  const r = validateRow(req.body);
  const rows = await q(`insert into besoins(date, agence, ville, cp, departement, produit, ml, statut, commentaire)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
    [r.date, r.agence, r.ville, r.cp, r.departement, r.produit, r.ml, r.statut, r.commentaire]);
  await log(req, 'BESOINS_ADD', JSON.stringify(r));
  res.json(mapRow(rows[0]));
});
app.put('/api/besoins/:id', requireWrite, async (req, res) => {
  const id = req.params.id;
  const r = validateRow(req.body);
  const rows = await q(`update besoins set date=$1, agence=$2, ville=$3, cp=$4, departement=$5, produit=$6, ml=$7, statut=$8, commentaire=$9 where id=$10 returning *`,
    [r.date, r.agence, r.ville, r.cp, r.departement, r.produit, r.ml, r.statut, r.commentaire, id]);
  await log(req, 'BESOINS_EDIT', id);
  if (!rows.length) return res.status(404).json({error:'not found'});
  res.json(mapRow(rows[0]));
});
app.delete('/api/besoins/:id', requireWrite, async (req, res) => {
  const id = req.params.id;
  const rows = await q('delete from besoins where id=$1 returning id', [id]);
  await log(req, 'BESOINS_DELETE', id);
  if (!rows.length) return res.status(404).json({error:'not found'});
  res.json({ok:true});
});

// ---- Agences ----
app.get('/api/agences', requireRead, async (req, res) => {
  const rows = await q('select * from agences order by created_at desc limit 1000');
  res.json(rows);
});
app.post('/api/agences', requireWrite, async (req, res) => {
  const b = req.body || {};
  const rows = await q(`insert into agences(agence, ville, cp, departement, contact, email, telephone)
    values ($1,$2,$3,$4,$5,$6,$7) returning *`, [
      b.agence||'', b.ville||'', b.cp||'', b.departement||'', b.contact||'', b.email||'', b.telephone||''
    ]);
  await log(req, 'AGENCES_ADD', rows[0].id);
  res.json(rows[0]);
});
app.delete('/api/agences/:id', requireWrite, async (req, res) => {
  const id = req.params.id;
  const rows = await q('delete from agences where id=$1 returning id', [id]);
  await log(req, 'AGENCES_DELETE', id);
  if (!rows.length) return res.status(404).json({error:'not found'});
  res.json({ok:true});
});

// ---- Logs ----
app.get('/api/logs', requireRead, async (req, res) => {
  const rows = await q('select * from logs order by horodatage desc limit 1000');
  res.json(rows);
});
app.post('/api/logs', requireWrite, async (req, res) => {
  const b = req.body || {};
  await q('insert into logs(initiales, action, details, ip) values ($1,$2,$3,$4)',
    [b.Initiales||'', b.Action||'', b.Détails||b.Details||'', req.ip]);
  res.json({ok:true});
});

// ---- Export CSV ----
app.get('/api/export/:kind.csv', requireRead, async (req, res) => {
  const kind = req.params.kind;
  const map = { capacites:'capacites', besoins:'besoins' };
  const tbl = map[kind];
  if (!tbl) return res.status(404).send('');
  const rows = await q(`select * from ${tbl} order by created_at desc`);
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  if (!rows.length) return res.send('');
  const headers = ['Date','Agence','Ville','CP','Departement','Produit','ML','Statut','Commentaire'];
  const escape = v => ('"'+String(v??'').replace(/"/g,'""')+'"');
  const csv = [headers.join(';')]
    .concat(rows.map(r => headers.map(h => {
      const obj = {Date:r.date, Agence:r.agence, Ville:r.ville, CP:r.cp, Departement:r.departement, Produit:r.produit, ML:r.ml, Statut:r.statut, Commentaire:r.commentaire};
      return escape(obj[h]);
    }).join(';')))
    .join('\n');
  res.setHeader('Content-Disposition', `attachment; filename="${kind}.csv"`);
  res.send(csv);
});

// ---- SPA fallback ----
app.get('*', (req, res) => {
  const indexPath = path.join(publicDir, 'index.html');
  res.sendFile(indexPath);
});

app.listen(cfg.port, () => {
  console.log(`[BIA] listening on http://localhost:${cfg.port}`);
});
