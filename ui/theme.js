// Presentation layer only. Thermal, hydraulic, cost and persistence models are unchanged.
const appHeader=root.children[1];appHeader.className='app-brand';
appHeader.innerHTML='<img src="/*__APP_ICON_URI__*/" alt="房屋与地暖盘管图标"><div><h2>水地暖模型<span class="app-version">v3.5</span></h2><p>看懂室温变化，找到适合每个房间的供暖方案</p><div id="app-project-label"></div></div>';
fpBar.id='fp-toolbar';fpNotice.id='fp-review-notice';
overviewControls.insertAdjacentHTML('afterbegin','<div class="global-title"><h3>供水与相邻环境</h3><p class="section-intro">这里的公共条件会影响全屋所有房间</p></div>');
const roomHeading=zoneSection.querySelector('.viz-row');roomHeading.hidden=false;
roomHeading.innerHTML='<div><h3>房间温度一览</h3><p class="section-intro">选择房间，调整参数或查看散热排名</p></div>';
workPanel.append(costPanel);
const polishedNavigation=syncNavigation;
syncNavigation=function(rebuild=false){polishedNavigation(rebuild);$('app-project-label').textContent=project.name;};
const polishedApply=renderApplyPanel;
renderApplyPanel=function(){polishedApply();applyPanel.classList.toggle('is-pending',hasPendingEdits);};
renderZones=function(data){
 $('ufh-zones').innerHTML=project.rooms.map(room=>{const z=data.zones.find(z=>z.id===room.id),delta=room.targetC-z.temperatureC;
  return '<div class="zone-cell"><button class="btn btn-block" type="button" data-action="select-zone" data-room="'+esc(room.id)+'" aria-label="'+esc(room.name)+'，'+num(z.temperatureC)+'摄氏度，查看房间" aria-pressed="'+(rankScope===room.id)+'"><span class="zone-content"><span class="room-card-title">'+esc(room.name)+'</span><span class="room-card-temp">'+num(z.temperatureC)+'<small style="font-size:14px;margin-left:3px">℃</small></span><span class="room-card-meta">'+num(room.areaM2,2)+' ㎡ · 管距 '+num(room.ground.spacingMm/10,0)+' cm</span><span class="room-card-gap'+(delta<=0?' reached':'')+'">'+(delta>0?'距目标还差 '+num(delta)+'℃':'已达到目标 '+num(room.targetC)+'℃')+'</span></span></button></div>';
 }).join('');
};
