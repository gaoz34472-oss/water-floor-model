// A draft wizard: no mutations to the active thermal project until Apply succeeds.
const fpBar=document.createElement('div');fpBar.className='viz-row';fpBar.innerHTML='<button class="btn btn-primary" id="fp-new">新建项目</button><button class="btn" id="fp-open">户型与房间</button><span class="text-small">导入图片 → 校正房间 → 填写热工参数</span>';mainNav.before(fpBar);
const fpPanel=document.createElement('section');fpPanel.id='fp-panel';fpPanel.className='stack';fpPanel.hidden=true;fpBar.after(fpPanel);
const fpNotice=document.createElement('div');fpNotice.className='text-small';mainNav.after(fpNotice);
let fpDraft=null,fpBase=null,fpRows=[],fpSelected=-1,fpMode='select',fpPoints=[],fpScalePoints=[],fpImage=null,fpDrag=-1;
function fpMessage(s){const el=$('fp-message');if(el)el.textContent=s;}
function fpInput(label,id,value,type='number'){return '<label class="field">'+label+'<input class="form-control" id="'+id+'" type="'+type+'" value="'+esc(value)+'"'+(type==='number'?' step="any"':'')+'></label>';}
function fpOpen(fresh){
 fpBase=fresh?{schemaVersion:'2.1',name:'新水地暖项目',supplyC:42,environments:[{id:'outside',name:'室外',kind:'outdoor',temperatureC:-20},{id:'below',name:'楼下',kind:'fixed',temperatureC:20}],rooms:[],surfaces:[],loops:[],airLinks:[]}:copy(project);
 fpDraft=copy(fpBase.floorPlan??{version:1,width:1000,height:700,image:'',metersPerPixel:null,regions:[]});
 fpRows=fpBase.rooms.map(r=>({roomId:r.id,name:r.name,area:r.areaM2,height:r.heightM,heat:0,spacing:r.ground.spacingMm,wall:0,window:0,wallU:.3,windowU:1.3,existing:true}));
 // Deleted rooms can leave old annotations in legacy exports; discard those annotations.
 fpDraft.regions=fpDraft.regions.filter(g=>fpRows.some(r=>r.roomId===g.roomId));fpSelected=fpRows.length?0:-1;fpPoints=[];fpScalePoints=[];fpMode='select';fpImage=null;
 fpPanel.hidden=false;workPanel.hidden=true;mainNav.hidden=true;
 fpPanel.innerHTML='<div class="viz-row"><h2>'+(fresh?'新建项目':'户型与房间')+'</h2><button class="btn" id="fp-cancel">取消，返回原项目</button></div><p>本页是草稿，点击底部“应用房间并进入参数设置”后生效。创建新项目会替换当前工作项目；旧方案请先用 JSON 导出。图片仅在本机处理。</p>'+
 '<div class="fields">'+fpInput('项目名称','fp-name',fpBase.name,'text')+fpInput('供水温度 ℃','fp-supply',fpBase.supplyC)+'</div><h3>1 · 导入户型图</h3><label class="field">PNG / JPG / WebP（最大 15 MB；PDF、DWG 请先导出图片）<input class="form-control" id="fp-file" type="file" accept="image/png,image/jpeg,image/webp"></label><div class="text-small">离线识别寻找封闭区域，不识别文字、材料或精确尺寸。家具、尺寸线、开门缺口可能造成漏检或误检；识别框必须逐个校正。也可不导图，直接添加房间。</div>'+
 '<div class="fields"><label class="field">图纸背景<select class="form-select" id="fp-polarity"><option value="light">白底深色墙线</option><option value="dark">深底亮色墙线（CAD截图）</option></select></label>'+fpInput('墙线亮度阈值 0～255','fp-threshold',150)+fpInput('补小缺口半径 0～5 px','fp-gap',2)+'</div><div class="viz-row"><button class="btn" id="fp-detect">自动识别候选房间</button><button class="btn" id="fp-add">添加房间（手动）</button></div>'+
 '<h3>2 · 标定尺寸与修改边界</h3><div class="viz-row"><button class="btn" data-fp-mode="select">选择 / 拖动顶点</button><button class="btn" data-fp-mode="draw">画当前房间边界</button><button class="btn" id="fp-finish">完成多边形</button><button class="btn" data-fp-mode="scale">标定：点选已知长度两端</button></div><div class="fields">'+fpInput('标定线实际长度 m','fp-distance',3)+'<button class="btn" id="fp-calibrate">应用比例尺</button><button class="btn" id="fp-measure">用图上面积填写当前房间</button></div><div id="fp-scale-info" class="text-small"></div><div style="overflow:auto"><canvas id="fp-canvas" aria-label="户型编辑画布，点击选择房间或绘制边界" style="display:block;width:100%;max-width:1000px;touch-action:none;border:1px solid #94a3b8;background:white"></canvas></div><div id="fp-mode-info" class="text-small"></div>'+
 '<h3>3 · 核对房间</h3><div id="fp-room-list" class="viz-row"></div><div id="fp-room-fields" class="stack"></div><div id="fp-message" role="status" aria-live="polite"></div><div class="viz-row"><button class="btn btn-primary" id="fp-apply">应用房间并进入参数设置</button></div><p class="text-small">新增房间默认采用演示地面材料、0.3次/h换气和1.6 L/min回路流量，均需核对。新回路按有效面积/管距加每路6m连接管估算，并按约80m盘管分路；这不是施工布管或水力设计。墙窗净面积、U值及相邻环境请在房间选项卡继续补全。</p>';
 const c=$('fp-canvas');c.width=fpDraft.width;c.height=fpDraft.height;
 if(fpDraft.image){const img=new Image();img.onload=()=>{if(!fpPanel.hidden){fpImage=img;fpDraw();}};img.src=fpDraft.image;}
 fpRenderRooms();fpDraw();
 c.addEventListener('pointerdown',fpPointerDown);c.addEventListener('pointermove',fpPointerMove);c.addEventListener('pointerup',()=>{fpDrag=-1;});c.addEventListener('pointercancel',()=>{fpDrag=-1;});
}
function fpRegion(){return fpDraft.regions.find(g=>g.roomId===fpRows[fpSelected]?.roomId);}
function fpRenderRooms(){
 $('fp-room-list').innerHTML=fpRows.map((r,i)=>'<button class="btn" data-fp-room="'+i+'" aria-pressed="'+(i===fpSelected)+'">'+esc(r.name)+'</button>').join('');
 const r=fpRows[fpSelected];if(!r){$('fp-room-fields').innerHTML='<p>还没有房间。请自动识别或手动添加。</p>';return;}
 const field=(k,label,type='number')=>'<label class="field">'+label+'<input class="form-control" data-fp-field="'+k+'" type="'+type+'" step="any" value="'+esc(r[k])+'"></label>';
 $('fp-room-fields').innerHTML='<div class="fields">'+field('name','房间名称','text')+field('area','实际净面积 ㎡（必填）')+field('height','净层高 m')+'</div>'+(r.existing?'<div class="text-small">已有房间的墙窗、回路、有效供暖面积和其他参数保持原值；面积修改后请在房间页核对有效供暖面积。</div>':'<div class="fields">'+field('heat','有效铺管面积 ㎡（必填）')+field('spacing','管距 mm')+'</div><details><summary>初始外墙与窗户（未知可留0，稍后补全）</summary><div class="fields">'+field('wall','扣窗后的净外墙面积 ㎡')+field('wallU','外墙 U W/(㎡·K)')+field('window','外窗面积 ㎡')+field('windowU','外窗 U W/(㎡·K)')+'</div><p>这里新增的墙窗连接室外；分户墙、室内隔墙、顶棚及不同朝向窗请随后在房间页添加。</p></details>')+'<div class="viz-row"><button class="btn" id="fp-delete">删除此房间</button><button class="btn" id="fp-clear-shape">清除边界（保留房间）</button></div><div class="text-small">边界只是户型标注，不会自动把边界全部当作外墙。图上面积只有点击“用图上面积填写”才会替换实际面积。</div>';
}
function fpDraw(){
 const c=$('fp-canvas');if(!c)return;const ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);if(fpImage)ctx.drawImage(fpImage,0,0,c.width,c.height);
 function path(points,color,fill){if(!points.length)return;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x*c.width,y*c.height):ctx.moveTo(x*c.width,y*c.height));if(fill)ctx.closePath();ctx.strokeStyle=color;ctx.lineWidth=3;ctx.stroke();if(fill){ctx.fillStyle=fill;ctx.fill();}}
 fpDraft.regions.forEach(g=>{const i=fpRows.findIndex(r=>r.roomId===g.roomId);if(i<0)return;path(g.points,i===fpSelected?'#e86810':'#1670bb',i===fpSelected?'#ff950033':'#1682c422');const p=g.points[0];ctx.font='bold 18px sans-serif';ctx.fillStyle='#111827';ctx.fillText(fpRows[i].name,p[0]*c.width+8,p[1]*c.height+24);if(i===fpSelected)g.points.forEach(p=>{ctx.fillStyle='#e86810';ctx.beginPath();ctx.arc(p[0]*c.width,p[1]*c.height,6,0,Math.PI*2);ctx.fill();});});
 path(fpPoints,'#dc2626',null);path(fpScalePoints,'#16a34a',null);fpScalePoints.forEach(p=>{ctx.fillStyle='#16a34a';ctx.fillRect(p[0]*c.width-5,p[1]*c.height-5,10,10);});
 const g=fpRegion(),area=g&&fpDraft.metersPerPixel?polygonArea(g.points)*c.width*c.height*fpDraft.metersPerPixel**2:null;
 $('fp-scale-info').textContent=(fpDraft.metersPerPixel?'已标定：'+(fpDraft.metersPerPixel*1000).toFixed(2)+' mm/像素':'尚未标定；不能由图纸推算面积')+(area?'；当前边界估算 '+area.toFixed(2)+' ㎡':'');
 $('fp-mode-info').textContent='当前模式：'+({select:'点击区域选择房间；拖动橙色顶点校正边界',draw:'逐点点击房间内边界，然后点击“完成多边形”',scale:'点击一段已知长度的两个端点，填写米数后应用比例尺'})[fpMode];
}
function fpPoint(e){const b=$('fp-canvas').getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))];}
function fpInside(p,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
function fpPointerDown(e){const p=fpPoint(e);if(fpMode==='draw'){if(fpSelected<0){fpMessage('请先添加或选择房间');return;}if(fpPoints.length<100)fpPoints.push(p);}
 else if(fpMode==='scale'){if(fpScalePoints.length===2)fpScalePoints=[];fpScalePoints.push(p);}
 else{const g=fpRegion();fpDrag=g?g.points.findIndex(q=>Math.hypot((q[0]-p[0])*$('fp-canvas').clientWidth,(q[1]-p[1])*$('fp-canvas').clientHeight)<15):-1;if(fpDrag>=0){e.target.setPointerCapture(e.pointerId);}else{const g=fpDraft.regions.find(g=>fpInside(p,g.points));if(g){fpSelected=fpRows.findIndex(r=>r.roomId===g.roomId);fpRenderRooms();}}}fpDraw();}
function fpPointerMove(e){if(fpDrag>=0&&fpMode==='select'){fpRegion().points[fpDrag]=fpPoint(e);fpDraw();}}
function fpAdd(points=null){if(fpRows.length>=20)throw Error('最多支持20个房间');const r={roomId:projectId('room'),name:'房间 '+(fpRows.length+1),area:0,height:2.8,heat:0,spacing:150,wall:0,window:0,wallU:.3,windowU:1.3,existing:false};fpRows.push(r);fpSelected=fpRows.length-1;if(points)fpDraft.regions.push({roomId:r.roomId,points,source:'candidate-needs-review'});fpRenderRooms();fpDraw();}
function fpClose(){fpPanel.hidden=true;workPanel.hidden=false;mainNav.hidden=false;}
function fpApply(){
 const p=copy(fpBase),ids=new Set(fpRows.map(r=>r.roomId));p.name=$('fp-name').value.trim();p.supplyC=Number($('fp-supply').value);p.rooms=p.rooms.filter(r=>ids.has(r.id));p.surfaces=p.surfaces.filter(s=>ids.has(s.roomId)&&(!s.boundary.startsWith('room:')||ids.has(s.boundary.slice(5))));p.airLinks=(p.airLinks??[]).filter(l=>ids.has(l.a)&&ids.has(l.b));p.loops.forEach(l=>l.segments=l.segments.filter(s=>ids.has(s.roomId)));p.loops=p.loops.filter(l=>l.segments.length);
 if(p.rooms.length!==fpBase.rooms.length){delete p.kitchenCorridor;delete p.geometryRef;for(const l of p.loops){delete l.lengthEstimate;for(const s of l.segments)delete s.kitchenCorridorPart;}}
 const outside=p.environments.find(e=>e.kind==='outdoor')??p.environments[0],below=p.environments.find(e=>e.kind==='fixed')??outside;
 for(const row of fpRows){if(!row.name.trim()||!Number.isFinite(row.area)||row.area<.1||row.area>1000||!Number.isFinite(row.height)||row.height<.5||row.height>10)throw Error(row.name+'：请填写有效名称、实际面积与层高');
  let r=p.rooms.find(r=>r.id===row.roomId);if(r){r.name=row.name;r.areaM2=row.area;r.heightM=row.height;continue;}
  if(!Number.isFinite(row.heat)||row.heat<=0||row.heat>row.area||!Number.isFinite(row.spacing)||row.spacing<50||row.spacing>300)throw Error(row.name+'：有效铺管面积应大于0且不超过净面积；间距为50～300mm');
  r={id:row.roomId,name:row.name,areaM2:row.area,heightM:row.height,targetC:22,infiltrationACH:.3,thermalBridgeWperK:0,gainsW:0,ventEnvId:outside.id,ground:{...projectGroundDefaults,belowEnvId:below.id,spacingMm:row.spacing},inputReviewRequired:true};p.rooms.push(r);
  const count=Math.ceil(row.heat/(row.spacing/1000)/80);if(p.loops.length+count>60)throw Error('回路数量超过60，请缩小项目或调整有效面积');for(let i=0;i<count;i++)p.loops.push({id:projectId('loop'),name:r.name+' 回路'+(i+1),lengthM:row.heat/count/(row.spacing/1000)+6,flowLmin:1.6,outerDiameterMm:16,wallMm:2.2,pipeK:.35,segments:[{roomId:r.id,areaM2:row.heat/count}]});
  for(const [key,kind,U]of [['wall','wall',row.wallU],['window','window',row.windowU]]){if(!Number.isFinite(row[key])||row[key]<0)throw Error('墙窗面积不得为负或为空');if(row[key]>0)p.surfaces.push({id:projectId(kind),roomId:r.id,name:r.name+(kind==='wall'?' 外墙':' 外窗'),kind,areaM2:row[key],quantity:1,mode:'u',U,boundary:'env:'+outside.id,rInside:.11,rOther:.04,layers:[]});}
 }
 p.floorPlan=copy(fpDraft);validateFloorPlan(p.floorPlan);validateProject(p);calculateProject(p);applyJSON(serializeProject(p));fpClose();navigateRoom(p.rooms[0].id);feedback('户型与房间已应用。请逐房间核对墙窗、相邻环境、有效铺管面积和流量，再确认参数。');
}
fpBar.addEventListener('click',e=>{if(e.target.id==='fp-new'||e.target.id==='fp-open')fpOpen(e.target.id==='fp-new');});
fpPanel.addEventListener('change',async e=>{const t=e.target;try{
 if(t.dataset.fpField){fpRows[fpSelected][t.dataset.fpField]=t.type==='number'?(t.value.trim()?Number(t.value):NaN):t.value;const button=$('fp-room-list').querySelector('[data-fp-room="'+fpSelected+'"]');if(button)button.textContent=fpRows[fpSelected].name;fpDraw();return;}
 if(t.id==='fp-file'){
  const file=t.files[0];if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>15*1024*1024)throw Error('请选15MB以内的PNG/JPG/WebP图片');
  if(fpDraft.regions.length)throw Error('已有房间边界，请先逐个清除边界再更换底图，避免坐标错位');
  const url=URL.createObjectURL(file),img=new Image();try{img.src=url;await img.decode();const ratio=Math.min(1,1200/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*ratio);c.height=Math.round(img.height*ratio);c.getContext('2d').drawImage(img,0,0,c.width,c.height);fpDraft.image=c.toDataURL('image/jpeg',.78);if(fpDraft.image.length>1500000)throw Error('图片压缩后仍过大，请裁去图框或缩小图片');fpDraft.width=c.width;fpDraft.height=c.height;fpDraft.metersPerPixel=null;fpScalePoints=[];fpImage=new Image();fpImage.src=fpDraft.image;await fpImage.decode();$('fp-canvas').width=c.width;$('fp-canvas').height=c.height;fpDraw();fpMessage('图片已载入。可识别候选房间或手动画边界。');}finally{URL.revokeObjectURL(url);}
 }
 }catch(err){fpMessage(err.message);}});
