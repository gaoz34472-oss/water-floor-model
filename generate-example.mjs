import fs from 'node:fs/promises';
import RBush from './vendor/rbush/index.js';
import {distance, pathLength, pointSegment, validateDrawing} from './routing-core.mjs';
import {validateProject} from './project.mjs';

const file = name => new URL(name, import.meta.url);
const read = async name => JSON.parse(await fs.readFile(file(name), 'utf8'));
const write = (name, value, indent) => fs.writeFile(file(name), JSON.stringify(value, null, indent) + '\n');
const [drawing, model, baseline, open, trial] = await Promise.all([
  read('routing-home.json'),
  read('home-drawing-model.json'),
  read('reference/default-v35.json'),
  read('drawing-opening-sensitivity.json'),
  read('routing-trial.json'),
]);
validateDrawing(drawing);

const contains = ([l,t,r,b], x, y) => x >= l && x <= r && y >= t && y <= b;
const roomAt = (x,y) => model.rooms.find(room => room.rects.some(rect => contains(rect,x,y)))?.id;
const dividerX = drawing.barriers[0][0][0];
const bounds = (rects) => [
  Math.min(...rects.map(r=>r[0])), Math.min(...rects.map(r=>r[1])),
  Math.max(...rects.map(r=>r[2])), Math.max(...rects.map(r=>r[3])),
];
const roomRects = model.rooms.flatMap(r=>r.rects);
const cuts = [
  [...new Set([dividerX,...roomRects.flatMap(r=>[r[0],r[2]])])],
  [...new Set(roomRects.flatMap(r=>[r[1],r[3]]))],
];
const spacingByRoom = Object.fromEntries(model.rooms.map(r => [
  r.id, model.coils.find(coil=>coil.roomId===r.id)?.spacingMm ?? model.kitchenEquivalentSpacingMm,
]));

function clipPieces(a,b) {
  const at = t => a.map((x,i)=>x+(b[i]-x)*t);
  const times = [0,1];
  cuts.forEach((values,i)=>{
    const min=Math.min(a[i],b[i]), max=Math.max(a[i],b[i]);
    for(const value of values) if(value>min && value<max) times.push((value-a[i])/(b[i]-a[i]));
  });
  times.sort((x,y)=>x-y);
  return times.slice(1).flatMap((end,i)=>{
    const start=times[i];
    if(end-start<1e-9)return [];
    const [x,y]=at((start+end)/2);
    return [{a:at(start), b:at(end), roomId:roomAt(x,y), side:x<dividerX?'dry':'wet'}];
  });
}

const parts=[];
for(const path of drawing.paths) {
  const coils=model.coils.filter(c=>c.loopId===path.id);
  for(const c of coils){
    if(distance(path.points[c.from],c.start)>1e-8||distance(path.points[c.to],c.end)>1e-8)
      throw Error('Reference coil endpoints changed: '+c.name);
  }
  const wet=coils.find(c=>c.roomId==='bath');
  let prev;
  for(let i=0;i<path.points.length-1;i++){
    const coil=coils.find(c=>i>=c.from&&i<c.to);
    for(const piece of clipPieces(path.points[i],path.points[i+1])){
      const {a,b,roomId}=piece;
      const side=roomId==='bath'?piece.side:undefined;
      const panel=coil&&coil.roomId===roomId;
      const dryReturn=path.id==='C4'&&wet&&i>=wet.to&&side==='dry';
      const kind=panel?'coil':dryReturn?'dry-return':'transit';
      const name=panel?coil.name:dryReturn?'卫生间干区回水段':roomId==='kitchen'?'厨房过路管':'连接段';
      const spacingMm=panel?coil.spacingMm:dryReturn?model.dryReturnEquivalentSpacingMm:
        roomId==='kitchen'?model.kitchenEquivalentSpacingMm:model.transitEquivalentSpacingMm;
      const key=[roomId,side,kind,name].join(':');
      if(!prev||prev.key!==key){
        prev={key,loopId:path.id,roomId,side,kind,name,spacingMm,points:[a],areaM2:0};
        parts.push(prev);
      }
      prev.points.push(b);
    }
  }
}

// Estimate the heated footprint with 20 mm cells. A cell belongs to at most one
// segment, and only inside its room, on its side of the bathroom, and outside fixtures.
const gridStep=.02;
const cellArea=gridStep**2;
const index=new RBush();
const entries=[];
for(const part of parts){
  if(!part.roomId)continue;
  const reach=part.spacingMm/2000;
  for(let i=1;i<part.points.length;i++){
    const a=part.points[i-1], b=part.points[i];
    entries.push({a,b,part,reach,minX:Math.min(a[0],b[0])-reach,minY:Math.min(a[1],b[1])-reach,
      maxX:Math.max(a[0],b[0])+reach,maxY:Math.max(a[1],b[1])+reach});
  }
}
index.load(entries);
const [left,top,right,bottom]=bounds(roomRects);
for(let ix=Math.floor(left/gridStep);ix<Math.ceil(right/gridStep);ix++){
  for(let iy=Math.floor(top/gridStep);iy<Math.ceil(bottom/gridStep);iy++){
    const x=(ix+.5)*gridStep, y=(iy+.5)*gridStep, roomId=roomAt(x,y);
    if(!roomId||drawing.obstacles.some(r=>contains(r,x,y)))continue;
    const side=roomId==='bath'?(x<dividerX?'dry':'wet'):undefined;
    let best=null, bestDistance=Infinity;
    for(const edge of index.search({minX:x,maxX:x,minY:y,maxY:y})){
      if(edge.part.roomId!==roomId||edge.part.side!==side)continue;
      const d=pointSegment([x,y],edge.a,edge.b);
      if(d<=edge.reach&&d<bestDistance){best=edge.part;bestDistance=d;}
    }
    if(best)best.areaM2+=cellArea;
  }
}

