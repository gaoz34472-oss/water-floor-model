import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathLength} from './routing-core.mjs';
import {calculateProject,compileProject,serializeProject,parseProject} from './project.mjs';
import {pressureReport} from './pressure.mjs';
import {estimateCost} from './cost-model.mjs';

const read=async name=>JSON.parse(await fs.readFile(new URL(name,import.meta.url),'utf8'));
const [layout,drawing,project,open,trial]=await Promise.all([
  read('pipe-layout.json'), read('routing-home.json'), read('sample.json'),
  read('drawing-opening-sensitivity.json'), read('routing-trial.json'),
]);
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`);
const total=(items,key)=>items.reduce((sum,item)=>sum+item[key],0);
const all=layout.views.whole.parts;
assert.equal(layout.layoutId,project.geometryRef);
assert.deepEqual(layout.spacingByRoom,{living:150,small:120,kitchen:100,bath:100,big:120});
assert.equal(layout.views.kitchen.parts.length,10);
assert(layout.views.kitchen.parts.every(p=>p.kind==='transit'));
assert.deepEqual([...new Set(layout.views.small.parts.map(p=>p.loopId))],['C3']);
assert.deepEqual([...new Set(layout.views.big.parts.map(p=>p.loopId))].sort(),['C4','C5']);
assert(all.some(p=>!p.roomId&&p.lengthM>0),'Cross-wall connectors stay in whole-house length');
for(const room of project.rooms){
  const parts=layout.views[room.id].parts;
  const area=total(parts,'areaM2');
  assert(area>0&&area<room.areaM2,'Heated area must be less than room area: '+room.id);
  near(area,total(project.loops.flatMap(l=>l.segments).filter(s=>s.roomId===room.id),'areaM2'));
  for(const p of parts)for(const line of p.lines)for(const [x,y] of line){
    assert(layout.views[room.id].rects.some(([l,t,r,b])=>x>=l-1e-8&&x<=r+1e-8&&y>=t-1e-8&&y<=b+1e-8));
  }
}
const c4=project.loops.find(l=>l.id==='C4');
const index=name=>c4.segments.findIndex(s=>s.layoutName===name);
const upper=index('大卧室上区'),wet=index('卫生间湿区'),dry=index('卫生间干区回水段');
assert(upper>=0&&upper<wet&&wet<dry);
assert.equal(c4.segments[dry].spacingMm,300);
assert.equal(compileProject(project).loops.find(l=>l.id==='C4').segments[wet].floor.spacing,.1);
assert.equal(compileProject(project).loops.find(l=>l.id==='C4').segments[upper].floor.spacing,.12);
const pressure=pressureReport(project),cost=estimateCost(project);
for(const route of drawing.paths){
  const loop=project.loops.find(l=>l.id===route.id);
  near(loop.lengthM,pathLength(route.points)+route.riserM);
  near(loop.lengthM,total(all.filter(p=>p.loopId===loop.id),'lengthM')+route.riserM);
  near(pressure.rows.find(l=>l.id===route.id).lengthM,loop.lengthM);
  near(cost.loops.find(l=>l.id===route.id).lengthM,loop.lengthM);
  for(const comparison of [open,trial]){
    const alternate=comparison.loops.find(l=>l.id===route.id);
    assert.equal(alternate.lengthM,loop.lengthM);
    assert.deepEqual(alternate.segments,loop.segments);
  }
}
near(cost.lengthM,317.01395988389446,1e-5);
assert.equal(cost.purchaseM,350);
assert.deepEqual(trial.pipeDrawing,drawing);
for(const p of [project,open,trial]){
  const calculation=calculateProject(p);
  assert(Math.abs(calculation.breakdown.energyResidualW)<.02);
  assert(calculation.result.zones.every(zone=>Number.isFinite(zone.temperatureC)));
}
assert.deepEqual(parseProject(serializeProject(project)),project);
const offlinePage=await fs.readFile(new URL('index.html',import.meta.url),'utf8');
assert(!offlinePage.includes('data:image/png;base64,'),'Offline page must not embed original floor-plan screenshots');
console.log('Unified example passed: ordered C4 and kitchen segments, geometric lengths and areas, three matching scenarios, pressure, cost and JSON.');
