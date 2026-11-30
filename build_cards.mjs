// Runs on Netlify at deploy time (see netlify.toml). Fetches the original-era card list + art from YGOPRODeck,
// writes cards.json and cards/<passcode>.jpg next to index.html. Art is cached between deploys, so it is downloaded once.
// Never fails the deploy: if anything goes wrong the game falls back to its built-in cards.
import fs from 'node:fs';
const SETS=['Legend of Blue Eyes White Dragon','Metal Raiders','Magic Ruler',"Pharaoh's Servant",'Labyrinth of Nightmare','Legacy of Darkness','Starter Deck: Yugi','Starter Deck: Kaiba'];
const UA={'User-Agent':'DuelMonstersLegacy-netlify-build'},T0=Date.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(u,bin){for(let i=0;i<3;i++){try{const r=await fetch(u,{headers:UA});if(r.ok)return bin?Buffer.from(await r.arrayBuffer()):await r.json()}catch{}await sleep(1500)}return null}
const kind=t=>/Spell/.test(t)?'s':/Trap/.test(t)?'t':/Fusion/.test(t)?'f':/Ritual/.test(t)?'r':/Normal/.test(t)?'n':'e';
try{
  const by=new Map();
  for(const s of SETS){const d=await get('https://db.ygoprodeck.com/api/v7/cardinfo.php?cardset='+encodeURIComponent(s));
    if(!d||!d.data){console.log('[cards] set failed:',s);continue}
    for(const c of d.data)if(!/Token|Skill/.test(c.type))by.set(c.id,c);
    console.log('[cards]',s,d.data.length);await sleep(300)}
  const cards=[...by.values()].sort((a,b)=>a.id-b.id);
  if(!cards.length)throw new Error('no cards fetched');
  fs.mkdirSync('cards',{recursive:true});
  fs.writeFileSync('cards.json',JSON.stringify(cards.map(c=>[c.id,c.name,kind(c.type),c.atk??0,c.def??0,c.level??1,c.attribute||'',(c.desc||'').replace(/\s+/g,' ').slice(0,400)])));
  console.log('[cards] cards.json:',cards.length,'unique cards');
  let got=0,have=0;
  for(const c of cards){const f='cards/'+c.id+'.jpg';
    if(fs.existsSync(f)&&fs.statSync(f).size>1000){have++;continue}
    if(Date.now()-T0>9*60*1000){console.log('[cards] time budget hit; the rest downloads on the next deploy');break}
    const urls=[c.card_images?.[0]?.image_url,'https://images.ygoprodeck.com/images/cards/'+c.id+'.jpg',c.card_images?.[0]?.image_url_small].filter(Boolean);
    let b=null;for(const u of urls){b=await get(u,true);if(b&&b.length>1000)break;b=null}
    if(b){fs.writeFileSync(f,b);got++}await sleep(120)}
  const noArt=cards.filter(c=>!(fs.existsSync('cards/'+c.id+'.jpg')&&fs.statSync('cards/'+c.id+'.jpg').size>1000)).map(c=>c.id+' '+c.name);
  fs.writeFileSync('cards-report.json',JSON.stringify({cards:cards.length,artOk:cards.length-noArt.length,artMissing:noArt},null,1));
  if(noArt.length)console.log('[cards] ART MISSING for',noArt.length,'cards:',noArt.slice(0,40).join(' | '));
  console.log('[cards] art cached:',have,'downloaded:',got);
}catch(e){console.log('[cards] build step skipped:',e.message)}
