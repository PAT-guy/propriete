// Trois garde-fous : une panne n'efface pas les postes, un autre appareil n'est pas écrasé sans prévenir,
// et le lien des chasseurs s'ouvre sans réseau.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
const libs = (c) => c.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k],headers:{'access-control-allow-origin':'*','content-type':u.endsWith('.css')?'text/css':'text/javascript'}}):r.abort();});

// Petit serveur à part : le site branché sur une « vraie » base, qu'on peut couper entièrement.
let coupe=false, lienValable=true; const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const serveur = http.createServer((req,res)=>{
  if(coupe) return req.socket.destroy();
  const u=new URL(req.url,'http://x');
  if(u.pathname.startsWith('/rest/v1/rpc/')){ const f=u.pathname.split('/').pop();
    const j=!lienValable?[]:f==='battue_par_jeton'?[{id:'b',date_battue:'2099-12-27',secteur:'Sans réseau'}]:f==='traques_par_jeton'?[{id:'t',numero:1,elements:[]}]:f==='postes_par_jeton'?[{id:'p',traque_id:'t',nom:'Poste 1',lat:47.3,lng:1.9,chasseur_nom:'Paul'}]:[];
    res.writeHead(200,{'content-type':'application/json'}); return res.end(JSON.stringify(j)); }
  const fichier=path.join(__dirname,'..',u.pathname);
  if(u.pathname==='/js/config.js') { res.writeHead(200,{'content-type':'text/javascript'}); return res.end('const CONFIG_SUPABASE_URL="http://localhost:8190";const CONFIG_SUPABASE_ANON_KEY="cle";const CONFIG_COMPTE_EMAIL="a@b.fr";'); }
  fs.readFile(fichier,(e,d)=>{ if(e){res.writeHead(404);return res.end();} res.writeHead(200,{'content-type':types[path.extname(fichier)]||'application/octet-stream'}); res.end(d); });
});

