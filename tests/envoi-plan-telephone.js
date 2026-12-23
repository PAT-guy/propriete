const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet-draw@1.0.4/dist/leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet-draw@1.0.4/dist/leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const errs=[];
const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch();
 const appareil=async()=>{ const ctx=await b.newContext({viewport:{width:1200,height:900},permissions:['geolocation','clipboard-read','clipboard-write'],geolocation:{latitude:47.35,longitude:1.9,accuracy:6}});
   const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
   await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
   await ctx.route(/geopf\.fr/, r=>r.abort());
   await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(400); return p; };
 const pc=await appareil();
 const bt=await pc.evaluate(async()=>{
  const ins=async(n,o)=>(await clientSupabase.from(n).insert(o).select().single()).data.id;
  const bt=await ins('battues',{date_battue:'2026-12-20',secteur:'Marais'});
  const t1=await ins('traques',{battue_id:bt,numero:1,nom:'Réserve',elements:[{id:'e1',type:'mouvement',forme:'ligne',points:[[47.35,1.9],[47.36,1.91]],fleche:true}],parkings:[{nom:'P',lat:47.35,lng:1.9}],acces:[]});
  for(let i=1;i<=20;i++) await ins('postes_traque',{traque_id:t1,nom:'Poste '+i,lat:47.35+i/10000,lng:1.9+i/10000});
  return bt; });
 await pc.goto(B+'pages/plan-battue.html?id='+bt); await pc.waitForTimeout(1200);
 await pc.click('#menu-partager summary'); await pc.click('#bouton-partager-plan'); await pc.waitForTimeout(900);
 const lien=await pc.inputValue('#champ-lien-partage-plan');
 t('lien créé vers la page de réception', /\/pages\/echange\.html#c=/.test(lien));
 t('résumé : 1 traque, 20 postes', (await pc.innerText('#resume-partage-plan')).includes('1 traque') && (await pc.innerText('#resume-partage-plan')).includes('20 poste'));
 await pc.click('#bouton-copier-lien-plan'); await pc.waitForTimeout(300);
 t('Copier le lien : presse-papiers', (await pc.evaluate(()=>navigator.clipboard.readText()))===lien);
 const [dl]=await Promise.all([pc.waitForEvent('download'),pc.click('#bouton-telecharger-plan')]);
 t('fichier téléchargeable, nom daté', dl.suggestedFilename()==='foret-echange-2026-12-20.json');
 // téléphone vierge
 const tel=await appareil();
 t('téléphone vierge : aucune battue', (await tel.evaluate(async()=>(await clientSupabase.from('battues').select()).data.length))===0);
 await tel.goto(lien); await tel.waitForTimeout(1200);
 await tel.click('#bouton-importer'); await tel.waitForTimeout(1000);
 const r=await tel.evaluate(async()=>({b:(await clientSupabase.from('battues').select()).data, t:(await clientSupabase.from('traques').select()).data, p:(await clientSupabase.from('postes_traque').select()).data}));
 t('téléphone : battue, traque et 20 postes créés', r.b.length===1 && r.t.length===1 && r.p.length===20);
 // GPS sur le téléphone puis enregistrement
 await tel.goto(B+'pages/plan-battue.html?id='+r.b[0].id); await tel.waitForTimeout(1200);
 await tel.click('[data-outil=point]'); await tel.click('#bouton-ma-position'); await tel.waitForTimeout(800);
 await tel.fill('#champ-nom-element','Poste GPS'); await tel.click('#formulaire-element button[type=submit]'); await tel.waitForTimeout(300);
 await tel.click('#bouton-enregistrer-plan'); await tel.waitForTimeout(800);
 const n=await tel.evaluate(async()=>(await clientSupabase.from('postes_traque').select()).data.filter(p=>p.nom==='Poste GPS').length);
 t('téléphone : poste GPS enregistré', n===1);
 // retour vers le PC
 await tel.click('#menu-partager summary'); await tel.click('#bouton-partager-plan'); await tel.waitForTimeout(900);
 const retour=await tel.inputValue('#champ-lien-partage-plan');
 await pc.goto(retour); await pc.waitForTimeout(1200);
 t('PC : l\'aperçu propose de remplacer le plan', await pc.locator('#case-plan').count()===1);
 await pc.check('#case-plan'); await pc.click('#bouton-importer'); await pc.waitForTimeout(1000);
 const np=await pc.evaluate(async()=>(await clientSupabase.from('postes_traque').select()).data.filter(p=>p.nom==='Poste GPS').length);
 t('PC : le poste pris au GPS est arrivé', np===1);
 t('aucune erreur JS', errs.length===0);
 console.log(ok+' OK, '+ko+' FAIL', errs); await b.close();
})();
