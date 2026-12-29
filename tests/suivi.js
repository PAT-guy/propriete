// Chasse, Parcelles et Travaux : modification des lignes, saisons, historique, coûts, retards et alertes avant la battue.
const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules', S = process.argv[3];
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/pages/'; let ok=0,ko=0; const t=(n,c,v)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n+(c||v===undefined?'':' : '+JSON.stringify(v)));};
const jour=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE');};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1360,height:1000},serviceWorkers:'block'});
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();}); await ctx.route(/geopf\.fr/, r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); let dialogues=[], accepter=true; p.on('dialog',d=>{dialogues.push(d.message()); accepter?d.accept():d.dismiss();});
 const aller=async(u,s)=>{ await p.goto(B+u); await p.waitForSelector(s,{state:'attached'}); await p.waitForTimeout(400); };
 const table=(n)=>p.evaluate(async(n)=>(await clientSupabase.from(n).select()).data,n);
 const maj=(n,id,v)=>p.evaluate(([n,id,v])=>clientSupabase.from(n).update(v).eq('id',id).then(()=>0),[n,id,v]);
 const texte=(s)=>p.innerText(s);

 await aller('battues.html?demo=1','.actions-battue');
 let c=await texte('#zone-prochaine');
 t('battue : chantier en cours sur la parcelle chassée signalé, avec le numéro', /Chantier ce jour-là sur La Pinède : « Débardage des grumes ». Prévenir .*06 39 98 70 70/.test(c), c);
 t('battue : chantier prévu après la battue non signalé', !c.includes('Éclaircie'));
 await maj('chasseurs','vit-ch1',{assurance_validite:jour(1)}); await maj('traques','vit-a-t2',{parcelle_id:null}); await aller('battues.html','.alertes-battue');
 c=await texte('#zone-prochaine');
 t('assurance périmée le jour de la battue signalée', /Assurance expirée le jour de la battue : Antoine Delorme/.test(c), c);
 t('parcelle non renseignée sur la traque : retrouvée par le tracé', c.includes('Débardage des grumes'));
 await p.screenshot({path:S+'/s1-battues.png'});
 await maj('chantiers','vit-chantier3',{statut:'Terminé'}); await aller('battues.html','.actions-battue');
 t('chantier terminé : plus d\'alerte', !(await texte('#zone-prochaine')).includes('Débardage'));
 await maj('chantiers','vit-chantier3',{statut:'En cours'});

 // Travaux
 await maj('chantiers','vit-chantier1',{date_debut:jour(-5)}); await aller('travaux.html','#couts-travaux table');
 const lignes=await p.locator('#corps-tableau-chantiers tr').allInnerTexts();
 t('travaux : le retard passe en tête', /Éclaircie/.test(lignes[0]) && /Pas commencé/.test(lignes[0]), lignes);
 t('travaux : battue pendant le chantier', lignes.some(l=>/Débardage/.test(l)&&/Battue pendant ce chantier/.test(l)), lignes);
 t('coûts par année, 950 € dépensés', /950 €/.test(await texte('#couts-travaux')) && /Dépensé/i.test(await texte('#couts-travaux')));
 await p.selectOption('#champ-filtre-statut','Terminé'); t('filtre par statut', await p.locator('#corps-tableau-chantiers tr').count()===1); await p.selectOption('#champ-filtre-statut','');
 await p.click('tr:has-text("Éclaircie") button:has-text("Modifier")'); t('type Éclaircie conservé', await p.inputValue('#champ-type-chantier')==='Éclaircie');
 await p.fill('#champ-cout-reel-chantier','0'); await p.click('#formulaire-chantier button[type=submit]'); await p.waitForTimeout(300);
 t('coût nul gardé', (await table('chantiers')).find(x=>x.id==='vit-chantier1').cout_reel===0);
 await p.screenshot({path:S+'/s1-travaux.png'});

 // Parcelles
 await aller('parcelles.html','#legende-peuplements span');
 t('surface totale', /2 parcelles, 47,70 ha/.test(await texte('#total-parcelles')), await texte('#total-parcelles'));
 t('légende des peuplements', /Chênaie, 24,60 ha/.test(await texte('#legende-peuplements')));
 t('couleurs différentes', new Set(await p.evaluate(()=>coucheParcellesExistantes.getLayers().map(l=>l.options.color))).size===2);
 await p.click('#corps-tableau-parcelles tr:has-text("Pinède")'); await p.waitForSelector('#historique-parcelle table'); c=await texte('#historique-parcelle');
 t('historique : travaux et battues', /Débardage des grumes/.test(c) && /Éclaircie/.test(c) && !/layons/.test(c) && /La Pinède\s+2/.test(c), c);
 await p.screenshot({path:S+'/s1-parcelles.png',fullPage:true});
 await p.click('#historique-parcelle a:has-text("Débardage")'); await p.waitForSelector('#modale-chantier.ouverte, #modale-chantier.visible, #modale-chantier[style*="flex"]',{timeout:4000}).catch(()=>{}); await p.waitForTimeout(500);
 t('lien vers le chantier : sa fiche s\'ouvre', await p.inputValue('#champ-titre-chantier')==='Débardage des grumes');

 // Chasse
 await aller('chasse.html','#corps-tableau-chasseurs tr');
 await p.evaluate(async()=>{ await clientSupabase.from('prelevements').insert({id:'vieux',date_prelevement:'2020-11-10',saison:'2020-2021',espece_id:'vit-e3',categorie_id:null,sexe:null}); await clientSupabase.from('plans_chasse').insert({id:'vieuxplan',saison:'2020-2021',espece_id:'vit-e3',categorie_id:null,attribution:3}); });
 await p.click('[data-onglet=onglet-prelevements]'); await p.waitForTimeout(300);
 t('saison en cours seule par défaut', !(await texte('#corps-tableau-prelevements')).includes('10/11/2020') && await p.locator('#corps-tableau-prelevements tr').count()===5);
 await p.selectOption('#onglet-prelevements .choix-saison',''); t('toutes les saisons', await p.locator('#corps-tableau-prelevements tr').count()===6);
 await p.selectOption('#onglet-prelevements .choix-saison','2020-2021');
 await p.click('#corps-tableau-prelevements button:has-text("Modifier")'); await p.fill('#champ-poids-prelevement','41.5'); await p.fill('#champ-poste-prelevement','Poste 7'); await p.click('#formulaire-prelevement button[type=submit]'); await p.waitForTimeout(300);
 let v=(await table('prelevements')).find(x=>x.id==='vieux'); t('prélèvement modifié, ancienne espèce gardée', v.poids_kg===41.5&&v.poste==='Poste 7'&&v.espece_id==='vit-e3'&&!v.categorie_id, v);
 const avant=(await table('prelevements')).find(x=>x.id==='vit-prel0');
 await p.evaluate(()=>{changerSaison('');ouvrirModificationPrelevement('vit-prel0');}); await p.click('#formulaire-prelevement button[type=submit]'); await p.waitForTimeout(300);
 v=(await table('prelevements')).find(x=>x.id==='vit-prel0'); t('rouvrir puis enregistrer ne change rien', JSON.stringify(v)===JSON.stringify({...avant,...v}) && Object.keys(avant).every(k=>avant[k]===v[k]), [avant,v]);
 await p.evaluate(()=>ouvrirModificationPrelevement('vit-prel0')); await p.selectOption('#champ-battue-prelevement',''); await p.click('#formulaire-prelevement button[type=submit]'); await p.waitForTimeout(300);
 v=(await table('prelevements')).find(x=>x.id==='vit-prel0'); t('battue retirée : la traque aussi', v.battue_id===null&&v.traque_id===null);
 await p.click('[data-onglet=onglet-plan]'); await p.waitForTimeout(300); await p.evaluate(()=>changerSaison(saisonCourante()));
 await p.click('#corps-tableau-plan tr:has-text("Chevreuil") button:has-text("Modifier")'); await p.fill('#champ-attribution-plan','20'); await p.click('#formulaire-plan button[type=submit]'); await p.waitForTimeout(300);
 t('attribution modifiée', /2 \/ 20/.test(await texte('#corps-tableau-plan tr:has-text("Chevreuil")')) && (await table('plans_chasse')).length===6);
 await p.evaluate(()=>ouvrirCreationPlan()); await p.selectOption('#champ-espece-plan',{label:'Chevreuil'}); await p.click('#formulaire-plan button[type=submit]'); await p.waitForTimeout(200);
 t('attribution en double refusée', /déjà une attribution/.test(await texte('#message-modale-plan')) && (await table('plans_chasse')).length===6); await p.evaluate(()=>fermerModale('modale-plan'));
 await p.screenshot({path:S+'/s1-chasse.png'});
 await p.click('[data-onglet=onglet-chasseurs]');
 t('assurance bientôt expirée', /expire bientôt/.test(await texte('#corps-tableau-chasseurs tr:has-text("Delorme")')));
 accepter=false; dialogues=[]; await p.click('#corps-tableau-chasseurs tr:has-text("Delorme") button:has-text("Supprimer")'); await p.waitForTimeout(300);
 t('refus : rien ne change', (await table('chasseurs')).find(x=>x.id==='vit-ch1').actif===true && /inactif/.test(dialogues[0]||''), dialogues);
 accepter=true; await p.click('#corps-tableau-chasseurs tr:has-text("Delorme") button:has-text("Supprimer")'); await p.waitForTimeout(300);
 t('chasseur avec historique : inactif, participations gardées', (await table('chasseurs')).find(x=>x.id==='vit-ch1').actif===false && (await table('participants_battue')).filter(x=>x.chasseur_id==='vit-ch1').length===2);
 t('les inactifs en dernier', /Delorme/.test((await p.locator('#corps-tableau-chasseurs tr').allInnerTexts()).pop()));
 await aller('battues.html','.actions-battue'); await p.evaluate(()=>ouvrirModificationBattue('vit-passee')); await p.click('#formulaire-battue button[type=submit]'); await p.waitForTimeout(500);
 t('battue passée réenregistrée : le chasseur inactif y reste', (await table('participants_battue')).filter(x=>x.battue_id==='vit-passee').length===12);
 await p.setViewportSize({width:390,height:844});
 for(const u of ['battues.html','chasse.html','travaux.html','parcelles.html']){ await aller(u,'nav'); if(u==='parcelles.html') await p.evaluate(()=>selectionnerParcelle('vit-p2')); await p.waitForTimeout(300); const x=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth); t(`390 px ${u} : rien ne dépasse`, x<=0, x); await p.screenshot({path:`${S}/s1-tel-${u}.png`,fullPage:true}); }
 t('aucune erreur JS', errs.length===0, errs);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
