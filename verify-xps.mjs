import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {calculateProject,projectBreakdown,setExteriorXps,xpsWalls,surfaceU,parseProject,serializeProject} from './project.mjs';
const base=JSON.parse(await fs.readFile(new URL('reference/dense-base-v2.4.json',import.meta.url),'utf8'));
const p=structuredClone(base),near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
setExteriorXps(p,{thicknessMm:150});
for(const s of xpsWalls(p))near(surfaceU(s),.20625);
assert.deepEqual(p.surfaces.filter(s=>!s.xps),base.surfaces.filter(s=>!s.xps));
const data=calculateProject(p),expected={living:21.79358024268439,small:17.618695005166096,big:16.876651439784446,kitchen:11.07830791473553,bath:19.267622507609833};
for(const z of data.result.zones){near(z.temperatureC,expected[z.id]);const b=projectBreakdown(p,data.result,'category',z.id);assert(Math.abs(b.energyResidualW)<.02);near(b.entries.reduce((s,x)=>s+(x.sharePercent??0),0),100);}
assert(Math.abs(data.breakdown.energyResidualW)<.02);
setExteriorXps(p,{thicknessMm:150});assert.deepEqual(calculateProject(p).result,data.result,'No cumulative insulation on repeated input');
setExteriorXps(p,{thicknessMm:100});assert.deepEqual(p,base,'Return to initial thickness exactly');
setExteriorXps(p,{thicknessMm:150},'big');
for(const s of xpsWalls(p))near(s.xps.thicknessMm,s.roomId==='big'?150:100);
assert.deepEqual(parseProject(serializeProject(p)),p);
for(const mm of [0,300]){const extreme=structuredClone(base);setExteriorXps(extreme,{thicknessMm:mm});assert(Math.abs(calculateProject(extreme).breakdown.energyResidualW)<.02);}
const bad=structuredClone(base);bad.surfaces.find(s=>s.xps).xps.otherResistance=-1;assert.throws(()=>calculateProject(bad));
const before=structuredClone(p);assert.throws(()=>setExteriorXps(p,{thicknessMm:400}));assert.deepEqual(p,before);
const old=structuredClone(base);for(const s of old.surfaces)delete s.xps;assert.equal(xpsWalls(parseProject(serializeProject(old))).length,0,'Legacy U inputs remain unchanged and opt in explicitly');
console.log('XPS checks passed: calibrated 100/150mm, 0/300mm energy balance, per-room scope, unchanged other surfaces, no cumulative layer, JSON and invalid data');
