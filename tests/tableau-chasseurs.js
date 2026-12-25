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
 const [vide,plein]=await p.evaluate(async()=>{
  const ins=async(n,o)=>(await clientSupabase.from(n).insert(o).select().single()).data; const cs=(await clientSupabase.from('categories_chasse').select()).data;
  const c={}; for(const [n,pr] of [['Martin','Paul'],['Durand','Ève'],['Zola','Luc'],['Petit','Anne']]) c[n]=(await ins('chasseurs',{nom:n,prenom:pr,actif:true})).id;
  const creer=async(att)=>{ const b=(await ins('battues',{date_battue:'2026-12-27',lieu_rdv:'Maison',plan_jour:cs.map(x=>({id:x.id,autorise:true,nombre:1,choix:[]}))})).id;
   for(const [i,nom] of ['Le Tertre','Nocfond'].entries()){ const tr=(await ins('traques',{battue_id:b,numero:i+1,nom,vehicules:att?'Kangoo|1 à 3|Marc':'',elements:att&&i?[{id:'m',type:'poste_mouvant',forme:'ligne',points:[[47.3,1.8],[47.31,1.81]],chasseur_id:c.Zola}]:[]})).id;
    for(let k=1;k<=20;k++) await ins('postes_traque',{traque_id:tr,nom:'Poste '+k,lat:47.3+k/900,lng:1.8,chasseur_id:!att?null:(i===0&&(k===2||k===7))?c.Martin:(i===1&&k===10)?c.Martin:(i===1&&k===1)?c.Durand:null}); }
   if(att) await ins('participants_battue',{battue_id:b,chasseur_id:c.Petit}); return b; };
  return [await creer(false),await creer(true)]; });
 const ouvrir=async(id)=>{ await p.goto(B+'pages/impression.html?id='+id+'&doc=fiche'); await p.waitForTimeout(1200); };
 const T='.ib-table-chasseurs', rang=async()=>(await p.locator(T+' tbody tr').allInnerTexts()).map(x=>x.replace(/\s+/g,' ').trim());
 await ouvrir(vide);
 t('un seul tableau, une colonne par traque', await p.locator(T).count()===1 && (await p.locator(T+' thead td').allInnerTexts()).map(x=>x.trim()).join('|')==='Chasseur|Le Tertre|Nocfond');
 t('aucun chasseur placé : 20 lignes vides, une par poste', (await rang()).length===20 && (await rang()).every(x=>!x) && await p.locator('.ib-postes-libres').count()===0);
 t('20 postes par traque : tout tient dans la page', !(await p.isVisible('#alerte-debordement')));
 await p.locator('.ib-feuille[data-face=recto]').screenshot({path:S+'/t-vide.png'});
 await ouvrir(plein); const r=await rang();
 t('ordre alphabétique, puis lignes vides', /^Anne Petit/.test(r[0])&&/^Ève Durand/.test(r[1])&&/^Luc Zola/.test(r[2])&&/^Paul Martin/.test(r[3])&&r[4]===''&&r.length===21);
 t('participant sans poste présent, cases vides', r[0]==='Anne Petit');
 t('ses postes dans chaque traque, avec le véhicule '+r[3], r[3]==='Paul Martin 2 (Marc), 7 10');
 t('poste mouvant', r[2]==='Luc Zola M1');
 const l=await p.innerText('.ib-postes-libres'); t('postes sans chasseur signalés', /Le Tertre 1, 3, 4, 5, 6, 8/.test(l)&&/Nocfond 2, 3/.test(l)&&!/ 10,/.test(l.split('Nocfond')[1]));
 await p.locator('.ib-feuille[data-face=recto]').screenshot({path:S+'/t-plein.png'});
 await p.evaluate(()=>{config.faces.recto.find(b=>b.bloc==='postes_chasseurs').options.presentation='traque'; rendreApercu();});
 t('ancienne présentation toujours au choix', await p.locator(T).count()===0 && await p.locator('.ib-sous-tableaux table').count()===2);
 t('aucune erreur JS', errs.length===0); console.log(errs); console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})();
