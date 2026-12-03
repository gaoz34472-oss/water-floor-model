import assert from 'node:assert/strict';
import fs from 'node:fs';
import {autoCandidate,generateAutomatic,validateAutoZones} from './auto-routing.mjs';
import {generateNetwork,routeConnector} from './auto-network.mjs';
import {auditDrawing,pathLength,validateDrawing} from './routing-core.mjs';
const base=()=>({version:1,paths:[],floors:[[-1,-1,5,6]],obstacles:[],barriers:[],radiusMm:150,outerMm:16,clearanceMm:20,manifold:{x:-.5,y:0,headingDeg:0,pitchMm:120,riserM:1.2}});
const rect=(id,r,s=120)=>({id,name:id,loopId:id,spacingMm:s,polygon:[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]]});
const settings={wallMm:80,minCoverage:.6};
const results={};
for(const [name,poly,obs] of [['rectangle',[[0,0],[3,0],[3,3],[0,3]],[]],['L-shape',[[0,0],[4,0],[4,2],[2,2],[2,4],[0,4]],[]],['corner-obstacle',[[0,0],[3,0],[3,3],[0,3]],[[2,2,3,3]]]]){
 const d=base();d.obstacles=obs;const g=autoCandidate({spacingMm:120,polygon:poly},d,settings);assert(g.ok,name+': '+g.reason);d.paths=[{id:'A1',points:g.path,riserM:1.2}];assert.equal(auditDrawing(d).errors,0,name);results[name]={lengthM:pathLength(g.path),coverage:g.coverage};
}
const coarse=autoCandidate(rect('A',[0,0,3,3],150),base(),settings),dense=autoCandidate(rect('A',[0,0,3,3],100),base(),settings);assert(pathLength(dense.path)>pathLength(coarse.path)*1.2);
const blocked=base();blocked.barriers=[[[1.5,-1],[1.5,6]]];blocked.autoZones=[rect('A',[0,0,3,3])];const original=JSON.stringify(blocked),bad=await generateNetwork(blocked);assert.equal(bad.complete,false);assert.equal(JSON.stringify(blocked),original);assert.deepEqual(bad.drawing,blocked);
const network=base();network.autoZones=[rect('A1',[0,0,3,1.7]),rect('A2',[0,1.7,3,5])];network.autoZones.forEach(z=>z.balanceGroup='room');const snapshot=JSON.stringify(network);const good=await generateNetwork(network);assert(good.complete);assert.equal(good.audit.errors,0);assert(good.balanceInfo.afterGapM<good.balanceInfo.beforeGapM);assert.equal(JSON.stringify(network),snapshot);
for(const [i,p] of good.drawing.paths.entries()){assert.deepEqual(p.points[0],[-.5,i*.24]);assert(Math.hypot(p.points.at(-1)[0]+.5,p.points.at(-1)[1]-(i*.24+.12))<1e-6);}
results.network={lengths:good.audit.lengths,balance:good.balanceInfo,errors:good.audit.errors};
const around=base();around.obstacles=[[1,-.4,2,.4]];const conn=await routeConnector(around,{p:[0,0],h:0},{p:[3,0],h:0});assert(conn);around.paths=[{id:'A1',points:conn.path,riserM:0}];assert.equal(auditDrawing(around).errors,0);assert(conn.searched>0);results.obstacleConnector={searched:conn.searched,lengthM:pathLength(conn.path)};
const cancel=await generateNetwork(network,{},()=>{},()=>true);assert(cancel.cancelled);
await assert.rejects(generateNetwork({...network,floors:[]}),/地面/);
assert.throws(()=>validateAutoZones([{...rect('A',[0,0,3,3]),polygon:[[0,0],[3,3],[0,3],[3,0]]}]),/面积|自交/);
assert.throws(()=>validateDrawing({...network,manifold:{...network.manifold,x:'<script>'}}),/分水器/);
const gated=base();gated.autoZones=[{...rect('A',[0,0,3,3]),entryGate:{point:[8,8],headingDeg:0}}];const impossible=await generateNetwork(gated,{balance:false});assert.equal(impossible.complete,false);
// Geometric port order must be independent of the order in which five zones were entered.
const five=base();
five.manifold={x:-.7,y:.15,headingDeg:0,pitchMm:180,riserM:1.2};
five.autoZones=[rect('D',[0,3.45,3,4.6],150),rect('B',[0,1.15,3,2.3],150),rect('E',[0,4.6,3,5.75],150),
 rect('A',[0,0,3,1.15],150),rect('C',[0,2.3,3,3.45],150)];
five.autoZones.forEach(z=>z.balanceGroup='strip');
const multi=await generateNetwork(five,{balance:true,searchLimit:900});
assert(multi.complete,multi.results[0]?.reason);
assert.equal(multi.audit.errors,0);
const portOrder=[...multi.drawing.paths].sort((a,b)=>a.points[0][1]-b.points[0][1]).map(p=>p.id);
assert.deepEqual(portOrder,['A','B','C','D','E']);
assert(multi.balanceInfo.partitionSearch);
for(const path of multi.drawing.paths){
  const assigned=multi.drawing.manifold.ports[path.id];
  assert.deepEqual(path.points[0],assigned.supply);
  assert.deepEqual(path.points.at(-1),assigned.return);
}
results.fiveCircuitNetwork={lengths:multi.audit.lengths,balance:multi.balanceInfo,errors:multi.audit.errors};
fs.writeFileSync('reference/automatic-verification.json',JSON.stringify(results,null,2));fs.writeFileSync('reference/automatic-demo.json',JSON.stringify(good.drawing));
console.log('Auto-routing passed: rectangles, L-shape, obstacles, two and five manifold circuits, port ordering, balancing, barriers, gates, cancellation and atomic failure.');