fpPanel.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;try{
 if(b.dataset.fpRoom!==undefined){fpSelected=Number(b.dataset.fpRoom);fpPoints=[];fpRenderRooms();fpDraw();return;}
 if(b.dataset.fpMode){fpMode=b.dataset.fpMode;fpPoints=[];if(fpMode==='scale')fpScalePoints=[];fpDraw();return;}
 if(b.id==='fp-cancel'){fpClose();return;}
 if(b.id==='fp-add'){fpAdd();return;}
 if(b.id==='fp-delete'){const r=fpRows[fpSelected];if(!r)return;fpDraft.regions=fpDraft.regions.filter(g=>g.roomId!==r.roomId);fpRows.splice(fpSelected,1);fpSelected=Math.min(fpSelected,fpRows.length-1);fpRenderRooms();fpDraw();return;}
 if(b.id==='fp-clear-shape'){fpDraft.regions=fpDraft.regions.filter(g=>g.roomId!==fpRows[fpSelected]?.roomId);fpDraw();return;}
 if(b.id==='fp-finish'){if(fpPoints.length<3||polygonArea(fpPoints)<.0001)throw Error('至少点选3个不共线的边界点');fpDraft.regions=fpDraft.regions.filter(g=>g.roomId!==fpRows[fpSelected].roomId);fpDraft.regions.push({roomId:fpRows[fpSelected].roomId,points:copy(fpPoints),source:'manual'});fpPoints=[];fpMode='select';fpDraw();return;}
 if(b.id==='fp-calibrate'){const d=Number($('fp-distance').value);if(fpScalePoints.length!==2||!Number.isFinite(d)||d<=0)throw Error('请选两个端点并填写正数长度');const [a,z]=fpScalePoints,px=Math.hypot((a[0]-z[0])*fpDraft.width,(a[1]-z[1])*fpDraft.height);if(px<5)throw Error('两点距离太短，请重选');fpDraft.metersPerPixel=d/px;fpDraw();return;}
 if(b.id==='fp-measure'){const g=fpRegion();if(!g||!fpDraft.metersPerPixel)throw Error('请先绘制当前房间边界并标定比例尺');fpRows[fpSelected].area=Number((polygonArea(g.points)*fpDraft.width*fpDraft.height*fpDraft.metersPerPixel**2).toFixed(2));fpRenderRooms();fpMessage('已填写图上估算净面积；请用实际尺寸复核。有效铺管面积需单独填写。');return;}
 if(b.id==='fp-detect'){
  if(!fpImage)throw Error('请先导入户型图');if(fpRows.length>=20)throw Error('最多20个房间');const threshold=Number($('fp-threshold').value),gap=Number($('fp-gap').value);if(!Number.isFinite(threshold)||threshold<0||threshold>255||!Number.isInteger(gap)||gap<0||gap>5)throw Error('阈值须为0～255，缺口半径须为0～5的整数');
  const c=document.createElement('canvas'),ratio=360/Math.max(fpDraft.width,fpDraft.height);c.width=Math.round(fpDraft.width*ratio);c.height=Math.round(fpDraft.height*ratio);c.getContext('2d').drawImage(fpImage,0,0,c.width,c.height);const candidates=detectRoomCandidates(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height,{threshold,gap,dark:$('fp-polarity').value==='dark'});let added=0;for(const g of candidates){if(fpRows.length>=20)break;const center=g.points.reduce((a,p)=>[a[0]+p[0]/4,a[1]+p[1]/4],[0,0]);if(fpDraft.regions.some(r=>fpInside(center,r.points)))continue;fpAdd(g.points);added++;}fpMessage('新增 '+added+' 个候选区域。识别框是近似外接矩形，异形房间请重画边界；房名、面积与供暖参数需确认。');return;
 }
 if(b.id==='fp-apply')fpApply();
 }catch(err){fpMessage(err.message);}});
const fpOriginalNavigation=syncNavigation;
syncNavigation=function(rebuild=false){fpOriginalNavigation(rebuild);const pending=project.rooms.filter(r=>r.inputReviewRequired),r=project.rooms.find(r=>r.id===pageRoom);fpNotice.innerHTML=pending.length?'<strong>参数待核对：'+esc(pending.map(r=>r.name).join('、'))+'</strong>。当前温度是默认参数试算；请补齐围护构件及相邻环境，核对供暖参数。'+(r?.inputReviewRequired?'<button class="btn" id="fp-confirm-room">已核对本房间参数</button>':''):'';};
fpNotice.addEventListener('click',e=>{if(e.target.id==='fp-confirm-room'){if(hasPendingEdits){feedback('请先应用参数修改，再确认核对状态。');return;}const r=project.rooms.find(r=>r.id===pageRoom);if(!project.surfaces.some(s=>s.roomId===r.id||s.boundary==='room:'+r.id)){feedback('本房间尚无墙窗等围护构件，请先补齐。');return;}delete r.inputReviewRequired;updateAll(true);}});
