import {validatePressureSettings} from './pressure.mjs';
import {validateFloorPlan} from './floorplan.mjs';
import {solve,balance,defaultFloor,resistances} from './solver.mjs';
import {validateCosts} from './cost-model.mjs';
export const projectGroundDefaults={spacingMm:150,coverMm:45,screedK:1.4,finishR:.015,insulationR:.67,
  belowEnvId:'below',slabMm:120,slabK:1.74,plasterMm:10,plasterK:.7,ceilingH:6};
export const surfaceKinds={wall:'墙体',window:'窗户',door:'门',ceiling:'顶棚',floor:'未铺管地板'};
export function projectId(prefix='item'){return prefix+'_'+Math.random().toString(36).slice(2,10);}
export function surfaceU(s){
  if(s.xps)return 1/(s.xps.otherResistance+s.xps.thicknessMm/1000/s.xps.conductivity);
  if(s.mode==='layers')return 1/(s.rInside+s.rOther+s.layers.reduce((sum,l)=>sum+l.thicknessMm/1000/l.conductivity,0));
  return s.U;
}
export function isOutdoorWall(p,s){return s.kind==='wall'&&p.environments.some(e=>e.kind==='outdoor'&&s.boundary==='env:'+e.id);}
export function xpsWalls(p,roomId=''){return p.surfaces.filter(s=>s.xps&&isOutdoorWall(p,s)&&(!roomId||s.roomId===roomId));}
export function setExteriorXps(p,values,roomId=''){
  if(values.thicknessMm!==undefined)projectNumber(values.thicknessMm,0,300,'外墙XPS厚度 mm');
  if(values.conductivity!==undefined)projectNumber(values.conductivity,.02,.08,'XPS导热系数');
  const walls=xpsWalls(p,roomId);projectCheck(walls.length>0,'该区域没有启用XPS联动的外墙');
  for(const s of walls){Object.assign(s.xps,values);s.U=surfaceU(s);}
  return walls;
}
export function setKitchenCorridor(p,enabled,lengthM=p.kitchenCorridor?.lengthM??2.8){
  projectCheck(typeof enabled==='boolean','厨房通道开关无效');projectNumber(lengthM,.5,3,'厨房有效裸管长度 m');
  const room=p.rooms.find(r=>r.id==='kitchen');projectCheck(room,'此功能需要厨房房间');
  const stripped=p.loops.map(l=>l.segments.filter(s=>!s.kitchenCorridorPart));
  if(enabled){projectCheck(p.loops.length===5,'十根通道管情景需要五个回路');projectCheck(!stripped.some(a=>a.some(s=>s.roomId==='kitchen')),'厨房已有手动供热分段，请先核对，避免重复计算面积');}
  const inactiveRoomSpacingMm=p.kitchenCorridor?.enabled?p.kitchenCorridor.inactiveRoomSpacingMm:room.ground.spacingMm;
  const areaPerPipe=lengthM/10;
  p.loops.forEach((l,i)=>{l.segments=enabled?[{roomId:'kitchen',areaM2:areaPerPipe,spacingMm:100,kitchenCorridorPart:'supply'},...stripped[i],{roomId:'kitchen',areaM2:areaPerPipe,spacingMm:100,kitchenCorridorPart:'return'}]:stripped[i];});
  room.ground.spacingMm=enabled?100:(inactiveRoomSpacingMm??150);
  p.kitchenCorridor={enabled,widthM:1,lengthM,pipeCount:10,inactiveRoomSpacingMm:inactiveRoomSpacingMm??150};
  return p;
}
function projectCheck(ok,msg){if(!ok)throw Error(msg);}
function projectNumber(v,min,max,label){projectCheck(Number.isFinite(v)&&v>=min&&v<=max,label+'需在'+min+'～'+max+'之间');}
function projectArray(a,max,label){projectCheck(Array.isArray(a)&&a.length<=max,label+'列表无效或数量超限');}
function projectNames(a,label){const ids=new Set();for(const x of a){
  projectCheck(x&&typeof x==='object',label+'项目格式无效');
  projectCheck(typeof x.id==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(x.id)&&!['__proto__','constructor','prototype'].includes(x.id)&&!ids.has(x.id),label+'ID需唯一且仅含字母数字、下划线或短横线');ids.add(x.id);
  projectCheck(typeof x.name==='string'&&x.name.trim().length>0&&x.name.length<=120,label+'名称不能为空或过长');}
  return ids;
}
export function validateProject(p){
  projectCheck(p&&['2.0','2.1'].includes(p.schemaVersion),'需要schemaVersion为2.0或2.1的项目JSON');
  validatePressureSettings(p);
  if(p.floorPlan!==undefined)validateFloorPlan(p.floorPlan);
  if(p.costs!==undefined)validateCosts(p.costs);
  projectCheck(typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=200,'项目名称不能为空或过长');
  projectNumber(p.supplyC,5,80,'供水温度');
  projectArray(p.environments,30,'环境');projectArray(p.rooms,20,'房间');projectArray(p.surfaces,200,'围护构件');projectArray(p.loops,60,'地暖回路');
  projectCheck(p.environments.length>0&&p.rooms.length>0,'至少保留一个环境和一个房间');
  const envs=projectNames(p.environments,'环境'),rooms=projectNames(p.rooms,'房间');projectNames(p.surfaces,'构件');projectNames(p.loops,'回路');
  if(p.floorPlan)projectCheck(p.floorPlan.regions.every(g=>rooms.has(g.roomId)),'户型边界引用不存在的房间');
  projectArray(p.airLinks??[],30,'房间间空气交换');projectNames(p.airLinks??[],'空气交换');
  projectCheck(!(p.airLinks?.length)||p.schemaVersion==='2.1','房间间空气交换需要2.1版项目格式');
  for(const l of p.airLinks??[]){projectCheck(rooms.has(l.a)&&rooms.has(l.b)&&l.a!==l.b,'空气交换连接房间无效');projectNumber(l.airflowM3h,0,2000,'双向交换风量 m³/h');}
  for(const e of p.environments){projectNumber(e.temperatureC,-100,100,'环境温度');projectCheck(['outdoor','fixed'].includes(e.kind),'环境类型无效');}
  const used=Object.fromEntries(p.rooms.map(r=>[r.id,0]));
  for(const r of p.rooms){
    projectNumber(r.areaM2,.1,1000,r.name+'面积');projectNumber(r.heightM,.5,10,r.name+'层高');
    projectNumber(r.infiltrationACH,0,10,'换气次数');projectNumber(r.thermalBridgeWperK,0,1000,'热桥热导');projectNumber(r.gainsW,0,50000,'其他得热');projectNumber(r.targetC,-50,60,'目标室温');
    projectCheck(envs.has(r.ventEnvId),'房间的换气/热桥环境不存在');
    const g=r.ground;projectCheck(g&&envs.has(g.belowEnvId),'地暖下方环境不存在');
    for(const [k,min,max] of [['spacingMm',50,300],['coverMm',1,150],['screedK',.1,10],['finishR',0,2],['insulationR',0,20],['slabMm',1,1000],['slabK',.1,10],['plasterMm',0,100],['plasterK',.1,10],['ceilingH',1,20]])projectNumber(g[k],min,max,'地面参数 '+k);
  }
  for(const s of p.surfaces){
    projectCheck(rooms.has(s.roomId),'构件所属房间不存在');projectCheck(Object.hasOwn(surfaceKinds,s.kind),'构件类型无效');
    projectNumber(s.areaM2,.001,10000,'构件净面积');projectNumber(s.quantity,1,100,'数量');projectCheck(Number.isInteger(s.quantity),'构件数量需为整数');
    const [type,id]=String(s.boundary).split(':');projectCheck(type==='env'?envs.has(id):type==='room'&&rooms.has(id)&&id!==s.roomId,'构件相邻环境无效或指向自身');
    projectCheck(['u','layers'].includes(s.mode),'传热输入方式无效');
    if(s.xps){
      projectCheck(s.mode==='u'&&isOutdoorWall(p,s),'XPS联动只适用于直接朝室外、按U值输入的墙体');
      projectNumber(s.xps.thicknessMm,0,300,'XPS厚度 mm');projectNumber(s.xps.conductivity,.02,.08,'XPS导热系数');
      projectNumber(s.xps.otherResistance,.05,20,'除XPS外的墙体及表面热阻');
    }
    if(s.mode==='layers'){
      projectNumber(s.rInside,0,1,'内侧表面热阻');projectNumber(s.rOther,0,1,'另一侧表面热阻');
      projectArray(s.layers,15,'材料层');projectCheck(s.layers.length>0,'至少需要一层材料');
      for(const l of s.layers){projectNumber(l.thicknessMm,.1,2000,'材料厚度');projectNumber(l.conductivity,.005,100,'材料导热系数');}
    }else projectNumber(s.U,0,20,'构件U值');
    if(s.kind==='floor')used[s.roomId]+=s.areaM2*s.quantity;
  }
  for(const l of p.loops){
    projectNumber(l.lengthM,1,500,'回路长度');projectNumber(l.flowLmin,.05,30,'回路流量');projectNumber(l.outerDiameterMm,6,40,'管外径');projectNumber(l.wallMm,.2,10,'管壁厚');projectCheck(l.wallMm*2<l.outerDiameterMm,'管壁厚度不能超过半径');projectNumber(l.pipeK,.1,10,'管材导热系数');
    projectArray(l.segments,30,'回路分段');projectCheck(l.segments.length>0,'每路至少有一个供热分段');
    for(const s of l.segments){projectCheck(rooms.has(s.roomId),'回路分段引用的房间不存在');projectNumber(s.areaM2,.01,1000,'分段有效面积');if(s.spacingMm!=null){projectNumber(s.spacingMm,0,300,'分段间距 mm');projectCheck(s.spacingMm===0||s.spacingMm>=50,'分段间距需为0（随房间）或50～300mm');}used[s.roomId]+=s.areaM2;}
  }
  for(const r of p.rooms)projectCheck(used[r.id]<=r.areaM2+.0001,r.name+'的铺管有效面积与未铺管地板面积合计超过房间面积');
  if(p.kitchenCorridor){const k=p.kitchenCorridor;projectCheck(typeof k.enabled==='boolean'&&k.widthM===1&&k.pipeCount===10,'厨房通道参数无效');projectNumber(k.lengthM,.5,3,'厨房有效裸管长度 m');
    const legs=p.loops.flatMap(l=>l.segments).filter(s=>s.kitchenCorridorPart);projectCheck(k.enabled?legs.length===10:legs.length===0,'厨房通道管段数量不一致，请关闭或重新设置');
    for(const l of p.loops)if(k.enabled){projectCheck(l.segments[0].kitchenCorridorPart==='supply'&&l.segments.at(-1).kitchenCorridorPart==='return','厨房供回水段顺序错误');}
    for(const s of legs){projectCheck(s.roomId==='kitchen'&&s.spacingMm===100&&Math.abs(s.areaM2-k.lengthM/10)<1e-8,'厨房分段面积或间距与通道假设不一致');}
  }
  return p;
}
export function compileProject(p){
  validateProject(p);
  const env=Object.fromEntries(p.environments.map(e=>[e.id,e]));
  const rooms=Object.fromEntries(p.rooms.map(r=>[r.id,r]));
  const c={supplyC:p.supplyC,outdoorC:0,zones:[],links:[],loops:[]};
  for(const r of p.rooms)c.zones.push({id:r.id,areaM2:r.areaM2,heightM:r.heightM,HoutWperK:0,initialC:20,internalGainsW:r.gainsW,
    boundaries:[{id:'vent_'+r.id,HWperK:.335*r.areaM2*r.heightM*r.infiltrationACH,temperatureC:env[r.ventEnvId].temperatureC},
      {id:'bridge_'+r.id,HWperK:r.thermalBridgeWperK,temperatureC:env[r.ventEnvId].temperatureC}]});
  for(const s of p.surfaces){const [kind,id]=s.boundary.split(':'),H=surfaceU(s)*s.areaM2*s.quantity;
    if(kind==='room')c.links.push({a:s.roomId,b:id,HWperK:H,id:s.id});
    else c.zones.find(r=>r.id===s.roomId).boundaries.push({id:s.id,HWperK:H,temperatureC:env[id].temperatureC});
  }
  for(const l of p.airLinks??[])c.links.push({a:l.a,b:l.b,HWperK:.335*l.airflowM3h,id:l.id});
  for(const l of p.loops){const pipe={outerDiameter:l.outerDiameterMm/1000,wall:l.wallMm/1000,pipeK:l.pipeK};
    c.loops.push({id:l.id,lengthM:l.lengthM,flowLmin:l.flowLmin,floor:pipe,segments:l.segments.map(s=>{
      const g=rooms[s.roomId].ground,cf={...defaultFloor,...pipe,spacing:(s.spacingMm||g.spacingMm)/1000,coverAboveCrown:g.coverMm/1000,screedK:g.screedK,finishR:g.finishR,insulationR:g.insulationR,
        slabThickness:g.slabMm/1000,slabK:g.slabK,plasterThickness:g.plasterMm/1000,plasterK:g.plasterK,ceilingH:g.ceilingH,belowC:env[g.belowEnvId].temperatureC};
      resistances(cf,1000);
      return {zone:s.roomId,areaM2:s.areaM2,floor:cf};})});
  }
  return c;
}
export function projectBreakdown(p,result,group='category',roomId=null){
  const temps=Object.fromEntries(result.zones.map(r=>[r.id,r.temperatureC]));
  const env=Object.fromEntries(p.environments.map(e=>[e.id,e]));const room=Object.fromEntries(p.rooms.map(r=>[r.id,r]));
  const rows=[],internal=[];
  for(const s of p.surfaces){const [kind,id]=s.boundary.split(':'),row={id:s.id,name:room[s.roomId].name+' · '+s.name,
    category:s.lossCategory??(kind==='room'?'内部'+surfaceKinds[s.kind]:s.kind==='wall'?(env[id].kind==='outdoor'?'外墙':'相邻墙'):surfaceKinds[s.kind]),
    heatW:surfaceU(s)*s.areaM2*s.quantity*(temps[s.roomId]-(kind==='room'?temps[id]:env[id].temperatureC))};
    if(roomId){if(s.roomId===roomId)rows.push(row);else if(kind==='room'&&id===roomId)rows.push({...row,heatW:-row.heatW});}
    else (kind==='room'?internal:rows).push(row);
  }
  for(const l of p.airLinks??[]){const row={id:l.id,name:l.name,category:'房间空气交换',heatW:.335*l.airflowM3h*(temps[l.a]-temps[l.b])};
    if(roomId){if(roomId===l.a)rows.push(row);else if(roomId===l.b)rows.push({...row,heatW:-row.heatW});}else internal.push(row);}
  for(const r of p.rooms.filter(r=>!roomId||r.id===roomId)){const dt=temps[r.id]-env[r.ventEnvId].temperatureC;
    rows.push({id:'vent_'+r.id,name:r.name+' · 换气及漏风',category:'换气及漏风',heatW:.335*r.areaM2*r.heightM*r.infiltrationACH*dt},
      {id:'bridge_'+r.id,name:r.name+' · 热桥',category:'热桥',heatW:r.thermalBridgeWperK*dt});}
  const down=roomId?result.loops.reduce((sum,l)=>sum+(l.downByZone?.[roomId]??0),0):result.totalDownW;
  rows.push({id:'down',name:'地暖向楼下分流',category:'地暖向楼下分流',heatW:down});
  // Keep loss and gain separate when aggregating categories: do not hide heat gains by netting.
  const map=new Map();for(const r of rows){const key=group==='category'?r.category+(r.heatW<0?'_gain':'_loss'):r.id;
    if(map.has(key))map.get(key).heatW+=r.heatW;else map.set(key,{...r,name:group==='category'?r.category:r.name});}
  const entries=[...map.values()],lossTotalW=rows.reduce((s,r)=>s+Math.max(0,r.heatW),0),gainTotalW=rows.reduce((s,r)=>s+Math.max(0,-r.heatW),0);
  entries.sort((a,b)=>(b.heatW>=0)-(a.heatW>=0)||b.heatW-a.heatW);
  let rank=0;for(const r of entries){r.rank=r.heatW>1e-8?++rank:null;r.sharePercent=r.heatW>=0&&lossTotalW?100*r.heatW/lossTotalW:null;}
  const waterW=roomId?result.loops.reduce((s,l)=>s+(l.byZone[roomId]??0),0)+down:result.loops.reduce((s,l)=>s+l.waterW,0),otherGainsW=p.rooms.filter(r=>!roomId||r.id===roomId).reduce((s,r)=>s+r.gainsW,0);
  return {entries,internal,lossTotalW,gainTotalW,waterW,otherGainsW,energyResidualW:lossTotalW-gainTotalW-waterW-otherGainsW};
}
export function calculateProject(p,group='category',roomId=null){
  const config=compileProject(p);let result;
  try{result=solve(config);}catch(e){throw Error('未能求得热平衡，请检查孤立房间、热边界及地暖参数：'+e.message);}
  const targets=Object.fromEntries(p.rooms.map(r=>[r.id,r.targetC]));
  const atTarget=balance(config,targets);
  return {result,breakdown:projectBreakdown(p,result,group,roomId),atTarget};
}
export function serializeProject(p){validateProject(p);const saved=structuredClone(p);for(const s of saved.surfaces)if(s.xps)s.U=surfaceU(s);return JSON.stringify(saved,null,2);}
export function parseProject(text){projectCheck(text.length<=3000000,'JSON文件超过3MB');const p=JSON.parse(text);
  return validateProject(['2.0','2.1'].includes(p.schemaVersion)?p:fromLegacyProject(p));}
