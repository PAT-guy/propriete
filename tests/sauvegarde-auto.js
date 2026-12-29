// Sauvegarde automatique : fausse base, pagination, refus des copies vides, et fichier rouvert par le site.
const http=require('http'), fs=require('fs'), path=require('path'); const {execFile}=require('child_process'); const { chromium } = require('playwright');
const R=path.join(__dirname,'..'), F=path.join(process.argv[3],'auto.json'); let ok=0,ko=0; const t=(n,c,v)=>{(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n+(c||v===undefined?'':' : '+JSON.stringify(v)));};
let vide=false; const lues=new Set();
const srv=http.createServer((q,r)=>{ const u=new URL(q.url,'http://x'); let corps=''; q.on('data',d=>corps+=d); q.on('end',()=>{ const rep=(c,o)=>{r.writeHead(c,{'Content-Type':'application/json'});r.end(JSON.stringify(o));};
 if(u.pathname==='/auth/v1/token') return JSON.parse(corps).password==='bon'?rep(200,{access_token:'jeton'}):rep(400,{});
 if(q.headers.authorization!=='Bearer jeton') return rep(200,[]);
 const table=u.pathname.split('/').pop(); lues.add(table); const n=vide?0:table==='chasseurs'?2300:0, d=Number(u.searchParams.get('offset'));
 rep(200,Array.from({length:Math.max(0,Math.min(1000,n-d))},(_,i)=>({id:`c${d+i}`,nom:`N${d+i}`,actif:true}))); }); });
srv.listen(0,async()=>{ const base='http://127.0.0.1:'+srv.address().port;
 const lancer=(mdp)=>new Promise(f=>execFile('node',[R+'/outils/sauvegarde.mjs',F],{env:{...process.env,ADRESSE_BASE:base,MOT_DE_PASSE_SITE:mdp}},(e,out,err)=>f({code:e?e.code:0,texte:out+err})));
 let r=await lancer('bon'); const s=r.code?null:JSON.parse(fs.readFileSync(F)); t('copie faite, au-delà de 1000 lignes', s&&s.tables.chasseurs.length===2300&&new Set(s.tables.chasseurs.map(x=>x.id)).size===2300, r);
 const attendues=[...fs.readFileSync(R+'/schema.sql','utf8').matchAll(/create table if not exists ([a-z_]+)/g)].map(m=>m[1]); t('toutes les tables du schéma sont copiées', attendues.every(x=>lues.has(x)), attendues.filter(x=>!lues.has(x)));
 r=await lancer('faux'); t('mauvais mot de passe : échec signalé, sans l\'afficher', r.code===1&&!r.texte.includes('faux'), r); r=await lancer(''); t('secret absent : échec', r.code===1);
 vide=true; r=await lancer('bon'); t('base vide : refusée', r.code===1&&/refusée/.test(r.texte), r);
 const y=fs.readFileSync(R+'/.github/workflows/sauvegarde.yml','utf8'); t('dépôt public : aucune étape de copie', (y.match(/if: steps\.depot\.outputs\.prive == 'true'/g)||[]).length===3&&(y.match(/uses:|node outils/g)||[]).length===3);
 const b=await chromium.launch(), p=await b.newPage(); p.on('dialog',d=>d.accept()); await p.goto('http://localhost:8123/index.html'); await p.click('button[type=submit]'); await p.waitForURL('**/battues.html'); await p.goto('http://localhost:8123/pages/sauvegarde.html'); await p.waitForTimeout(400);
 await p.setInputFiles('#champ-fichier',F); await p.waitForTimeout(500); t('le site rouvre ce fichier', /2300 éléments/.test(await p.innerText('#resume-fichier'))); await p.check('input[value=ajouter]'); await p.click('#bouton-restaurer'); await p.waitForFunction(()=>/ajoutés/.test(document.getElementById('message-restauration').textContent)); t('et le restaure', await p.evaluate(async()=>(await clientSupabase.from('chasseurs').select()).data.length)===2300);
 await b.close(); srv.close(); console.log(ok+' OK, '+ko+' FAIL'); });
