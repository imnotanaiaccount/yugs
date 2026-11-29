// Stage 1: bundle the REAL EDOPro duel engine (WebAssembly) + official card scripts + card data next to index.html.
// Never fails the deploy: any problem is logged with [engine] and the existing game keeps working.
import fs from 'node:fs';
import {execSync} from 'node:child_process';
const sh=c=>execSync(c,{stdio:'inherit'});
try{
  fs.mkdirSync('engine',{recursive:true});
  // 1) engine files from the npm package (JS wrapper + sync wasm build)
  for(const d of['dist','lib'])fs.cpSync('node_modules/ocgcore-wasm/'+d,'engine/'+d,{recursive:true});
  console.log('[engine] wasm engine copied');
  // 2) official card scripts + card database (shallow clones)
  fs.rmSync('/tmp/cs',{recursive:true,force:true});fs.rmSync('/tmp/cdb',{recursive:true,force:true});
  sh('git clone --depth 1 https://github.com/ProjectIgnis/CardScripts.git /tmp/cs');
  sh('git clone --depth 1 https://github.com/ProjectIgnis/BabelCDB.git /tmp/cdb');
  const ids=JSON.parse(fs.readFileSync('cards.json','utf8')).map(r=>r[0]);
  const scripts={};
  for(const f of fs.readdirSync('/tmp/cs'))if(f.endsWith('.lua'))scripts[f]=fs.readFileSync('/tmp/cs/'+f,'utf8');   // constant.lua, utility.lua, proc_*.lua ...
  let miss=0;for(const id of ids){const f='c'+id+'.lua',p='/tmp/cs/official/'+f;if(fs.existsSync(p))scripts[f]=fs.readFileSync(p,'utf8');else miss++}
  fs.writeFileSync('engine/scripts.json',JSON.stringify(scripts));
  console.log('[engine] scripts:',Object.keys(scripts).length,'| first-gen cards without a script:',miss);
  const {Database}=(await import('node-sqlite3-wasm')).default??await import('node-sqlite3-wasm');
  const db=new Database('/tmp/cdb/cards.cdb',{readOnly:true}),cards={};
  for(const r of db.all('select d.id,d.alias,d.setcode,d.type,d.atk,d.def,d.level,d.race,d.attribute from datas d')){
    if(!ids.includes(r.id)&&!ids.includes(r.alias))continue;
    const sc=BigInt(String(r.setcode)),lv=Number(r.level);
    cards[r.id]={code:r.id,alias:r.alias,setcodes:[0,16,32,48].map(s=>Number((sc>>BigInt(s))&0xffffn)).filter(Boolean),type:r.type,level:lv&0xff,attribute:r.attribute,race:r.race,attack:r.atk,defense:r.def,lscale:(lv>>24)&0xff,rscale:(lv>>16)&0xff,link_marker:0};
  }
  fs.writeFileSync('engine/cards.json',JSON.stringify(cards));
  console.log('[engine] card data rows:',Object.keys(cards).length);
}catch(e){console.log('[engine] step skipped:',e.message)}
