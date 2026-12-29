// Habillages proposés : complets au téléphone et à l'ordinateur, et sans effet sur le vrai site.
const { chromium } = require('playwright');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','leaflet.draw.js':L+'/leaflet-draw/dist/leaflet.draw.js','leaflet.draw.css':L+'/leaflet-draw/dist/leaflet.draw.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0; const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
const pages=['battues.html?','plan-battue.html?id=vit-battue&','chasse.html?','parcelles.html?','travaux.html?','sauvegarde.html?','aide.html?','domaine.html?','saisie.html?id=vit-battue&','consultation.html?battue=vit-battue&jeton=de300000-0000-4000-8000-000000000001&','impression.html?id=vit-battue&doc=livret&'];
(async()=>{
 const b=await chromium.launch(); const errs=[];
 const ouvrir=async(w)=>{ const ctx=await b.newContext({viewport:{width:w,height:844},serviceWorkers:'block'});
  await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();}); await ctx.route(/geopf\.fr/, r=>r.abort());
  const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); return p; };
 await Promise.all(['carnet','terrain','bureau'].map(async d=>{ for(const w of [360,390,1360]){ const p=await ouvrir(w); const mal=[];
  for(const u of pages){ await p.goto(B+'pages/'+u+'demo=1&design='+d); await p.waitForTimeout(600);
   const r=await p.evaluate(()=>({l:document.documentElement.scrollWidth-innerWidth,f:[...document.styleSheets].some(s=>/designs\//.test(s.href||'')),n:[...document.querySelectorAll('nav.navigation a, .barre-haut a, .barre-haut button, .barre-plan .bouton')].filter(e=>{const c=e.getBoundingClientRect();return c.width&&(c.right>innerWidth+1||c.left<-1||e.scrollWidth>e.clientWidth+1);}).map(e=>e.textContent.trim())}));
   if(r.l>0||!r.f||r.n.length) mal.push(u.split('?')[0]+JSON.stringify(r)); }
  t(`${d}, ${w} px : rien ne dépasse`, !mal.length); if(mal.length) console.log(mal.join('\n')); await p.context().close(); } }));
 const p=await ouvrir(1360);
 await p.goto(B+'pages/battues.html?demo=1&design=terrain'); await p.waitForTimeout(500);
 await p.click('#bandeau-vitrine a:has-text("Carnet")'); await p.waitForTimeout(500);
 t('le bandeau change de design', await p.evaluate(()=>DESIGN_VITRINE)==='carnet');
 t('nom du domaine en tête', /Trois Étangs/.test(await p.innerText('.barre-haut .titre')));
 await p.goto(B+'pages/battues.html?design=inconnu'); await p.waitForTimeout(400);
 t('design inconnu : habillage habituel', await p.evaluate(()=>DESIGN_VITRINE)===null);
 await p.goto(B+'index.html?demo=0&design=terrain'); await p.waitForTimeout(400);
 t('hors démonstration : aucun effet', await p.evaluate(()=>DESIGN_VITRINE===null && ![...document.styleSheets].some(s=>/designs\//.test(s.href||''))));
 t('aucune erreur JS', errs.length===0); if(errs.length) console.log(errs);
 console.log(ok+' OK, '+ko+' FAIL'); await b.close();
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1)});
