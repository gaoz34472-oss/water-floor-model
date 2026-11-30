const G=.025,R=.15,TAU=2*Math.PI;
const snap=v=>Math.round(v/G)*G,dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),mod=a=>(a%TAU+TAU)%TAU;
const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const len=p=>p.slice(1).reduce((s,q,i)=>s+dist(q,p[i]),0);
function sampleLine(a,b,step=.008){const n=Math.max(1,Math.ceil(dist(a,b)/step));return Array.from({length:n+1},(_,i)=>[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]);}
function arc(start,h,turn,theta,rad=R,step=.008){const n=Math.max(1,Math.ceil(theta*rad/step));return Array.from({length:n+1},(_,i)=>{const q=turn*theta*i/n;return[start[0]+rad/turn*(Math.sin(h+q)-Math.sin(h)),start[1]+rad/turn*(-Math.cos(h+q)+Math.cos(h))];});}
function fillet(poly,rad=R){
 const p=poly.filter((q,i)=>!i||dist(q,poly[i-1])>1e-7),cuts=[];
 for(let i=1;i<p.length-1;i++){
  const h1=angle(p[i-1],p[i]),h2=angle(p[i],p[i+1]),delta=Math.atan2(Math.sin(h2-h1),Math.cos(h2-h1));
  const d=rad*Math.tan(Math.abs(delta)/2);cuts.push({i,h1,delta,d,a:[p[i][0]-d*Math.cos(h1),p[i][1]-d*Math.sin(h1)]});
 }
 for(let i=0;i<p.length-1;i++){const before=cuts.find(c=>c.i===i)?.d||0,after=cuts.find(c=>c.i===i+1)?.d||0;if(before+after>dist(p[i],p[i+1])+1e-6)throw Error('Insufficient straight for fillet');}
 let out=[p[0]];for(const c of cuts){out.push(...sampleLine(out.at(-1),c.a).slice(1));if(Math.abs(c.delta)>1e-7)out.push(...arc(c.a,c.h1,Math.sign(c.delta),Math.abs(c.delta),rad).slice(1));}
 out.push(...sampleLine(out.at(-1),p.at(-1)).slice(1));return out;
}

function dubins(a,ha,b,hb,rad=R){
 const D=dist(a,b)/rad,th=angle(a,b),al=mod(ha-th),be=mod(hb-th),sa=Math.sin(al),sb=Math.sin(be),ca=Math.cos(al),cb=Math.cos(be),cab=Math.cos(al-be),res=[];
 function add(types,t,p,q){if([t,p,q].every(Number.isFinite))res.push({types,pars:[mod(t),p,mod(q)]});}
 let p2=2+D*D-2*cab+2*D*(sa-sb),tmp=Math.atan2(cb-ca,D+sa-sb);if(p2>=0)add('LSL',-al+tmp,Math.sqrt(p2),be-tmp);
 p2=2+D*D-2*cab+2*D*(-sa+sb);tmp=Math.atan2(ca-cb,D-sa+sb);if(p2>=0)add('RSR',al-tmp,Math.sqrt(p2),-be+tmp);
 p2=-2+D*D+2*cab+2*D*(sa+sb);if(p2>=0){let p=Math.sqrt(p2),t=Math.atan2(-ca-cb,D+sa+sb)-Math.atan2(-2,p);add('LSR',-al+t,p,-be+t);}
 p2=D*D-2+2*cab-2*D*(sa+sb);if(p2>=0){let p=Math.sqrt(p2),t=Math.atan2(ca+cb,D-sa-sb)-Math.atan2(2,p);add('RSL',al-t,p,be-t);}
 tmp=(6-D*D+2*cab+2*D*(sa-sb))/8;if(Math.abs(tmp)<=1){const p=mod(TAU-Math.acos(tmp)),t=mod(al-Math.atan2(ca-cb,D-sa+sb)+p/2);add('RLR',t,p,al-be-t+p);}
 tmp=(6-D*D+2*cab+2*D*(-sa+sb))/8;if(Math.abs(tmp)<=1){const p=mod(TAU-Math.acos(tmp)),t=mod(-al-Math.atan2(ca-cb,D+sa-sb)+p/2);add('LRL',t,p,be-al-t+p);}
 return res.map(o=>{let path=[a],h=ha;for(let i=0;i<3;i++){const type=o.types[i],v=o.pars[i],pt=path.at(-1);if(type==='S')path.push(...sampleLine(pt,[pt[0]+v*rad*Math.cos(h),pt[1]+v*rad*Math.sin(h)]).slice(1));else{const sign=type==='L'?1:-1;path.push(...arc(pt,h,sign,v,rad).slice(1));h+=sign*v;}}if(dist(path.at(-1),b)>1e-5)throw Error('Dubins endpoint');return{...o,path,length:o.pars.reduce((s,v)=>s+v*rad,0)};}).sort((a,b)=>a.length-b.length);
}
function clearPath(path){
 const bins=new Map();let distance=0;
 for(let i=0;i<path.length;i++){
  const p=path[i];if(i)distance+=dist(path[i-1],p);const x=Math.floor(p[0]/.05),y=Math.floor(p[1]/.05);
  for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++)for(const q of bins.get(`${a},${b}`)||[])if(distance-q.s>.08&&dist(p,q.p)<.024)return false;
  const key=`${x},${y}`;if(!bins.has(key))bins.set(key,[]);bins.get(key).push({p,s:distance});
 }return true;
}
function selfClear(path,minimum=.04){
 const bins=new Map();let s=0;
 for(let i=0;i<path.length;i++){
  const p=path[i];if(i)s+=dist(path[i-1],p);const x=Math.floor(p[0]/.05),y=Math.floor(p[1]/.05);
  for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++)for(const q of bins.get(`${a},${b}`)||[])if(s-q.s>.1&&dist(p,q.p)<minimum)return false;
  const key=`${x},${y}`;if(!bins.has(key))bins.set(key,[]);bins.get(key).push({p,s});
 }return true;
}

export {fillet,dubins,sampleLine,arc,len,dist,selfClear};
