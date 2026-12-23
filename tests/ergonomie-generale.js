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
 const S=process.argv[3];
 const id=await p.evaluate(async()=>{const j=(n)=>dateLocaleISO(new Date(Date.now()+n*864e5)); let premier; for(const [n,s] of [[4,'Le Tertre'],[11,'Nocfond']]){const x=(await clientSupabase.from('battues').insert({date_battue:j(n),secteur:s,lieu_rdv:'Maison'}).select().single()).data.id; premier=premier||x; const tr=(await clientSupabase.from('traques').insert({battue_id:x,numero:1,nom:s,elements:[]}).select().single()).data.id; for(let i=1;i<5;i++) await clientSupabase.from('postes_traque').insert({traque_id:tr,nom:'Poste '+i,lat:47.3+i/900,lng:1.8});} return premier;});
 await p.setViewportSize({width:1366,height:768});
 await p.goto(B+'pages/battues.html'); await p.waitForTimeout(500);
 t('la prochaine battue n\'est pas répétée dans la liste', await p.locator('#corps-tableau-a-venir tr').count()===1 && (await p.locator('#corps-tableau-a-venir').innerText()).includes('Nocfond'));
 const noms=(l)=>p.locator(l+' .actions-battue').first().evaluate(e=>[...e.querySelectorAll('a,button,summary')].map(x=>x.firstChild.textContent.trim()).join('|'));
 t('mêmes actions et mêmes mots dans la carte et dans la liste', (await noms('#zone-prochaine'))===(await noms('#corps-tableau-a-venir')));
 const menus=p.locator('details.menu-actions[open]');
 await p.locator('#zone-prochaine summary').first().click(); await p.screenshot({path:S+'/g-battues-pc.png'});
 await p.locator('#corps-tableau-a-venir summary').last().click();
 t('un seul menu ouvert à la fois', await menus.count()===1);
 await p.keyboard.press('Escape'); t('Échap ferme le menu', await menus.count()===0);
 await p.locator('#zone-prochaine summary').last().click(); await p.click('h1'); t('clic ailleurs ferme le menu', await menus.count()===0);
 // plan
 await p.goto(B+'pages/plan-battue.html?id='+id); await p.waitForTimeout(900);
 await p.click('#menu-partager summary'); await p.screenshot({path:S+'/g-plan-pc.png'}); await p.keyboard.press('Escape');
 await p.evaluate(()=>window.scrollTo(0,9999)); await p.waitForTimeout(200);
 t('plan : Enregistrer et Retour restent visibles en bas de page', await p.evaluate(()=>['#bouton-enregistrer-plan','.barre-plan > a'].every(s=>{const r=document.querySelector(s).getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})));
 // téléphones
 for (const w of [390,360]) {
  await p.setViewportSize({width:w,height:w===390?844:740});
  for (const u of ['battues.html','plan-battue.html?id='+id,'saisie.html?id='+id,'parcelles.html','chasse.html','travaux.html','sauvegarde.html','aide.html','echange.html']) {
   await p.goto(B+'pages/'+u); await p.waitForTimeout(500); const n=u.split('.')[0];
   const r=await p.evaluate(()=>({larg:document.documentElement.scrollWidth-innerWidth, coupes:[...document.querySelectorAll('nav.navigation a, .bouton')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().right>innerWidth+0.5||e.getBoundingClientRect().left<0)).map(e=>e.innerText)}));
   t(`${w} px, ${n} : rien de coupé`, r.larg<=0 && r.coupes.length===0); if(r.larg>0||r.coupes.length) console.log(JSON.stringify(r));
   if(w===390) await p.screenshot({path:`${S}/g-${n}-tel.png`});
   if(n==='plan-battue'){ t(`${w} px : la carte se voit sans défiler`, await p.locator('#carte-plan').evaluate(e=>innerHeight-e.getBoundingClientRect().top>250));
    for(const m of ['#menu-imprimer','#menu-partager','#menu-autres']){ await p.click(m+' summary'); await p.waitForTimeout(100); t(`${w} px : ${m} tient dans l'écran`, await p.locator(m+' > div').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})); if(w===390&&m==='#menu-partager') await p.screenshot({path:S+'/g-plan-menu-tel.png'}); } }
  }
 }
 t('aucune erreur JS', errs.length===0); console.log(errs); console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})();
