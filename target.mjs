import {compileProject,validateProject} from './project.mjs';
import {solve} from './solver.mjs';
// A documented one-dimensional adjustment path, not a unique/global optimum.
export function reachRoomTarget(project,roomId,{targetC=22,maxFlowLmin=3,maxSupplyC=55,strategy='flow-first'}={}){
 validateProject(project);if(!project.rooms.some(r=>r.id===roomId))throw Error('目标房间不存在');
 if(!Number.isFinite(targetC)||targetC<5||targetC>35)throw Error('目标室温需在5～35℃');
 if(!Number.isFinite(maxFlowLmin)||maxFlowLmin<.1||maxFlowLmin>6)throw Error('每路搜索流量上限需在0.1～6 L/min');
 if(!Number.isFinite(maxSupplyC)||maxSupplyC<project.supplyC||maxSupplyC>65)throw Error('供水搜索上限需不低于当前供水温度，且不超过65℃');
 if(!['flow-first','supply-only'].includes(strategy))throw Error('调整策略无效');
 const original=structuredClone(project),related=project.loops.filter(l=>l.segments.some(s=>s.roomId===roomId)).map(l=>l.id),cfg=compileProject(project);let evaluations=0;
 const evaluate=(alpha,supply)=>{const c=structuredClone(cfg);c.supplyC=supply;for(let i=0;i<c.loops.length;i++)if(related.includes(c.loops[i].id)&&strategy==='flow-first')c.loops[i].flowLmin=project.loops[i].flowLmin+alpha*Math.max(0,maxFlowLmin-project.loops[i].flowLmin);const result=solve(c);evaluations++;return {alpha,supplyC:supply,flows:c.loops.map(l=>({id:l.id,flowLmin:l.flowLmin})),result,temperatureC:result.zones.find(z=>z.id===roomId).temperatureC};};
 const initial=evaluate(0,project.supplyC),enough=x=>x.temperatureC>=targetC;
 const finish=(candidate,status)=>{const adjusted=structuredClone(original);adjusted.supplyC=candidate.supplyC;candidate.flows.forEach((l,i)=>adjusted.loops[i].flowLmin=l.flowLmin);return {roomId,targetC,strategy,maxFlowLmin,maxSupplyC,relatedLoopIds:related,status,evaluations,initial:initial.result,adjustedProject:adjusted,result:candidate.result,temperatureC:candidate.temperatureC,supplyC:candidate.supplyC,flows:candidate.flows};};
 if(enough(initial))return finish(initial,'already');
 if(strategy==='flow-first'&&project.loops.some(l=>related.includes(l.id)&&l.flowLmin>maxFlowLmin+1e-8))throw Error('相关回路当前流量已超过搜索上限，请提高上限或选择仅升供水');
 function refine(lo,hi,fn){for(let i=0;i<16;i++){const mid=(lo+hi)/2,c=fn(mid);if(enough(c))hi=mid;else lo=mid;}return fn(hi);}
 let flowCandidate=initial;
 if(strategy==='flow-first'&&related.length){for(let i=1;i<=8;i++){const c=evaluate(i/8,project.supplyC);if(enough(c))return finish(refine((i-1)/8,i/8,a=>evaluate(a,project.supplyC)),'flow');flowCandidate=c;}}
 const alpha=flowCandidate.alpha,upper=evaluate(alpha,maxSupplyC);
 if(!enough(upper))return finish(upper,'unreachable');
 return finish(refine(project.supplyC,maxSupplyC,t=>evaluate(alpha,t)),'supply');
}
