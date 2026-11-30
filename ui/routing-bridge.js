const routingHome=/*__ROUTING_HOME__*/null,routingTrial=/*__ROUTING_TRIAL__*/null;
const routingApp=RoutingEditor.mountRoutingEditor({root,get:()=>project,licenses:/*__ROUTING_LICENSE__*/null,
 focus:()=>root.querySelector('#routing-open')?.focus(),
 download:(filename,text,mime)=>{
  // Same native/offline download bridge as the rest of the application.
  const blob=new Blob([text],{type:mime??'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 },
 save:(drawing,sync)=>{
  const next=copy(project);next.pipeDrawing=drawing;
  if(sync){let matched=0;for(const path of drawing.paths){const loop=next.loops.find(l=>l.id===path.id);if(!loop)continue;const length=RoutingEditor.pathLength(path.points)+path.riserM;if(length<1||length>500)throw Error(path.id+'管长超出计算模型1～500m范围');loop.lengthM=length;delete loop.lengthEstimate;matched++;}
   if(!matched)throw Error('没有匹配计算回路编号。请将布线编号设为 '+next.loops.map(l=>l.id).join('、'));
   next.geometryRef='routing-editor-v1';next.routingThermalStatus='管长来自编辑图；供热面积、分段顺序及间距必须人工核对';
  }
  RoutingEditor.validateDrawing(drawing);validateProject(next);if(new TextEncoder().encode(JSON.stringify(next)).length>2600000)throw Error('项目过大，请降低底图大小或单独导出布线JSON');
  if(!hasPendingEdits)appliedProject=copy(project);project=next;hasPendingEdits=true;targetPlans.clear();updateAll(false);
 }
},routingHome);
const beforeRoutingNavigation=syncNavigation;
syncNavigation=function(rebuild=false){beforeRoutingNavigation(rebuild);
 if(!subNav.querySelector('#routing-open')){const button=document.createElement('button');button.className='btn';button.id='routing-open';button.textContent='布线编辑与检查';button.onclick=()=>routingApp.open();subNav.append(button);}
};
const routingLoad=document.createElement('section');routingLoad.className='stack';routingLoad.id='routing-latest';
routingLoad.innerHTML='<details><summary>最新布线与水力试算方案 · v3.4</summary><p>卧室12cm、湿区10cm，C4/C5约60.23/60.70m。热工条件为42℃供水、室外−40℃、20kPa分集水器压差，阀件5kPa@2L/min；上下邻居20℃，上下边界U=1.0，均含明确假设。此方案带有可编辑管线。</p><button class="btn" id="routing-load-trial">载入最新方案草稿</button><p class="text-small">载入会替换当前草稿；可撤销，应用后才保存。编辑图修改不会自动推断房间供热面积。原管路图是旧参考图，新的可编辑图请在“布线编辑与检查”查看。</p></details>';
projectControls.before(routingLoad);
const beforeRoutingNav2=syncNavigation;
syncNavigation=function(rebuild=false){beforeRoutingNav2(rebuild);routingLoad.hidden=!!pageRoom||pageDetail!=='settings';};
routingLoad.querySelector('button').onclick=()=>{if(!hasPendingEdits)appliedProject=copy(project);project=copy(routingTrial);hasPendingEdits=true;targetPlans.clear();updateAll(false);feedback('最新布线与假设试算已载入草稿，请应用后查看全屋结果。');};
// Validate optional drawing data on project imports without changing legacy JSON.
const validateBeforeRouting=validateProject;
validateProject=function(p){validateBeforeRouting(p);if(p.pipeDrawing)RoutingEditor.validateDrawing(p.pipeDrawing);};
window.__routingTest={audit:RoutingEditor.auditDrawing,home:routingHome,editor:routingApp};
const renderApplyBeforeRouting=renderApplyPanel;
renderApplyPanel=function(){renderApplyBeforeRouting();if(project.pipeDrawing){const mismatched=project.pipeDrawing.paths.filter(p=>{const l=project.loops.find(l=>l.id===p.id);return l&&Math.abs(l.lengthM-RoutingEditor.pathLength(p.points)-p.riserM)>.01;});if(mismatched.length)applyPanel.insertAdjacentHTML('beforeend','<div class="text-small" role="status">布线与计算管长不一致：'+mismatched.map(p=>esc(p.id)).join('、')+'。参数间距变化不会重排图形，请在布线工作台核对后同步。</div>');}};
