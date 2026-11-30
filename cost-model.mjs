import {costBudgetSource} from './cost-data.mjs';
// Illustrative rates with user overrides. Quantities follow the current model.
export const costDefaults={version:1,wastePercent:7,roundM:5,includeControls:true,fillMode:'site',laborBasis:'area',laborLow:null,laborHigh:null,transportLow:null,transportHigh:null,otherLow:0,otherHigh:0,overrides:{}};
export function validateCosts(c){
 if(!c||typeof c!=='object'||Array.isArray(c))throw Error('预算参数格式无效');
 const number=(v,min,max,label)=>{if(!Number.isFinite(v)||v<min||v>max)throw Error(label+'超出允许范围');};
 if(c.version!==undefined&&c.version!==1)throw Error('预算版本不兼容');
 for(const [k,min,max] of [['wastePercent',0,50],['roundM',.1,100]])if(c[k]!==undefined)number(c[k],min,max,k);
 if(c.includeControls!==undefined&&typeof c.includeControls!=='boolean')throw Error('温控预算开关无效');
 if(c.fillMode!==undefined&&!['site','ready'].includes(c.fillMode))throw Error('回填计价方案无效');
 if(c.laborBasis!==undefined&&!['area','length','fixed'].includes(c.laborBasis))throw Error('人工计价方式无效');
 for(const stem of ['labor','transport','other']){for(const side of ['Low','High'])if(c[stem+side]!=null)number(c[stem+side],0,1e7,stem+side);if(c[stem+'Low']!=null&&c[stem+'High']!=null&&c[stem+'Low']>c[stem+'High'])throw Error('费用下限不能大于上限');}
 if(c.overrides!==undefined){if(!c.overrides||typeof c.overrides!=='object'||Array.isArray(c.overrides))throw Error('报价修改格式无效');
  for(const [id,o] of Object.entries(c.overrides)){if(!costBudgetSource.rows.some(r=>r.id===id)||!o||typeof o!=='object'||Array.isArray(o))throw Error('报价项目无效');for(const k of Object.keys(o)){if(!['quantity','low','high'].includes(k))throw Error('报价字段无效');if(o[k]!=null)number(o[k],0,1e7,k);}
   const base=costBudgetSource.rows.find(r=>r.id===id);if((o.low??base.low)>(o.high??base.high))throw Error(base.name+'单价下限不能大于上限');}
 }
 return c;
}
export function estimateCost(p){
 const c={...costDefaults,...p.costs};validateCosts(c);
 const lengthM=p.loops.reduce((a,l)=>a+l.lengthM,0),areaM2=p.rooms.reduce((a,r)=>a+r.areaM2,0);
 const up=(x,step)=>Math.ceil(x/step-1e-10)*step;
 const loops=p.loops.map(l=>({id:l.id,lengthM:l.lengthM,purchaseM:up(l.lengthM*(1+c.wastePercent/100),c.roundM)}));
 const purchaseM=loops.reduce((a,l)=>a+l.purchaseM,0);
 // Match the original 52.91 m² / 61 mm baseline; proportionally estimate quantities, not a mix design.
 const volumeM3=p.rooms.reduce((a,r)=>{const ds=p.loops.filter(l=>l.segments.some(s=>s.roomId===r.id)).map(l=>l.outerDiameterMm);return a+r.areaM2*(r.ground.coverMm+(ds.length?Math.max(...ds):16))/1000;},0);
 const items=costBudgetSource.rows.filter(r=>(!r.control||c.includeControls)&&(!r.fillMode||r.fillMode===c.fillMode)).map(r=>{
  const o=c.overrides[r.id]??{};let q=r.quantity;
  if(r.rule==='pipe')q=purchaseM;else if(r.rule==='loop2')q=p.loops.length*2;else if(r.rule==='loops')q=p.loops.length;
  else if(r.rule==='area')q=up(areaM2*56/52.91,1);else if(r.rule==='clips')q=up(lengthM*3*1.05,100);else if(r.rule==='fill')q=r.quantity*volumeM3/(52.91*.061);
  const quantity=o.quantity??q,low=o.low??r.low,high=o.high??r.high;
  return {...r,autoQuantity:q,quantity,low,high,amountLow:quantity*low,amountHigh:quantity*high,modified:Object.keys(o).some(k=>o[k]!=null)};
 });
 const materialLow=items.reduce((a,x)=>a+x.amountLow,0),materialHigh=items.reduce((a,x)=>a+x.amountHigh,0);
 const extras=[['labor','地暖及回填施工人工',c.laborBasis==='area'?areaM2:c.laborBasis==='length'?lengthM:1,c.laborBasis==='area'?'㎡':c.laborBasis==='length'?'m':'项'],['transport','运输、上楼或泵送',1,'项'],['other','其他补充费用',1,'项']].map(([id,name,quantity,unit])=>({id,name,quantity,unit,low:c[id+'Low'],high:c[id+'High'],amountLow:c[id+'Low']==null?null:quantity*c[id+'Low'],amountHigh:c[id+'High']==null?null:quantity*c[id+'High']}));
 const missing=extras.filter(x=>x.low==null||x.high==null).map(x=>x.name),knownLow=materialLow+extras.reduce((a,x)=>a+(x.amountLow??0),0),knownHigh=materialHigh+extras.reduce((a,x)=>a+(x.amountHigh??0),0);
 const groups=[...new Set(items.map(x=>x.category))].map(name=>({name,low:items.filter(x=>x.category===name).reduce((a,x)=>a+x.amountLow,0),high:items.filter(x=>x.category===name).reduce((a,x)=>a+x.amountHigh,0)}));
 const pipe=items.find(x=>x.id==='m6');
 return {lengthM,areaM2,volumeM3,purchaseM,items,extras,groups,loops:loops.map(l=>({...l,low:l.purchaseM*pipe.low,high:l.purchaseM*pipe.high})),materialLow,materialHigh,knownLow,knownHigh,missing,totalLow:missing.length?null:knownLow,totalHigh:missing.length?null:knownHigh,pipeQuantityOverridden:c.overrides.m6?.quantity!=null};
}
