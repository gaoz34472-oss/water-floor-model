import RBush from './vendor/rbush/index.js';
import {orient2d} from './vendor/robust-predicates/esm/orient2d.js';
export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function pathLength(p){return p.slice(1).reduce((s,b,i)=>s+distance(p[i],b),0);}
const finitePoint=p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<1000);
export function validateDrawing(d){
 if(!d||d.version!==1||!Array.isArray(d.paths)||d.paths.length>60)throw Error('布线文件格式错误或超过60路');
 const ids=new Set();let n=0;
 for(const p of d.paths){if(typeof p.id!=='string'||!/^[\w-]{1,60}$/.test(p.id)||ids.has(p.id))throw Error('回路编号重复或无效');ids.add(p.id);
  if(!Array.isArray(p.points)||p.points.length<2||!p.points.every(finitePoint))throw Error('每路至少需要两个有限坐标点');n+=p.points.length;
  if(!Number.isFinite(p.riserM)||p.riserM<0||p.riserM>20)throw Error('上墙预留需在0～20m');}
 if(n>75000)throw Error('总顶点数超过75000');
 for(const key of ['obstacles','floors']){if(!Array.isArray(d[key])||d[key].length>200)throw Error('区域数量无效');for(const r of d[key])if(!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[2]<=r[0]||r[3]<=r[1])throw Error('矩形区域无效');}
 if(!Array.isArray(d.barriers)||d.barriers.length>100||!d.barriers.every(l=>Array.isArray(l)&&l.length===2&&l.every(finitePoint)))throw Error('禁穿线无效');
 if(!(d.radiusMm>=50&&d.radiusMm<=1000&&d.outerMm>=6&&d.outerMm<=40&&d.clearanceMm>=0&&d.clearanceMm<=300))throw Error('检查参数超出范围');
 if(d.background&&(!/^data:image\/(png|jpeg|webp);base64,/.test(d.background.data)||d.background.data.length>1200000||!d.background.rect?.every(Number.isFinite)))throw Error('底图格式或大小无效');
 if(d.autoZones!==undefined){if(!Array.isArray(d.autoZones)||d.autoZones.length>20)throw Error('自动区域最多20个');for(const z of d.autoZones)if(!z||typeof z.id!=='string'||typeof z.name!=='string'||typeof z.loopId!=='string'||!Array.isArray(z.polygon)||z.polygon.length<3||z.polygon.length>40||!z.polygon.every(finitePoint)||!Number.isFinite(z.spacingMm))throw Error('自动区域格式无效');}
 if(d.manifold){const m=d.manifold;if(![m.x,m.y,m.headingDeg,m.pitchMm,m.riserM].every(Number.isFinite)||!finitePoint([m.x,m.y])||m.pitchMm<20||m.pitchMm>300||m.riserM<0||m.riserM>20)throw Error('分水器参数无效');if(m.ports){if(typeof m.ports!=='object'||Object.keys(m.ports).length>60)throw Error('分水器接口无效');for(const [id,p] of Object.entries(m.ports))if(!/^[\w-]{1,60}$/.test(id)||!p||!finitePoint(p.supply)||!finitePoint(p.return)||!Number.isFinite(p.headingDeg))throw Error('分水器接口坐标无效');}}
 for(const z of d.autoZones??[]){for(const key of ['entryGate','exitGate'])if(z[key]&&(!finitePoint(z[key].point)||!Number.isFinite(z[key].headingDeg)))throw Error('强制穿墙点无效');if(z.binding&&(!finitePoint(z.binding.start)||!finitePoint(z.binding.end)))throw Error('绑定锚点无效');}
 return d;
}
export function pointSegment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],ll=dx*dx+dy*dy,t=ll?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/ll)):0;return distance(p,[a[0]+dx*t,a[1]+dy*t]);}
function on(p,a,b){return p[0]>=Math.min(a[0],b[0])-1e-10&&p[0]<=Math.max(a[0],b[0])+1e-10&&p[1]>=Math.min(a[1],b[1])-1e-10&&p[1]<=Math.max(a[1],b[1])+1e-10;}
export function intersects(a,b,c,d){const o1=orient2d(...a,...b,...c),o2=orient2d(...a,...b,...d),o3=orient2d(...c,...d,...a),o4=orient2d(...c,...d,...b);return (o1*o2<0&&o3*o4<0)||(o1===0&&on(c,a,b))||(o2===0&&on(d,a,b))||(o3===0&&on(a,c,d))||(o4===0&&on(b,c,d));}
export function segmentDistance(a,b,c,d){return intersects(a,b,c,d)?0:Math.min(pointSegment(a,c,d),pointSegment(b,c,d),pointSegment(c,a,b),pointSegment(d,a,b));}
const inside=(p,r)=>p[0]>=r[0]-1e-9&&p[0]<=r[2]+1e-9&&p[1]>=r[1]-1e-9&&p[1]<=r[3]+1e-9;
function edges(r){const [l,t,x,y]=r;return [[[l,t],[x,t]],[[x,t],[x,y]],[[x,y],[l,y]],[[l,y],[l,t]]];}
export function auditDrawing(d){
 validateDrawing(d);const issues=[],keys=new Set(),tree=new RBush(),all=[],r=d.outerMm/2000,near=d.outerMm/1000+d.clearanceMm/1000;let seq=0,minGap=Infinity,errorCount=0,warningCount=0;
 const add=(kind,id,point,message,severity='error')=>{const key=[kind,id,Math.round(point[0]*10),Math.round(point[1]*10)].join('/');if(keys.has(key))return;keys.add(key);if(severity==='error')errorCount++;else warningCount++;if(issues.length<300)issues.push({kind,id,point,message,severity});};
 for(const p of d.paths){let s=0;for(let i=1;i<p.points.length;i++){const a=p.points[i-1],b=p.points[i],len=distance(a,b);if(len<1e-10){add('zero',p.id,a,'重复顶点/零长度段','warning');continue;}all.push({minX:Math.min(a[0],b[0]),minY:Math.min(a[1],b[1]),maxX:Math.max(a[0],b[0]),maxY:Math.max(a[1],b[1]),a,b,id:p.id,i,s,len,seq:seq++});s+=len;}
  if(p.points.length===2)add('radius-unchecked',p.id,p.points[0],'仅直线，无回弯；请核对是否完整回路','warning');
  for(let i=1;i<p.points.length-1;i++){const a=p.points[i-1],b=p.points[i],c=p.points[i+1],ab=distance(a,b),bc=distance(b,c),ac=distance(a,c),cross=Math.abs(orient2d(...a,...b,...c));
   const angle=Math.acos(Math.max(-1,Math.min(1,((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(ab*bc||1))));
   if(angle>.12&&(ab>.025||bc>.025))add('corner',p.id,b,'未圆滑的折点：需要圆弧/回弯深化');
   if(cross>1e-12&&ab>1e-7&&bc>1e-7&&ab*bc*ac/(2*cross)<d.radiusMm/1000-.001)add('radius',p.id,b,'离散曲率半径小于设定最小值');}
 }
 tree.load(all);
 for(const e of all){const {a,b}=e;
  for(const f of tree.search({minX:e.minX-near,minY:e.minY-near,maxX:e.maxX+near,maxY:e.maxY+near})){
   if(f.seq<=e.seq||(f.id===e.id&&Math.abs(f.i-e.i)<=1))continue;
   const hit=intersects(a,b,f.a,f.b),mid=[(a[0]+b[0]+f.a[0]+f.b[0])/4,(a[1]+b[1]+f.a[1]+f.b[1])/4],id=e.id===f.id?e.id:e.id+' / '+f.id;
   if(hit){add('cross',id,mid,'中心线交叉或重叠');continue;}
   if(e.id===f.id&&Math.max(e.s,f.s)-Math.min(e.s+e.len,f.s+f.len)<Math.max(.05,2*r))continue;
   const gap=segmentDistance(a,b,f.a,f.b)-2*r;minGap=Math.min(minGap,gap);
   if(gap<-.0001)add('overlap',id,mid,'管体重叠');else if(gap<d.clearanceMm/1000-.0001)add('clearance',id,mid,'净距 '+(gap*1000).toFixed(1)+' mm，小于提醒值','warning');
  }
  for(const barrier of d.barriers)if(segmentDistance(a,b,...barrier)<r+1e-9)add('barrier',e.id,[(a[0]+b[0])/2,(a[1]+b[1])/2],'管体触及禁穿线');
  for(const rect of d.obstacles)if(inside(a,rect)||inside(b,rect)||edges(rect).some(([c,z])=>segmentDistance(a,b,c,z)<r))add('obstacle',e.id,[(a[0]+b[0])/2,(a[1]+b[1])/2],'管体侵入障碍区');
  if(d.floors.length){const count=Math.ceil(e.len/.02);for(let k=0;k<=count;k++){const x=a[0]+(b[0]-a[0])*k/count,y=a[1]+(b[1]-a[1])*k/count;if([[x,y],[x-r,y],[x+r,y],[x,y-r],[x,y+r]].some(pt=>!d.floors.some(rect=>inside(pt,rect)))){add('outside',e.id,[x,y],'管体采样超出允许区域');break;}}}
 }
 return {issues,truncated:keys.size>300,totalIssueLocations:keys.size,errors:errorCount,warnings:warningCount,minGapM:Number.isFinite(minGap)?minGap:null,lengths:d.paths.map(p=>({id:p.id,floorM:pathLength(p.points),totalM:pathLength(p.points)+p.riserM})),limitations:'长度按折线中心线；允许区域按20mm步长及管体四向采样，不是完整多边形布尔证明。曲率按离散点估算；不校核热负荷、防水、结构或厂家弯曲规则。未定义分集水器端口及上墙立管空间连接，须人工核对。'};
}
export function roundPath(points,R){
 if(points.length<3)return points.map(p=>[...p]);const out=[points[0]],corners=[];
 for(let i=1;i<points.length-1;i++){const a=points[i-1],b=points[i],c=points[i+1],u=distance(a,b),v=distance(b,c);if(!u||!v)throw Error('折点重复');const x=[(b[0]-a[0])/u,(b[1]-a[1])/u],y=[(c[0]-b[0])/v,(c[1]-b[1])/v],ang=Math.acos(Math.max(-1,Math.min(1,x[0]*y[0]+x[1]*y[1])));
  if(ang<1e-7){corners.push({b,cut:0});continue;}if(ang>Math.PI-.001)throw Error('180度折返需先画出回弯空间');const cut=R*Math.tan(ang/2);if(cut>u||cut>v)throw Error('线段太短，无法容纳所设弯曲半径');const sign=Math.sign(x[0]*y[1]-x[1]*y[0]),start=[b[0]-x[0]*cut,b[1]-x[1]*cut],center=[start[0]-x[1]*sign*R,start[1]+x[0]*sign*R];corners.push({b,cut,start,center,ang,sign});}
 for(let i=0;i<corners.length-1;i++)if(corners[i].cut+corners[i+1].cut>distance(corners[i].b,corners[i+1].b)-1e-8)throw Error('相邻圆弧空间不足，请拉开折点');
 for(const c of corners){if(!c.cut){out.push(c.b);continue;}out.push(c.start);const a=Math.atan2(c.start[1]-c.center[1],c.start[0]-c.center[0]),n=Math.ceil(R*c.ang/.008);for(let k=1;k<=n;k++)out.push([c.center[0]+R*Math.cos(a+c.sign*c.ang*k/n),c.center[1]+R*Math.sin(a+c.sign*c.ang*k/n)]);}
 out.push(points.at(-1));return out;
}
export function exportDXF(d){const a=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1015','9','$INSUNITS','70','4','0','ENDSEC','0','SECTION','2','ENTITIES'];const poly=(pts,layer)=>{a.push('0','LWPOLYLINE','100','AcDbEntity','8',layer,'100','AcDbPolyline','90',String(pts.length),'70','0');for(const [x,y]of pts)a.push('10',String(x*1000),'20',String(-y*1000));};for(const p of d.paths)poly(p.points,p.id);for(const r of d.obstacles)poly([...edges(r).map(x=>x[0]),[r[0],r[1]]],'OBSTACLES');for(const b of d.barriers)poly(b,'NO_CROSS');for(const r of d.floors)poly([...edges(r).map(x=>x[0]),[r[0],r[1]]],'FLOOR');a.push('0','ENDSEC','0','EOF');return a.join('\n');}
