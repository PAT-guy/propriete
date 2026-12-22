const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet-draw@1.0.4/dist/leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet-draw@1.0.4/dist/leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const errs=[];
const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1400,height:950}}); const p=await ctx.newPage();
 p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(500);

 // Seed : une battue avec un plan de chasse du jour, et deux traques (aucune n'a encore de plan propre).
 const seed = await p.evaluate(async()=>{
   const cats = (await clientSupabase.from('categories_chasse').select().order('ordre')).data;
   const chevreuil = cats.find(c=>c.nom==='Chevreuil'), biche = cats.find(c=>c.nom==='Biche');
   const planJour = cats.map(c=> c.id===chevreuil.id ? {id:c.id,autorise:true,nombre:2,choix:[]} : {id:c.id,autorise:false,nombre:null,choix:[]});
   const bt = (await clientSupabase.from('battues').insert({date_battue:'2099-12-20',secteur:'Clos',plan_jour:planJour}).select().single()).data.id;
   const t1 = (await clientSupabase.from('traques').insert({battue_id:bt,numero:1,nom:'Nord'}).select().single()).data.id;
   const t2 = (await clientSupabase.from('traques').insert({battue_id:bt,numero:2,nom:'Sud'}).select().single()).data.id;
   return {bt, t1, t2, chevreuilId: chevreuil.id, bicheId: biche.id};
 });

 await p.goto(B+'pages/plan-battue.html?id='+seed.bt); await p.waitForTimeout(900);

 // ---------- traque 1 : pas d'override au départ, le plan vient de la battue
 t('traque 1 : case décochée par défaut (suit le plan de la battue)', !(await p.isChecked('.case-plan-traque')));
 t('traque 1 : zone de plan masquée', await p.locator('#zone-plan-jour-traque').evaluate(e=>getComputedStyle(e).display==='none'));

 // Active le plan propre : il part d'une copie du plan de la battue (Chevreuil coché, 2 à tirer).
 await p.check('.case-plan-traque'); await p.waitForTimeout(200);
 const lignes = p.locator('#zone-plan-jour-traque .ligne-plan-jour-traque');
 const ligneChevreuil = lignes.filter({hasText:'Chevreuil'});
 t('activation : part du plan de la battue (Chevreuil coché, 2 à tirer)', await ligneChevreuil.locator('.plan-traque-autorise').isChecked() && await ligneChevreuil.locator('.plan-traque-nombre').inputValue()==='2');

 // On différencie : Biche à la place, 5 à tirer.
 await ligneChevreuil.locator('.plan-traque-autorise').uncheck();
 const ligneBiche = lignes.filter({hasText:'Biche'});
 await ligneBiche.locator('.plan-traque-autorise').check();
 await ligneBiche.locator('.plan-traque-nombre').fill('5');
 await p.waitForTimeout(200);

 // ---------- traque 2 : reste sans override, même après avoir modifié la traque 1
 await p.click("button:has-text('Sud')"); await p.waitForTimeout(300);
 t("changer de traque n'affecte pas l'autre : traque 2 toujours sans plan propre", !(await p.isChecked('.case-plan-traque')));
 await p.click("button:has-text('Nord')"); await p.waitForTimeout(300);
 t('retour sur la traque 1 : la modification est conservée en mémoire', await p.isChecked('.case-plan-traque') && await lignes.filter({hasText:'Biche'}).locator('.plan-traque-nombre').inputValue()==='5');

 // ---------- enregistrement puis relecture depuis la base
 await p.click('#bouton-enregistrer-plan'); await p.waitForTimeout(700);
 const apresEnreg = await p.evaluate(async(ids)=>{
   const tr = (await clientSupabase.from('traques').select().in('id',[ids.t1,ids.t2])).data;
   return { t1: tr.find(x=>x.id===ids.t1).plan_jour, t2: tr.find(x=>x.id===ids.t2).plan_jour };
 }, seed);
 t('en base : traque 1 a son propre plan (Biche, 5)', apresEnreg.t1.find(l=>l.id===seed.bicheId).autorise && apresEnreg.t1.find(l=>l.id===seed.bicheId).nombre===5 && !apresEnreg.t1.find(l=>l.id===seed.chevreuilId).autorise);
 t('en base : traque 2 reste sans plan propre (null)', apresEnreg.t2===null);

 // ---------- décocher revient au plan de la battue
 await p.reload(); await p.waitForTimeout(900);
 await p.uncheck('.case-plan-traque'); await p.waitForTimeout(200);
 t('désactivation : zone masquée de nouveau', await p.locator('#zone-plan-jour-traque').evaluate(e=>getComputedStyle(e).display==='none'));
 await p.click('#bouton-enregistrer-plan'); await p.waitForTimeout(700);
 const apresRetour = await p.evaluate(async(id)=>(await clientSupabase.from('traques').select().eq('id',id).single()).data.plan_jour, seed.t1);
 t('en base : plan propre effacé (traque 1 suit de nouveau la battue)', apresRetour===null);

 // Remet l'override pour la suite (impression) : Biche uniquement sur la traque 1 (pas Chevreuil, hérité de la battue).
 await p.check('.case-plan-traque'); await p.waitForTimeout(200);
 const zoneReprise = p.locator('#zone-plan-jour-traque .ligne-plan-jour-traque');
 await zoneReprise.filter({hasText:'Chevreuil'}).locator('.plan-traque-autorise').uncheck();
 await zoneReprise.filter({hasText:'Biche'}).locator('.plan-traque-autorise').check();
 await p.click('#bouton-enregistrer-plan'); await p.waitForTimeout(700);

 // ---------- impression : le bloc « plan de chasse du jour » peut cibler une traque précise
 await p.goto(B+'pages/impression.html?id='+seed.bt+'&doc=livret'); await p.waitForTimeout(1200);
 const bloc = p.locator('#panneau .ib-bloc-edit',{hasText:'Plan de chasse du jour'}).first();
 await bloc.locator('.nom').click(); await p.waitForTimeout(200);
 const select = bloc.locator('select[data-opt=traque]');
 t('sélecteur de traque proposé dans le bloc', (await select.locator('option').allInnerTexts()).some(x=>x.includes('Nord')) && (await select.locator('option').allInnerTexts()).some(x=>x.includes('Sud')));

 const carton = () => p.locator('.ib-face-contenu[data-face=page3]').first().innerText();
 { const l=await p.locator('.ib-face-contenu[data-face=page3] .ib-table tbody tr').allInnerTexts(); const n=l.map(x=>x.split('\t')[0].trim());
   const iN=n.findIndex(x=>x.includes('Nord')), iS=n.findIndex(x=>x.includes('Sud'));
   t('par défaut : les animaux sont listés sous le nom de leur traque', iN>=0 && iS>iN && n.slice(iN,iS).includes('Biche') && !n.slice(iN,iS).includes('Chevreuil') && n.slice(iS).includes('Chevreuil') && !n.slice(iS).includes('Biche')); }
 t('traques au plan identique : une seule liste ; « toujours par traque » : séparées', await p.evaluate(()=>{const f=()=>[{c:{id:1},l:{nombre:1}}]; return grouperTraquesParPlan([1,2],f,true).length===1 && grouperTraquesParPlan([1,2],f,false).length===2;}));
 await bloc.locator('select[data-opt=presentation]').selectOption('journee'); await p.waitForTimeout(400);
 { const c=await carton(); t('une seule liste (journée) : chaque animal réservé à une traque le précise', /Chevreuil\s+Uniquement : Sud/.test(c) && /Biche\s+Uniquement : Nord/.test(c)); }
 t('animal autorisé partout : aucune mention ; nombres différents : détail par traque', await p.evaluate(()=>{const c=[{id:'a'},{id:'b'}], pl=(n)=>[{id:'a',autorise:true,nombre:1,choix:[]},{id:'b',autorise:true,nombre:n,choix:[]}]; const r=planChasseCombine(pl(1),[{numero:1,plan_jour:pl(3)},{numero:2,nom:'Sud'}],c); return r[0].note==='' && r[1].note==='Traque 1 : 3 ; Sud : 1' && r[1].nombre==='3 / 1';}));

 await select.selectOption({label: (await select.locator('option').allInnerTexts()).find(x=>x.includes('Nord'))});
 await p.waitForTimeout(500);
 t('traque Nord choisie : son propre plan (Biche), pas celui de la battue', (await carton()).includes('Biche') && !(await carton()).includes('Chevreuil'));

 await select.selectOption({label: (await select.locator('option').allInnerTexts()).find(x=>x.includes('Sud'))});
 await p.waitForTimeout(500);
 t('traque Sud (sans plan propre) : retombe sur le plan de la battue', (await carton()).includes('Chevreuil') && !(await carton()).includes('Biche'));

 t('aucune erreur JS', errs.length===0); console.log(errs);
 await b.close();
 console.log(`${ok} OK, ${ko} FAIL`);
 process.exit(ko>0?1:0);
})();
