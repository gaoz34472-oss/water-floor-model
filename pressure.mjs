// Pressure diagnostic at prescribed flow, not a coupled pump/network solver.
export const pressureDefaults={temperatureMode:'fixed',waterC:40,roughnessMm:.007,localPercent:20,availableKPa:null};
// Pure-water property samples: Anton Paar water table (IAPWS 2008 reference).
// Columns: Celsius, density kg/m3, dynamic viscosity mPa.s; linear interpolation.
const pressureWaterTable=[[5,1000,1.5182],[10,999.7,1.3059],[15,999.1,1.1375],[20,998.2,1.0016],[25,997,.89],[30,995.6,.7972],[35,994,.7191],[40,992.2,.6527],[45,990.2,.5958],[50,988,.5465],[55,985.7,.5036],[60,983.2,.466],[65,980.6,.4329],[70,977.8,.4035],[75,974.8,.3774],[80,971.8,.354]];
function pressureNumber(v,min,max,label){if(!Number.isFinite(v)||v<min||v>max)throw Error(label+'需在'+min+'～'+max+'之间');}
export function pressureWater(t){pressureNumber(t,5,80,'压降计算水温 ℃');let i=1;while(i<pressureWaterTable.length-1&&t>pressureWaterTable[i][0])i++;const a=pressureWaterTable[i-1],b=pressureWaterTable[i],x=(t-a[0])/(b[0]-a[0]);return {rho:a[1]+x*(b[1]-a[1]),mu:(a[2]+x*(b[2]-a[2]))/1000};}
export function validatePressureSettings(p){
 const c={...pressureDefaults,...p.pressure};if(!['fixed','mean'].includes(c.temperatureMode))throw Error('压降水温模式无效');pressureNumber(c.waterC,5,80,'参考水温');pressureNumber(c.roughnessMm,0,.1,'管内绝对粗糙度 mm');pressureNumber(c.localPercent,0,200,'默认局部损失比例 %');if(c.availableKPa!==null)pressureNumber(c.availableKPa,0,1000,'分集水器可用压差 kPa');
 for(const l of p.loops??[]){const h=l.pressure??{};if(h.localMode!==undefined&&!['inherit','percent','k'].includes(h.localMode))throw Error(l.id+'局部阻力方式无效');if(h.localPercent!==undefined)pressureNumber(h.localPercent,0,200,'回路局部损失比例 %');if(h.localK!==undefined)pressureNumber(h.localK,0,10000,'局部阻力系数 K');if(h.valveKv!=null)pressureNumber(h.valveKv,.001,1000,'等效阀件 Kv');}
 return c;
}
export function pressureFriction(Re,relativeRoughness){
 if(Re===0)return 0;if(Re<100)return 64/Re;
 const A=(2.457*Math.log(1/((7/Re)**.9+.27*relativeRoughness)))**16,B=(37530/Re)**16;
 return 8*((8/Re)**12+1/(A+B)**1.5)**(1/12);
}
export function loopPressure(loop,settings=pressureDefaults,waterC=settings.waterC){
 const c=validatePressureSettings({pressure:settings,loops:[loop]}),h=loop.pressure??{},D=(loop.outerDiameterMm-2*loop.wallMm)/1000;
 pressureNumber(D,.0001,.04,'实际内径 m');pressureNumber(loop.flowLmin,0,30,'流量 L/min');pressureNumber(loop.lengthM,1,500,'运行总管长 m');
 const {rho,mu}=pressureWater(waterC),velocityMps=(loop.flowLmin/60000)/(Math.PI*D*D/4),Re=rho*velocityMps*D/mu,friction=pressureFriction(Re,c.roughnessMm/1000/D),dynamicKPa=rho*velocityMps**2/2000;
 const straightKPa=friction*loop.lengthM/D*dynamicKPa,mode=h.localMode??'inherit',percent=mode==='inherit'?c.localPercent:(h.localPercent??20),localKPa=mode==='k'?(h.localK??0)*dynamicKPa:straightKPa*percent/100;
 const valveKPa=h.valveKv==null?null:100*(rho/1000)*(loop.flowLmin*.06/h.valveKv)**2,totalKPa=straightKPa+localKPa+(valveKPa??0);
 return {id:loop.id,waterC,rho,mu,innerDiameterMm:D*1000,velocityMps,Re,friction,regime:Re===0?'无流动':Re<2300?'层流':Re<4000?'过渡区（不确定性较大）':'湍流',straightKPa,localKPa,valveKPa,totalKPa,headM:totalKPa*1000/(rho*9.80665),marginKPa:c.availableKPa===null?null:c.availableKPa-totalKPa,localMode:mode,localPercent:percent,localK:h.localK??0};
}
export function pressureReport(p,thermalResult=null){
 const c=validatePressureSettings(p),rows=p.loops.map(l=>{let t=c.waterC;if(c.temperatureMode==='mean'){const r=thermalResult?.loops.find(x=>x.id===l.id);if(!r)throw Error('平均水温模式需要当前方案的回水计算结果');t=(p.supplyC+r.returnC)/2;}return {...loopPressure(l,c,t),name:l.name,lengthM:l.lengthM,flowLmin:l.flowLmin,rooms:[...new Set(l.segments.map(s=>p.rooms.find(r=>r.id===s.roomId)?.name??s.roomId))]};});
 const critical=rows.reduce((a,b)=>!a||b.totalKPa>a.totalKPa?b:a,null);
 return {settings:c,rows,critical,totalFlowLmin:rows.reduce((s,r)=>s+r.flowLmin,0),missingValveCount:rows.filter(r=>r.valveKPa===null).length};
}
