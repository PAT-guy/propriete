const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet-draw@1.0.4/dist/leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet-draw@1.0.4/dist/leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0;
const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch();
 const brancher=async(ctx)=>{ const p=await ctx.newPage();
   await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
   await ctx.route(/geopf\.fr/, r=>r.abort());
   return p; };

 // --- côté organisateur (connecté) ---
 const ctxAdmin=await b.newContext({viewport:{width:1200,height:900}}); const admin=await brancher(ctxAdmin);
 const errsAdmin=[]; admin.on('pageerror',e=>errsAdmin.push(e.message)); admin.on('dialog',d=>d.accept());
 await admin.goto(B+'index.html'); await admin.click('button[type=submit]'); await admin.waitForURL('**/pages/battues.html'); await admin.waitForTimeout(400);
 const graine=await admin.evaluate(async()=>{
   const ins=async(n,o)=>(await clientSupabase.from(n).insert(o).select().single()).data;
   const c1=await ins('chasseurs',{nom:'Martin',prenom:'Paul',actif:true});
   const bt=await ins('battues',{date_battue:'2099-12-25',secteur:'Marais',lieu_rdv:'Chez le garde',heure_rdv:'08:30',responsable_id:c1.id,regles_securite:'Arme déchargée dans les véhicules.',plan_jour:[]});
   const bt2=await ins('battues',{date_battue:'2099-12-26',secteur:'Autre secteur'});
   const t1=await ins('traques',{battue_id:bt.id,numero:1,nom:'Réserve',elements:[{id:'e1',type:'mouvement',forme:'ligne',points:[[47.35,1.9],[47.36,1.91]],fleche:true}],parkings:[{nom:'Parking',lat:47.35,lng:1.9}],acces:[],conducteur:'Jean'});
   await ins('postes_traque',{traque_id:t1.id,nom:'Poste 1',lat:47.351,lng:1.901,chasseur_id:c1.id});
   return {bt:bt.id, bt2:bt2.id, t1:t1.id};
 });
 await admin.goto(B+'pages/plan-battue.html?id='+graine.bt); await admin.waitForTimeout(1200);
 await admin.click('#menu-partager summary'); await admin.click('#bouton-lien-consultation'); await admin.waitForTimeout(500);
 const lien=await admin.inputValue('#champ-lien-consultation');
 t('lien généré, pointe vers pages/consultation.html', /\/pages\/consultation\.html\?battue=.+&jeton=.+$/.test(lien));

 // --- côté chasseur (aucune connexion) ---
 const ctxPublic=await b.newContext({viewport:{width:420,height:800}}); const visiteur=await brancher(ctxPublic);
 const errsPublic=[]; visiteur.on('pageerror',e=>errsPublic.push(e.message));
 // Mode démonstration : chaque contexte de navigateur a son propre localStorage (pas de vraie base
 // partagée). On copie une fois les données « déjà en base » côté visiteur, comme elles le seraient
 // réellement avec Supabase ; aucune autre copie n'est nécessaire ensuite, car le visiteur ne peut
 // rien écrire (c'est justement ce que ce test vérifie).
 const copierDonnees=async()=>{ const d=await admin.evaluate(()=>localStorage.getItem('foret_demo_donnees_v1')); await visiteur.goto(B+'index.html'); await visiteur.evaluate((d)=>localStorage.setItem('foret_demo_donnees_v1',d),d); };
 await copierDonnees();
 await visiteur.goto(lien); await visiteur.waitForTimeout(1500);
 t('page chargée sans passer par la connexion', visiteur.url().includes('consultation.html') && !visiteur.url().includes('index.html'));
 t('titre : date de la battue', (await visiteur.textContent('#entete-titre')).includes('25 décembre 2099'));
 t('rendez-vous affiché', (await visiteur.textContent('#entete-infos')).includes('Chez le garde') && (await visiteur.textContent('#entete-infos')).includes('8 h 30'));
 t('responsable affiché', (await visiteur.textContent('#entete-infos')).includes('Paul Martin'));
 t('consignes de sécurité affichées', (await visiteur.textContent('#zone-consignes')).includes('déchargée'));
 t('signaux affichés (1, 2, 3 coups longs)', (await visiteur.textContent('#zone-signaux')).includes('1 coup long') && (await visiteur.textContent('#zone-signaux')).includes('3 coups longs'));
 t('traque et poste affichés avec le nom du chasseur', (await visiteur.textContent('#zone-traques')).includes('Réserve') && (await visiteur.textContent('#zone-traques')).includes('Paul Martin'));
 t('une carte Leaflet est bien rendue', await visiteur.locator('.leaflet-container').count()>0);

 // ne peut rien écrire, même en essayant depuis la console du visiteur
 const ecriture=await visiteur.evaluate(async()=>{
   const r=await clientLecture.from('battues').update({secteur:'piraté'}).eq('id', new URLSearchParams(location.search).get('battue'));
   return r.error ? 'refuse' : 'accepte';
 });
 t('aucune écriture possible sans connexion', ecriture==='refuse');

 // ne voit pas les autres battues avec un jeton au hasard
 await visiteur.goto(B+'pages/consultation.html?battue=x&jeton=00000000-0000-0000-0000-000000000000'); await visiteur.waitForTimeout(800);
 t('jeton invalide : message clair, rien affiché', await visiteur.isVisible('#zone-erreur') && !(await visiteur.isVisible('#zone-contenu')));

 t('aucune erreur JS côté organisateur', errsAdmin.length===0);
 t('aucune erreur JS côté visiteur', errsPublic.length===0);

 // --- régénération du lien : l'ancien doit cesser de fonctionner ---
 await admin.click('#bouton-regenerer-lien-consultation'); await admin.waitForTimeout(500);
 const nouveauLien=await admin.inputValue('#champ-lien-consultation');
 t('nouveau lien différent de l\u0027ancien', nouveauLien!==lien);
 await copierDonnees();
 await visiteur.goto(lien); await visiteur.waitForTimeout(800);
 t('ancien lien révoqué : ne fonctionne plus', await visiteur.isVisible('#zone-erreur'));
 await visiteur.goto(nouveauLien); await visiteur.waitForTimeout(800);
 t('nouveau lien fonctionne', await visiteur.isVisible('#zone-contenu'));

 // --- jamais d'accès à l'autre battue ---
 const autreJeton=await admin.evaluate(async(id)=>(await clientSupabase.from('battues').select('jeton_lecture').eq('id', id).single()).data.jeton_lecture, graine.bt2);
 await visiteur.goto(B+`pages/consultation.html?battue=${graine.bt2}&jeton=${autreJeton}`); await visiteur.waitForTimeout(800);
 t('la seconde battue a son propre lien, différent', await visiteur.isVisible('#zone-contenu') && (await visiteur.textContent('#entete-titre')).includes('26 décembre 2099'));

 console.log(ok+' OK, '+ko+' FAIL', errsAdmin, errsPublic);
 await b.close();
})();
