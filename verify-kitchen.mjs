import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {calculateProject,validateProject,setKitchenCorridor,setExteriorXps,serializeProject,parseProject,projectBreakdown} from './project.mjs';
const read=async n=>JSON.parse(await fs.readFile(new URL(n,import.meta.url),'utf8'));
const p=await read('legacy-sample-v3.2.json'),base=await read('home-kitchen-sleeved-150xps.json'),report=await read('reference/kitchen-combined-report.json');
const near=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`),area=(p,id)=>p.loops.flatMap(l=>l.segments).filter(s=>s.roomId===id).reduce((a,s)=>a+s.areaM2,0);
validateProject(p);near(area(p,'kitchen'),2.8);
for(const r of p.rooms.filter(r=>r.id!=='kitchen'))near(area(p,r.id),area(base,r.id));
assert.deepEqual(p.loops.map(l=>[l.lengthM,l.flowLmin]),base.loops.map(l=>[l.lengthM,l.flowLmin]));
assert.deepEqual(p.surfaces,base.surfaces);for(const s of p.surfaces.filter(s=>s.xps))near(s.xps.thicknessMm,150);
const result=calculateProject(p);for(const z of result.result.zones){near(z.temperatureC,report.combined.rooms.find(r=>r.id===z.id).temperatureC);const b=projectBreakdown(p,result.result,'category',z.id);near(b.energyResidualW,0,.02);near(b.entries.reduce((a,e)=>a+(e.sharePercent??0),0),100);}
near(result.result.zones.find(r=>r.id==='kitchen').upW,304.53389139388605);
for(const l of p.loops){assert.equal(l.segments[0].kitchenCorridorPart,'supply');assert.equal(l.segments.at(-1).kitchenCorridorPart,'return');near(l.segments[0].areaM2,.28);near(l.segments.at(-1).areaM2,.28);assert.equal(l.segments[0].spacingMm,100);}
const repeated=structuredClone(p);setKitchenCorridor(repeated,true,2.8);assert.deepEqual(repeated,p,'No cumulative kitchen area');
setKitchenCorridor(repeated,false);near(area(repeated,'kitchen'),0);assert.deepEqual(calculateProject(repeated).result,calculateProject(base).result);
setKitchenCorridor(repeated,true);assert.deepEqual(calculateProject(repeated).result,result.result);
for(const length of [.5,2,2.8,3]){const q=structuredClone(p);setKitchenCorridor(q,true,length);near(area(q,'kitchen'),length);near(calculateProject(q).breakdown.energyResidualW,0,.02);}
const xps10=structuredClone(p);setExteriorXps(xps10,{thicknessMm:100});for(const z of calculateProject(xps10).result.zones)near(z.temperatureC,report.combinedXPS100.rooms.find(r=>r.id===z.id).temperatureC);
assert.deepEqual(parseProject(serializeProject(p)),p);
for(const length of [-1,0,3.1,NaN]){const q=structuredClone(p);assert.throws(()=>setKitchenCorridor(q,true,length));assert.deepEqual(q,p);}
const manual=structuredClone(base);manual.loops[0].segments.unshift({roomId:'kitchen',areaM2:.1});assert.throws(()=>setKitchenCorridor(manual,true),'Prevents duplicated manual kitchen area');
const wrong=structuredClone(p);wrong.loops[0].segments[0].areaM2=.3;assert.throws(()=>validateProject(wrong));
console.log('Kitchen combined checks passed: supply/return order, 2.8㎡ area without duplicate pipe length, fixed flows, all room energy balances/rank shares, toggle and length idempotency, XPS and JSON');