// Only the display polyline is simplified. All quantities use the original centerline.
function previewLine(points){
  if(points.length<=2)return points;
  let max=.0005,index=-1;
  for(let i=1;i<points.length-1;i++){
    const d=pointSegment(points[i],points[0],points.at(-1));
    if(d>max){max=d;index=i;}
  }
  return index<0?[points[0],points.at(-1)]:[...previewLine(points.slice(0,index+1)).slice(0,-1),...previewLine(points.slice(index))];
}

const layoutParts=parts.map(({key,points,areaM2,...part})=>({
  ...part, areaM2:areaM2<.01?0:+areaM2.toFixed(4), lengthM:pathLength(points), lines:[previewLine(points)],
}));
const loopLengthsWithRisers=Object.fromEntries(drawing.paths.map(p=>[p.id,pathLength(p.points)+p.riserM]));
const layout={
  layoutId:model.layoutId,units:'m',source:drawing.source,spacingByRoom,loopLengthsWithRisers,
  referenceRoomAreas:Object.fromEntries(baseline.rooms.map(r=>[r.id,r.areaM2])),
  rooms:model.rooms,manifold:model.manifoldBounds,floorRects:drawing.floors,obstacles:drawing.obstacles,barriers:drawing.barriers,
  views:{whole:{bounds:bounds(drawing.floors),rects:roomRects,parts:layoutParts}},
};
for(const room of model.rooms){
  layout.views[room.id]={bounds:bounds(room.rects),rects:room.rects,parts:layoutParts.filter(p=>p.roomId===room.id)};
}

function updateProject(input,name){
  const p=structuredClone(input);
  p.name=name;
  p.geometryRef=model.layoutId;
  delete p.kitchenCorridor;
  if(p.pipeDrawing)p.pipeDrawing=drawing;
  for(const room of p.rooms)room.ground.spacingMm=spacingByRoom[room.id];
  for(const loop of p.loops){
    const route=drawing.paths.find(p=>p.id===loop.id);
    loop.lengthM=loopLengthsWithRisers[loop.id];
    if(loop.id==='C4')loop.name='C4 大卧室上区 → 湿区 → 干区回水';
    delete loop.lengthEstimate;
    const fragments=layoutParts.filter(p=>p.loopId===loop.id);
    if(Math.abs(fragments.reduce((s,p)=>s+p.lengthM,0)+route.riserM-loop.lengthM)>1e-6)
      throw Error('Room partition did not conserve centerline length: '+loop.id);
    loop.segments=fragments.filter(part=>part.areaM2>0).map(part=>({
      roomId:part.roomId, areaM2:part.areaM2, layoutPart:part.kind, layoutName:part.name,
      ...(part.kind==='coil'&&part.spacingMm===spacingByRoom[part.roomId]?{}:{spacingMm:part.spacingMm}),
    }));
  }
  for(const surface of p.surfaces.filter(s=>s.id.startsWith('review_vertical_unheated_'))){
    const area=p.rooms.find(r=>r.id===surface.roomId).areaM2;
    surface.areaM2=area-p.loops.flatMap(l=>l.segments).filter(s=>s.roomId===surface.roomId).reduce((n,s)=>n+s.areaM2,0);
  }
  const replaced=/回路分段有效面积|厨房经行管余热|水力与套管|两卧室与卫生间新布管|厨房1m通道几何适配|最新布线|水力复核|新布管|有效面积|有效供热面积|干湿分区|厨房过路管/;
  p.notes.parameterStatus=p.notes.parameterStatus.filter(n=>!replaced.test(n.label));
  p.notes.parameterStatus.push(
    {status:'图面',label:'最新布线',value:'两卧室120mm、湿区100mm、客餐厅150mm。C4先走大卧室上区，再进湿区、经干区回水。',basis:'长度取完整中心线加每路供回水上墙合计1.2m。'},
    {status:'由图估算',label:'有效供热面积',value:'按管线两侧各半个计算间距覆盖，20mm网格，裁去房间外和障碍物，并按最近管线分配重叠。',basis:'干区回水300mm、一般连接150mm为等效间距。面积用于热平衡，需结合地面构造、套管及现场条件核对。'},
    {status:'待现场核对',label:'厨房过路管',value:'按实际过路管覆盖计入热工，取100mm等效间距，不再假定每根裸管2.8m。',basis:'未量化保护套管对散热的削弱，密集管段仍应核对保护构造。'},
  );
  return validateProject(p);
}

const sample=updateProject(baseline,'五回路示例｜卧室120mm、卫生间湿区100mm');
const opening=updateProject(open,'五回路示例｜敞口空气交换对照');
const hydraulic=updateProject(trial,'五回路示例｜20kPa水力及边界假设');
await Promise.all([
  write('sample.json',sample,2), write('pipe-layout.json',layout),
  write('drawing-opening-sensitivity.json',opening,2), write('routing-trial.json',hydraulic),
]);
console.log('Generated five-loop thermal example, room pipe views and comparison cases from the reference drawing');
