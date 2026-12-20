const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0;
const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1200,height:900}}); const p=await ctx.newPage();
 const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>{errs.push('dialog:'+d.message());d.accept();});
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(400);
 // simule la course : deux appels concurrents à chargerCategories() sur une base vide
 const r=await p.evaluate(async()=>{
   const [a,b]=await Promise.all([chargerCategories(),chargerCategories()]);
   const n=(await clientSupabase.from('categories_chasse').select()).data;
   return {a:a.length,b:b.length,enBase:n.length,noms:n.map(x=>x.nom).sort()};
 });
 t('course sur base vide : pas de doublon malgré deux appels en même temps', r.enBase===5 && new Set(r.noms).size===5);
 // ajout manuel du même nom deux fois (clic répété) : suffixe plutôt que plantage
 const r2=await p.evaluate(async()=>{ await ouvrirCategories(()=>{}); await ajouterCategorie(); await ajouterCategorie(); const n=(await clientSupabase.from('categories_chasse').select()).data; return n.map(x=>x.nom); });
 t('deux « Nouvelle catégorie » : noms distincts (suffixe automatique)', r2.filter(n=>n.startsWith('Nouvelle catégorie')).length===2 && new Set(r2).size===r2.length);
 // renommer une catégorie avec un nom déjà pris
 const r3=await p.evaluate(async()=>{
   const ligne=document.querySelector('#corps-categories tr');
   ligne.querySelector('.cat-nom').value='Biche';
   await majCategorie(ligne.dataset.id);
   const n=(await clientSupabase.from('categories_chasse').select()).data;
   return {noms:n.map(x=>x.nom), dup: n.filter(x=>x.nom==='Biche').length};
 });
 t('renommage vers un nom déjà pris : refusé, pas de doublon en base', r3.dup===1);
 t('aucune erreur JS imprévue (un seul message « déjà » attendu)', errs.filter(e=>!e.includes('déjà')).length===0);
 console.log(ok+' OK, '+ko+' FAIL', errs); await b.close();
})();
