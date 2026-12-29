// Sécurité : aucune page ne laisse passer du code étranger, et aucune saisie ne devient du HTML.
const { chromium } = require('playwright'); const fs=require('fs'), path=require('path');
const S = process.argv[3], R=path.join(__dirname,'..');
const B='http://localhost:8123/'; let ok=0,ko=0; const t=(n,c,v)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n+(c||v===undefined?'':' : '+JSON.stringify(v).slice(0,1500)));};
const html=[...fs.readdirSync(R).filter(f=>f.endsWith('.html')),...fs.readdirSync(R+'/pages').map(f=>'pages/'+f)];
const lire=(f)=>fs.readFileSync(R+'/'+f,'utf8');
t('la règle autorise la base de config.js', lire('js/config.js').includes('VOTRE-PROJET') || html.every(f=>lire(f).includes('connect-src \'self\' '+lire('js/config.js').match(/CONFIG_SUPABASE_URL = "([^"]+)"/)[1]+' ')));
t('règle de sécurité identique et stricte sur toutes les pages', new Set(html.map(f=>(lire(f).match(/Content-Security-Policy" content="([^"]+)"/)||[])[1])).size===1 && /script-src 'self';/.test(lire('index.html')));
t('aucun code dans les pages', !html.some(f=>/<script>|<script [^>]*>\s*\S|\son[a-z]+="/.test(lire(f).replace(/<script src="[^"]+"><\/script>/g,''))));
t('aucun fichier chargé ailleurs que sur le site', !html.some(f=>/(src|href)="https?:[^"]*\.(js|css)/.test(lire(f))));
const sources=fs.readdirSync(R+'/js').map(f=>lire('js/'+f)).join('\n');
const actions=[...(sources+html.map(lire).join('\n')).matchAll(/data-(?:clic|change|saisie)="([A-Za-z]\w*)\(/g)].map(m=>m[1]);
t(`${new Set(actions).size} actions, toutes définies`, actions.length>80 && actions.every(a=>new RegExp('function '+a+'\\b').test(sources)), actions.filter(a=>!new RegExp('function '+a+'\\b').test(sources)));
const pages=['battues.html','chasse.html','parcelles.html','travaux.html','sauvegarde.html','aide.html','domaine.html','echange.html','plan-battue.html?id=vit-battue','saisie.html?id=vit-battue','saisie.html?id=vit-passee','consultation.html?battue=vit-battue&jeton=de300000-0000-4000-8000-000000000001','impression.html?id=vit-battue&doc=livret','impression.html?id=vit-battue&doc=fiche'];
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1360,height:1000},serviceWorkers:'block'});
 const ext=new Set(); await ctx.route(u=>u.origin!=='http://localhost:8123', r=>{ext.add(new URL(r.request().url()).hostname); r.abort();});
 const refus=[], errs=[]; await ctx.exposeFunction('__refus',(x)=>refus.push(x));
 await ctx.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>window.__refus(location.pathname+' '+e.violatedDirective+' '+e.blockedURI+' '+e.sourceFile+':'+e.lineNumber)));
 const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(p.url()+' '+e.message)); let dial=[]; p.on('dialog',d=>{dial.push(d.message());d.dismiss();});
 await p.goto(B+'pages/battues.html?demo=1'); await p.waitForSelector('.actions-battue');
 for(const u of [...pages.map(x=>'pages/'+x),'chantier-impression.html?id=vit-chantier1','demo.html']){ await p.goto(B+u); await p.waitForTimeout(450); }
 t('usage normal : aucune fonction bloquée par la règle', refus.length===0, refus);
 t('usage normal : aucun service imprévu contacté', [...ext].every(h=>h==='data.geopf.fr'), [...ext]);

 // Tous les textes de la base deviennent des tentatives d'injection
 await p.goto(B+'pages/battues.html'); await p.waitForTimeout(300);
 const nb=await p.evaluate(()=>{ const d=chargerDonneesDemo(); let n=0;
  const mal=(v)=>{n++;return v+`"'><b class="intrus">x</b><img class="intrus" src="x" onerror="window.__touche=1">`;};
  const garde=/^(id|.*_id|cle|type|forme|statut|jeton.*|created_at|date.*|saison|heure_rdv|assurance_validite|permis_validation_saison|sexe|blason|lat|lng)$/;
  const parcours=(o)=>{ for(const k of Object.keys(o)){ if(garde.test(k)) continue; if(typeof o[k]==='string') o[k]=mal(o[k]); else if(o[k]&&typeof o[k]==='object') parcours(o[k]); } };
  for(const k of Object.keys(d)) if(Array.isArray(d[k])&&k!=='modeles_impression') d[k].forEach(parcours);
  d.modeles_impression.push({id:'mal',type:'livret',nom:mal('Perso'),created_at:'2030',config:{version:1,type:'livret',nom:mal('Perso'),style:{palette:mal('sologne'),police:mal('serif'),fond:mal('blanc'),cadreStyle:mal('double'),couleursPerso:{principale:mal('#000'),accent:mal('#000')}},faces:{couverture:[{bloc:'entete',uid:mal('u1'),options:{titre:mal('T'),style:mal('bandeau')}},{bloc:'texte',uid:'u2',options:{titre:mal('T'),texte:mal('T'),taille:mal('3'),alignement:mal('centre')}},{bloc:'photo',uid:'u3',options:{image:mal('x'),legende:mal('L')}}]}}});
  sauvegarderDonneesDemo(d); return n; });
 t(`${nb} textes piégés`, nb>150, nb);
 refus.length=0; const intrus=[]; const verifier=async(ou)=>{ const n=await p.evaluate(()=>[...document.querySelectorAll('.intrus')].map(e=>e.parentElement&&e.parentElement.outerHTML.slice(0,160)).slice(0,2)); if(n.length) intrus.push([ou,n]); };
 for(const u of [...pages.map(x=>'pages/'+x),'chantier-impression.html?id=vit-chantier1']){ await p.goto(B+u); await p.waitForTimeout(500); await verifier(u);
  const nom=u.split('/').pop().split('.')[0];
  const faire={battues:["ouvrirModificationBattue('vit-battue')","ouvrirNouvelleBattue()","ouvrirCategories(()=>{})"],chasse:["ouvrirModificationPrelevement('vit-prel0')","ouvrirModificationChasseur('vit-ch1')","ouvrirModificationPlan('vit-plan0')","chargerBilan()"],travaux:["ouvrirModificationChantier('vit-chantier1')"],parcelles:["selectionnerParcelle('vit-p1')"],saisie:["ouvrirDetail('vit-prel0')","ouvrirEchange()"],'plan-battue':["ouvrirBibliothequePostes()"]}[nom]||[];
  for(const f of faire){ await p.evaluate(f).catch(()=>{}); await p.waitForTimeout(250); await verifier(nom+' '+f); }
  if(nom==='impression'){ const v=await p.evaluate(()=>{const s=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='mal')); if(!s) return false; s.value='mal'; s.dispatchEvent(new Event('change',{bubbles:true})); return true;}); await p.waitForTimeout(600); await verifier(u+' mise en page piégée '+v); if(/livret/.test(u)) t('mise en page piégée appliquée',v); }
  if(nom==='consultation'){ await p.evaluate(()=>{const s=document.querySelector('select'); s.selectedIndex=1; s.dispatchEvent(new Event('change',{bubbles:true}));}); await p.waitForTimeout(300); await verifier('consultation poste'); }
  if(nom==='plan-battue'){ await p.evaluate(()=>fermerModale('modale-bibliotheque')); for(const x of await p.$$('.pastille-traque')) { await x.click({timeout:2000}).catch(()=>{}); await p.waitForTimeout(200); await verifier('plan pastille'); } }
 }
 t('aucun texte saisi ne devient du HTML', intrus.length===0, intrus);
 t('aucun code injecté exécuté', refus.filter(r=>/script/.test(r)).length===0, refus);
 // Deuxième barrière : même un défaut d'échappement n'exécuterait rien
 await p.goto(B+'pages/battues.html'); refus.length=0;
 await p.evaluate(()=>{ document.body.insertAdjacentHTML('beforeend','<img src="absent" onerror="window.__pris=1"><a id="lienjs" href="javascript:window.__pris=2">x</a>'); const s=document.createElement('script'); s.textContent='window.__pris=3'; document.body.append(s); document.getElementById('lienjs').click(); }); await p.waitForTimeout(400);
 t('code glissé dans une page : refusé par le navigateur', await p.evaluate(()=>window.__pris===undefined) && refus.length>=3, refus);
 const parti=await p.evaluate(()=>fetch('https://example.org/vol',{method:'POST',body:'x'}).then(()=>true,()=>false)); await p.waitForTimeout(200);
 t('envoi vers un site inconnu : refusé', !parti && refus.some(r=>/connect-src/.test(r)), refus);
 errs.length=0; await p.evaluate(()=>{ document.body.insertAdjacentHTML('beforeend','<button id="nat" data-clic="alert(\'x\')">x</button>'); document.getElementById('nat').click(); }); await p.waitForTimeout(150);
 t('une action ne peut pas appeler une fonction du navigateur', !dial.includes('x') && errs.some(e=>/Action inconnue/.test(e)));
 await p.goto(B+'pages/saisie.html?id=vit-battue').catch(()=>{});
 // Le site refuse d'être affiché dans un autre
 await ctx.route(B+'piege.html', r=>r.fulfill({contentType:'text/html',body:`<iframe src="${B}pages/aide.html" width=900 height=600></iframe>`})); await p.goto(B+'piege.html'); await p.waitForTimeout(700);
 t('page vide dans un cadre étranger', !(await p.frames()[1].evaluate(()=>document.documentElement.innerText||'')).trim());
 const cles=await (async()=>{ await p.goto(B+'index.html?demo=0'); await p.waitForTimeout(300); await p.click('button[type=submit]'); await p.waitForURL('**/battues.html'); await p.evaluate(()=>{localStorage.setItem('foret_saisie_donnees_x','{}');localStorage.setItem('foret_file_test','gardé');}); await p.click('[data-clic="deconnexion()"]'); await p.waitForURL('**/index.html'); return p.evaluate(()=>Object.keys(localStorage)); })();
 t('déconnexion : la copie des chasseurs est effacée', !cles.some(k=>k.startsWith('foret_saisie_donnees_')) && cles.includes('foret_file_test'), cles);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
