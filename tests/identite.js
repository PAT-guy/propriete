// Nom et blason du domaine : saisis une fois, repris sur le livret, la fiche et le lien des chasseurs.
const { chromium } = require('playwright'); const fs = require('fs');
const L = process.argv[2] + '/node_modules'; const S = process.argv[3];
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1300,height:900},serviceWorkers:'block'});
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(400);
 const g=await p.evaluate(async()=>{ const x=(await clientSupabase.from('battues').insert({date_battue:'2099-11-15',secteur:'Nord'}).select().single()).data; return {id:x.id,j:x.jeton_lecture}; });
 await p.goto(B+'pages/domaine.html'); await p.waitForTimeout(500);
 t('sans blason : logo du site', /logo-chene/.test(await p.getAttribute('#apercu-blason','src')));
 const png=await p.screenshot({clip:{x:0,y:0,width:900,height:700}}); fs.writeFileSync(S+'/essai-blason.png',png);
 await p.fill('#champ-nom-domaine','Domaine <b>Test</b>'); await p.setInputFiles('#champ-blason',S+'/essai-blason.png'); await p.waitForTimeout(600);
 await p.click('#formulaire-domaine button[type=submit]'); await p.waitForTimeout(300);
 await p.reload(); await p.waitForTimeout(500);
 t('conservé après rechargement', await p.inputValue('#champ-nom-domaine')==='Domaine <b>Test</b>' && (await p.getAttribute('#apercu-blason','src')).startsWith('data:image/png'));
 t('image réduite à 500 px', await p.evaluate(()=>new Promise(r=>{const i=new Image();i.onload=()=>r(Math.max(i.width,i.height));i.src=document.getElementById('apercu-blason').src;}))===500);
 await p.click('#formulaire-domaine button[type=submit]'); await p.waitForTimeout(300);
 t('une seule identité en base', await p.evaluate(async()=>(await clientSupabase.from('modeles_impression').select().eq('type','identite')).data.length)===1);
 for(const doc of ['livret','fiche']){ await p.goto(B+`pages/impression.html?id=${g.id}&doc=${doc}`); await p.waitForTimeout(1200);
  t(doc+' : blason en tête et nom du domaine, texte tel quel', await p.locator('.ib-blason img').count()>0 && (await p.locator('.ib-sous-titre').first().innerText()).includes('Domaine <b>Test</b>') && await p.locator('.ib-blason img').first().getAttribute('src').then(s=>s.startsWith('data:'))); }
 await p.goto(B+`pages/impression.html?id=${g.id}&doc=livret`); await p.waitForTimeout(1200);
 t('couverture : blason en grand', await p.locator('.ib-logo-grand img[src^="data:"]').count()===1);
 await p.goto(B+`pages/consultation.html?battue=${g.id}&jeton=${g.j}`); await p.waitForTimeout(800);
 t('lien des chasseurs : blason et nom', await p.isVisible('#entete-blason') && await p.innerText('#entete-domaine')==='Domaine <b>Test</b>');
 await p.goto(B+'pages/domaine.html'); await p.waitForTimeout(500); await p.click('#bouton-retirer-blason'); await p.click('#formulaire-domaine button[type=submit]'); await p.waitForTimeout(300);
 await p.goto(B+`pages/consultation.html?battue=${g.id}&jeton=${g.j}`); await p.waitForTimeout(800);
 t('blason retiré : le lien n\'en montre plus', !(await p.isVisible('#entete-blason')));
 await p.setViewportSize({width:390,height:844}); await p.goto(B+'pages/domaine.html'); await p.waitForTimeout(500);
 t('téléphone : la page ne déborde pas', await p.evaluate(()=>document.documentElement.scrollWidth<=390));
 // captures de la démonstration pour la présentation commerciale
 const vue=async(url,taille)=>{ await p.setViewportSize(taille); await p.goto(B+url); await p.waitForTimeout(1500); };
 await vue('pages/impression.html?demo=1&id=vit-battue&doc=livret',{width:1400,height:1000});
 t('démonstration : blason sur le livret', await p.locator('.ib-blason img').count()>0);
 await p.screenshot({path:S+'/demo-livret.png',fullPage:true});
 await vue('pages/consultation.html?demo=1&battue=vit-battue&jeton=de300000-0000-4000-8000-000000000001',{width:390,height:844});
 t('démonstration : blason sur le lien', await p.isVisible('#entete-blason'));
 await p.screenshot({path:S+'/demo-tel.png'});
 t('aucune erreur JS', errs.length===0); if(errs.length) console.log(errs);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
