import RBush from './vendor/rbush/index.js';
import {dubins,arc,sampleLine,dist,len,selfClear} from './auto-geometry.mjs';
import {autoCandidate,validateAutoZones,autoInside} from './auto-routing.mjs';
import {validateDrawing,auditDrawing,pointSegment,segmentDistance,pathLength} from './routing-core.mjs';
const netCopy=x=>JSON.parse(JSON.stringify(x));
const netHead=(p,end=false)=>end?Math.atan2(p.at(-1)[1]-p.at(-2)[1],p.at(-1)[0]-p.at(-2)[0]):Math.atan2(p[1][1]-p[0][1],p[1][0]-p[0][0]);
const netClean=p=>p.filter((v,i)=>!i||dist(v,p[i-1])>1e-7);
function netVariants(g){const variants=[];for(const p of [g.path,...(g.alternatives??[])]){const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),xx=Math.min(...xs)+Math.max(...xs),yy=Math.min(...ys)+Math.max(...ys);for(const mx of [false,true])for(const my of [false,true]){const q=p.map(([x,y])=>[mx?xx-x:x,my?yy-y:y]);variants.push(q,[...q].reverse());}}return variants;}
export function validateManifold(m){if(!m||![m.x,m.y,m.headingDeg,m.pitchMm,m.riserM].every(Number.isFinite)||Math.abs(m.x)>1000||Math.abs(m.y)>1000||m.pitchMm<20||m.pitchMm>300||m.riserM<0||m.riserM>20)throw Error('请设置分水器位置、朝向、接口间距及上墙总长');}
function netTree(paths,exclude=[]){const tree=new RBush(),items=[];for(const p of paths)for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];if(exclude.some(q=>dist(a,q)<.055&&dist(b,q)<.055))continue;items.push({a,b,minX:Math.min(a[0],b[0]),minY:Math.min(a[1],b[1]),maxX:Math.max(a[0],b[0]),maxY:Math.max(a[1],b[1])});}tree.load(items);return tree;}
function netFree(d,tree,gap){return path=>{for(let i=0;i<path.length;i++){const p=path[i],a=path[Math.max(0,i-1)];if(!d.floors.some(r=>p[0]>=r[0]-1e-8&&p[0]<=r[2]+1e-8&&p[1]>=r[1]-1e-8&&p[1]<=r[3]+1e-8))return false;
 for(const r of d.obstacles){const dx=Math.max(r[0]-p[0],0,p[0]-r[2]),dy=Math.max(r[1]-p[1],0,p[1]-r[3]);if(Math.hypot(dx,dy)<d.outerMm/2000+.003)return false;}
 if(d.barriers.some(e=>segmentDistance(a,p,...e)<d.outerMm/2000+.003))return false;
 for(const e of tree.search({minX:Math.min(a[0],p[0])-gap,minY:Math.min(a[1],p[1])-gap,maxX:Math.max(a[0],p[0])+gap,maxY:Math.max(a[1],p[1])+gap}))if(segmentDistance(a,p,e.a,e.b)<gap)return false;
 }return true;};}
