const drawingPanel=document.createElement('section');drawingPanel.id='drawing-panel';drawingPanel.className='stack';
fpBar.after(drawingPanel);
const drawingSyncBase=syncNavigation;
syncNavigation=function(rebuild=false){drawingSyncBase(rebuild);renderDrawingPanel();};
function renderDrawingPanel(){
 drawingPanel.hidden=!!pageRoom;
 if(drawingPanel.hidden)return;
 const active=hasPendingEdits?appliedProject:project;
 const walls=active.surfaces.filter(s=>isOutdoorWall(active,s)),windows=active.surfaces.filter(s=>s.kind==='window'&&active.environments.some(e=>e.kind==='outdoor'&&s.boundary==='env:'+e.id));
 const wasOpen=drawingPanel.querySelector('#drawing-details')?.open;
 const data=calculateProject(active).result,temps=Object.fromEntries(data.zones.map(z=>[z.id,z.temperatureC]));
 const boundaryRows=active.surfaces.filter(s=>['wall','window','door'].includes(s.kind)).map(s=>{const [kind,id]=s.boundary.split(':'),room=active.rooms.find(r=>r.id===s.roomId),other=kind==='room'?active.rooms.find(r=>r.id===id):active.environments.find(e=>e.id===id),t=kind==='room'?temps[id]:other.temperatureC;return '<tr><td>'+esc(s.name)+'</td><td>'+esc(room.name)+' '+num(temps[s.roomId])+'℃</td><td>'+esc(other.name)+' '+num(t)+'℃</td><td>'+num(s.areaM2,2)+'</td><td>'+num(surfaceU(s),2)+'</td><td>'+num(surfaceU(s)*s.areaM2*s.quantity*(temps[s.roomId]-t),1)+'</td></tr>';}).join('');
 const ua=[...walls,...windows].reduce((sum,s)=>sum+surfaceU(s)*s.areaM2*s.quantity,0);
 drawingPanel.innerHTML='<details id="drawing-details"><summary>传热参数与示例方案 · 当前墙窗 UA '+num(ua,3)+' W/K</summary><p>五房间数值示例。外墙 U 暂取0.40、外窗1.80；墙窗合计53.412 W/K，仅是对室外墙窗传热，不是全屋总散热。</p><p><strong>材料判定：</strong>剪力墙按钢筋混凝土，非剪力墙按加气混凝土砌块。I03/I04/I06/I07为200mm实心墙（U2.71）；I05为200mm加气墙（U0.59），I08为100mm加气墙（U1.03）。</p><p>图纸墙面积高度3.30m，空气体积净高3.10m。外墙U已含原构造保温，图纸方案不再叠加旧150mm XPS。所有构件仍可在各房间“墙窗构件”修改。</p><p><strong>相邻环境：</strong>楼梯间5℃、B户20℃由用户给定；电井10℃、公共走廊10℃暂估。四者在总览有独立滑块。客厅左墙中段临电井，非直接临电梯井。</p><p><strong>待核实：</strong>I01/I02按整层图分段估算，已替代旧16＋25㎡。分段长度、D01门高2.50m及U2.0均待核；I09围板、顶棚换热未独立计入。外墙分房长度为暂估。D05为敞口，默认交换风量0并不代表实际关门；200m³/h仅供敏感性比较。</p><div class="viz-row"><button class="btn btn-primary" id="use-drawing">载入五房间示例</button><button class="btn" id="use-drawing-open">载入敞口200m³/h对照</button><button class="btn" id="use-legacy">载入旧v3.2方案草稿</button></div><p class="text-small">载入会替换当前整套草稿，可撤销；点“应用修改”才保存。若要保留自定义方案，请先导出JSON。升级时会保留旧的已保存项目，需手动载入图纸方案。</p><details><summary>各墙窗两侧空气温度与传热明细（已应用）</summary><p>房间侧温度由联立热平衡求解；室外及邻区温度是边界输入。以下是空气温度，不是墙表面温度。负值表示该构件向本房间供热；内部墙只登记一次。</p><div class="table-responsive"><table class="table"><thead><tr><th>构件</th><th>本侧空气温度</th><th>另一侧空气温度</th><th>面积㎡</th><th>U</th><th>向外传热W</th></tr></thead><tbody>'+boundaryRows+'</tbody></table></div></details></details>';
 if(wasOpen)drawingPanel.querySelector('#drawing-details').open=true;
}
root.addEventListener('click',e=>{const id=e.target.closest('button')?.id;const next=id==='use-drawing'?sample:id==='use-drawing-open'?drawingOpenSample:id==='use-legacy'?legacySample:null;if(!next)return;
 if(!hasPendingEdits)appliedProject=copy(project);
 project=copy(next);hasPendingEdits=true;targetPlans.clear();roomIndex=surfaceIndex=loopIndex=0;updateAll(false);feedback('方案已载入草稿。点击应用修改查看各房间变化，或撤销恢复。');
});