(async()=>{
 await new Promise(r=>serveur.listen(8190,r));
 const b=await chromium.launch(); const errs=[];
 const ctx=await b.newContext({viewport:{width:1400,height:1000},serviceWorkers:'block'}); await libs(ctx); await ctx.route(/geopf\.fr/,r=>r.abort());
 const messages=[]; let refuser=false;
 const page=async()=>{ const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>{ if(d.type()==='beforeunload') return d.accept(); messages.push(d.message()); refuser?d.dismiss():d.accept(); }); return p; };
 const p=await page();
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(400);
 const g=await p.evaluate(async()=>{ const ins=async(n,o)=>(await clientSupabase.from(n).insert(o).select().single()).data;
  const bt=await ins('battues',{date_battue:'2099-12-27'}); const tr=await ins('traques',{battue_id:bt.id,numero:1,nom:'Le Tertre',elements:[],parkings:[],acces:[]});
  for(let i=1;i<=3;i++) await ins('postes_traque',{traque_id:tr.id,nom:'Poste '+i,lat:47.35+i/1000,lng:1.9}); return {b:bt.id,t:tr.id}; });
 const noms=()=>p.evaluate(async id=>(await clientSupabase.from('postes_traque').select().eq('traque_id',id)).data.map(x=>x.nom).sort().join(), g.t);
 const ouvrir=async(q)=>{ await q.goto(B+'pages/plan-battue.html?id='+g.b); await q.waitForTimeout(900); };
 const enregistrer=async(q)=>{ await q.click('#bouton-enregistrer-plan'); await q.waitForTimeout(500); };
 const ajouter=(q,nom)=>q.evaluate(n=>{ traquesEtat[0].postes.push({cle:n,nom:n,lat:47.36,lng:1.91}); marquerModifie(); },nom);

 await ouvrir(p);
 for(const op of ['insert','update','delete']){
  await p.evaluate(o=>{ window.__from=clientSupabase.from.bind(clientSupabase); clientSupabase.from=n=>{ const r=window.__from(n);
    if(n==='postes_traque') r[o]=()=>{ const panne={data:null,error:{message:'coupure'}}; const c={select:()=>c,single:()=>c,eq:()=>c,in:()=>c,then:(f)=>Promise.resolve(panne).then(f)}; return c; }; return r; }; },op);
  if(op==='insert') await ajouter(p,'Poste 4');
  if(op==='delete') await p.evaluate(()=>{ traquesEtat[0].postes=traquesEtat[0].postes.filter(x=>x.nom!=='Poste 2'); });
  messages.length=0; await enregistrer(p);
  t(`panne (${op}) : les 3 postes restent, échec annoncé`, /Poste 1,Poste 2,Poste 3/.test(await noms()) && messages.some(m=>/échoué/.test(m)) && !/✓/.test(await p.innerText('#bouton-enregistrer-plan')));
  await p.evaluate(()=>{ clientSupabase.from=window.__from; });
 }
 messages.length=0; await enregistrer(p);
 t('réseau revenu : le plan voulu est enregistré, sans doublon ni fausse alerte', (await noms())==='Poste 1,Poste 3,Poste 4' && messages.length===0);
 await enregistrer(p); t('deux enregistrements de suite : aucune alerte', messages.length===0);

 // deux appareils
 const q=await page(); await ouvrir(p); await ouvrir(q);
 await ajouter(p,'Poste 5'); await enregistrer(p);
 messages.length=0; refuser=true; await ajouter(q,'Poste 6'); await enregistrer(q); refuser=false;
 t('second appareil prévenu, « Annuler » ne touche à rien', /modifié ailleurs/.test(messages[0]||'') && (await noms())==='Poste 1,Poste 3,Poste 4,Poste 5');
 messages.length=0; await ouvrir(q);   // le brouillon repris reste comparé à son état de départ
 await enregistrer(q);
 const versions=await q.evaluate(async id=>(await clientSupabase.from('versions_plan').select().eq('battue_id',id)).data, g.b);
 t('brouillon ancien repris : toujours prévenu', messages.some(m=>/brouillon/.test(m)) && messages.some(m=>/modifié ailleurs/.test(m)));
 t('« OK » : mon plan est écrit et l\'autre reste dans Versions', (await noms())==='Poste 1,Poste 3,Poste 4,Poste 6' && versions.length===1 && versions[0].contenu.traques[0].postes.some(x=>x.nom==='Poste 5'));

 // participants : une panne ne vide pas la liste
 const part=await p.evaluate(async id=>{ const c=(await clientSupabase.from('chasseurs').insert({nom:'Paul',actif:true}).select().single()).data; await clientSupabase.from('participants_battue').insert({battue_id:id,chasseur_id:c.id}); return c.id; }, g.b);
 await p.goto(B+'pages/battues.html'); await p.waitForTimeout(600);
 await p.evaluate(async id=>{ await ouvrirModificationBattue(id); const o=clientSupabase.from.bind(clientSupabase); window.__from=o; clientSupabase.from=n=>{ const r=o(n); if(n==='participants_battue') r.select=()=>({eq:async()=>({data:null,error:{message:'coupure'}})}); return r; };
  await enregistrerBattue({preventDefault(){}}); clientSupabase.from=o; }, g.b);
 t('participants conservés en cas de panne', await p.evaluate(async id=>(await clientSupabase.from('participants_battue').select().eq('battue_id',id)).data.length, g.b)===1);

 // lien des chasseurs sans réseau, sur un téléphone avec service worker
 const tel=await b.newContext({viewport:{width:390,height:844}}); await libs(tel); await tel.route(/geopf\.fr/,r=>r.abort());
 const m=await tel.newPage(); m.on('pageerror',e=>errs.push(e.message));
 const U='http://localhost:8190/pages/consultation.html?jeton=11111111-1111-4111-8111-111111111111';
 await m.goto(U); await m.waitForSelector('#zone-contenu',{state:'visible'}); await m.waitForTimeout(2500);
 t('avec réseau : pas de bandeau', await m.locator('#copie-hors-ligne').count()===0);
 coupe=true; await tel.unroute(/unpkg\.com/); await tel.route(/unpkg\.com/, r=>r.abort());
 await m.reload(); await m.waitForTimeout(1500);
 const texte=await m.innerText('body');
 t('sans réseau, après une seule visite : la battue et la carte s\'affichent', /Sans réseau/.test(texte) && /Poste 1/.test(texte) && await m.locator('.leaflet-container').count()===1);
 t('sans réseau : la date de la copie est annoncée', /copie gardée sur ce téléphone/.test(await m.innerText('#copie-hors-ligne')));
 coupe=false; lienValable=false; await m.reload(); await m.waitForTimeout(1500);
 t('lien remplacé : refusé et la copie est effacée', /ne fonctionne plus/.test(await m.innerText('#zone-erreur')) && await m.evaluate(()=>Object.keys(localStorage).every(k=>!k.startsWith('foret_lien_'))));
 coupe=true; await m.reload(); await m.waitForTimeout(1500);
 t('sans copie ni réseau : message juste', /pas de réseau/.test(await m.innerText('#zone-erreur')));
 t('aucune erreur JS', errs.length===0); if(errs.length) console.log(errs);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close(); serveur.closeAllConnections(); serveur.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
