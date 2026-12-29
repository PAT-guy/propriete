// Habillage Terrain : présent partout, rien ne dépasse, et le nom du domaine en tête des pages.
const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules', S = process.argv[3];
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
const pages=['battues.html?','plan-battue.html?id=vit-battue&','chasse.html?','parcelles.html?','travaux.html?','sauvegarde.html?','aide.html?','domaine.html?','echange.html?','saisie.html?id=vit-battue&','consultation.html?battue=vit-battue&jeton=de300000-0000-4000-8000-000000000001&','impression.html?id=vit-battue&doc=livret&'];
(async()=>{
 const b=await chromium.launch(); const errs=[];
 const ouvrir=async(w)=>{ const ctx=await b.newContext({viewport:{width:w,height:844},serviceWorkers:'block'});
  await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();}); await ctx.route(/geopf\.fr/, r=>r.abort());
  const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept()); return p; };
 await Promise.all([360,390,1360].map(async w=>{ const p=await ouvrir(w); const mal=[];
  for(const u of [...pages.map(x=>'pages/'+x+'demo=1'),'demo.html','index.html?demo=0']){ await p.goto(B+u); await p.waitForTimeout(600);
   const r=await p.evaluate(()=>({l:document.documentElement.scrollWidth-innerWidth,f:[...document.styleSheets].some(s=>/terrain\.css/.test(s.href||'')),n:[...document.querySelectorAll('nav.navigation a, .barre-haut a, .barre-haut button, .barre-plan .bouton')].filter(e=>{const c=e.getBoundingClientRect();return c.width&&(c.right>innerWidth+1||c.left<-1||e.scrollWidth>e.clientWidth+1);}).map(e=>e.textContent.trim())}));
   if(r.l>0||!r.f||r.n.length) mal.push(u.split('?')[0]+JSON.stringify(r)); if(w!==360) await p.screenshot({path:`${S}/t-${w}-${u.replace(/^pages\//,'').split('.')[0]}.png`}); }
  t(`${w} px : habillé partout, rien ne dépasse`, !mal.length); if(mal.length) console.log(mal.join('\n')); await p.context().close(); }));
 const p=await ouvrir(1360);
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(400);
 t('sans identité : Forêt & Chasse', (await p.innerText('.barre-haut .titre')).trim()==='Forêt & Chasse');
 await p.goto(B+'pages/domaine.html'); await p.waitForTimeout(400); await p.fill('#champ-nom-domaine','La <i>Brande</i>'); await p.click('#formulaire-domaine button[type=submit]'); await p.waitForTimeout(300);
 t('nom saisi : en tête aussitôt, texte tel quel', (await p.innerText('.barre-haut .titre')).trim()==='La <i>Brande</i>');
 await p.goto(B+'pages/travaux.html'); await p.waitForTimeout(400);
 t('et sur les autres pages', (await p.innerText('.barre-haut .titre')).trim()==='La <i>Brande</i>');
 await p.evaluate(async()=>{ await clientSupabase.from('chantiers').insert({titre:'Coupe',type_travaux:'Coupe',statut:'Terminé',date_fin_reelle:'2020-01-15'}); await chargerChantiers(); });
 const lire=()=>p.evaluate(async()=>(await clientSupabase.from('chantiers').select()).data.find(c=>c.titre==='Coupe').date_fin_reelle);
 const enregistrer=async(statut)=>{ await p.click('tr:has-text("Coupe") button:has-text("Modifier")'); await p.selectOption('#champ-statut-chantier',statut); await p.click('#formulaire-chantier button[type=submit]'); await p.waitForTimeout(300); };
 await enregistrer('Terminé'); t('chantier terminé rouvert puis enregistré : sa date de fin ne bouge pas', await lire()==='2020-01-15');
 await enregistrer('En cours'); t('chantier repris : plus de date de fin', await lire()===null);
 await enregistrer('Terminé'); t('de nouveau terminé : date du jour', await lire()===new Date().toLocaleDateString('sv-SE'));
 t('aucune erreur JS', errs.length===0); if(errs.length) console.log(errs);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
