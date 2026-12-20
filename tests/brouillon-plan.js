const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet-draw@1.0.4/dist/leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet-draw@1.0.4/dist/leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0;
const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1300,height:900}});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(400);
 const bt=await p.evaluate(async()=>(await clientSupabase.from('battues').insert({date_battue:'2099-11-15',secteur:'Test'}).select().single()).data.id);
 const clic=async(x,y)=>{ await p.locator('#carte-plan').click({position:{x,y}}); await p.waitForTimeout(120); };

 // Un seul gestionnaire pour toute la session : « beforeunload » (quitter sans avoir enregistré) est
 // toujours accepté pour laisser la navigation continuer ; les confirm() de l'application sont distribués
 // dans l'ordre depuis la file `reponses`.
 const messages=[]; const reponses=[];
 p.on('dialog', async (d) => {
   if (d.type()==='beforeunload') { await d.accept(); return; }
   messages.push(d.message());
   await (reponses.shift()==='refuser' ? d.dismiss() : d.accept());
 });

 await p.goto(B+'pages/plan-battue.html?id='+bt); await p.waitForTimeout(1000);
 await p.click('[data-outil=ligne]'); await clic(200,300); await clic(350,250); await clic(500,320);
 await p.click('#bouton-terminer-dessin'); await p.waitForTimeout(200);
 await p.fill('#champ-nom-element','Traversée'); await p.click('#formulaire-element button[type=submit]'); await p.waitForTimeout(300);
 const brouillon=await p.evaluate(async()=>localStorage.getItem('foret_brouillon_plan_'+new URLSearchParams(location.search).get('id')));
 t('le brouillon est écrit en local après une modification', brouillon && brouillon.includes('Traversée'));
 const enBaseAvant=await p.evaluate(async()=>(await clientSupabase.from('traques').select()).data.length);
 t('pas encore en base avant Enregistrer le plan', enBaseAvant===0);

 // « crash » : on recharge sans avoir enregistré, puis on accepte la reprise du brouillon
 reponses.push('accepter');
 await p.goto(B+'pages/plan-battue.html?id='+bt); await p.waitForTimeout(1200);
 t('message de reprise propose bien le brouillon', messages[messages.length-1].includes('brouillon'));
 const repris=await p.evaluate(()=>traquesEtat.some(t=>(t.elements||[]).some(e=>e.nom==='Traversée')));
 t('le tracé revient après acceptation du brouillon', repris);
 t('« Enregistrer le plan » redevient nécessaire (modifie=true)', await p.evaluate(()=>modifie===true));
 await p.click('#bouton-enregistrer-plan'); await p.waitForTimeout(800);
 const enBaseApres=await p.evaluate(async()=>{const tr=(await clientSupabase.from('traques').select()).data; return tr.some(t=>(t.elements||[]).some(e=>e.nom==='Traversée'));});
 t('le tracé repris est bien enregistré en base', enBaseApres);
 const brouillonApres=await p.evaluate(async()=>localStorage.getItem('foret_brouillon_plan_'+new URLSearchParams(location.search).get('id')));
 t('le brouillon est effacé après Enregistrer le plan', brouillonApres===null);

 // refus de reprise + suppression : plus jamais redemandé
 await p.click('[data-outil=point]'); await clic(600,400);
 await p.fill('#champ-nom-element','Poste perdu'); await p.click('#formulaire-element button[type=submit]'); await p.waitForTimeout(300);
 const avantRefus=messages.length;
 reponses.push('refuser','accepter');   // décline la reprise, puis confirme la suppression du brouillon
 await p.goto(B+'pages/plan-battue.html?id='+bt); await p.waitForTimeout(1200);
 t('deux boîtes de dialogue (reprendre, puis supprimer)', messages.length-avantRefus===2);
 await p.goto(B+'pages/plan-battue.html?id='+bt); await p.waitForTimeout(1000);
 t('plus de brouillon : rien ne redemande', await p.evaluate(async()=>localStorage.getItem('foret_brouillon_plan_'+new URLSearchParams(location.search).get('id')))===null);

 t('aucune erreur JS', errs.length===0);
 console.log(ok+' OK, '+ko+' FAIL', errs); await b.close();
})();
