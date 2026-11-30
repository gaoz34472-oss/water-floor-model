import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {calculateProject,projectBreakdown,serializeProject,parseProject} from './project.mjs';
console.log(execFileSync(process.execPath,[fileURLToPath(new URL('verify-core.mjs',import.meta.url))],{encoding:'utf8'}).trim());
const p=JSON.parse(await fs.readFile(new URL('legacy-sample-v3.2.json',import.meta.url),'utf8'));
const open=JSON.parse(await fs.readFile(new URL('home-five-rooms-open.json',import.meta.url),'utf8'));
const c=calculateProject(p),o=calculateProject(open);
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
assert(p.rooms.length===5);near(p.rooms.reduce((s,r)=>s+r.areaM2,0),52.91);
near(p.surfaces.filter(s=>s.kind==='window').reduce((s,r)=>s+r.areaM2,0),14.58);
near(p.surfaces.find(s=>s.id==='window_kitchen').areaM2,1.2*1.8);near(p.surfaces.find(s=>s.id==='window_bath').areaM2,.6*1.8);
for(const [prefix,total] of [['exterior_',71.91],['concrete_',16],['aac_',25]])near(p.surfaces.filter(s=>s.id.startsWith(prefix)).reduce((s,r)=>s+r.areaM2,0),total);
near(p.surfaces.find(s=>s.id==='exterior_living').areaM2,5.84);near(p.surfaces.find(s=>s.id==='exterior_small').areaM2,19.84);
near(p.surfaces.find(s=>s.id==='concrete_living').areaM2,7.36);near(p.surfaces.find(s=>s.id==='concrete_big').areaM2,8.64);
assert(!p.surfaces.some(s=>s.id==='concrete_kitchen'||s.id==='aac_small'),'No area-proportional neighboring walls remain');
near(p.loops.flatMap(l=>l.segments).reduce((s,x)=>s+x.areaM2,0),40.68890625);
assert(p.loops.find(l=>l.id==='C4').segments.findIndex(s=>s.roomId==='bath')<p.loops.find(l=>l.id==='C4').segments.findIndex(s=>s.roomId==='big'));
assert(p.notes.parameterStatus.some(s=>s.status.includes('缺失')));
for(const data of [c,o]){
 assert(Math.abs(data.breakdown.energyResidualW)<.02);
 near(data.result.zones.reduce((s,z)=>s+z.interzoneLossW,0),0);
 for(const l of data.result.loops)near(Object.values(l.downByZone).reduce((s,x)=>s+x,0),l.downW);
 for(const r of p.rooms){const b=projectBreakdown(data===c?p:open,data.result,'category',r.id);
  assert(Math.abs(b.energyResidualW)<.02,r.name+' room energy balance');
  assert(Math.abs(b.entries.reduce((s,x)=>s+(x.sharePercent??0),0)-100)<1e-6);}
}
assert(o.result.zones.find(r=>r.id==='kitchen').temperatureC>c.result.zones.find(r=>r.id==='kitchen').temperatureC);
assert(o.result.zones.find(r=>r.id==='living').temperatureC<c.result.zones.find(r=>r.id==='living').temperatureC);
assert(c.result.zones.find(r=>r.id==='kitchen').upW>300);
assert.deepEqual(parseProject(serializeProject(open)),open);
const bad=structuredClone(p);bad.airLinks[0].b='missing';assert.throws(()=>calculateProject(bad));
const wrongVersion=structuredClone(open);wrongVersion.schemaVersion='2.0';assert.throws(()=>calculateProject(wrongVersion));
console.log(JSON.stringify({fiveRoomStableC:Object.fromEntries(c.result.zones.map(z=>[p.rooms.find(r=>r.id===z.id).name,z.temperatureC])),checks:'updated user room areas; corrected windows; C4 ordering; room heat balance and ranking; air mixing and JSON'},null,2));