export function fromLegacyProject(c){
  projectCheck(Array.isArray(c.zones)&&Array.isArray(c.loops),'既不是通用项目JSON，也不是旧版case.json');
  const p={schemaVersion:'2.0',name:'我的水地暖项目',supplyC:c.supplyC,environments:[{id:'outside',name:'室外',kind:'outdoor',temperatureC:c.outdoorC??-20},{id:'below',name:'楼下',kind:'fixed',temperatureC:c.floor?.belowC??20}],rooms:[],surfaces:[],loops:[],notes:c.provenance??{}};
  const fixed=t=>{let e=p.environments.find(e=>e.kind==='fixed'&&e.temperatureC===t);if(!e){e={id:projectId('env'),name:'相邻空间 '+t+'℃',kind:'fixed',temperatureC:t};p.environments.push(e);}return e.id;};
  for(const z of c.zones){const f={...defaultFloor,...c.floor};p.rooms.push({id:z.id,name:z.id==='whole_home'?'全屋（原户型示例）':z.id,areaM2:z.areaM2,heightM:z.heightM,targetC:20,
    infiltrationACH:z.envelope?.infiltrationACH??0,thermalBridgeWperK:z.envelope?.thermalBridgeWperK??0,gainsW:(z.internalGainsW??0)+(z.solarGainsW??0)+(z.neighborNetGainsW??0),ventEnvId:'outside',
    ground:{spacingMm:f.spacing*1000,coverMm:f.coverAboveCrown*1000,screedK:f.screedK,finishR:f.finishR,insulationR:f.insulationR,belowEnvId:fixed(f.belowC),slabMm:f.slabThickness*1000,slabK:f.slabK,plasterMm:f.plasterThickness*1000,plasterK:f.plasterK,ceilingH:f.ceilingH}});
    const add=(id,name,kind,area,U,boundary)=>p.surfaces.push({id,name,kind,roomId:z.id,areaM2:area,quantity:1,U,mode:'u',boundary,rInside:.11,rOther:.11,layers:[]});
    if(z.envelope){const e=z.envelope;add('wall_'+z.id,'保温外墙','wall',e.exteriorWallNetAreaM2??e.exteriorLengthM*z.heightM-e.windowAreaM2,e.wallU,'env:outside');if(e.windowAreaM2>0)add('window_'+z.id,'外窗','window',e.windowAreaM2,e.windowU,'env:outside');}
    for(const b of z.boundaries??[]){const area=b.areaM2??Math.max(1,(b.HWperK??0)/20);
      add(b.id??projectId('wall'),b.id==='neighbor_aac_walls'?'加气砖分户墙':b.id==='corridor_neighbor_walls'?'混凝土分户墙':b.areaM2?'相邻墙':'旧边界（等效面积）','wall',area,b.U??b.HWperK/area,'env:'+fixed(b.temperatureC));}
  }
  for(const l of c.links??[]){const area=Math.max(1,l.HWperK/20);p.surfaces.push({id:l.id??projectId('internal'),name:'旧内部连接（等效面积）',kind:'wall',roomId:l.a,boundary:'room:'+l.b,areaM2:area,quantity:1,mode:'u',U:l.HWperK/area,rInside:.11,rOther:.11,layers:[]});}
  for(const l of c.loops)p.loops.push({id:l.id,name:l.id,lengthM:l.lengthM,flowLmin:l.flowLmin,outerDiameterMm:(l.floor?.outerDiameter??c.floor?.outerDiameter??.016)*1000,
    wallMm:(l.floor?.wall??c.floor?.wall??.0022)*1000,pipeK:l.floor?.pipeK??c.floor?.pipeK??.35,segments:l.segments.map(s=>({roomId:s.zone,areaM2:s.areaM2}))});
  return p;
}
