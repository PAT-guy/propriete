// Style Registre du livret : couverture, contenu, pas de débordement, standard inchangé.
const { chromium } = require('playwright');
const B='http://localhost:8123/pages/'; let ok=0,ko=0; const t=(n,c,v)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n+(c||v===undefined?'':' : '+JSON.stringify(v)));};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1400,height:1000},serviceWorkers:'block'});
 await ctx.route(/geopf\.fr/, r=>r.abort()); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept('Mon registre'));
 const aller=async()=>{ await p.goto(B+'impression.html?demo=1&id=vit-battue&doc=livret'); await p.waitForSelector('#select-modele'); await p.waitForTimeout(1500); };
 const deb=()=>p.evaluate(async()=>{await document.fonts.ready; return detecterDebordements(document.getElementById('racine'));});
 await aller();
 t('standard par défaut', await p.inputValue('#select-modele')==='defaut' && await p.locator('.ib-entete-registre').count()===0);
 await p.selectOption('#select-modele','registre'); await p.waitForTimeout(2000);
 const c=(await p.innerText('.ib-face-contenu[data-face=page1]')).replace(/\s+/g,' ');
 t('couverture : jour, date, rendez-vous, les deux traques', /Battue du samedi/.test(c)&&/\d+ janvier 2027/.test(c)&&/Pavillon de chasse/.test(c)&&/I\. Les Grands Chênes/.test(c)&&/II\. La Pinède/.test(c), c);
 t('deux cartes en couverture', await p.locator('.ib-face-contenu[data-face=page1] .ib-carte-leaflet').count()===2);
 t('police fournie chargée', await p.evaluate(()=>[...document.fonts].some(f=>f.family.includes('EB Garamond Domaine')&&f.status==='loaded')));
 t('aucune page ne déborde', (await deb()).length===0, await deb());
 t('consignes, tableau, signaux, angle présents', await p.evaluate(()=>!!document.querySelector('[data-face=page2] .tr-titre') && !!document.querySelector('[data-face=page3] .ib-table') && !!document.querySelector('[data-face=page3] .ib-signaux') && !!document.querySelector('[data-face=page4] .ib-angle-tir')));
 t('le style fourni ne s\'écrase pas', await p.locator('#bouton-enregistrer-modele').count()===0);
 await p.click('#bouton-enregistrer-sous'); await p.waitForTimeout(1200);
 t('enregistré sous un autre nom, style gardé', await p.evaluate(()=>config.nom==='Mon registre' && config.style.titreStyle==='marge' && config.style.cartes==='teintes'));
 await p.selectOption('#select-modele','registre'); await p.waitForTimeout(800); await aller(); t('choix retenu au retour', await p.inputValue('#select-modele')==='registre');
 await p.selectOption('#select-modele','defaut'); await p.waitForTimeout(1200); t('retour au standard intact', await p.locator('.ib-entete-registre').count()===0 && await p.evaluate(()=>config.style.titreStyle==='souligne' && config.style.cartes==='couleur'));
 await p.goto(B+'impression.html?demo=1&id=vit-battue&doc=fiche'); await p.waitForSelector('#select-modele'); t('pas proposé pour la fiche de gestion', await p.locator('#select-modele option[value=registre]').count()===0);
 t('aucune erreur JS', errs.length===0, errs);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
