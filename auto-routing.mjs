import {fillet,dubins,len,dist,selfClear,arc,sampleLine} from './auto-geometry.mjs';
import {auditDrawing,validateDrawing,intersects,segmentDistance,pointSegment,pathLength} from './routing-core.mjs';
const autoClone=x=>JSON.parse(JSON.stringify(x));
const autoHeading=(p,end=false)=>end?Math.atan2(p.at(-1)[1]-p.at(-2)[1],p.at(-1)[0]-p.at(-2)[0]):Math.atan2(p[1][1]-p[0][1],p[1][0]-p[0][0]);
export function autoInside(p,poly){let result=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(pointSegment(p,a,b)<1e-8)return true;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])result=!result;}return result;}
function autoBounds(poly){return [Math.min(...poly.map(p=>p[0])),Math.min(...poly.map(p=>p[1])),Math.max(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[1]))];}
const autoRect=r=>[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]];
function autoPolygonEdges(poly){return poly.map((p,i)=>[p,poly[(i+1)%poly.length]]);}
export function validateAutoZones(zones){
 if(!Array.isArray(zones)||zones.length>20)throw Error('自动布管区域最多20个');
 const ids=new Set();for(const z of zones){if(!z||typeof z.id!=='string'||ids.has(z.id)||!Array.isArray(z.polygon)||z.polygon.length<3||z.polygon.length>40||z.polygon.some(p=>!Array.isArray(p)||p.length!==2||!p.every(v=>Number.isFinite(v)&&Math.abs(v)<1000)))throw Error('区域多边形或编号无效');ids.add(z.id);
  if(!/^[\w-]{1,60}$/.test(z.loopId)||typeof z.name!=='string'||!(z.spacingMm>=50&&z.spacingMm<=300))throw Error('回路编号或管距无效');
  let area=0;for(let i=0;i<z.polygon.length;i++){const a=z.polygon[i],b=z.polygon[(i+1)%z.polygon.length];if(dist(a,b)<.001)throw Error('区域有重复顶点');area+=a[0]*b[1]-b[0]*a[1];}if(Math.abs(area)<.02)throw Error('区域面积太小');
  const es=autoPolygonEdges(z.polygon);for(let i=0;i<es.length;i++)for(let j=i+1;j<es.length;j++){if(j===i+1||(i===0&&j===es.length-1))continue;if(intersects(...es[i],...es[j]))throw Error('区域边界自交');}
 }
 return zones;
}
function autoFreePoint(p,z,d,margin){
 if(!autoInside(p,z.polygon)||autoPolygonEdges(z.polygon).some(e=>pointSegment(p,...e)<margin-1e-8))return false;
 for(const r of d.obstacles){const dx=Math.max(r[0]-p[0],0,p[0]-r[2]),dy=Math.max(r[1]-p[1],0,p[1]-r[3]);if(Math.hypot(dx,dy)<margin)return false;}
 if(d.barriers.some(e=>pointSegment(p,...e)<margin))return false;
 return !d.floors.length||d.floors.some(r=>p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3]);
}
function autoFreePath(path,z,d,margin){return path.every(p=>autoFreePoint(p,z,d,margin));}
// Bounded-curvature center return: open the inner pair to diameter 2R before the U-turn.
export function autoOpenReturn(raw,heading,normal,extra,R){
 if(extra<1e-9)return raw;
 if(extra>4*R)return null;
 const unit=[Math.cos(heading),Math.sin(heading)],theta=Math.acos(1-extra/(2*R)),axial=2*R*Math.sin(theta),start=raw[0],projection=p=>(p[0]-start[0])*unit[0]+(p[1]-start[1])*unit[1];
 const stop=raw.findIndex((p,i)=>i>0&&Math.abs((p[0]-start[0])*unit[1]-(p[1]-start[1])*unit[0])>1e-6);if(stop<0||projection(raw[stop-1])<axial-1e-6)return null;
 const join=raw.findIndex(p=>projection(p)>=axial-1e-7),opened=[start[0]+normal[0]*extra,start[1]+normal[1]*extra],turn=Math.sign(unit[0]*(-normal[1])-unit[1]*(-normal[0]));
 const first=arc(opened,heading,turn,theta,R),last=arc(first.at(-1),heading+turn*theta,-turn,theta,R);return [...first,...last.slice(1),...sampleLine(last.at(-1),raw[join]).slice(1),...raw.slice(join+1)];
}
const autoCache=new Map();
export function autoRectangle(rect,spacing,R,outer=.016){
 const [x,y,right,bottom]=rect,W=right-x,H=bottom-y,key=[W,H,spacing,R,outer].map(x=>x.toFixed(5)).join('/');
 if(autoCache.has(key))return autoCache.get(key)?.map(([u,v])=>[u+x,v+y])??null;
 let best=null;const seen=new Set();
 if(W<2*R+.08||H<2*R+.08)return null;
 for(const threshold of [Math.max(.65,4*R+spacing),Math.max(.9,5*R+spacing),Math.max(1.2,7*R+spacing)]){
  let l=0,t=0,r=W,b=H,a=[[l,b],[l,t],[r,t],[r,b]];
  while(r-l>threshold&&b-t>threshold){l+=2*spacing;a.push([l,b]);t+=2*spacing;a.push([l,t]);r-=2*spacing;a.push([r,t]);b-=2*spacing;a.push([r,b]);}
  for(const raw of [a,a.slice(0,-1),[...a,[l+2*spacing,b]]]){const signature=JSON.stringify(raw);if(seen.has(signature))continue;seen.add(signature);
   const normals=raw.slice(1).map((q,i)=>{const dd=dist(q,raw[i]);return [-(q[1]-raw[i][1])/dd*spacing,(q[0]-raw[i][0])/dd*spacing];});
   const z=raw.map((q,i)=>i===0?[q[0]+normals[0][0],q[1]+normals[0][1]]:i===raw.length-1?[q[0]+normals[i-1][0],q[1]+normals[i-1][1]]:[q[0]+normals[i-1][0]+normals[i][0],q[1]+normals[i-1][1]+normals[i][1]]).reverse();
   for(const trim of [R,2*R,3*R,4*R,5*R]){const aa=autoClone(raw),zz=autoClone(z),heading=autoHeading(aa,true);aa.at(-1)[0]-=trim*Math.cos(heading);aa.at(-1)[1]-=trim*Math.sin(heading);zz[0][0]-=trim*Math.cos(heading);zz[0][1]-=trim*Math.sin(heading);
    try{const first=fillet(aa,R),rawLast=fillet(zz,R),normal=[(zz[0][0]-aa.at(-1)[0])/spacing,(zz[0][1]-aa.at(-1)[1])/spacing],gap=Math.max(2*R,spacing),last=autoOpenReturn(rawLast,heading+Math.PI,normal,gap-spacing,R);if(!last)continue;
     const centers=dubins(first.at(-1),heading,last[0],heading+Math.PI,R);
     for(const center of centers){const local=[...first,...center.path.slice(1),...last.slice(1)].map(([u,v])=>[u,H-v]).filter((p,i,a)=>!i||dist(p,a[i-1])>1e-7);
      if(local.some(([u,v])=>u<-.000001||u>W+.000001||v<-.000001||v>H+.000001)||!selfClear(local,outer+.004))continue;
      if(!best||len(local)>len(best))best=local;break;
     }
    }catch{}
   }
  }
 }
 if(autoCache.size>250)autoCache.clear();autoCache.set(key,best);return best?.map(([u,v])=>[u+x,v+y])??null;
}
// Conservative raster decomposition: rectangles are admitted only when every cell and edge sample is free.
function autoPanels(z,d,margin,R){
 const bounds=autoBounds(z.polygon),pitch=Math.max(.08,Math.min(.16,z.spacingMm/1000)),nx=Math.ceil((bounds[2]-bounds[0])/pitch),ny=Math.ceil((bounds[3]-bounds[1])/pitch);if(nx*ny>12000)throw Error('区域过大，请拆成较小房间');
 const sx=(bounds[2]-bounds[0])/nx,sy=(bounds[3]-bounds[1])/ny,grid=Array.from({length:ny},()=>Array(nx).fill(false));let total=0;
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=bounds[0]+i*sx,y=bounds[1]+j*sy;grid[j][i]=[[x,y],[x+sx,y],[x,y+sy],[x+sx,y+sy],[x+sx/2,y+sy/2]].every(p=>autoFreePoint(p,z,d,margin));if(grid[j][i])total++;}
 const panels=[];let covered=0;
 for(let pass=0;pass<6;pass++){let best=null;const heights=Array(nx).fill(0);
  for(let j=0;j<ny;j++){for(let i=0;i<nx;i++)heights[i]=grid[j][i]?heights[i]+1:0;const stack=[];
   for(let i=0;i<=nx;i++){const height=i===nx?0:heights[i];let start=i;while(stack.length&&stack.at(-1)[1]>height){const [x,h]=stack.pop(),w=i-x;start=x;if(w*sx>=2*R+.3&&h*sy>=2*R+.3&&(!best||w*h>best.area))best={x,y:j-h+1,w,h,area:w*h};}if(!stack.length||stack.at(-1)[1]<height)stack.push([start,height]);}
  }
  if(!best)break;const {x,y,w,h}=best;panels.push([bounds[0]+x*sx,bounds[1]+y*sy,bounds[0]+(x+w)*sx,bounds[1]+(y+h)*sy]);covered+=w*h;for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)grid[j][i]=false;
 }
 return {panels,totalFreeM2:total*sx*sy,rectangleCoverage:total?covered/total:0};
}
function autoVariants(path,rect){const [l,t,r,b]=rect;return [path,path.map(([x,y])=>[r+l-x,y]),path.map(([x,y])=>[x,b+t-y]),path.map(([x,y])=>[r+l-x,b+t-y])].flatMap(p=>[p,[...p].reverse()]);}
export function autoCandidate(z,d,settings){
 const R=d.radiusMm/1000,spacing=z.spacingMm/1000,margin=Math.max(d.outerMm/2000+.003,settings.wallMm/1000),bounds=autoBounds(z.polygon);
 let rect=[bounds[0]+margin,bounds[1]+margin,bounds[2]-margin,bounds[3]-margin],decomp={panels:[rect],rectangleCoverage:1};
 // Try the complete bounding rectangle first; never claim a nonrectangular bounding box is the room itself.
 const gridPoints=[];for(let y=rect[1];y<=rect[3]+.001;y+=.05)for(let x=rect[0];x<=rect[2]+.001;x+=.05)gridPoints.push([x,y]);
 if(!gridPoints.every(p=>autoFreePoint(p,z,d,margin-.00001)))decomp=autoPanels(z,d,margin,R);
 const panels=[];
 for(const rawRect of decomp.panels){const inset=decomp.panels.length>1?spacing/2:0,rect=[rawRect[0]+inset,rawRect[1]+inset,rawRect[2]-inset,rawRect[3]-inset];const p=autoRectangle(rect,spacing,R,d.outerMm/1000);if(p&&autoFreePath(p,z,d,margin-.00001)){const [l,t,r,b]=rect,swapped=autoRectangle([0,0,b-t,r-l],spacing,R,d.outerMm/1000),alternate=swapped?.map(([u,v])=>[l+v,t+u]);panels.push({rect,path:p,variants:[...autoVariants(p,rect),...(alternate?autoVariants(alternate,rect):[])]});}}
 if(!panels.length)return {ok:false,reason:'可用区域不足以容纳当前管距及回弯半径；请调整分区或检查障碍物。'};
 // Join subpanels by curvature-constrained connectors. If impossible, do not emit disconnected subpaths as one circuit.
 let assembled=null;
 for(const first of panels[0].variants){
  let path=first,success=true;
  for(const panel of panels.slice(1)){let best=null;for(const next of panel.variants)for(const link of dubins(path.at(-1),autoHeading(path,true),next[0],autoHeading(next),R)){
   if(!autoFreePath(link.path,z,d,margin-.00001))continue;const combined=[...path,...link.path.slice(1),...next.slice(1)];if(!selfClear(combined,d.outerMm/1000+.004))continue;if(!best||link.length<best.cost)best={path:combined,cost:link.length};break;
  }if(!best){success=false;break;}path=best.path;}
  if(success){assembled=path;break;}
 }
 if(!assembled)return {ok:false,reason:'障碍物或禁穿线将分区切断，或分块间没有满足弯曲半径且不交叉的连接。请沿分界拆成独立区域。'};
 assembled=assembled.filter((p,i,a)=>!i||dist(p,a[i-1])>1e-7);
 // Main-strip coverage excludes local turn clearance; estimate via a grid, not nominal room area / pitch.
 let usable=0,heated=0;const step=Math.max(.08,spacing),padded=spacing*.8;
 for(let y=bounds[1];y<=bounds[3];y+=step)for(let x=bounds[0];x<=bounds[2];x+=step){const pt=[x,y];if(!autoFreePoint(pt,z,d,margin))continue;usable++;let best=Infinity;for(let i=1;i<assembled.length;i+=3){best=Math.min(best,pointSegment(pt,assembled[i-1],assembled[Math.min(i+2,assembled.length-1)]));if(best<padded)break;}if(best<padded)heated++;}
 const coverage=usable?heated/usable:0;
 if(coverage<settings.minCoverage)return {ok:false,reason:'估算覆盖率仅 '+(coverage*100).toFixed(0)+'%，低于设定阈值；未替换原管线。',coverage};
 const alternatives=[];if(panels.length===1){const [l,t,r,b]=panels[0].rect,swapped=autoRectangle([0,0,b-t,r-l],spacing,R,d.outerMm/1000);if(swapped)alternatives.push(swapped.map(([u,v])=>[l+v,t+u]));}
 return {ok:true,path:assembled,alternatives,coverage,panels:panels.length,rectangles:panels.map(p=>p.rect)};
}
function autoFindAnchor(points,anchor){let best=Infinity,index=-1;for(let i=0;i<points.length;i++){const q=dist(points[i],anchor);if(q<best){best=q;index=i;}}return best<.005?index:-1;}
function autoReplace(d,z,generated){
 const existing=d.paths.find(p=>p.id===z.loopId);if(!existing){if(z.binding)return {ok:false,reason:'绑定的原回路不存在'};const next=autoClone(d);next.paths.push({id:z.loopId,points:generated.path,riserM:1.2});return {ok:true,drawing:next};}
 if(!z.binding)return {ok:false,reason:'回路编号已存在，但未指定可替换盘管段；请选择新编号或载入本户绑定区域。'};
 let a=autoFindAnchor(existing.points,z.binding.start),b=autoFindAnchor(existing.points,z.binding.end);if(a>=0&&b>=0&&b<a)[a,b]=[b,a];if(a<1||b<=a||b>=existing.points.length-1)return {ok:false,reason:'原连接锚点已变动，请重新绑定，未修改现有干线。'};
 const before=existing.points.slice(0,a+1),after=existing.points.slice(b),R=d.radiusMm/1000;
 // Existing fixed feeders are retained byte-for-byte. Both replacement joins must match tangent directions.
 const rect=autoBounds(generated.path);
 for(const coil of [generated.path,...(generated.alternatives??[])].flatMap(p=>autoVariants(p,autoBounds(p)))){
  if(!autoFreePath(coil,z,d,d.outerMm/2000))continue;
  if(dist(coil[0],before.at(-1))<.3&&dist(coil.at(-1),after[0])<.3&&Math.cos(autoHeading(coil)-autoHeading(before,true))>.98&&Math.cos(autoHeading(coil,true)-autoHeading(after))>.98){
   for(const blend of [.4,.6,.8]){const adjusted=autoClone(coil);for(const reverse of [false,true]){const indices=Array.from({length:coil.length},(_,i)=>reverse?coil.length-1-i:i),endpoint=reverse?after[0]:before.at(-1),origin=reverse?coil.at(-1):coil[0];let walked=0;for(let k=0;k<indices.length;k++){const i=indices[k];if(k)walked+=dist(coil[i],coil[indices[k-1]]);if(walked>blend)break;const f=(1+Math.cos(Math.PI*walked/blend))/2;adjusted[i]=[adjusted[i][0]+(endpoint[0]-origin[0])*f,adjusted[i][1]+(endpoint[1]-origin[1])*f];}}
    const points=[...before,...adjusted.slice(1),...after.slice(1)];if(!selfClear(points,d.outerMm/1000+.002))continue;const next=autoClone(d);next.paths.find(p=>p.id===z.loopId).points=points;if(auditDrawing(next).errors===0)return {ok:true,drawing:next};
   }
  }
  const ins=dubins(before.at(-1),autoHeading(before,true),coil[0],autoHeading(coil),R).slice(0,4),outs=dubins(coil.at(-1),autoHeading(coil,true),after[0],autoHeading(after),R).slice(0,4);
  for(const input of ins)for(const output of outs){if([...input.path,...output.path].some(p=>d.floors.length&&!d.floors.some(r=>p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3])))continue;const points=[...before,...input.path.slice(1),...coil.slice(1),...output.path.slice(1),...after.slice(1)].filter((p,i,a)=>!i||dist(p,a[i-1])>1e-7);if(!selfClear(points,d.outerMm/1000+.002))continue;
   const next=autoClone(d);next.paths.find(p=>p.id===z.loopId).points=points;const audit=auditDrawing(next);if(audit.errors===0)return {ok:true,drawing:next};
  }
 }
 return {ok:false,reason:'盘管可生成，但无法与固定供回连接管无交叉、按设定半径接合；原盘管已保留。'};
}
export async function generateAutomatic(drawing,options={},onProgress=()=>{},cancel=()=>false){
 validateDrawing(drawing);validateAutoZones(drawing.autoZones??[]);
 const settings={wallMm:80,minCoverage:.60,maxLengthM:100,balance:true,...options};
 if(!(settings.wallMm>=10&&settings.wallMm<=300&&settings.minCoverage>=.3&&settings.minCoverage<=1&&settings.maxLengthM>=10&&settings.maxLengthM<=300))throw Error('自动布管参数无效');
 let work=autoClone(drawing);const results=[];const selected=(work.autoZones??[]).filter(z=>z.enabled!==false);if(!selected.length)throw Error('请先绘制自动布管区域，或载入本户区域。');
 for(let i=0;i<selected.length;i++){if(cancel())return {cancelled:true};const z=selected[i];onProgress(i,selected.length,z.name);await new Promise(r=>setTimeout(r,0));
  const generated=autoCandidate(z,work,settings);if(!generated.ok){results.push({zone:z.id,name:z.name,status:'retained',...generated});continue;}
  const replacement=autoReplace(work,z,generated);if(!replacement.ok){results.push({zone:z.id,name:z.name,status:'retained',...replacement});continue;}
  const next=replacement.drawing,loop=next.paths.find(p=>p.id===z.loopId),length=pathLength(loop.points)+loop.riserM;
  if(length>settings.maxLengthM){results.push({zone:z.id,name:z.name,status:'retained',reason:'生成后回路长 '+length.toFixed(1)+'m，超过上限；需拆分区域。'});continue;}
  const audit=auditDrawing(next);if(audit.errors){results.push({zone:z.id,name:z.name,status:'retained',reason:'整体交叉/半径/禁穿线复核未通过，未采用候选。'});continue;}
  work=next;results.push({zone:z.id,name:z.name,status:'generated',coverage:generated.coverage,panels:generated.panels,lengthM:length});
 }
 // Balance independent rectangular zones by moving a shared split, keeping the total room boundary fixed.
 let balanceInfo={attempted:false,improved:false,reason:'仅对同房间、共边矩形分区启用平衡；不能通过删减供热面积凑等长。'};
 if(settings.balance&&!cancel()){
  const groups=Object.groupBy?Object.groupBy(selected.filter(z=>z.balanceGroup),z=>z.balanceGroup):selected.reduce((a,z)=>{if(z.balanceGroup)(a[z.balanceGroup]??=[]).push(z);return a;},{});
  for(const pair of Object.values(groups)){if(pair.length!==2||pair[0].loopId===pair[1].loopId)continue;let [u,v]=pair.map(z=>autoClone(z)).sort((a,b)=>autoBounds(a.polygon)[1]-autoBounds(b.polygon)[1]);const ur=autoBounds(u.polygon),vr=autoBounds(v.polygon);
   const compatible=u.polygon.length===4&&v.polygon.length===4&&Math.abs(ur[3]-vr[1])<.001&&Math.abs(ur[0]-vr[0])<.001&&Math.abs(ur[2]-vr[2])<.001;
   const length=(d,id)=>{const p=d.paths.find(p=>p.id===id);return p?pathLength(p.points)+p.riserM:0;},before=Math.abs(length(work,u.loopId)-length(work,v.loopId));let best={drawing:work,gap:before};balanceInfo={attempted:true,improved:false,beforeGapM:before};
   for(const fraction of compatible?[.35,.425,.5,.575,.65]:[]){if(cancel())return {cancelled:true};await new Promise(r=>setTimeout(r,0));onProgress(selected.length,selected.length,'平衡 '+u.name+' / '+v.name);const split=ur[1]+(vr[3]-ur[1])*fraction,a={...u,polygon:autoRect([ur[0],ur[1],ur[2],split])},b={...v,polygon:autoRect([vr[0],split,vr[2],vr[3]])};let candidate=autoClone(work),okay=true;
    for(const z of [a,b]){const g=autoCandidate(z,candidate,settings);if(!g.ok){okay=false;break;}if(!z.binding)candidate.paths=candidate.paths.filter(p=>p.id!==z.loopId);const r=autoReplace(candidate,z,g);if(!r.ok){okay=false;break;}candidate=r.drawing;}
    if(!okay||[u,v].some(z=>length(candidate,z.loopId)>settings.maxLengthM)||auditDrawing(candidate).errors)continue;
    const gap=Math.abs(length(candidate,u.loopId)-length(candidate,v.loopId));if(gap<best.gap-.01){candidate.autoZones=candidate.autoZones.map(z=>z.id===a.id?a:z.id===b.id?b:z);best={drawing:candidate,gap};}
   }
   if(pair.every(z=>z.binding?.spacingMm===z.spacingMm&&drawing.paths.some(p=>p.id===z.loopId))){const originalGap=Math.abs(length(drawing,u.loopId)-length(drawing,v.loopId));if(originalGap<best.gap-.01){const candidate=autoClone(work);for(const z of pair)candidate.paths=candidate.paths.map(p=>p.id===z.loopId?autoClone(drawing.paths.find(old=>old.id===p.id)):p);if(auditDrawing(candidate).errors===0){best={drawing:candidate,gap:originalGap};for(const result of results)if(pair.some(z=>z.id===result.zone)){result.status='kept-balanced';result.reason='管距未改变，原回路长度更均衡，保留原路线。';delete result.coverage;}}}}
   work=best.drawing;balanceInfo={...balanceInfo,improved:best.gap<before-.01,afterGapM:best.gap,partitionSearch:compatible};
  }
 }
 if(cancel())return {cancelled:true};
 for(const result of results){const zone=work.autoZones.find(z=>z.id===result.zone),p=work.paths.find(p=>p.id===zone?.loopId);if(p)result.lengthM=pathLength(p.points)+p.riserM;}
 const audit=auditDrawing(work);work.autoGeneration={settings,results,balanceInfo,createdAt:new Date().toISOString(),limitations:'启发式候选搜索，不保证全局最优或任意形状都有解。管距指主要平行直段，中央回转与连接处局部放宽。保留固定连接管；新回路仅生成区域盘管，分水器连接待补画。覆盖率为几何近似，不能当作热工供热面积。'};
 return {drawing:work,results,balanceInfo,audit};
}
