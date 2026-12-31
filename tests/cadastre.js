// Calque du cadastre et choix de parcelles cadastrales (le service IGN est simulé).
const { chromium } = require('playwright');
const S = process.argv[3];
const B='http://localhost:8123/pages/'; let ok=0,ko=0; const t=(n,c,v)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n+(c||v===undefined?'':' : '+JSON.stringify(v)));};
// trois carrés : AB 1 et AB 2 se touchent, AB 9 est à l'écart
const carre=(x,y,numero,contenance)=>({type:'Feature',id:'p'+numero,properties:{idu:'41001000AB000'+numero,section:'AB',numero:'000'+numero,contenance,nom_com:'Neuvy'},
  geometry:{type:'MultiPolygon',coordinates:[[[[x,y],[x+0.002,y],[x+0.002,y+0.002],[x,y+0.002],[x,y]]]]}});
const P=[carre(1.536,47.576,1,30000),carre(1.538,47.576,2,20000),carre(1.543,47.580,9,10000),carre(1.5402,47.576,3,10000)];   // AB 3 : à 15 m d'AB 2, de l'autre côté d'un chemin
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
 let tuiles=0, panne=false;
 await ctx.route(/geopf\.fr/, r=>{const u=new URL(r.request().url()); if(u.pathname.startsWith('/wfs')){ if(panne) return r.abort(); return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({features:P})});} if(u.searchParams.get('LAYER')==='CADASTRALPARCELS.PARCELLAIRE_EXPRESS') tuiles++; r.abort();});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const aller=async(u,s)=>{ await p.goto(B+u); await p.waitForSelector(s); await p.waitForTimeout(700); };
 const toucher=async(lat,lng)=>{ await p.evaluate(([a,o])=>carteParcelles.fire('click',{latlng:L.latLng(a,o)}),[lat,lng]); await p.waitForTimeout(300); };
 const resume=()=>p.innerText('#resume-choix-cadastre');
 await aller('parcelles.html?demo=1','.case-cadastre');
 t('cadastre masqué par défaut', tuiles===0 && !(await p.isChecked('.case-cadastre input')));
 await p.check('.case-cadastre input'); await p.waitForTimeout(500); t('case cochée : le calque se charge', tuiles>0, tuiles);
 await p.click('#bouton-fond-satellite'); t('il reste sur la photo aérienne', await p.evaluate(()=>carteParcelles.hasLayer(carteParcelles._cadastre.calque)));
 await aller('equipements.html','.case-cadastre'); t('choix retenu sur les autres cartes', await p.isChecked('.case-cadastre input'));
 await aller('parcelles.html','.case-cadastre');
 const n0=await p.evaluate(async()=>(await clientSupabase.from('parcelles').select()).data.length);
 await p.click('#bouton-choisir-cadastre'); await p.waitForTimeout(400);
 t('rien à créer sans choix', await p.isDisabled('#barre-choix-cadastre button:has-text("Créer une parcelle")'));
 await toucher(47.577,1.537); await toucher(47.581,1.544); t('deux parcelles choisies', /2 parcelle\(s\) : AB 1, AB 9, soit 4/.test(await resume()), await resume());
 await p.click('#barre-choix-cadastre button:has-text("Créer une parcelle")'); t('blocs éloignés refusés', /2 blocs distants de plus de 30 m/.test(await resume()), await resume());
 await toucher(47.581,1.544); await toucher(47.577,1.539); t('retrait puis voisine', /AB 1, AB 2, soit 5/.test(await resume()), await resume());
 panne=true; await toucher(47.590,1.550); t('panne du cadastre dite', /injoignable/.test(await resume())); panne=false;
 await p.click('#barre-choix-cadastre button:has-text("Préparer une battue")'); await p.waitForSelector('#modale-parcelle.ouverte');
 t('fiche remplie', await p.inputValue('#champ-surface-parcelle')==='5.00' && (await p.inputValue('#champ-reference-parcelle'))==='Neuvy AB 0001, Neuvy AB 0002' && await p.inputValue('#champ-commune-parcelle')==='Neuvy');
 await p.fill('#champ-nom-parcelle','Bois du cadastre'); await p.click('#formulaire-parcelle button[type=submit]');
 await p.waitForURL(/battues\.html/); await p.waitForSelector('#modale-battue.ouverte');
 const r=await p.evaluate(async()=>{const l=(await clientSupabase.from('parcelles').select()).data; const x=l.find(q=>q.nom==='Bois du cadastre'); return {n:l.length,id:x.id,c:x.contour,v:document.getElementById('champ-parcelle-battue').value};});
 const lngs=r.c.map(q=>q[1]); t('une seule parcelle, contour réuni', r.n===n0+1 && Math.min(...lngs)===1.536 && Math.max(...lngs)===1.54 && !r.c.some(q=>q[1]===1.538&&q[0]>47.5761&&q[0]<47.5779), r.c);
 t('battue ouverte sur cette parcelle', r.v===r.id);
 await aller('parcelles.html','.case-cadastre'); await p.click('#bouton-choisir-cadastre'); await toucher(47.577,1.539); await toucher(47.577,1.541);
 await p.click('#barre-choix-cadastre button:has-text("Créer une parcelle")'); await p.waitForSelector('#modale-parcelle.ouverte');
 t('chemin franchi : signalé, surface sans le chemin', /séparées par un chemin/.test(await p.innerText('#message-modale-parcelle')) && await p.inputValue('#champ-surface-parcelle')==='3.00', await p.innerText('#message-modale-parcelle'));
 const c=await p.evaluate(()=>contourEnAttenteCreation); const x=c.map(q=>q[1]); t('un seul contour des deux côtés', Math.abs(Math.min(...x)-1.538)<1e-6 && Math.abs(Math.max(...x)-1.5422)<1e-6 && c.length<20, c);
 await p.setViewportSize({width:390,height:844}); await aller('parcelles.html','.case-cadastre'); await p.click('#bouton-choisir-cadastre'); await toucher(47.577,1.537);
 const d=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth); t('390 px : rien ne dépasse', d<=0, d); await p.screenshot({path:S+'/cad-tel.png'});
 t('aucune erreur JS', errs.length===0, errs);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