// A binary-heap priority queue keeps the bounded heading search responsive in offline browsers.
function netHeap(){const a=[];return {push(x){a.push(x);let i=a.length-1;while(i){const j=(i-1)>>1;if(a[j].f<=x.f)break;a[i]=a[j];i=j;}a[i]=x;},pop(){const out=a[0],x=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].f<a[j].f)j++;if(a[j].f>=x.f)break;a[i]=a[j];i=j;}a[i]=x;}return out;},get size(){return a.length;}};}
// A coarse reverse distance field guides the heading search through real doors instead of towards walls.
// Narrow holes missed by this guide fall back to Euclidean distance; only netFree admits a final path.
function netHeuristic(d,goal){const pitch=.08,l=Math.min(...d.floors.map(r=>r[0])),t=Math.min(...d.floors.map(r=>r[1])),r=Math.max(...d.floors.map(r=>r[2])),b=Math.max(...d.floors.map(r=>r[3])),nx=Math.ceil((r-l)/pitch)+1,ny=Math.ceil((b-t)/pitch)+1;
 if(nx*ny>40000)return p=>dist(p,goal);const free=new Uint8Array(nx*ny),cost=new Float64Array(nx*ny).fill(Infinity),heap=netHeap();
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const p=[l+x*pitch,t+y*pitch];if(d.floors.some(r=>p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3])&&!d.obstacles.some(r=>p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3]))free[y*nx+x]=1;}
 const gx=Math.round((goal[0]-l)/pitch),gy=Math.round((goal[1]-t)/pitch);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=gx+dx,y=gy+dy,k=y*nx+x;if(x>=0&&x<nx&&y>=0&&y<ny&&free[k]){const f=dist([l+x*pitch,t+y*pitch],goal);cost[k]=f;heap.push({x,y,f});}}
 while(heap.size){const p=heap.pop();if(p.f>cost[p.y*nx+p.x]+1e-9)continue;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const x=p.x+dx,y=p.y+dy,k=y*nx+x;if(x<0||x>=nx||y<0||y>=ny||!free[k])continue;const f=p.f+pitch*Math.hypot(dx,dy);if(f<cost[k]){cost[k]=f;heap.push({x,y,f});}}}
 return p=>{const x=Math.round((p[0]-l)/pitch),y=Math.round((p[1]-t)/pitch),v=x>=0&&x<nx&&y>=0&&y<ny?cost[y*nx+x]:Infinity;return Number.isFinite(v)?Math.max(dist(p,goal),v-pitch*1.5):dist(p,goal);};}
