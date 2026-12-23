const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet-draw@1.0.4/dist/leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet-draw@1.0.4/dist/leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const errs=[];
const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1400,height:950}}); const p=await ctx.newPage();
 p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(500);
 const bt = await p.evaluate(async()=>(await clientSupabase.from('battues').insert({date_battue:'2099-12-21',secteur:'Test'}).select().single()).data.id);
 await p.goto(B+'pages/impression.html?id='+bt+'&doc=livret'); await p.waitForTimeout(1200);

 t("proposé dans la liste des blocs à ajouter", (await p.locator('#panneau [data-ajouter=page1]').allTextContents()).some(x=>x.includes('Angle de tir')));
 await p.click('[data-onglet-panneau=contenu]'); await p.click('#panneau [data-ajout=page1] summary');
 await p.click('#panneau [data-ajouter=page1][data-bloc=angle_tir]'); await p.waitForTimeout(500);

 const carton = () => p.locator('.ib-face-contenu[data-face=page1]').first();
 t('schéma affiché par défaut (titre, texte de la consigne)', (await carton().innerText()).includes('ANGLE DE TIR') || (await carton().innerText()).toUpperCase().includes('ANGLE DE TIR'));
 t("le texte de la consigne par défaut s'affiche", (await carton().innerText()).includes('30°') && (await carton().innerText()).includes('5 pas'));
 t('le schéma (svg) est bien dessiné', await carton().locator('.ib-angle-tir-svg').count()===1);

 // géométrie : 30° (à 2° près) entre chaque limite de la zone et le voisin (à gauche) ou le danger (34°, à droite)
 const angles = await carton().locator('.zone-tir').evaluate(e=>{const q=e.getAttribute('points').split(/[ ,]+/).map(Number); const a=(x,y)=>Math.atan2(q[1]-y,x-q[0])*180/Math.PI; return [180-a(q[2],q[3]), a(q[6],q[7])-34];});
 t('zone de tir à 30° du voisin et à 30° du danger', angles.every(a=>a>=30&&a<32));
 // une ancienne mise en page titrée « Battue » passe à la date ; un titre choisi reste
 const titres = await p.evaluate(()=>['Battue','Mon titre'].map(x=>normaliserConfig({faces:{recto:[{bloc:'entete',options:{titre:x}}]}},'fiche').faces.recto[0].options.titre));
 t('ancien titre « Battue » remplacé par la date, titre personnel gardé', titres.join()==='{date},Mon titre');
 t('titre : la date avec une majuscule', (await carton().locator('.ib-titre').innerText()).startsWith('Lundi 21'));
 t('aucune césure dans le texte justifié', await p.evaluate(()=>styleTexte({}).includes('hyphens:none')));

 // titre et texte personnalisables, comme les autres blocs
 // un bloc qu'on vient d'ajouter est déjà déplié : pas besoin de cliquer pour l'ouvrir
 const bloc = p.locator('#panneau .ib-bloc-edit',{hasText:'Angle de tir'}).first();
 t('bloc ajouté : déjà déplié', (await bloc.getAttribute('class')).includes('ouvert'));
 await bloc.locator('input[data-opt=titre]').fill('Sécurité : angle de tir'); await p.waitForTimeout(400);
 await bloc.locator('textarea[data-opt=texte]').fill('Consigne du club : 40° minimum.'); await p.waitForTimeout(400);
 t('titre personnalisé répercuté', (await carton().innerText()).toUpperCase().includes('SÉCURITÉ : ANGLE DE TIR'));
 t('texte personnalisé répercuté', (await carton().innerText()).includes('40°'));

 // texte vidé : le schéma reste, sans légende
 await bloc.locator('textarea[data-opt=texte]').fill(''); await p.waitForTimeout(400);
 t('texte vidé : plus de légende, le schéma reste', !(await carton().innerText()).includes('40°') && await carton().locator('.ib-angle-tir-svg').count()===1);

 // décocher le bloc : il disparaît du rendu
 await bloc.locator('input[data-actif]').uncheck(); await p.waitForTimeout(400);
 t('bloc décoché : plus affiché', await carton().locator('.ib-angle-tir-svg').count()===0);

 t('aucune erreur JS', errs.length===0); console.log(errs);
 await b.close();
 console.log(`${ok} OK, ${ko} FAIL`);
 process.exit(ko>0?1:0);
})();
