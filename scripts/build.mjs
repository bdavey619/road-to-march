import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8'), json=p=>JSON.parse(read(p));
const slug=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}(?:-[a-z0-9-]+)?$/.test(s);
const url=s=>{try{return new URL(s).protocol==='https:'}catch{return false}};
const video=s=>typeof s==='string'&&/^[\w-]{11}$/.test(s);
const encode=x=>JSON.stringify(x).replace(/</g,'\\u003c');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=(s,year=true)=>new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{month:year?'long':'short',day:'numeric',...(year?{year:'numeric'}:{}),timeZone:'UTC'});
const files=fs.readdirSync('data/editions').filter(x=>x.endsWith('.json')).sort();
assert(files.length,'No editions');
const editions=files.map(f=>{const e=json('data/editions/'+f);assert(slug(e.id)&&f===e.id+'.json'&&e.id.startsWith(e.date),'Invalid edition ID');assert(/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&!isNaN(Date.parse(e.date)),'Invalid date');assert(/^\d+$/.test(e.volume)&&typeof e.kind==='string','Invalid metadata');assert(slug(e.previous),'Invalid previous edition');assert(Array.isArray(e.sections)&&e.sections.length&&Array.isArray(e.games),'Missing content');for(const s of e.sections){assert(s.label&&s.title&&Array.isArray(s.stats)&&Array.isArray(s.lines)&&url(s.source),'Invalid story');assert(video(s.video)||(url(s.photo?.url)&&s.photo.credit&&s.photo.alt),'Missing visual: '+s.title)}for(const g of e.games){assert(g.title&&g.time&&g.hook&&g.watch&&url(g.source),'Invalid game');if(g.teams)assert(g.teams.length===2&&g.teams.every(t=>Array.isArray(t)&&t[0]&&t[1]&&/^\d+$/.test(t[2])),'Invalid teams');if(g.market)assert(url(g.market.source)&&g.market.asOf,'Missing market provenance')}return e});
const e=editions.at(-1),w=json('data/watchlist.json');
assert(w.updated===e.date,'Watchlist date must match latest edition');
assert(Array.isArray(w.records),'Missing watchlist');
const ids=new Set();for(const r of w.records){assert(/^(player|team)-[a-z0-9-]+$/.test(r.id)&&!ids.has(r.id),'Duplicate/invalid ID');ids.add(r.id);assert(['player','team'].includes(r.type)&&r.name&&r.school&&Array.isArray(r.appearances),'Invalid profile');for(const a of r.appearances){assert(slug(a.edition)&&(!a.video||video(a.video)),'Invalid appearance');assert(editions.some(e=>e.id===a.edition)||fs.existsSync('editions/'+a.edition+'/index.html'),'Missing archive '+a.edition)}}
const fill=(s,vars)=>{for(const [k,v] of Object.entries(vars))s=s.replaceAll('@@'+k+'@@',()=>v);assert(!/@@[A-Z_]+@@/.test(s),'Unresolved template');for(const m of s.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){if(m[1].includes('application/json'))JSON.parse(m[2]);else new Script(m[2])}return s};
const render=(e,archive=false)=>{let html=fill(read('templates/edition.html'),{EDITION_JSON:encode({sections:e.sections,games:e.games}),DATE:date(e.date),VOLUME:'Vol. '+e.volume+' · '+esc(e.kind),PREVIOUS:(archive?'../':'editions/')+e.previous+'/',SHARE:'editions/'+e.id+'/',SHORT_DATE:date(e.date,false)});if(archive)html=html.replace('href="./" aria-current="page"','href="../../"').replace('href="watchlist/"','href="../../watchlist/"').replace("url.pathname=url.pathname.replace(/\\/?$/,'/')+'editions/"+e.id+"/';","");return html};
const outputs=new Map([['index.html',render(e)],['watchlist/index.html',fill(read('templates/watchlist.html'),{WATCH_JSON:encode(w),UPDATED:date(w.updated)})]]);
for(const item of editions){const p='editions/'+item.id+'/index.html';if(!fs.existsSync(p))outputs.set(p,render(item,true))}
for(const [p,s] of outputs){if(process.argv.includes('--check')){assert(fs.existsSync(p)&&read(p)===s,'Generated file out of date: '+p)}else{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s)}}
console.log('Validated '+editions.length+' structured editions and '+w.records.length+' profiles; '+outputs.size+' output files.');
