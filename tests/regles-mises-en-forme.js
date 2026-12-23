const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const errs=[]; const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1500,height:1000},deviceScaleFactor:2}); const p=await ctx.newPage();
 p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());
 await p.goto(B+'index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/pages/battues.html'); await p.waitForTimeout(500);
 t('gras, souligné, rouge, titre, puce', await p.evaluate(()=>htmlTexteRiche('# T\n- a **b** __c__ !!d!!')==='<div class="tr-titre">T</div><div class="tr-puce">a <strong>b</strong> <u>c</u> <strong class="tr-rouge">d</strong></div>'));
 t('HTML saisi : échappé', await p.evaluate(()=>!htmlTexteRiche('**<img src=x onerror=alert(1)>**').includes('<img')));
 t('ligne à remplir « ______ » : intacte', await p.evaluate(()=>htmlTexteRiche('Nom ________ Date ______')==='<div>Nom ________ Date ______</div>'));
 t('ancien texte type : remplacé ; texte personnel : gardé', await p.evaluate(()=>reglesAJour(ANCIEN_MODELE_REGLES.replace(/\n/g,'\r\n'))===MODELE_REGLES_SECURITE && reglesAJour('- Ma règle')==='- Ma règle' && reglesAJour(null)===null));
 const id=await p.evaluate(async()=>{const c=(await clientSupabase.from('battues').insert({date_battue:'2099-11-29',secteur:'Test',regles_securite:ANCIEN_MODELE_REGLES}).select().single()).data.id; await clientSupabase.from('traques').insert({battue_id:c,numero:1,nom:'T1',elements:[]}); return c;});
 // formulaire : boutons et aperçu
 await p.reload(); await p.waitForTimeout(800); await p.evaluate((i)=>ouvrirModificationBattue(i),id); await p.waitForTimeout(400);
 const champ=p.locator('#champ-securite-battue');
 await champ.fill('Bien viser'); await champ.evaluate(e=>e.setSelectionRange(0,4)); await p.click('.barre-mise-en-forme >> text=Gras');
 t('bouton Gras : entoure la sélection', (await champ.inputValue())==='**Bien** viser');
 await p.click('.barre-mise-en-forme >> text=Gras'); t('second clic : retire le gras', (await champ.inputValue())==='Bien viser');
 await p.click('.barre-mise-en-forme >> text=Titre'); t('bouton Titre', (await champ.inputValue())==='# Bien viser');
 await p.locator('.apercu-regles summary').click(); await p.waitForTimeout(200);
 t('aperçu affiché', await p.locator('#apercu-securite-battue .tr-titre').count()===1);
 await p.evaluate(()=>{const c=document.getElementById('champ-securite-battue'); c.value=MODELE_REGLES_SECURITE; c.dispatchEvent(new Event('input'));}); await p.locator('.apercu-regles').scrollIntoViewIfNeeded(); await p.screenshot({path:process.argv[3]+'/regles-form.png'});
 // livret
 await p.goto(B+'pages/impression.html?id='+id+'&doc=livret'); await p.waitForTimeout(1500);
 const p2=p.locator('.ib-face-contenu[data-face=page2]');
 t('livret : rubriques, interdictions en rouge', await p2.locator('.tr-titre').count()===6 && await p2.locator('.tr-rouge').count()>=5 && await p2.locator('u').count()>=5);
 t('livret standard : aucun débordement', !(await p.locator('#alerte-debordement').isVisible()));
 // disposition avec le schéma sous les règles, texte 10 % plus large (polices des autres appareils)
 await p.evaluate(()=>{config.faces.page3=config.faces.page3.filter(x=>x.bloc!=='angle_tir'); config.faces.page2.push(nouveauBloc('angle_tir',{options:{titre:'',texte:''}})); config.faces.page2[0].options.taillePolice=11.5; rendreApercu();}); await p.waitForTimeout(700);
 const h=await p.locator('.ib-angle-tir-svg').evaluate(e=>e.getBoundingClientRect().height/document.querySelector('.ib-demi').getBoundingClientRect().height*210);
 await p2.screenshot({path:process.argv[3]+'/regles-angle.png'});
 t('schéma sous les règles : rétrécit au lieu d\'être coupé ('+h.toFixed(0)+' mm)', h>=30 && !(await p.locator('#alerte-debordement').isVisible()));
 t('constructions ou routes : texte type et battues déjà enregistrées', await p.evaluate((a)=>MODELE_REGLES_SECURITE.includes('constructions ou des routes.') && reglesAJour('- À moi\n'+a+'\n- Fin')==='- À moi\n- !!Tirer en direction des constructions ou des routes.!!\n- Fin' && reglesAJour(MODELE_REGLES_SECURITE)===MODELE_REGLES_SECURITE && reglesAJour(null)===null,'- !!Tirer en direction des constructions.!!'));
 t('aucune erreur JS', errs.length===0); console.log(errs); console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})();
