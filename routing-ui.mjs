import {mountAutoControls} from './auto-ui.mjs';
import {auditDrawing,validateDrawing,pathLength,distance,roundPath,exportDXF} from './routing-core.mjs';
export function mountRoutingEditor(host,sampleDrawing){
 const panel=document.createElement('section');panel.id='routing-editor';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','地暖布线编辑与检查');
 const style=document.createElement('style');style.textContent=`#routing-editor{position:fixed;inset:0;z-index:5000;background:#eff4f3;color:#203b3d;padding:16px;overflow:auto;font:14px system-ui;box-sizing:border-box}#routing-editor[hidden]{display:none}#routing-editor *{box-sizing:border-box}#routing-editor button,#routing-editor select,#routing-editor input{font:inherit;padding:7px 9px;border:1px solid #b9cecb;border-radius:7px;background:white;color:#183b3d}#routing-editor button{cursor:pointer}#routing-editor button.primary{background:#176663;color:white}#routing-editor .re-head{display:flex;justify-content:space-between;gap:12px;align-items:center}#routing-editor h2{margin:0;font-size:23px}#routing-editor .re-tools{display:flex;gap:7px;flex-wrap:wrap;margin:12px 0}#routing-editor .re-grid{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:14px}#routing-editor .re-canvas{background:white;border:1px solid #c6d8d4;border-radius:12px;overflow:hidden}#routing-editor svg{display:block;width:100%;height:640px!important;min-height:400px;touch-action:none;cursor:crosshair}#routing-editor aside{background:white;border-radius:12px;padding:14px;max-height:72vh;overflow:auto}#routing-editor label{display:block;margin:9px 0}#routing-editor input[type=number]{width:92px}#routing-editor .re-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#routing-editor .re-note{font-size:12px;color:#526d6d;line-height:1.6}#routing-editor .re-status{padding:9px;background:#e0eeeb;border-radius:8px;margin:8px 0;white-space:pre-line}#routing-editor .re-issue{display:block;width:100%;text-align:left;margin:5px 0;border-left:4px solid #c86230}#routing-editor table{width:100%;border-collapse:collapse;font-size:13px}#routing-editor td,#routing-editor th{padding:7px;border-bottom:1px solid #dae5e1;text-align:left}#routing-editor .re-bottom{padding:10px;border-top:1px solid #dde6e3}#routing-editor details{margin:10px 0}@media(max-width:760px){#routing-editor{padding:9px}#routing-editor .re-grid{grid-template-columns:1fr}#routing-editor aside{max-height:none}#routing-editor svg{height:420px!important;min-height:320px}}`;
 document.head.append(style);host.root.append(panel);
 panel.innerHTML=`<div class="re-head"><div><h2>地暖布线工作台</h2><div class="re-note">以米为坐标 · 绘制 → 检查 → 保存到项目 → 应用</div></div><button id="re-close">返回计算</button></div>
 <div class="re-tools"><button data-act="home">载入示例户型最新五回路</button><button data-act="new">新建空白布线</button><button data-act="undo">撤销</button><button data-act="redo">重做</button><button data-act="fit">适合窗口</button><button data-act="import">导入布线JSON</button><button data-act="export">导出布线JSON</button><button data-act="dxf">导出DXF</button><button data-act="svg">导出SVG</button></div>
 <div class="re-grid"><div class="re-canvas"><div class="re-tools" style="padding:0 10px"><select id="re-mode" aria-label="绘图工具"><option value="select">选择 / 拖动顶点</option><option value="pan">平移画布</option><option value="draw">手绘管线</option><option value="barrier">禁穿线（两点）</option><option value="obstacle">障碍区（两角）</option><option value="floor">允许布管区（两角）</option><option value="auto-zone">自动布管区（多边形）</option><option value="calibrate">校准底图（两点）</option></select><button data-act="finish">完成管线 / 区域</button><button data-act="cancel">取消绘制</button><label style="margin:0">网格 <input id="re-snap" type="number" min="0" max="500" step="10" value="10"> mm</label></div><svg id="re-svg" xmlns="http://www.w3.org/2000/svg" aria-label="可编辑布线画布"></svg><div class="re-bottom re-note" id="re-hint">滚轮缩放；选择后可拖动一个顶点。手绘管线先点击各折点，再点完成。回弯按设定半径圆滑，放不下时明确提示。</div></div>
 <aside><div class="re-row"><button data-act="check" class="primary">检查当前布线</button><button data-act="report">导出检查报告</button></div><div class="re-status" id="re-status" role="status"></div><label>当前回路 <select id="re-path"></select></label><label>回路编号 <input id="re-id" style="width:130px" maxlength="30"></label><label>供回上墙合计 <input id="re-riser" type="number" min="0" max="20" step=".1"> m</label><div class="re-row"><button data-act="properties">更新回路参数</button><button data-act="redraw">重绘此回路</button><button data-act="delete">删除此回路</button></div><label>选中顶点 X <input id="re-x" type="number" step=".01"> Y <input id="re-y" type="number" step=".01"></label><button data-act="vertex">更新顶点坐标</button>
 <details><summary>检查参数与底图</summary><label>最小弯曲半径 <input id="re-radius" type="number" min="50" max="1000" step="10"> mm</label><label>管外径 <input id="re-outer" type="number" min="6" max="40" step="1"> mm</label><label>外壁净距提醒值 <input id="re-clear" type="number" min="0" max="300" step="1"> mm</label><button data-act="settings">更新检查参数</button><p class="re-note">净距不足为提醒；交叉、管体重叠、禁穿线和障碍侵入为错误。弯曲半径是用户设计值，并非自动识别的厂家许可值。</p><button data-act="background">导入图片底图</button><label>校准两点真实距离 <input id="re-real" type="number" min=".01" step=".1" value="3"> m</label><button data-act="remove-background">移除图片</button></details>
 <details><summary>约束区域管理</summary><div id="re-constraints"></div><p class="re-note">允许布管区可由多个矩形拼接。穿墙孔需另加狭长允许区；禁穿线不能被允许区豁免。尚未建立约束时不会声称已检查越界。</p></details>
 <div id="re-lengths"></div><div class="re-tools"><button data-act="save" class="primary">保存布线到项目草稿</button><button data-act="sync">保存并同步实际管长</button></div><p class="re-note">同步匹配编号的回路管长，联动压降和预算；供热分段面积、管距、流量不会由图形自动推断。返回计算页后点击“应用修改并查看全屋”。</p><div id="re-issues"></div><details><summary>方法与开源许可</summary><div id="re-license" class="re-note"></div></details></aside></div><input id="re-file" type="file" accept=".json" hidden><input id="re-image" type="file" accept="image/png,image/jpeg,image/webp" hidden>`;
 const $=id=>panel.querySelector('#'+id),svg=$('re-svg'),clone=x=>JSON.parse(JSON.stringify(x)),escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let automatic=null;
 let data=null,selected='',vertex=-1,pending=[],report=null,history=[],future=[],view=[0,0,10,12],drag=null,redrawId=null,dirty=false,focusPoint=null,lastStored='';
 const colors=['#c53b3b','#d18b11','#8b52b7','#168b65','#2281b1'];
 const empty=()=>({version:1,paths:[],obstacles:[],floors:[],barriers:[],radiusMm:150,outerMm:16,clearanceMm:20});
 const current=()=>data.paths.find(p=>p.id===selected);
 function remember(){history.push(clone(data));if(history.length>20)history.shift();future=[];}
 function changed(){automatic?.invalidate();dirty=true;report=null;focusPoint=null;render();status('布线已修改，检查结果已失效。请重新检查。');}
 function status(s){$('re-status').textContent=s;}
 function fit(){const points=data.paths.flatMap(p=>p.points).concat(data.floors.flatMap(r=>[[r[0],r[1]],[r[2],r[3]]]));if(data.background)points.push([data.background.rect[0],data.background.rect[1]],[data.background.rect[2],data.background.rect[3]]);if(!points.length){view=[0,0,10,12];return;}let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;for(const [x,y]of points){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}view=[l-.35,t-.35,Math.max(1,r-l+.7),Math.max(1,b-t+.7)];}
 function pstr(points){return points.map(p=>p.join(',')).join(' ');}
 function render(){
  if(!data)return;
  const scale=view[2]/800;svg.setAttribute('viewBox',view.join(' '));
  let markup='<defs><pattern id="re-grid" width=".1" height=".1" patternUnits="userSpaceOnUse"><path d="M .1 0 H 0 V .1" fill="none" stroke="#dbe6e3" stroke-width=".0015"/></pattern></defs><rect x="'+view[0]+'" y="'+view[1]+'" width="'+view[2]+'" height="'+view[3]+'" fill="url(#re-grid)"/>';
  if(data.background){const b=data.background;markup+=`<image href="${b.data}" x="${b.rect[0]}" y="${b.rect[1]}" width="${b.rect[2]-b.rect[0]}" height="${b.rect[3]-b.rect[1]}" opacity=".45"/>`;}
  for(const r of data.floors)markup+=`<rect x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="#dcebe5" fill-opacity=".12" stroke="#8caaa2" stroke-width=".012"/>`;
  for(const r of data.obstacles)markup+=`<rect x="${r[0]}" y="${r[1]}" width="${r[2]-r[0]}" height="${r[3]-r[1]}" fill="#c8d5de" stroke="#778c98" stroke-width=".015"/>`;
  for(const z of data.autoZones??[])markup+=`<polygon points="${pstr(z.polygon)}" fill="#8a72b5" fill-opacity=".04" stroke="#9474b6" stroke-dasharray=".08 .05" stroke-width=".012"/>`;
  if(data.manifold){const m=data.manifold,h=m.headingDeg*Math.PI/180;markup+=`<circle cx="${m.x}" cy="${m.y}" r=".07" fill="#203b3d"/><path d="M ${m.x} ${m.y} l ${.3*Math.cos(h)} ${.3*Math.sin(h)}" stroke="#203b3d" stroke-width=".025"/><text x="${m.x}" y="${m.y-.15}" font-size=".15" fill="#203b3d">分水器</text>`;}
  for(const z of data.autoZones??[])for(const key of ['entryGate','exitGate'])if(z[key]){const p=z[key].point;markup+=`<circle cx="${p[0]}" cy="${p[1]}" r=".05" fill="#f0ab36"/>`;}
  for(const b of data.barriers)markup+=`<polyline points="${pstr(b)}" fill="none" stroke="#d83842" stroke-width=".025" stroke-dasharray=".08 .04"/>`;
  data.paths.forEach((p,i)=>{markup+=`<polyline points="${pstr(p.points)}" fill="none" stroke="${colors[i%colors.length]}" stroke-width="${p.id===selected?.024:.016}" stroke-linecap="round" stroke-linejoin="round"/>`;const start=p.points[0],end=p.points.at(-1);markup+=`<circle cx="${start[0]}" cy="${start[1]}" r=".035" fill="${colors[i%colors.length]}"/><rect x="${end[0]-.03}" y="${end[1]-.03}" width=".06" height=".06" fill="white" stroke="${colors[i%colors.length]}" stroke-width=".012"/>`;});
  if(current()&&vertex>=0){const p=current().points[vertex];markup+=`<circle cx="${p[0]}" cy="${p[1]}" r="${Math.max(.04,5*scale)}" fill="#f3ac36" stroke="white" stroke-width=".01"/>`;}
  for(const z of automatic?.getPreview()?.autoZones??[])markup+=`<polygon points="${pstr(z.polygon)}" fill="none" stroke="#2388cf" stroke-width=".012" stroke-dasharray=".05 .04"/>`;
  for(const p of automatic?.getPreview()?.paths??[])markup+=`<polyline points="${pstr(p.points)}" fill="none" stroke="#2388cf" stroke-width=".024" stroke-dasharray=".06 .035" opacity=".7"/>`;
  if(pending.length)markup+=`<polyline points="${pstr(pending)}" fill="none" stroke="#176663" stroke-width=".025"/>`+pending.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r=".035" fill="#176663"/>`).join('');
  for(const e of report?.issues??[])markup+=`<circle cx="${e.point[0]}" cy="${e.point[1]}" r=".05" fill="none" stroke="${e.severity==='error'?'#e02d43':'#d58c20'}" stroke-width=".012"/>`;
  if(focusPoint)markup+=`<circle cx="${focusPoint[0]}" cy="${focusPoint[1]}" r=".10" fill="none" stroke="#141414" stroke-width=".02"/>`;
  svg.innerHTML=markup;
  $('re-path').innerHTML='<option value="">选择回路</option>'+data.paths.map(p=>`<option value="${escape(p.id)}" ${selected===p.id?'selected':''}>${escape(p.id)} · ${(pathLength(p.points)+p.riserM).toFixed(2)} m</option>`).join('');
  const p=current();$('re-id').value=p?.id??'';$('re-riser').value=p?.riserM??1.2;if(p&&vertex>=0){$('re-x').value=p.points[vertex][0].toFixed(4);$('re-y').value=p.points[vertex][1].toFixed(4);}
  $('re-radius').value=data.radiusMm;$('re-outer').value=data.outerMm;$('re-clear').value=data.clearanceMm;
  $('re-lengths').innerHTML='<table><thead><tr><th>回路</th><th>地面 m</th><th>含上墙 m</th></tr></thead><tbody>'+data.paths.map(p=>`<tr><td>${escape(p.id)}</td><td>${pathLength(p.points).toFixed(2)}</td><td>${(pathLength(p.points)+p.riserM).toFixed(2)}</td></tr>`).join('')+'</tbody></table>';
  $('re-constraints').innerHTML=['floors','obstacles','barriers'].map((key,i)=>data[key].map((x,j)=>`<div>${['允许区','障碍区','禁穿线'][i]} ${j+1} <button data-remove="${key}" data-index="${j}">删除</button></div>`).join('')).join('');
  $('re-issues').innerHTML=report?'<h3>检查定位</h3>'+report.issues.slice(0,100).map((e,i)=>`<button class="re-issue" data-issue="${i}">${escape(e.id)} · ${escape(e.message)}</button>`).join('')+'<p class="re-note">'+escape(report.limitations)+(report.truncated?' 报告仅显示前300处。':'')+'</p>':'';
  automatic?.render();
 }
 function check(){report=auditDrawing(data);render();status(`检查完成：${report.errors}处错误，${report.warnings}处提醒${report.truncated?'（结果截断）':''}。\n${data.floors.length?'已启用允许区域检查。':'未设置允许区，未校核墙外越界。'}\n管长合计 ${report.lengths.reduce((s,l)=>s+l.totalM,0).toFixed(2)} m；圆点为起点，空心方框为终点。`);return report;}
 function download(name,text,type='application/json'){host.download(name,text,type);}
 function point(e,snap=true){const m=svg.getScreenCTM();if(!m)return [0,0];const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()),s=snap?Number($('re-snap').value)/1000:0;return s?[Math.round(p.x/s)*s,Math.round(p.y/s)*s]:[p.x,p.y];}
 function load(d){validateDrawing(d);remember();data=clone(d);selected=data.paths[0]?.id??'';vertex=-1;pending=[];redrawId=null;fit();changed();}
 function finish(){if($('re-mode').value==='auto-zone'){automatic.finishZone(pending);pending=[];$('re-mode').value='select';render();return;}if(pending.length<2)throw Error('请先画至少两个点');const points=roundPath(pending,data.radiusMm/1000).map(p=>p.map(x=>+x.toFixed(6)));remember();const id=redrawId??('P'+(data.paths.length+1));if(redrawId){current().points=points;delete current().controlPoints;}else{let next=id,n=1;while(data.paths.some(p=>p.id===next))next=id+'_'+n++;data.paths.push({id:next,points,riserM:1.2});selected=next;}pending=[];redrawId=null;$('re-mode').value='select';changed();}
 function save(sync){validateDrawing(data);if(sync){const r=check();if(r.errors)throw Error('请先处理红色错误；可以保存草稿，但暂不能同步管长');}host.save(clone(data),sync);dirty=false;status(sync?'已保存到项目草稿并同步匹配回路管长。返回计算页点击应用。':'已保存布线到项目草稿。返回计算页点击应用，或导出JSON留存。');}
 automatic=mountAutoControls({panel,get:()=>data,commit:next=>{remember();data=next;selected=data.paths[0]?.id??'';vertex=-1;changed();},mode:$('re-mode'),clearPending:()=>{pending=[];},status,fit,render});
 panel.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;try{
  if(b.id==='re-close'){automatic?.cancel();panel.hidden=true;host.focus();return;}
  if(b.dataset.remove){remember();data[b.dataset.remove].splice(+b.dataset.index,1);changed();return;}
  if(b.dataset.issue){focusPoint=report.issues[+b.dataset.issue].point;view=[focusPoint[0]-1,focusPoint[1]-1,2,2];render();return;}
  switch(b.dataset.act){
   case 'home':load(sampleDrawing);status('已载入最新五回路布线；尚未替换热工参数。检查、保存后可同步匹配回路长度。');break;
   case 'new':load(empty());break;
   case 'undo':if(history.length){future.push(clone(data));data=history.pop();selected=data.paths[0]?.id??'';vertex=-1;changed();}break;
   case 'redo':if(future.length){history.push(clone(data));data=future.pop();selected=data.paths[0]?.id??'';vertex=-1;changed();}break;
   case 'fit':fit();render();break;
   case 'finish':finish();break;
   case 'cancel':pending=[];redrawId=null;render();break;
   case 'check':check();break;
   case 'report':check();download('布线检查报告.json',JSON.stringify(report,null,2));break;
   case 'import':$('re-file').click();break;
   case 'export':validateDrawing(data);download('地暖布线.json',JSON.stringify(data));break;
   case 'dxf':download('地暖布线_mm.dxf',exportDXF(data),'application/dxf');break;
   case 'svg':download('地暖布线.svg',new XMLSerializer().serializeToString(svg),'image/svg+xml');break;
   case 'background':$('re-image').click();break;
   case 'remove-background':remember();delete data.background;changed();break;
   case 'save':save(false);break;
   case 'sync':save(true);break;
   case 'delete':if(current()){remember();data.paths=data.paths.filter(p=>p.id!==selected);selected='';vertex=-1;changed();}break;
   case 'redraw':if(!current())throw Error('先选择回路');redrawId=selected;pending=[];$('re-mode').value='draw';status('重绘 '+selected+'：点选折点，完成后替换原路径。可撤销。');break;
   case 'properties':{const p=current();if(!p)throw Error('先选择回路');const n=$('re-id').value.trim(),r=Number($('re-riser').value);if(!/^[\w-]{1,60}$/.test(n)||data.paths.some(x=>x!==p&&x.id===n)||!Number.isFinite(r)||r<0||r>20)throw Error('编号需唯一；上墙预留0～20m');remember();p.id=n;p.riserM=r;selected=n;changed();break;}
   case 'vertex':{const p=current(),x=Number($('re-x').value),y=Number($('re-y').value);if(!p||vertex<0||![x,y].every(v=>Number.isFinite(v)&&Math.abs(v)<1000))throw Error('先在图中选一个顶点，并填写有效坐标');remember();p.points[vertex]=[x,y];changed();break;}
   case 'settings':{const next={...data,radiusMm:+$('re-radius').value,outerMm:+$('re-outer').value,clearanceMm:+$('re-clear').value};validateDrawing(next);remember();data=next;changed();break;}
  }
 }catch(err){status(err.message);}});
 $('re-path').addEventListener('change',e=>{selected=e.target.value;vertex=-1;render();});
 $('re-mode').addEventListener('change',()=>{pending=[];redrawId=null;});
 $('re-file').addEventListener('change',async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>2800000)throw Error('布线JSON超过2.8MB');load(JSON.parse(await f.text()));}catch(err){status(err.message);}finally{e.target.value='';}});
 $('re-image').addEventListener('change',async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>20000000)throw Error('图片超过20MB');const image=await createImageBitmap(f),c=document.createElement('canvas'),k=Math.min(1,1200/Math.max(image.width,image.height));c.width=image.width*k;c.height=image.height*k;c.getContext('2d').drawImage(image,0,0,c.width,c.height);const uri=c.toDataURL('image/jpeg',.65);remember();data.background={data:uri,rect:[0,0,10,10*c.height/c.width]};fit();changed();status('底图已导入，请选择“校准底图”，点击两个已知距离的点。校准只改变底图，不缩放已有管线。');image.close();}catch(err){status(err.message);}finally{e.target.value='';}});
 svg.addEventListener('wheel',e=>{e.preventDefault();const p=point(e,false),factor=e.deltaY>0?1.15:1/1.15;if(view[2]*factor<.1||view[2]*factor>500)return;view=[p[0]+(view[0]-p[0])*factor,p[1]+(view[1]-p[1])*factor,view[2]*factor,view[3]*factor];render();},{passive:false});
 svg.addEventListener('pointerdown',e=>{try{const p=point(e),mode=$('re-mode').value;if(mode==='pan'){drag={type:'pan',start:point(e,false),view:[...view]};svg.setPointerCapture(e.pointerId);return;}
  if(mode==='select'){let best=Infinity,found=null;for(const l of data.paths)for(let i=0;i<l.points.length;i++){const dd=distance(p,l.points[i]);if(dd<best){best=dd;found=[l.id,i];}}if(found&&best<view[2]/25){selected=found[0];vertex=found[1];drag={type:'vertex',start:p,original:clone(data),moved:false};svg.setPointerCapture(e.pointerId);render();}return;}
  pending.push(p);if(mode!=='draw'&&mode!=='auto-zone'&&pending.length===2){const [a,b]=pending;if(distance(a,b)<.01)throw Error('两点太近');remember();if(mode==='barrier')data.barriers.push([a,b]);else if(mode==='calibrate'){if(!data.background)throw Error('请先导入底图');const real=+$('re-real').value;if(!(real>0&&real<1000))throw Error('真实距离无效');const ratio=real/distance(a,b);data.background.rect=data.background.rect.map((v,i)=>a[i%2]+(v-a[i%2])*ratio);}else{const rect=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];if(rect[2]-rect[0]<.01||rect[3]-rect[1]<.01)throw Error('矩形宽高至少1cm');data[mode==='floor'?'floors':'obstacles'].push(rect);}pending=[];changed();}else render();
 }catch(err){pending=[];status(err.message);}});
 svg.addEventListener('pointermove',e=>{if(!drag)return;if(drag.type==='pan'){const p=point(e,false);view[0]+=drag.start[0]-p[0];view[1]+=drag.start[1]-p[1];render();}else{const p=point(e);if(distance(p,drag.start)>.001){current().points[vertex]=p;drag.moved=true;report=null;dirty=true;render();}}});
 svg.addEventListener('pointerup',()=>{if(drag?.type==='vertex'&&drag.moved){history.push(drag.original);if(history.length>20)history.shift();future=[];changed();}drag=null;});
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){pending=[];redrawId=null;drag=null;render();}if((e.ctrlKey||e.metaKey)&&e.key==='z'&&!/INPUT|TEXTAREA/.test(e.target.tagName)){e.preventDefault();panel.querySelector('[data-act="undo"]').click();}});
 $('re-license').textContent=host.licenses;
 return {open(){
  const currentDrawing=host.get()?.pipeDrawing??host.defaultDrawing?.()??null;
  const stored=JSON.stringify(currentDrawing);
  if(!data||!dirty||stored!==lastStored){data=clone(currentDrawing??empty());validateDrawing(data);selected=data.paths[0]?.id??'';vertex=-1;history=[];future=[];report=null;dirty=false;fit();}
  lastStored=stored;panel.hidden=false;render();
  status(currentDrawing?'已打开当前项目布线。可检查、编辑或另行导出。':'选择工具开始绘图，或载入五回路示例。');
  $('re-close').focus();
 },getData:()=>data,getReport:()=>report};
}
