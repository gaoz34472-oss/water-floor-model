import assert from 'node:assert/strict';import fs from 'node:fs';
import {loopPressure,pressureReport,pressureDefaults,pressureWater,pressureFriction} from './pressure.mjs';
import {calculateProject,serializeProject,parseProject} from './project.mjs';
import {hydraulic} from './solver.mjs';import {changeRoomSpacing} from './lengths.mjs';
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`),p=JSON.parse(fs.readFileSync(new URL('sample.json',import.meta.url))),before=JSON.stringify(p),r=pressureReport(p);
for(const l of p.loops){const a=r.rows.find(r=>r.id===l.id),b=hydraulic(l,{outerDiameter:l.outerDiameterMm/1000,wall:l.wallMm/1000});near(a.straightKPa/b.straightPressureKPa,1,.001);near(a.totalKPa,1.2*a.straightKPa);assert.equal(a.valveKPa,null);}
assert.equal(JSON.stringify(p),before);near(r.critical.totalKPa,Math.max(...r.rows.map(r=>r.totalKPa)));assert(r.critical.totalKPa<r.rows.reduce((s,r)=>s+r.totalKPa,0));
const l={id:'test',lengthM:60,flowLmin:.1,outerDiameterMm:16,wallMm:2.2},a=loopPressure(l),water=pressureWater(40),D=.0116,Q=l.flowLmin/60000;
near(a.straightKPa,128*water.mu*l.lengthM*Q/(Math.PI*D**4)/1000,1e-8);near(loopPressure({...l,lengthM:120}).straightKPa,a.straightKPa*2);near(loopPressure({...l,flowLmin:.2}).straightKPa,a.straightKPa*2,1e-7);
near(loopPressure({...l,flowLmin:0}).totalKPa,0);near(pressureFriction(1000,0),.064,1e-8);
const t={...l,flowLmin:2,pressure:{localMode:'k',localK:8,valveKv:.5}},b=loopPressure(t);near(b.localKPa,8*water.rho*b.velocityMps**2/2000);near(b.valveKPa,100*(water.rho/1000)*(.12/.5)**2);near(b.totalKPa,b.straightKPa+b.localKPa+b.valveKPa);near(loopPressure({...t,flowLmin:4}).valveKPa,b.valveKPa*4);
assert(loopPressure({...t,outerDiameterMm:20}).straightKPa<b.straightKPa);assert(loopPressure(t,{...pressureDefaults,waterC:60}).straightKPa<b.straightKPa);
near(loopPressure(t,{...pressureDefaults,availableKPa:5}).marginKPa,5-b.totalKPa);
for(const Re of [2299,2300,2301,3999,4000,4001])assert(Number.isFinite(pressureFriction(Re,.0006)));
const thermal=calculateProject(p).result;p.pressure={temperatureMode:'mean',waterC:40,availableKPa:20};p.loops[0].pressure={localMode:'k',localK:12,valveKv:.4};const mean=pressureReport(p,thermal);near(mean.rows[0].waterC,(p.supplyC+thermal.loops[0].returnC)/2);assert.deepEqual(calculateProject(p).result,thermal);
const restored=parseProject(serializeProject(p));assert.deepEqual(restored.pressure,p.pressure);assert.deepEqual(restored.loops[0].pressure,p.loops[0].pressure);
assert.throws(()=>parseProject(JSON.stringify({...p,pressure:{waterC:-1}})));assert.throws(()=>loopPressure({...t,wallMm:8}));assert.throws(()=>loopPressure({...t,pressure:{valveKv:0}}));assert.throws(()=>pressureReport(p));
const plain=JSON.parse(before),old=pressureReport(plain);changeRoomSpacing(plain,'small',150,JSON.parse(fs.readFileSync(new URL('pipe-layout.json',import.meta.url))));const changed=pressureReport(plain);assert(changed.rows.find(x=>x.id==='C3').totalKPa<old.rows.find(x=>x.id==='C3').totalKPa);
fs.writeFileSync(new URL('reference/pressure-baseline.json',import.meta.url),JSON.stringify(r,null,2));console.log('Pressure tests passed: Poiseuille, original hydro agreement, units, Kv and K, parallel maximum, temperature, JSON, no thermal mutation, spacing linkage');
