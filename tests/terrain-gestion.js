// Terrain, animaux sur le plan, gestion du domaine, consignes signées et déclarations.
const { chromium } = require('playwright');
const S = process.argv[3];
const B='http://localhost:8123/pages/'; let ok=0,ko=0; const t=(n,c,v)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n+(c||v===undefined?'':' : '+JSON.stringify(v)));};
const jour=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE');};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',geolocation:{latitude:47.58,longitude:1.5385},permissions:['geolocation'],acceptDownloads:true});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(p.url()+' '+e.message)); p.on('dialog',d=>d.accept());
 const aller=async(u,s)=>{ await p.goto(B+u); await p.waitForSelector(s,{state:'attached'}); await p.waitForTimeout(500); };
 const table=(n)=>p.evaluate(async(n)=>(await clientSupabase.from(n).select()).data,n);
 const texte=async(s)=>(await p.innerText(s)).replace(/\s+/g,' ');
 const envoyer=async(f)=>{ await p.click(`#formulaire-${f} button[type=submit]`); await p.waitForTimeout(400); };

 // Alertes avant la battue
 await aller('battues.html?demo=1','.actions-battue');
 let c=await texte('#zone-prochaine');
 t('mirador à réparer signalé avec le poste', /Mirador à ne pas utiliser en l'état : Poste 4 \(« Mirador du Grand Chêne », à réparer\)/.test(c), c);
 t('consignes non signées nommées', /Consignes non signées pour \d{4}-\d{4} : Nicolas Aubert, Henri Besson, Olivier Dumas\./.test(c), c);
 t('prélèvement à déclarer rappelé', /1 prélèvement à déclarer/.test(await texte('#zone-rappels')));
 await aller('plan-battue.html?id=vit-battue','#fiche-traque .titre-bloc');
 t('plan : le poste sur le mirador abîmé est signalé', /Poste 4 est sur « Mirador du Grand Chêne » : à réparer/.test(await texte('#fiche-traque')));

 // Terrain
 await aller('equipements.html','#corps-equipements tr');
 t('terrain : six équipements, les abîmés en tête', await p.locator('#corps-equipements tr').count()===6 && /à réparer/i.test(await p.locator('#corps-equipements tr').first().innerText()));
 await p.selectOption('#filtre-type','Mirador'); t('filtre par type', await p.locator('#corps-equipements tr').count()===2); await p.selectOption('#filtre-type','');
 await p.click('button:has-text("Ajouter")'); await p.fill('#champ-nom-equipement','Pont du ru'); await p.selectOption('#champ-type-equipement','Pont'); await p.selectOption('#champ-etat-equipement','interdit');
 await p.click('button:has-text("Ma position")'); await p.waitForTimeout(400);
 await p.setInputFiles('#champ-photo-equipement',__dirname+'/../img/apple-touch-icon.png'); await p.waitForTimeout(500); await envoyer('equipement');
 let pont=(await table('equipements')).find(x=>x.nom==='Pont du ru'); let photos=await table('equipement_photos');
 t('équipement ajouté à ma position avec sa photo', pont && pont.etat==='interdit' && Math.abs(pont.lat-47.58)<1e-6 && photos.length===1 && photos[0].image.startsWith('data:image/jpeg') && photos[0].equipement_id===pont.id, pont);
 await p.click('tr:has-text("Pont du ru") button:has-text("Modifier")'); await p.waitForSelector('#photos-equipement img'); t('la photo revient dans la fiche', await p.locator('#photos-equipement img').count()===1);
 await p.click('#photos-equipement button:has-text("Retirer")'); await envoyer('equipement'); t('photo retirée', (await table('equipement_photos')).length===0);
 await p.click('button:has-text("Ajouter")'); await p.selectOption('#champ-type-equipement','Clôture'); await p.fill('#champ-nom-equipement','Clôture test'); await p.waitForTimeout(400);
 const k=await p.locator('#carte-equipement').boundingBox(); for(const [x,y] of [[60,60],[160,80],[220,160]]){ await p.mouse.click(k.x+x,k.y+y); await p.waitForTimeout(300); }
 await envoyer('equipement'); const cl=(await table('equipements')).find(x=>x.nom==='Clôture test'); t('clôture tracée point par point', cl && cl.forme.length===3, cl);
 await p.click('tr:has-text("Mirador du Grand Chêne") button:has-text("Vérifié")'); await p.waitForTimeout(300);
 t('vérifié aujourd\'hui', (await table('equipements')).find(x=>x.id==='vit-eq2').date_verification===jour(0));
 await p.click('tr:has-text("Clôture test") button:has-text("Supprimer")'); await p.waitForTimeout(300); t('suppression', !(await table('equipements')).some(x=>x.nom==='Clôture test'));

 // Animaux depuis la saisie rapide
 await aller('saisie.html?id=vit-passee','#liste-animaux .saisie-ligne');
 const avant=(await table('prelevements')).length;
 await p.click('button:has-text("Marquer un animal ici")'); await p.waitForSelector('#modale-animal.ouverte');
 t('pas de champ conducteur pour un animal tombé', !(await p.isVisible('#champ-conducteur-animal')));
 await p.selectOption('#champ-etat-animal','blesse'); t('conducteur reproposé', await p.inputValue('#champ-conducteur-animal')==='Conducteur (exemple)');
 await p.fill('#champ-notes-animal','file vers l\'étang'); await envoyer('animal');
 let a=await table('animaux'); t('blessé marqué, tableau inchangé', a.length===4 && a[3].etat==='blesse' && a[3].battue_id==='vit-passee' && (await table('prelevements')).length===avant, a[3]);
 await ctx.setOffline(true); await p.click('button:has-text("Marquer un animal ici")'); await p.waitForSelector('#modale-animal.ouverte'); await envoyer('animal');
 t('hors ligne : repère gardé sur l\'appareil', /en attente/.test(await texte('#liste-animaux')) && (await table('animaux')).length===4);
 await ctx.setOffline(false); await p.waitForTimeout(800); t('réseau revenu : repère envoyé une fois', (await table('animaux')).length===5 && !/en attente/.test(await texte('#liste-animaux')));
 await p.locator('#liste-animaux button:has-text("Modifier")').first().click(); await p.selectOption('#champ-etat-animal','recupere'); await envoyer('animal');
 t('état mis à jour', (await table('animaux')).filter(x=>x.etat==='recupere').length===3);
 await aller('chasse.html?onglet=carte','#resume-animaux span'); t('carte de la saison', /Récupéré : 3/.test(await texte('#resume-animaux')), await texte('#resume-animaux'));

 // Consignes et déclarations
 await aller('chasse.html','#corps-tableau-chasseurs tr');
 await p.click('tr:has-text("Aubert") button:has-text("Signées")'); await p.waitForTimeout(300);
 t('signature notée', /Signées le/.test(await texte('#corps-tableau-chasseurs tr:has-text("Aubert")')) && (await table('consignes_signees')).length===11);
 await aller('chasse.html?onglet=prelevements','#zone-declarations li');
 await p.click('#zone-declarations button:has-text("Déclaré")'); await p.waitForTimeout(400);
 t('déclaré : le rappel disparaît', await p.locator('#zone-declarations li').count()===0 && (await table('prelevements')).some(x=>x.declare_le===jour(0)));
 await p.click('summary:has-text("Rappel des déclarations")'); await p.fill('#champ-delai-declaration','48'); await p.click('button:has-text("Enregistrer le rappel")'); await p.waitForTimeout(300);
 const r=(await table('modeles_impression')).filter(x=>x.type==='declaration'); t('réglage enregistré sans doublon', r.length===1 && r[0].config.heures===48, r);
 await aller('impression.html?id=vit-battue&doc=fiche','.ib-table');
 const sig=await p.evaluate(()=>[signatureDeLaSaison(ctx,{id:'vit-ch1'}), signatureDeLaSaison(ctx,{id:'vit-ch12'})]);
 t('émargement : date de signature reportée, rien si non signé', /Consignes signées le \d\d\/\d\d\/\d{4}/.test(sig[0]) && sig[1]==='', sig);

 // L'année, baux, documents, bilan
 await aller('gestion.html','#liste-annee table');
 c=await texte('#liste-annee'); t('année : terrain, travaux, bail et échéance réunis', /Mirador du Grand Chêne/.test(c)&&/Débardage/.test(c)&&/Fin du bail Chasse/.test(c)&&/responsabilité civile/.test(c), c.slice(0,500));
 await p.click('a:has-text("responsabilité civile")'); await p.waitForSelector('#modale-echeance.ouverte'); const d0=await p.inputValue('#champ-date-echeance'); await p.click('button:has-text("C\'est fait")'); await p.waitForTimeout(400);
 const ech=(await table('echeances'))[0]; t('échéance annuelle reportée d\'un an', Number(ech.date_echeance.slice(0,4))===Number(d0.slice(0,4))+1, [d0,ech.date_echeance]);
 await p.click('[data-onglet=onglet-baux]'); await p.click('button:has-text("Nouveau bail")'); await p.fill('#champ-locataire-bail','Pêcheur'); await p.selectOption('#champ-nature-bail','Pêche'); await p.fill('#champ-montant-bail','600'); await p.fill('#champ-debut-bail',jour(0).slice(0,4)+'-07-01'); await envoyer('bail');
 t('bail ajouté', (await table('baux_chasse')).length===3 && /Pêcheur/.test(await texte('#corps-baux')));
 await p.click('[data-onglet=onglet-documents]'); await p.click('button:has-text("Ajouter un document")'); await p.fill('#champ-titre-document','Attestation');
 await p.setInputFiles('#champ-fichier-document',{name:'a.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 essai')}); await envoyer('document');
 const [dl]=await Promise.all([p.waitForEvent('download'), p.click('#corps-documents button:has-text("Télécharger")')]);
 t('document rendu à l\'identique', dl.suggestedFilename()==='Attestation.pdf' && require('fs').readFileSync(await dl.path(),'utf8')==='%PDF-1.4 essai', dl.suggestedFilename());
 await p.click('button:has-text("Ajouter un document")'); await p.fill('#champ-titre-document','Page'); await p.setInputFiles('#champ-fichier-document',{name:'x.html',mimeType:'text/html',buffer:Buffer.from('<script>')}); await envoyer('document');
 t('fichier HTML refusé', (await table('documents')).length===1 && /acceptés/.test(await texte('#message-modale-document'))); await p.evaluate(()=>fermerModale('modale-document'));
 await p.click('[data-onglet=onglet-bilan]'); await p.click('button:has-text("Noter une recette")'); await p.fill('#champ-montant-operation','100'); await envoyer('operation');
 c=await texte('#feuille-bilan'); t('bilan : travaux, loyers, saisies et résultat', /Loyers \(pêche\) 300 €/.test(c)&&/Résultat :/.test(c)&&/Domaine des Trois Étangs/.test(c), c);
 const calc=await p.evaluate(()=>bilanAnnuel('2030',{baux:[{nature:'Chasse',montant_annuel:1200,date_debut:'2030-04-01',date_fin:'2030-06-30'}],chantiers:[{statut:'Annulé',date_debut:'2030-01-01',cout_reel:50}],operations:[{date_operation:'2030-02-01',sens:'depense',poste:'Assurance',montant:100}]}));
 t('calcul : prorata du loyer, chantier annulé ignoré', calc.recettes===300 && calc.depenses===100, calc);
 await p.emulateMedia({media:'print'}); t('impression du bilan sans menus', !(await p.isVisible('.onglets')) && !(await p.isVisible('nav.navigation')) && await p.isVisible('#feuille-bilan')); await p.emulateMedia({media:'screen'});

 // Sauvegarde
 await aller('sauvegarde.html','#corps-contenu tr');
 const s=await p.evaluate(async()=>{const s=await construireSauvegarde(); return Object.fromEntries(Object.entries(s.tables).map(([k,v])=>[k,v.length]));});
 t('sauvegarde : les nouvelles données y sont', s.equipements>=7 && s.animaux===5 && s.consignes_signees===11 && s.documents_contenu===1 && s.operations===3 && s.echeances===1, s);

 // Base pas encore mise à jour
 await ctx.route(/js\/suivi\.js/, async r=>{ const rep=await r.fetch(); r.fulfill({response:rep,body:(await rep.text()).replace('if (modeDemonstrationActif()) return true;','return false;')}); });
 for(const u of ['equipements.html','gestion.html']){ await aller(u,'nav'); t(`base ancienne, ${u} : message et rien d'autre`, await p.isVisible('#base-ancienne') && !(await p.isVisible('.contenu .bouton'))); }
 await aller('chasse.html','#corps-tableau-chasseurs tr'); t('base ancienne : ni consignes, ni carte', !(await p.isVisible('th:has-text("Consignes")')) && !(await p.isVisible('[data-onglet=onglet-carte]')));
 await aller('saisie.html?id=vit-passee','#saisie-categories button'); t('base ancienne : saisie sans la carte des animaux', !(await p.isVisible('#bloc-animaux')));
 await ctx.unroute(/js\/suivi\.js/);

 await p.setViewportSize({width:390,height:844});
 for(const u of ['battues.html','equipements.html','gestion.html','chasse.html','saisie.html?id=vit-passee']){ await aller(u,'nav'); const x=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth); t(`390 px ${u} : rien ne dépasse`, x<=0, x); }
 t('aucune erreur JS', errs.length===0, errs);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
