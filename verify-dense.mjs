import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {calculateProject,compileProject,serializeProject,parseProject} from './project.mjs';
const p=JSON.parse(await fs.readFile(new URL('reference/dense-base-v2.4.json',import.meta.url),'utf8')),old=JSON.parse(await fs.readFile(new URL('reference/original-home-150.json',import.meta.url),'utf8')),layout=JSON.parse(await fs.readFile(new URL('reference/pipe-layout-v35.json',import.meta.url),'utf8'));
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`),config=compileProject(p);
assert.equal(layout.layoutId,p.geometryRef);
for(const id of ['small','big','bath'])assert.equal(p.rooms.find(r=>r.id===id).ground.spacingMm,100);
for(const r of p.rooms){const sum=q=>q.loops.flatMap(l=>l.segments).filter(s=>s.roomId===r.id).reduce((a,s)=>a+s.areaM2,0);near(sum(p),sum(old));}
for(const l of p.loops){near(l.lengthM,layout.loopLengthsWithRisers[l.id]);near(l.flowLmin,old.loops.find(o=>o.id===l.id).flowLmin);const cfg=config.loops.find(c=>c.id===l.id);
 for(let i=0;i<l.segments.length;i++){const s=l.segments[i];near(cfg.segments[i].floor.spacing,(s.spacingMm||p.rooms.find(r=>r.id===s.roomId).ground.spacingMm)/1000);}
 assert(Math.abs(layout.views.whole.parts.filter(v=>v.loopId===l.id).reduce((sum,s)=>sum+s.lengthM,0)-(l.lengthM-1.2))<.001,'Display length rounding agrees with actual geometry');
}
const c3=config.loops.find(l=>l.id==='C3');assert(c3.segments.some(s=>s.zone==='small'&&s.floor.spacing===.1));assert(c3.segments.some(s=>s.zone==='small'&&s.floor.spacing===.15),'Unchanged connector differs from dense panel');
const a=calculateProject(p),expected={living:21.304983736150717,small:15.786917871789234,big:14.980207611840218,kitchen:9.456398799294893,bath:17.938080049805087};for(const z of a.result.zones)near(z.temperatureC,expected[z.id]);
near(a.result.zones.find(z=>z.id==='kitchen').upW,0);
const copy=parseProject(serializeProject(p));assert.deepEqual(copy,p);assert.deepEqual(calculateProject(copy).result,a.result);
const bad=structuredClone(p);bad.loops[2].segments[1].spacingMm=30;assert.throws(()=>compileProject(bad));
const inherit=structuredClone(p);inherit.loops[2].segments[1].spacingMm=0;near(compileProject(inherit).loops[2].segments[1].floor.spacing,.1);
console.log('Dense layout passed: actual lengths, unchanged footprints/flows, panel vs transit spacing, geometry/model consistency and JSON');