export async function routeConnector(d,from,to,blocked=[],options={}){
 const R=d.radiusMm/1000,gap=d.outerMm/1000+.004,free=netFree(d,netTree(blocked,[from.p,to.p]),gap),cancel=options.cancel??(()=>false);
 if(!free([from.p])||!free([to.p]))return null;
 const accept=p=>free(p)&&selfClear(p,gap);
 for(const c of dubins(from.p,from.h,to.p,to.h,R))if(accept(c.path))return {path:netClean(c.path),searched:0};
 if(options.directOnly)return null;
 const heap=netHeap(),seen=new Map(),step=R*Math.PI/8,grid=Math.max(.025,step/2),limit=options.limit??5000,heuristic=netHeuristic(d,to.p);
 heap.push({p:from.p,h:from.h,g:0,f:dist(from.p,to.p),parent:null,part:null});let expanded=0;
 while(heap.size&&expanded<limit){const n=heap.pop(),key=[Math.round(n.p[0]/grid),Math.round(n.p[1]/grid),((Math.round(n.h/(Math.PI/8))%16)+16)%16].join('/');if((seen.get(key)??Infinity)<=n.g)continue;seen.set(key,n.g);expanded++;
 if(expanded%160===0){await new Promise(r=>setTimeout(r,0));if(cancel())return null;}
 if(expanded%8===0||dist(n.p,to.p)<.8){for(const c of dubins(n.p,n.h,to.p,to.h,R).slice(0,3)){if(!free(c.path))continue;const parts=[c.path];let q=n;while(q.parent){parts.unshift(q.part);q=q.parent;}const path=netClean(parts.flat());if(accept(path))return {path,searched:expanded};}}
 for(const turn of [0,-1,1]){const part=turn?arc(n.p,n.h,turn,Math.PI/8,R):sampleLine(n.p,[n.p[0]+step*Math.cos(n.h),n.p[1]+step*Math.sin(n.h)]);if(!free(part))continue;const p=part.at(-1),h=n.h+turn*Math.PI/8,g=n.g+step*(turn?1.03:1);heap.push({p,h,g,f:g+heuristic(p)*1.1,parent:n,part});}
 }return null;
}
function netPorts(d,ids){const m=d.manifold,h=m.headingDeg*Math.PI/180,normal=[-Math.sin(h),Math.cos(h)],pitch=m.pitchMm/1000;return Object.fromEntries(ids.map((id,i)=>{const saved=m.ports?.[id];return [id,saved??{supply:[m.x+normal[0]*i*2*pitch,m.y+normal[1]*i*2*pitch],return:[m.x+normal[0]*(i*2+1)*pitch,m.y+normal[1]*(i*2+1)*pitch],headingDeg:m.headingDeg}];}));}
export async function generateNetwork(drawing,options={},onProgress=()=>{},cancel=()=>false){
 validateDrawing(drawing);validateAutoZones(drawing.autoZones??[]);validateManifold(drawing.manifold);
 const settings={wallMm:80,minCoverage:.60,maxLengthM:100,balance:true,...options};
 if(!(settings.wallMm>=10&&settings.wallMm<=300&&settings.minCoverage>=.3&&settings.minCoverage<=1&&settings.maxLengthM>=10&&settings.maxLengthM<=300))throw Error('自动布管参数无效');
 if(!drawing.floors.length)throw Error('完整重排必须先定义允许布管地面（包含门洞及穿墙通道）');
 const zones=(drawing.autoZones??[]).filter(z=>z.enabled!==false);if(!zones.length)throw Error('请先绘制供热区域');
 const ids=[...new Set(zones.map(z=>z.loopId))],ports=netPorts(drawing,ids),generated=new Map(),results=[];
 for(const id of ids){const p=ports[id];if(![p.supply,p.return].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))||!Number.isFinite(p.headingDeg))throw Error('分水器回路接口坐标无效：'+id);}
 for(let i=0;i<zones.length;i++){if(cancel())return {cancelled:true};onProgress(i,zones.length,'盘管 '+zones[i].name);await new Promise(r=>setTimeout(r,0));const g=autoCandidate(zones[i],drawing,settings);if(!g.ok){results.push({zone:zones[i].id,name:zones[i].name,status:'failed',reason:g.reason});return netFailure(drawing,settings,results,'区域盘管生成失败，完整方案未应用');}generated.set(zones[i].id,g);}
 // Repartition compatible two-zone rooms before routing. Feeder lengths are added in the final ranking.
 const layouts=[{zones:netCopy(zones),generated}];
 if(settings.balance){const groups=Object.create(null);for(const z of zones)if(z.balanceGroup)(groups[z.balanceGroup]??=[]).push(z);for(const pair of Object.values(groups)){if(pair.length!==2||pair[0].loopId===pair[1].loopId)continue;const bb=z=>[Math.min(...z.polygon.map(p=>p[0])),Math.min(...z.polygon.map(p=>p[1])),Math.max(...z.polygon.map(p=>p[0])),Math.max(...z.polygon.map(p=>p[1]))];const [a,b]=pair.sort((a,b)=>bb(a)[1]-bb(b)[1]),ar=bb(a),br=bb(b);if(a.polygon.length!==4||b.polygon.length!==4||Math.abs(ar[3]-br[1])>.001||Math.abs(ar[0]-br[0])>.001||Math.abs(ar[2]-br[2])>.001)continue;
 for(const f of [.5,.525,.55,.425,.575]){const split=ar[1]+(br[3]-ar[1])*f,aa={...a,polygon:[[ar[0],ar[1]],[ar[2],ar[1]],[ar[2],split],[ar[0],split]]},ba={...b,polygon:[[br[0],split],[br[2],split],[br[2],br[3]],[br[0],br[3]]]};const ga=autoCandidate(aa,drawing,settings),gb=autoCandidate(ba,drawing,settings);if(ga.ok&&gb.ok){const gs=new Map(generated);gs.set(a.id,ga);gs.set(b.id,gb);layouts.push({zones:zones.map(z=>z.id===a.id?aa:z.id===b.id?ba:z),generated:gs});}}
 break;}}
 let best=null,firstGap=null,lastReason='未找到可用路径';
 // Try short connections first, then bounded-curvature search. All original paths are replaced atomically.
 for(const layout of layouts){if(cancel())return {cancelled:true};let work=netCopy(drawing);work.paths=[];let okay=true;const loopResults=[];
 for(let n=0;n<ids.length;n++){const id=ids[n],group=layout.zones.filter(z=>z.loopId===id),port=ports[id],h=port.headingDeg*Math.PI/180;onProgress(n,ids.length,'分水器完整回路 '+id);await new Promise(r=>setTimeout(r,0));
 const choices=group.map(z=>netVariants(layout.generated.get(z.id)).filter(p=>p.every(q=>autoInside(q,z.polygon)&&!drawing.obstacles.some(r=>q[0]>=r[0]&&q[0]<=r[2]&&q[1]>=r[1]&&q[1]<=r[3]))));
 // Limit combinatorics; every stage remains one continuous pipe, never disconnected segments.
 let found=null;
 for(const useSearch of [false,true]){if(found)break;const attempts=Math.min(choices[0].length,useSearch?16:16);
 for(let choice=0;choice<attempts&&!found;choice++){if(cancel())return {cancelled:true};const coils=choices.map((cs,i)=>cs[(choice+i)%cs.length]);if(coils.some(x=>!x))continue;let path=[port.supply],pose={p:port.supply,h},failed=false;const permanent=work.paths.map(p=>p.points);
 const connect=async target=>{const blocked=[...permanent,...coils,...(path.length>1?[path]:[])];const r=await routeConnector(work,pose,target,blocked,{directOnly:!useSearch,cancel,limit:9000});if(!r)return false;path=netClean([...path,...r.path.slice(1)]);pose=target;return true;};
 for(let k=0;k<group.length;k++){const z=group[k],coil=coils[k];if(z.entryGate&&!await connect({p:z.entryGate.point,h:z.entryGate.headingDeg*Math.PI/180})){failed=true;break;}if(!await connect({p:coil[0],h:netHead(coil)})){failed=true;break;}path=netClean([...path,...coil.slice(1)]);pose={p:coil.at(-1),h:netHead(coil,true)};if(z.exitGate&&!await connect({p:z.exitGate.point,h:z.exitGate.headingDeg*Math.PI/180})){failed=true;break;}}
 if(failed||!await connect({p:port.return,h:h+Math.PI}))continue;const candidate=netCopy(work);candidate.paths.push({id,points:path,riserM:drawing.manifold.riserM});const lengthM=pathLength(path)+drawing.manifold.riserM;if(lengthM>settings.maxLengthM){lastReason=id+' 超过单路长度上限';continue;}const audit=auditDrawing(candidate);if(audit.errors){lastReason=id+' 完整路径几何复核未通过';continue;}found={drawing:candidate,lengthM};
 }}
 if(!found){okay=false;lastReason=id+'：未找到满足障碍、禁穿线及半径要求的完整供回水连接。可调整接口顺序、预留走管通道或区域边界。';break;}
 work=found.drawing;for(const z of group)loopResults.push({zone:z.id,name:z.name,status:'generated',coverage:layout.generated.get(z.id).coverage,lengthM:found.lengthM});
 }
 if(!okay)continue;const lengths=work.paths.map(p=>pathLength(p.points)+p.riserM),gap=Math.max(...lengths)-Math.min(...lengths);firstGap??=gap;if(!best||gap<best.gap){work.autoZones=work.autoZones.map(z=>layout.zones.find(v=>v.id===z.id)??z);best={drawing:work,results:loopResults,gap};}
 }
 if(cancel())return {cancelled:true};if(!best)return netFailure(drawing,settings,[{name:'完整重排',status:'failed',reason:lastReason}],'搜索未找到完整可行方案，原图未改动');
 const balanceInfo={attempted:settings.balance&&layouts.length>1,partitionSearch:layouts.length>1,beforeGapM:firstGap,afterGapM:best.gap,improved:best.gap<firstGap-.01};const audit=auditDrawing(best.drawing);best.drawing.autoGeneration={mode:'network',settings,results:best.results,balanceInfo,complete:true,createdAt:new Date().toISOString(),limitations:'完整路径启发式搜索，失败不代表无解；不保证全局最优。热工面积需另行核对。'};return {...best,audit,balanceInfo,complete:true};
}
function netFailure(d,settings,results,reason){return {drawing:netCopy(d),results,audit:auditDrawing(d),complete:false,reason,balanceInfo:{attempted:false}};}
