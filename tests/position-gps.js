const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet-draw@1.0.4/dist/leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet-draw@1.0.4/dist/leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const errs=[];
const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:1400,height:900},permissions:['geolocation'],geolocation:{latitude:47.35,longitude:1.9,accuracy:8}});
 const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(400);
 const bt=await p.evaluate(async()=>(await clientSupabase.from('battues').insert({date_battue:'2099-11-15',secteur:'Nord'}).select().single()).data.id);
 await p.goto(B+'pages/plan-battue.html?id='+bt); await p.waitForTimeout(1000);
 // sans outil : centre et affiche
 await p.click('#bouton-ma-position'); await p.waitForTimeout(800);
 t('sans outil : message de précision', (await p.textContent('#texte-aide')).includes('précision d\'environ 8 m'));
 t('sans outil : marqueur GPS affiché', await p.locator('#carte-plan path.leaflet-interactive, #carte-plan svg path').count()>0);
 // outil point : ouvre la description avec la position
 await p.click('[data-outil=point]'); await p.click('#bouton-ma-position'); await p.waitForTimeout(800);
 t('outil point : fenêtre de description ouverte', await p.locator('#modale-element.ouverte').count()===1);
 await p.fill('#champ-nom-element','Poste GPS'); await p.click('#formulaire-element button[type=submit]'); await p.waitForTimeout(300);
 await p.click('#bouton-enregistrer-plan'); await p.waitForTimeout(600);
 const pts=await p.evaluate(async()=>JSON.stringify((await clientSupabase.from('postes_traque').select()).data));
 t('le point est enregistré à la position GPS', pts.includes('47.35') && pts.includes('1.9'));
 // outil ligne : sommets
 await p.click('[data-outil=ligne]'); await p.click('#bouton-ma-position'); await p.waitForTimeout(700);
 t('outil ligne : un sommet ajouté', (await p.textContent('#texte-aide')).includes('Sommet ajouté'));
 // refus d'autorisation
 await ctx.clearPermissions(); await p.click('#bouton-ma-position'); await p.waitForTimeout(800);
 t('refus : message clair', (await p.textContent('#texte-aide')).includes('Autorisation refusée'));
 t('aucune erreur JS', errs.length===0);
 console.log(ok+' OK, '+ko+' FAIL', errs); await b.close();
})();
