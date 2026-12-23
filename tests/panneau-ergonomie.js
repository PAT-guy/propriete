const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const errs=[]; const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1600,height:1200},deviceScaleFactor:2}); const p=await ctx.newPage();
 p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(500);
 const id=await p.evaluate(async()=>{const cs=(await clientSupabase.from('categories_chasse').select()).data; const x=(await clientSupabase.from('battues').insert({date_battue:'2026-11-29',secteur:'Test',lieu_rdv:'Maison',plan_jour:cs.map(c=>({id:c.id,autorise:true,nombre:1,choix:[]}))}).select().single()).data.id; const tr=(await clientSupabase.from('traques').insert({battue_id:x,numero:1,nom:'T1',elements:[]}).select().single()).data.id; for(let i=1;i<6;i++) await clientSupabase.from('postes_traque').insert({traque_id:tr,nom:'Poste '+i,lat:47.3,lng:1.8}); return x;});
 await p.goto(B+'pages/impression.html?id='+id+'&doc=livret'); await p.waitForTimeout(1300);
 const S=process.argv[3], ordre=(f)=>p.evaluate(f=>config.faces[f].map(b=>b.bloc),f), uidDe=(c)=>p.evaluate(c=>clesFacesDoc().flatMap(f=>config.faces[f]).find(b=>b.bloc===c).uid,c);
 await p.screenshot({path:S+'/ergo-contenu.png'});
 // onglets
 t('onglet Contenu au départ, réglages d\'apparence rangés', await p.locator('[data-page=page1]').isVisible() && !(await p.locator('[data-style=palette]').isVisible()));
 await p.click('[data-onglet-panneau=apparence]');
 t('onglet Apparence : pages rangées', !(await p.locator('[data-page=page1]').isVisible()) && await p.locator('[data-style=palette]').isVisible());
 await p.screenshot({path:S+'/ergo-apparence.png'});
 // clic dans l'aperçu
 await p.click('#racine [data-bloc-uid="'+await uidDe('signaux')+'"]'); await p.waitForTimeout(700);
 t('clic dans l\'aperçu : revient sur Contenu et ouvre ce bloc', (await p.locator('.ib-bloc-edit.ouvert .nom').allInnerTexts()).join().startsWith('Signaux'));
 t('le bloc est visible dans le panneau et entouré dans l\'aperçu', await p.locator('.ib-bloc-edit.ouvert').evaluate(e=>{const r=e.getBoundingClientRect(),q=document.querySelector('.ib-tete').getBoundingClientRect();return r.top>=q.bottom-1&&r.top<innerHeight;}) && await p.locator('#racine .ib-choisi').count()===1);
 await p.screenshot({path:S+'/ergo-bloc.png'});
 await p.locator('[data-page=page1] .nom').first().click();
 t('un seul bloc ouvert à la fois', await p.locator('.ib-bloc-edit.ouvert').count()===1);
 await p.locator('[data-page=page1] .nom').first().click();
 t('second clic : tout est refermé', await p.locator('.ib-bloc-edit.ouvert').count()===0);
 // glisser-déposer
 const glisser=async(uid,versY)=>{ const h=await p.locator(`[data-poignee="${uid}"]`).boundingBox(); await p.mouse.move(h.x+8,h.y+h.height/2); await p.mouse.down(); await p.mouse.move(h.x+8,versY,{steps:8}); await p.mouse.up(); await p.waitForTimeout(400); };
 await p.evaluate(()=>{document.getElementById('panneau').scrollTop=0;});
 const p3=await ordre('page3'), uid=await uidDe(p3[1]); await p.locator(`[data-poignee="${uid}"]`).scrollIntoViewIfNeeded();
 const haut=await p.locator('[data-page=page3] .ib-bloc-edit').first().boundingBox();
 await glisser(uid,haut.y+4);
 t('glisser vers le haut : le bloc passe premier', (await ordre('page3'))[0]===p3[1] && (await ordre('page3')).length===p3.length);
 const p2=await ordre('page2'), dep=await uidDe(p3[0]); const page2=await p.locator('[data-page=page2] .ib-bloc-edit').first().boundingBox();
 await glisser(dep,page2.y+4);
 t('glisser sur une autre page', (await ordre('page2'))[0]===p3[0] && (await ordre('page2')).length===p2.length+1);
 await p.click('#bouton-annuler-action'); await p.waitForTimeout(400);
 t('Annuler remet le bloc sur sa page', (await ordre('page2')).join()===p2.join());
 // mise en page standard : enregistrer sous ; menu
 t('mise en page standard : « Enregistrer sous » en évidence, pas de « Supprimer »', await p.locator('#bouton-enregistrer-sous').isVisible() && await p.locator('#bouton-supprimer-modele').count()===0);
 await p.click('.ib-menu summary'); await p.click('#bouton-reinitialiser'); await p.waitForTimeout(500);
 t('Abandonner mes modifications : retour à l\'enregistré', (await ordre('page3')).join()===p3.join());
 // ajout
 await p.click('#racine [data-bloc-uid="'+await uidDe('plan_chasse_jour')+'"]'); await p.waitForTimeout(700); await p.screenshot({path:S+'/ergo-bloc.png'});
 await p.click('[data-ajout=page4] summary'); await p.screenshot({path:S+'/ergo-ajout.png'});
 await p.click('[data-ajouter=page4][data-bloc=notes]'); await p.waitForTimeout(400);
 t('ajout : le bloc arrive sur la page, ouvert', (await ordre('page4')).includes('notes') && await p.locator('[data-page=page4] .ib-bloc-edit.ouvert').count()===1);
 // téléphone
 await p.setViewportSize({width:390,height:800}); await p.waitForTimeout(400);
 t('téléphone : rien ne dépasse en largeur', await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.locator('#panneau').evaluate(e=>e.scrollIntoView()); await p.screenshot({path:S+'/ergo-tel.png'});
 t('aucune erreur JS', errs.length===0); console.log(errs); console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})();
