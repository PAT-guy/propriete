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

 const S=process.argv[3];
 const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block'}); const p=await brancher(ctx); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(300);
 // carré de 600 m, bord sud à y=0 ; x vers l'est, y vers le nord
 const g=await p.evaluate(async()=>{
   const la=47.35, ln=1.9, P=(x,y)=>[la+y/111320, ln+x/(111320*Math.cos(la*Math.PI/180))], o=([lat,lng])=>({lat,lng});
   const ins=async(n,v)=>(await clientSupabase.from(n).insert(v).select().single()).data;
   const c={}; for(const n of ['Sud','Milieu','Mobile','Seul']) c[n]=(await ins('chasseurs',{nom:n,actif:true})).id;
   const pa=await ins('parcelles',{nom:'Carré',contour:[P(0,0),P(600,0),P(600,600),P(0,600)]});
   const bt=await ins('battues',{date_battue:'2099-12-25',plan_jour:[]});
   const t1=await ins('traques',{battue_id:bt.id,numero:1,nom:'T1',parcelle_id:pa.id,elements:[{id:'m',type:'poste_mouvant',forme:'ligne',points:[P(100,650),P(500,650)],chasseur_id:c.Mobile,chasseur_nom:'Mobile'}]});
   const t2=await ins('traques',{battue_id:bt.id,numero:2,nom:'T2',elements:[]});
   for (const [t,n,x,y,ch] of [[t1,1,200,0,null],[t1,2,300,0,c.Sud],[t1,3,400,0,null],[t1,4,300,300,c.Milieu],[t2,1,0,0,c.Seul]]) await ins('postes_traque',{traque_id:t.id,nom:'Poste '+n,...o(P(x,y)),chasseur_id:ch});
   return {bt:bt.id, jeton:(await clientSupabase.from('battues').select('jeton_lecture').eq('id',bt.id).single()).data.jeton_lecture};
 });
 await p.goto(B+`pages/consultation.html?battue=${g.bt}&jeton=${g.jeton}`); await p.waitForTimeout(700);
 // géométrie : azimuts depuis le nord, sens horaire
 const z=(poste,dangers,dec=0)=>p.evaluate(([poste,dangers,dec])=>{const la=47.35,ln=1.9,P=([x,y])=>[la+y/111320, ln+x/(111320*Math.cos(la*Math.PI/180))];
   const r=calculerZoneTir(P(poste),dec===null?[]:[[[0,0],[600,0],[600,600],[0,600]].map(P)],dangers.map(l=>l.map(P))); return r.raison||r.secteurs.map(s=>[s.debut%360,s.fin%360]).join('|');},[poste,dangers,dec]);
 const pres=(r,d,f)=>{const m=String(r).split(','); return m.length===2&&Math.abs(m[0]-d)<=2&&Math.abs(m[1]-f)<=2;};
 let r=await z([300,0],[[[200,0]],[[400,0]]]); t('ligne droite : 120° vers l\'extérieur (120 à 240) '+r, pres(r,120,240));
 r=await z([300,12],[[[200,0]],[[400,0]]]); t('poste posé 12 m trop à l\'intérieur : même zone à quelques degrés '+r, (()=>{const m=r.split(',').map(Number);return m.length===2&&m[0]>=119&&m[0]<=130&&m[1]<=241&&m[1]>=230;})());
 r=await z([300,-12],[[[200,0]],[[400,0]]]); t('poste posé 12 m trop à l\'extérieur '+r, (()=>{const m=r.split(',').map(Number);return m.length===2&&m[0]>=119&&m[1]<=241;})());
 r=await z([300,0],[[[200,0]],[[400,-100]]]); t('voisin décalé vers l\'extérieur (azimut 135) : la zone recule à 165 '+r, pres(r,165,240));
 r=await z([300,0],[[[300,-100]]]); t('danger en face (azimut 180) : deux secteurs '+r, r.split('|').length===2&&pres(r.split('|')[0],120,149)&&pres(r.split('|')[1],211,240));
 t('voisins partout : aucune zone', await z([300,0],[[[250,-80]],[[350,-80]],[[300,-100]]])==='aucune');
 t('poste au milieu de la traque : pas de zone', await z([300,300],[])==='interieur');
 t('sans contour : pas de zone', await z([300,0],[[[200,0]]],null)==='contour');
 r=await p.evaluate(()=>{const la=47.35,ln=1.9,P=([x,y])=>[la+y/111320, ln+x/(111320*Math.cos(la*Math.PI/180))]; let pire=999,n=0;
   for(let k=0;k<150;k++){const q=(a)=>a[Math.floor(Math.random()*a.length)]; const u=Math.random()*600; const po=q([[u,0],[u,600],[0,u],[600,u]]); const v=[...Array(5)].map(()=>[Math.random()*900-150,Math.random()*900-150]);
     const s=calculerZoneTir(P(po),[[[0,0],[600,0],[600,600],[0,600]].map(P)],v.map(x=>[P(x)])).secteurs;
     s.forEach(({debut,fin})=>v.forEach(([x,y])=>{const a=Math.atan2(x-po[0],y-po[1])*180/Math.PI; for(let d=debut;d<=fin;d++){const e=Math.abs(((d-a)%360+540)%360-180); pire=Math.min(pire,e); n++;}}));} return [pire,n];});
 t('150 plans au hasard : jamais à moins de 30° d\'un voisin '+r, r[0]>=29.9&&r[1]>1000);
 // page
 const tir=()=>p.innerText('#mes-postes .mon-poste-tir');
 await p.selectOption('#champ-mon-nom','Sud'); await p.waitForTimeout(200);
 t('zone affichée sur la carte, avec l\'avertissement', await p.locator('path.zone-tir').count()===1 && await p.locator('path.zone-interdite').count()===1 && /ni les maisons, ni les routes/.test(await tir()));
 t('rien ne dépasse à 390 px', await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.evaluate(()=>scrollTo(0,0)); await p.screenshot({path:S+'/z-haut.png'}); await p.locator('[data-carte]').first().click(); await p.waitForTimeout(200); await p.screenshot({path:S+'/z-carte.png'});
 for (const [n,m] of [['Milieu',/intérieur de la traque/],['Mobile',/vous vous déplacez/],['Seul',/contour de la traque/]]) { await p.selectOption('#champ-mon-nom',n); await p.waitForTimeout(100); t(n+' : raison donnée, aucune zone verte', m.test(await tir()) && /chef de ligne/.test(await tir()) && await p.locator('path.zone-tir').count()===0); }
 // base pas encore mise à jour : la fonction manque
 await p.evaluate(()=>localStorage.setItem('foret_mon_nom','Sud'));
 await p.route(/mode-demo\.js/, async r=>{const x=await r.fetch(); r.fulfill({response:x,body:(await x.text()).replace('nom === "contours_par_jeton"','false')});});
 await p.reload(); await p.waitForTimeout(700);
 t('fonction SQL absente : la page marche, sans zone', /non calculée/.test(await tir()) && await p.locator('path.zone-tir').count()===0);
 t('aucune erreur JS', errs.length===0); console.log(ok+' OK, '+ko+' FAIL', errs); await b.close();
})();
