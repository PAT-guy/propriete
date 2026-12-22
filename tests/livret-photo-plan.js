const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
let ok=0,ko=0; const t=(n,c)=>{c?ok++:(ko++,console.log('FAIL',n));};
// PNG 1x1 transparent
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1400,height:900}}); const p=await ctx.newPage(); const errs=[];
 p.on('pageerror',e=>errs.push(e.message));
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 await p.goto('http://localhost:8123/index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(500);
 const id=await p.evaluate(async()=>{
  const cat=(await clientSupabase.from('categories_chasse').select()).data;
  await clientSupabase.from('categories_chasse').update({sonnerie:'1 coup long + 8 coups courts + tayaut'}).eq('id',cat[0].id);
  const plan=[{id:cat[0].id,autorise:true,nombre:1,choix:[]}];
  const ba=(await clientSupabase.from('battues').insert({nom:'B',date_battue:'2026-11-29',secteur:'Test',lieu_rdv:'Moulin de la Lande',plan_jour:plan,regles_securite:'- Règle un'}).select()).data[0];
  await clientSupabase.from('traques').insert({battue_id:ba.id,numero:1,nom:'T1',elements:[]});
  return ba.id;});
 await p.goto('http://localhost:8123/pages/impression.html?id='+id+'&doc=livret'); await p.waitForTimeout(2000);
 // couverture : pas de photo au départ, mot d'accueil avec variables
 const couv=await p.locator('.ib-feuille[data-face=exterieur] .ib-demi').nth(1).innerText();
 t('couverture : mot d\'accueil avec le lieu', /Moulin de la Lande/.test(couv));
 t('pas de photo sans image', await p.locator('.ib-photo').count()===0);
 const logo=()=>p.evaluate(()=>{const i=document.querySelector('.ib-face-contenu[data-face=page1] .ib-logo-grand img'); return i&&i.naturalWidth>0?[i.offsetWidth/3.7795,i.offsetHeight/3.7795]:null;});
 { const l=await logo(); t('sans photo : grand logo sur la couverture', !!l && l[0]>90 && l[1]>90); t('… sans débordement', !(await p.locator('#alerte-debordement').isVisible())); }
 // ajout d'une photo par l'interface (fichier réel)
 const bloc=p.locator('#panneau .ib-bloc-edit',{hasText:'Photo'}).first();
 await bloc.locator('.nom').click();
 await bloc.locator('input[type=file]').setInputFiles({name:'p.png',mimeType:'image/png',buffer:PNG});
 await p.waitForTimeout(1200);
 t('photo affichée sur la couverture', await p.locator('.ib-feuille[data-face=exterieur] .ib-photo img').count()===1);
 t('avec une photo : le logo laisse la place', (await logo())===null);
 t('photo enregistrée en JPEG réduit', await p.evaluate(()=>/^data:image\/jpeg/.test(config.faces.page1.find(b=>b.bloc==='photo').options.image)));
 // plan de chasse détaillé
 const plan=await p.locator('.ib-feuille[data-face=interieur] .ib-demi').nth(1).innerText();
 t('sonnerie écrite en toutes lettres', /8 coups courts/.test(plan));
 await p.evaluate(()=>{const b=config.faces.page3.find(x=>x.bloc==='plan_chasse_jour'); b.options.precisions='1 cerf par chasseur\nTout cerf tiré est annoncé mort'; rendreApercu();});
 await p.waitForTimeout(800);
 t('règles sous le tableau', /1 cerf par chasseur/.test(await p.locator('.ib-feuille[data-face=interieur] .ib-precisions-plan').innerText()));
 await p.locator('.ib-feuille[data-face=exterieur]').screenshot({path:process.argv[3]+'/lp-ext.png'}); await p.locator('.ib-feuille[data-face=interieur]').screenshot({path:process.argv[3]+'/lp-int.png'});
 t('pas de débordement', !(await p.locator('#alerte-debordement').isVisible()));
 t('aucune erreur JS', errs.length===0);
 console.log(ok+' OK, '+ko+' FAIL', errs); await b.close();
})();
