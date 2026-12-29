// Ce qui trahit un texte ou une interface générés ne doit pas revenir : émojis, tirets cadratins, points médians, « (s) ».
const fs=require('fs'), path=require('path'); const R=path.join(__dirname,'..'); let ok=0,ko=0;
const t=(n,l)=>{const c=!l.length;(c?ok++:ko++);console.log((c?'OK  ':'FAIL ')+n);if(!c)console.log(l.slice(0,8).join('\n'));};
const fichiers=[...fs.readdirSync(R).filter(f=>f.endsWith('.html')),...['pages','js'].flatMap(d=>fs.readdirSync(path.join(R,d)).map(f=>d+'/'+f))];
const lignes=fichiers.flatMap(f=>fs.readFileSync(path.join(R,f),'utf8').split('\n').map((l,i)=>({ou:`${f}:${i+1}`,l:l.trim().replace(/\s\/\/ .*$/,'')}))).filter(x=>!/^(\/\/|\*|\/\*|<!--)/.test(x.l));
const chercher=(r)=>lignes.filter(x=>r.test(x.l)).map(x=>x.ou+' '+x.l.slice(0,120));
t('aucun émoji (« 🅿️ » est une clé interne, dessinée en P)', lignes.filter(x=>/[\u{1F000}-\u{1FFFF}⭐✓✕〰⬠]/u.test(x.l.replace(/🅿️/g,''))).map(x=>x.ou+' '+x.l.slice(0,120)));
t('aucun tiret cadratin', chercher(/—/));
t('aucun point médian entre deux informations', chercher(/ · /));
t('accords écrits, sans « (s) »', chercher(/(traque|poste|participant|prélèvement|élément|tracé|parking|présent|ajouté|nouveau)\((s|x)\)/));
console.log(ok+' OK, '+ko+' FAIL');
