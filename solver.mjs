// Steady water / floor / room heat balance. SI units unless named otherwise.
// Reduced 2-branch thermal model, NOT a certified EN 1264 or 2D FEM calculation.
// Importable in Node and browsers. No packages required.
export const water = {rho: 992.2, cp: 4179, mu: 0.000653, k: 0.63};
export const defaultFloor = {
  spacing: .15, outerDiameter: .016, wall: .0022, pipeK: .35,
  coverAboveCrown: .045, screedK: 1.4, finishR: .015,
  insulationR: .67, slabThickness: .12, slabK: 1.74,
  plasterThickness: .01, plasterK: .7, ceilingH: 6, belowC: 20,
  surfaceA: 8.92, surfaceN: 1.1
};
const pos = (x, label) => {if (!(Number.isFinite(x) && x > 0)) throw Error(label+' must be positive');};
export function bisect(f, lo, hi, iterations=40) {
  let flo=f(lo), fhi=f(hi);
  if (flo*fhi>0 || !Number.isFinite(flo+fhi)) throw Error('Root is not bracketed');
  for(let i=0;i<iterations;i++) {const mid=(lo+hi)/2, fm=f(mid);
    if(flo*fm<=0) {hi=mid;fhi=fm;} else {lo=mid;flo=fm;}}
  return (lo+hi)/2;
}
export function hydraulic(loop, floor=defaultFloor) {
  const d=floor.outerDiameter-2*floor.wall;
  pos(loop.flowLmin,'Flow'); pos(d,'Inner diameter'); pos(loop.lengthM,'Length');
  const flow=loop.flowLmin/60000, v=flow/(Math.PI*d*d/4);
  const Re=water.rho*v*d/water.mu, Pr=water.cp*water.mu/water.k;
  // Churchill Darcy friction: continuous laminar/transitional/turbulent formula.
  const roughness=loop.roughnessM??.000007;
  const A=(2.457*Math.log(1/((7/Re)**.9+.27*roughness/d)))**16;
  const B=(37530/Re)**16;
  const f=8*((8/Re)**12+1/(A+B)**1.5)**(1/12);
  const Gz=Re*Pr*d/loop.lengthM;
  const NuLam=3.66+.0668*Gz/(1+.04*Gz**(2/3));
  const turbulentNu = r => {const ff=(.79*Math.log(r)-1.64)**-2;
    return (ff/8)*(r-1000)*Pr/(1+12.7*Math.sqrt(ff/8)*(Pr**(2/3)-1));};
  // Transitional heat transfer is uncertain; interpolate 2300--4000.
  const Nu=Re<=2300?NuLam:Re>=4000?turbulentNu(Re):
    NuLam+(turbulentNu(4000)-NuLam)*(Re-2300)/1700;
  return {innerDiameterM:d,velocityMps:v,Re,filmH:Nu*water.k/d,
    straightPressureKPa:f*loop.lengthM/d*water.rho*v*v/2000,
    heatCapacityWperK:water.rho*flow*water.cp};
}
export function resistances(floor, filmH) {
  const c={...defaultFloor,...floor}, ro=c.outerDiameter/2, ri=ro-c.wall;
  for(const k of ['spacing','pipeK','coverAboveCrown','screedK'])pos(c[k],k);
  if(!Number.isFinite(c.insulationR)||c.insulationR<0)throw Error('Insulation resistance must be nonnegative');
  pos(ri,'Inner radius'); pos(filmH,'Water film');
  const z=c.coverAboveCrown+ro;
  // Periodic line-source approximation for upward spreading in wet screed.
  // Split into shared spreading excess + vertical cover: reduced-network closure.
  const spread=c.spacing/(2*Math.PI*c.screedK)*Math.log(
    c.spacing/(Math.PI*ro)*Math.sinh(2*Math.PI*z/c.spacing));
  const pipe=c.spacing*Math.log(ro/ri)/(2*Math.PI*c.pipeK);
  const film=c.spacing/(2*Math.PI*ri*filmH);
  const shared=pipe+film+spread-z/c.screedK;
  const upper=z/c.screedK+c.finishR;
  const lower=ro/c.screedK+c.insulationR+c.slabThickness/c.slabK+
    c.plasterThickness/c.plasterK+1/c.ceilingH;
  pos(shared,'Shared resistance'); pos(upper,'Upper resistance'); pos(lower,'Lower resistance');
  return {shared,upper,lower,spread,pipe,film};
}
export function localHeat(tw, ta, floor, R) {
  const {surfaceA:a,surfaceN:n,belowC:tb}=floor;
  // Solve for surface minus room temperature, with signed heat transfer.
  const calc=d=> {const up=a*Math.sign(d)*Math.abs(d)**n;
    const node=ta+d+R.upper*up, down=(node-tb)/R.lower;
    return {up,down,node,surfaceC:ta+d,total:up+down};};
  const residual=d=>{const v=calc(d);return v.node+R.shared*v.total-tw;};
  let lo=Math.min(tw,tb,ta)-ta-1,hi=Math.max(tw,tb,ta)-ta+1;
  let d=(lo+hi)/2;
  // Safeguarded Newton. Its monotonic scalar equation has one root.
  for(let i=0;i<25;i++) {const v=calc(d), f=v.node+R.shared*v.total-tw;
    if(Math.abs(f)<1e-9)return v;
    if(f>0)hi=d;else lo=d;
    const dq=a*n*Math.abs(d)**(n-1);
    const derivative=(1+R.upper*dq)*(1+R.shared/R.lower)+R.shared*dq;
    const next=d-f/derivative;d=next>lo&&next<hi?next:(lo+hi)/2;
  }
  return calc(d);
}
export function circuit(config, loop, temperatures, stepM2=.25) {
  const floor={...defaultFloor,...config.floor,...loop.floor};
  const hydro=hydraulic(loop,floor), C=hydro.heatCapacityWperK;
  let tw=config.supplyC, upW=0, downW=0, surfaceIntegral=0, area=0;
  let maxStripSurfaceC=-Infinity, minStripSurfaceC=Infinity;
  const byZone={},downByZone={};
  for(const seg of loop.segments) {
    const cf={...floor,...seg.floor}, R=resistances(cf,hydro.filmH), ta=temperatures[seg.zone];
    if(!Number.isFinite(ta))throw Error('Missing zone '+seg.zone);
    pos(seg.areaM2,'Segment area');
    const n=Math.ceil(seg.areaM2/stepM2), da=seg.areaM2/n;
    for(let i=0;i<n;i++) {
      const k1=localHeat(tw,ta,cf,R);
      const k2=localHeat(tw-da*k1.total/(2*C),ta,cf,R);
      const k3=localHeat(tw-da*k2.total/(2*C),ta,cf,R);
      const k4=localHeat(tw-da*k3.total/C,ta,cf,R);
      const avg=key=>(k1[key]+2*k2[key]+2*k3[key]+k4[key])/6;
      const up=avg('up')*da, down=avg('down')*da;
      tw-=(up+down)/C;upW+=up;downW+=down;
      surfaceIntegral+=avg('surfaceC')*da;area+=da;
      byZone[seg.zone]=(byZone[seg.zone]??0)+up;
      downByZone[seg.zone]=(downByZone[seg.zone]??0)+down;
      for(const k of [k1,k2,k3,k4]) {
        maxStripSurfaceC=Math.max(maxStripSurfaceC,k.surfaceC);
        minStripSurfaceC=Math.min(minStripSurfaceC,k.surfaceC);
      }
    }
  }
  return {id:loop.id,flowLmin:loop.flowLmin,returnC:tw,upW,downW,
    waterW:C*(config.supplyC-tw),energyResidualW:C*(config.supplyC-tw)-upW-downW,
    meanSurfaceC:surfaceIntegral/area,maxStripSurfaceC,minStripSurfaceC,areaM2:area,byZone,downByZone,...hydro};
}
export function outsideHeatLoss(zone) {
  // n is operating air changes/hour (NOT blower-door n50).
  if(zone.HoutWperK!=null)return zone.HoutWperK;
  const e=zone.envelope;
  const wallNet=e.exteriorWallNetAreaM2??(e.exteriorLengthM*zone.heightM-e.windowAreaM2);
  if(wallNet<0)throw Error('Window area exceeds gross exterior wall');
  const vent=.335*zone.areaM2*zone.heightM*
    (e.infiltrationACH+(e.mechanicalACH??0)*(1-(e.heatRecoveryEfficiency??0)));
  return wallNet*e.wallU+e.windowAreaM2*e.windowU+e.thermalBridgeWperK+vent;
}
export function balance(config, temperatures, stepM2=.25) {
  const loops=config.loops.map(l=>circuit(config,l,temperatures,stepM2));
  const zones=config.zones.map(z=> {
    const t=temperatures[z.id], Hout=outsideHeatLoss(z);
    const up=loops.reduce((s,l)=>s+(l.byZone[z.id]??0),0);
    // Exclude active heated floor from boundaries: downW is already in water balance.
    const boundaryLoss=(z.boundaries??[]).reduce((s,b)=>s+(b.HWperK??b.areaM2*b.U)*(t-b.temperatureC),0);
    const interzoneLoss=(config.links??[]).reduce((s,l)=>s+
      (l.a===z.id?l.HWperK*(t-temperatures[l.b]):l.b===z.id?l.HWperK*(t-temperatures[l.a]):0),0);
    const outsideLoss=Hout*(t-config.outdoorC);
    const gains=(z.internalGainsW??0)+(z.solarGainsW??0)+(z.neighborNetGainsW??0);
    return {id:z.id,temperatureC:t,HoutWperK:Hout,upW:up,outsideLossW:outsideLoss,
      boundaryLossW:boundaryLoss,interzoneLossW:interzoneLoss,gainsW:gains,
      residualW:up+gains-outsideLoss-boundaryLoss-interzoneLoss};
  });
  const flow=loops.reduce((s,l)=>s+l.flowLmin,0),area=loops.reduce((s,l)=>s+l.areaM2,0);
  return {zones,loops,totalUpW:loops.reduce((s,l)=>s+l.upW,0),
    totalDownW:loops.reduce((s,l)=>s+l.downW,0),
    meanReturnC:flow?loops.reduce((s,l)=>s+l.flowLmin*l.returnC,0)/flow:null,
    meanSurfaceC:area?loops.reduce((s,l)=>s+l.areaM2*l.meanSurfaceC,0)/area:null,
    maxStripSurfaceC:loops.length?Math.max(...loops.map(l=>l.maxStripSurfaceC)):null};
}
function linearSolve(M,b) {
  const a=M.map((r,i)=>[...r,b[i]]),n=b.length;
  for(let j=0;j<n;j++) {let p=j;for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[p][j]))p=i;
    [a[j],a[p]]=[a[p],a[j]];if(Math.abs(a[j][j])<1e-12)throw Error('Singular zone matrix');
    const d=a[j][j];for(let k=j;k<=n;k++)a[j][k]/=d;
    for(let i=0;i<n;i++)if(i!==j){const f=a[i][j];for(let k=j;k<=n;k++)a[i][k]-=f*a[j][k];}}
  return a.map(r=>r[n]);
}
export function solve(config, stepM2=.25) {
  let t=Object.fromEntries(config.zones.map(z=>[z.id,z.initialC??20]));
  for(let it=0;it<35;it++) {
    const result=balance(config,t,stepM2),r=result.zones.map(z=>z.residualW);
    const norm=Math.max(...r.map(Math.abs));
    if(norm<.02)return {...result,iterations:it+1,maxResidualW:norm};
    const cols=config.zones.map(z=> {const tp={...t,[z.id]:t[z.id]+.01};
      const rp=balance(config,tp,stepM2).zones.map(x=>x.residualW);return rp.map((x,i)=>(x-r[i])/.01);});
    const J=r.map((_,i)=>cols.map(c=>c[i])),step=linearSolve(J,r.map(x=>-x));
    let alpha=1,accepted=false;
    for(let k=0;k<15;k++) {
      const tn=Object.fromEntries(config.zones.map((z,i)=>[z.id,t[z.id]+alpha*step[i]]));
      const next=balance(config,tn,stepM2);
      if(Math.max(...next.zones.map(z=>Math.abs(z.residualW)))<norm) {t=tn;accepted=true;break;}alpha/=2;
    }
    if(!accepted)throw Error('Zone solution failed to converge');
  }
  throw Error('Zone iteration limit');
}
