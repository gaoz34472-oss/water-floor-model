import {generateAutomatic,autoOpenReturn} from './auto-routing.mjs';
import {deriveReferenceLayout, applyReferenceLayout} from './reference-layout.mjs';
import {arc,dist,fillet,sampleLine,selfClear} from './auto-geometry.mjs';
import {auditDrawing,pathLength} from './routing-core.mjs';

// The fixture beside the wet zone leaves an L-shaped heating area. Its two
// bedroom-side wall penetrations are fixed. Offset the return from its supply
// guide, then open the turnaround locally to the diameter required by the pipe.
function redrawOffsetCoil(drawing,coil,spacingMm){
  const route=drawing.paths.find(p=>p.id===coil.loopId);
  if(!route)return null;
  const first=route.points.findIndex(p=>dist(p,coil.start)<1e-8);
  const last=route.points.findIndex(p=>dist(p,coil.end)<1e-8);
  if(first<1||last<=first)return null;
  const R=drawing.radiusMm/1000,spacing=spacingMm/1000,extra=2*R-spacing;
  if(extra<0)return null;
  const join=(...paths)=>paths.flat().filter((p,i,all)=>!i||dist(p,all[i-1])>1e-7);
  let best=null;
  for(const depth of coil.offsetGuide.turnDepths){
    const supply=structuredClone(coil.offsetGuide.points);
    supply.at(-1)[1]=depth;
    const offsets=supply.slice(1).map(([x,y],i)=>{
      const [u,v]=supply[i],length=dist(supply[i],[x,y]);
      return [(y-v)*spacing/length,(u-x)*spacing/length];
    });
    const returnGuide=supply.map(([x,y],i)=>{
      const before=offsets[i-1]??[0,0],after=offsets[i]??[0,0];
      return [x+before[0]+after[0],y+before[1]+after[1]];
    }).reverse();
    const fromY=supply[0][1],toY=returnGuide.at(-1)[1];
    if(toY<coil.offsetGuide.points[3][1]+R+1e-7)continue;
    const entryPoint=[coil.start[0]+R,fromY],exitPoint=[coil.end[0]+R,toY];
    try{
      const supplyPath=fillet(supply,R);
      const returnPath=autoOpenReturn(fillet(returnGuide,R),-Math.PI/2,[1,0],extra,R);
      if(!returnPath)continue;
      const turn=arc(supplyPath.at(-1),Math.PI/2,-1,Math.PI,R);
      if(dist(turn.at(-1),returnPath[0])>1e-6)continue;
      const supplyStart=supplyPath.findIndex(p=>p[0]>=entryPoint[0]-1e-8&&Math.abs(p[1]-fromY)<1e-8);
      const returnEnd=returnPath.findLastIndex(p=>p[0]>=exitPoint[0]-1e-8&&Math.abs(p[1]-toY)<1e-8);
      if(supplyStart<0||returnEnd<0)continue;
      const entry=fillet([coil.start,[coil.start[0],fromY],entryPoint],R);
      const exit=fillet([exitPoint,[coil.end[0],toY],coil.end],R);
      const panel=join(entry,sampleLine(entryPoint,supplyPath[supplyStart]),supplyPath.slice(supplyStart),
        turn,returnPath.slice(0,returnEnd+1),sampleLine(returnPath[returnEnd],exitPoint),exit);
      if(!selfClear(panel,drawing.outerMm/1000+.002))continue;
      const points=join(route.points.slice(0,first),panel,route.points.slice(last+1));
      if(pathLength(points)+route.riserM>100)continue;
      const candidate={...drawing,paths:drawing.paths.map(p=>p===route?{...p,points}:p)};
      const audit=auditDrawing(candidate);
      if(!audit.errors&&(!best||pathLength(panel)>best.lengthM))best={drawing:candidate,audit,lengthM:pathLength(panel)};
    }catch(error){if(error.message!=='Insufficient straight for fillet')throw error;}
  }
  return best;
}

export async function redrawRoomSpacing(project,drawing,model,roomId,spacingMm,cancel=()=>false){
  if(!Number.isFinite(spacingMm)||spacingMm<50||spacingMm>300)throw Error('管间距需在50～300mm');
  if(project.geometryRef!==model.layoutId)throw Error('当前项目没有可重画的参考盘管');
  const coils=model.coils.filter(coil=>coil.roomId===roomId);
  if(!coils.length)throw Error('该房间没有独立参考盘管');
  const selected=drawing.autoZones?.filter(z=>coils.some(c=>c.loopId===z.loopId&&c.name===z.name))??[];
  if(selected.length!==coils.length||selected.some(z=>!z.binding))throw Error('盘管与固定连接管的锚点不完整');
  const ids=new Set(selected.map(z=>z.id));
  const request=structuredClone(drawing);
  request.autoZones=request.autoZones.map(z=>ids.has(z.id)?{...z,enabled:true,spacingMm}:{...z,enabled:false});
  // Change exactly the selected room. Keep the shared bathroom and all leaders in place.
  const guide=coils.length===1&&coils[0].offsetGuide?coils[0]:null;
  const offset=guide?redrawOffsetCoil(request,guide,spacingMm):null;
  const result=offset?{...offset,results:[{zone:selected[0].id,name:guide.name,status:'generated',
    lengthM:offset.audit.lengths.find(l=>l.id===guide.loopId).totalM}]}:
    await generateAutomatic(request,{balance:false},()=>{},cancel);
  if(result.cancelled||cancel())return {cancelled:true};
  const failed=result.results.find(r=>r.status!=='generated');
  if(failed||result.audit.errors)throw Error(failed?failed.name+'：'+failed.reason:'新布管未通过几何检查');
  const nextDrawing=result.drawing;
  nextDrawing.autoZones=nextDrawing.autoZones.map((z,i)=>ids.has(z.id)?
    {...drawing.autoZones[i],spacingMm,binding:{...z.binding,spacingMm}}:drawing.autoZones[i]);
  nextDrawing.autoGeneration={...nextDrawing.autoGeneration,results:result.results,mode:'spacing',complete:true};
  const layout=deriveReferenceLayout(nextDrawing,model,Object.fromEntries(project.rooms.map(r=>[r.id,r.areaM2])));
  const next=applyReferenceLayout({...project,pipeDrawing:nextDrawing},nextDrawing,layout);
  next.routingThermalStatus='按重画中心线同步管长、分段间距和图面有效面积';
  const label=next.notes?.parameterStatus?.find(n=>n.label==='最新布线');
  if(label)label.value=model.rooms.filter(r=>model.coils.some(c=>c.roomId===r.id))
    .map(r=>(r.id==='bath'?'卫生间湿区':r.name)+layout.spacingByRoom[r.id]+'mm').join('、')+'。C4保留湿区穿墙点及干区回水。';
  return {project:next,drawing:nextDrawing,layout,audit:result.audit};
}
