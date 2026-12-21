const { chromium } = require('playwright');
const fs = require('fs');
const L = process.argv[2] + '/node_modules';
const map = {'leaflet@1.9.4/dist/leaflet.js':L+'/leaflet/dist/leaflet.js','leaflet@1.9.4/dist/leaflet.css':L+'/leaflet/dist/leaflet.css','@supabase/supabase-js@2':L+'/@supabase/supabase-js/dist/umd/supabase.js'};
const B='http://localhost:8123/'; let ok=0,ko=0;
const t=(n,c)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);};
const configPath='/home/user/propriete/js/config.js';
const configReel=fs.readFileSync(configPath,'utf8');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:800,height:700}}); const p=await ctx.newPage();
 const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await ctx.route(/unpkg\.com/, r=>{const u=r.request().url();const k=Object.keys(map).find(k=>u.includes(k));k?r.fulfill({path:map[k]}):r.abort();});
 await ctx.route(/geopf\.fr/, r=>r.abort());

 // Mode « réel » simulé (ni VOTRE-PROJET ni VOTRE_CLE) : pas de connexion réseau tentée, juste la page de connexion.
 fs.writeFileSync(configPath, `const CONFIG_SUPABASE_URL = "https://exemple-test.supabase.co";\nconst CONFIG_SUPABASE_ANON_KEY = "cle-de-test";\nconst CONFIG_COMPTE_EMAIL = "chasse@monassociation.fr";\n`);
 await p.goto(B+'index.html'); await p.waitForTimeout(400);
 t('champ email caché (plus demandé à la personne)', await p.evaluate(()=>getComputedStyle(document.getElementById('champ-email')).display==='none'));
 t('un seul champ visible : le mot de passe', (await p.locator('#formulaire-connexion input:visible').count())===1);
 t('email prérempli avec CONFIG_COMPTE_EMAIL', await p.inputValue('#champ-email')==='chasse@monassociation.fr');
 t('focus logique sur le mot de passe (pas d\u0027email à remplir)', await p.evaluate(()=>document.getElementById('champ-mot-de-passe').required===true));

 // Mode démonstration : le mot de passe de démo reste préaffiché comme avant.
 fs.writeFileSync(configPath, configReel.includes('VOTRE-PROJET') ? configReel : `const CONFIG_SUPABASE_URL = "https://VOTRE-PROJET.supabase.co";\nconst CONFIG_SUPABASE_ANON_KEY = "VOTRE_CLE_ANON_PUBLIQUE";\n`);
 await p.goto(B+'index.html'); await p.waitForTimeout(400);
 t('mode démonstration : email de démo prérempli', await p.inputValue('#champ-email')==='demo@foret.local');
 t('mode démonstration : mot de passe de démo préaffiché', await p.inputValue('#champ-mot-de-passe')==='demo');

 t('aucune erreur JS', errs.length===0);
 console.log(ok+' OK, '+ko+' FAIL', errs);
 fs.writeFileSync(configPath, configReel);
 await b.close();
})();
