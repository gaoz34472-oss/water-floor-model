import fs from'node:fs/promises';import assert from'node:assert/strict';import{changeRoomSpacing}from'./lengths.mjs';import{calculateProject,serializeProject,parseProject}from'./project.mjs';import{reachRoomTarget}from'./target.mjs';
const read=async n=>JSON.parse(await fs.readFile(new URL(n,import.meta.url),'utf8')),base=await read('sample.json'),layout=await read('pipe-layout.json'),p=structuredClone(base),near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const coilLength=(roomId,loopId)=>layout.views[roomId].parts.filter(part=>part.loopId===loopId&&part.kind==='coil').reduce((sum,part)=>sum+part.lengthM,0);
changeRoomSpacing(p,'small',150,layout);
near(p.loops[2].lengthM,base.loops[2].lengthM-coilLength('small','C3')*.2);
assert(calculateProject(p).result.loops[2].straightPressureKPa<calculateProject(base).result.loops[2].straightPressureKPa);
changeRoomSpacing(p,'small',120,layout);near(p.loops[2].lengthM,base.loops[2].lengthM);
changeRoomSpacing(p,'big',150,layout);
near(p.loops[3].lengthM,base.loops[3].lengthM-coilLength('big','C4')*.2);
near(p.loops[4].lengthM,base.loops[4].lengthM-coilLength('big','C5')*.2);
changeRoomSpacing(p,'bath',150,layout);
near(p.loops[3].lengthM,base.loops[3].lengthM-coilLength('big','C4')*.2-coilLength('bath','C4')/3);
assert.equal(p.loops[3].segments.find(s=>s.layoutPart==='dry-return').spacingMm,300);
changeRoomSpacing(p,'big',120,layout);changeRoomSpacing(p,'bath',100,layout);
for(let i=0;i<5;i++)near(p.loops[i].lengthM,base.loops[i].lengthM);
const json=parseProject(serializeProject(p));changeRoomSpacing(json,'small',150,layout);changeRoomSpacing(json,'small',120,layout);near(json.loops[2].lengthM,base.loops[2].lengthM);
const before=JSON.stringify(p);assert.throws(()=>changeRoomSpacing(p,'small',0,layout));assert.equal(JSON.stringify(p),before);changeRoomSpacing(p,'kitchen',150,layout);for(let i=0;i<5;i++)near(p.loops[i].lengthM,base.loops[i].lengthM,'Fixed kitchen corridor legs remain fixed');
for(const targetC of [18,21,24,28]){const a=reachRoomTarget(base,'small',{targetC});assert(a.status==='unreachable'||a.temperatureC>=targetC);}
console.log('Length checks passed: actual coil scaling, fixed connections, shared C4, round-trip, JSON, atomic validation and variable targets');
