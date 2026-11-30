import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {calculateProject,compileProject,validateProject,serializeProject,parseProject,surfaceU} from './project.mjs';
const p=JSON.parse(await fs.readFile(new URL('reference/whole-home-v2.json',import.meta.url),'utf8'));
const base=calculateProject(p),legacy=JSON.parse(await fs.readFile(new URL('reference/v1.4-results.json',import.meta.url),'utf8')).result;
assert(Math.abs(base.result.zones[0].temperatureC-legacy.zones[0].temperatureC)<1e-7,'Legacy example reproduces exactly');
assert(Math.abs(base.breakdown.energyResidualW)<.02);
assert(Math.abs(base.breakdown.entries.reduce((s,x)=>s+(x.sharePercent??0),0)-100)<1e-8);
assert.deepEqual(parseProject(serializeProject(p)),p,'JSON round trip');
const layer={mode:'layers',rInside:.11,rOther:.11,layers:[{thicknessMm:200,conductivity:1.74}]};
assert(Math.abs(surfaceU(layer)-2.985586822237474)<1e-10,'Material layers include both surface resistances');
const two=structuredClone(p),old=p.rooms[0],a={...structuredClone(old),id:'a',name:'A',areaM2:old.areaM2/2},b={...structuredClone(old),id:'b',name:'B',areaM2:old.areaM2/2};
two.rooms=[a,b];two.rooms.forEach(r=>r.thermalBridgeWperK/=2);
two.surfaces=p.surfaces.flatMap(s=>['a','b'].map(id=>({...structuredClone(s),id:s.id+'_'+id,roomId:id,areaM2:s.areaM2/2})));
two.surfaces.push({id:'internal',name:'内墙',kind:'wall',roomId:'a',areaM2:10000,quantity:1,mode:'u',U:20,boundary:'room:b'});
two.loops.forEach(l=>l.segments=l.segments.flatMap(s=>[{roomId:'a',areaM2:s.areaM2/2},{roomId:'b',areaM2:s.areaM2/2}]));
const multi=calculateProject(two);
assert(Math.abs((multi.result.zones[0].temperatureC+multi.result.zones[1].temperatureC)/2-base.result.zones[0].temperatureC)<.002,'Linked multi-room / series loop agrees with combined room');
assert(Math.abs(multi.result.zones.reduce((s,r)=>s+r.interzoneLossW,0))<1e-8,'Internal transfers cancel');
assert(Math.abs(multi.breakdown.energyResidualW)<.02,'Building energy balance excludes internal transfers');
assert(multi.breakdown.internal.length===1);
const pipe=structuredClone(p);pipe.loops[0].outerDiameterMm=20;pipe.loops[0].wallMm=2;
const pipeR=calculateProject(pipe);assert(Math.abs(pipeR.result.loops[0].innerDiameterM-.016)<1e-10,'Each loop has its own pipe diameter');
const noInsulation=structuredClone(p);noInsulation.rooms[0].ground.insulationR=0;assert(calculateProject(noInsulation).result.totalDownW>base.result.totalDownW,'Zero insulation supported');
assert(Math.abs(pipeR.result.loops[1].innerDiameterM-.0116)<1e-10);
const cold=structuredClone(p);cold.loops=[];cold.rooms[0].infiltrationACH=0;cold.rooms[0].thermalBridgeWperK=0;
cold.surfaces=[{id:'one',name:'唯一边界',kind:'wall',roomId:old.id,areaM2:10,quantity:1,mode:'u',U:1,boundary:'env:'+p.environments.find(e=>e.temperatureC===10).id}];
const coldResult=calculateProject(cold);assert(Math.abs(coldResult.result.zones[0].temperatureC-10)<.001);assert(coldResult.result.meanReturnC===null);
for(const mutate of [x=>x.rooms.push(structuredClone(x.rooms[0])),x=>x.surfaces[0].boundary='room:missing',x=>x.surfaces[0].U=-1,x=>x.loops[0].segments[0].areaM2=999,x=>x.loops[0].wallMm=20,x=>x.rooms[0].heightM=null]){
 const x=structuredClone(p);mutate(x);assert.throws(()=>validateProject(x),'Reject invalid project');}
const warm=structuredClone(p);warm.environments.filter(e=>e.kind==='fixed'&&e.temperatureC===10).forEach(e=>e.temperatureC=30);
const w=calculateProject(warm);assert(w.breakdown.gainTotalW>0);assert(Math.abs(w.breakdown.energyResidualW)<.02);
assert(w.breakdown.entries.filter(x=>x.heatW<0).every(x=>x.rank===null&&x.sharePercent===null));
const gains=structuredClone(p);gains.rooms[0].gainsW=400;const g=calculateProject(gains);assert(Math.abs(g.breakdown.energyResidualW)<.02);assert(g.result.zones[0].temperatureC>base.result.zones[0].temperatureC);
await fs.writeFile(new URL('reference/results-v2.json',import.meta.url),JSON.stringify(base,null,2));
console.log(JSON.stringify({status:'passed',sampleRoomC:base.result.zones[0].temperatureC,globalEnergyResidualW:base.breakdown.energyResidualW,
 checks:'legacy baseline; multi-room and ordered loop; internal heat cancellation; per-loop pipes; layers; no-heating case; JSON round-trip and validation; warm-boundary gains; other gains'},null,2));
