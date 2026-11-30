// Preserve connections; scale each main panel by old/new spacing at fixed footprint.
export function changeRoomSpacing(p,roomId,newMm,layout=null){const next=structuredClone(p);const result=changeRoomSpacingInPlace(next,roomId,newMm,layout);p.rooms=next.rooms;p.loops=next.loops;return result;}
function changeRoomSpacingInPlace(p,roomId,newMm,layout=null){
 if(!Number.isFinite(newMm)||newMm<50||newMm>300)throw Error('管间距需在50～300mm');
 const room=p.rooms.find(r=>r.id===roomId);if(!room)throw Error('房间不存在');const oldMm=room.ground.spacingMm;if(oldMm===newMm)return;
 const revisions=[];
 for(const loop of p.loops){
  const inherited=loop.segments.filter(s=>s.roomId===roomId&&!s.spacingMm&&!s.kitchenCorridorPart);
  if(!inherited.length)continue;
  // Metadata stored per loop so JSON round-trips and repeated adjustments do not accumulate drift.
  if(!loop.lengthEstimate){
   const panels=[];
   for(const r of p.rooms){const segs=loop.segments.filter(s=>s.roomId===r.id&&!s.spacingMm&&!s.kitchenCorridorPart);if(!segs.length)continue;
    const known=p.geometryRef===layout?.layoutId?layout.views[r.id]?.parts.filter(x=>x.loopId===loop.id&&x.kind==='coil').reduce((a,x)=>a+x.lengthM,0):null;
    // In the traced home, inherited living transit strips are not new coils.
    if(p.geometryRef===layout?.layoutId&&!known)continue;
    const baseMm=known?layout.spacingByRoom[r.id]:r.ground.spacingMm;
    panels.push({roomId:r.id,baseSpacingMm:baseMm,baseLengthM:known||segs.reduce((a,s)=>a+s.areaM2,0)/(baseMm/1000)});
   }
   const currentPanel=panels.reduce((a,x)=>a+x.baseLengthM*x.baseSpacingMm/p.rooms.find(r=>r.id===x.roomId).ground.spacingMm,0);
   if(currentPanel>loop.lengthM+.01)throw Error(loop.id+'现有管长不足以容纳面积/间距估算的盘管，请先核对管长与面积');
   loop.lengthEstimate={fixedLengthM:Math.max(0,loop.lengthM-currentPanel),panels,method:'固定覆盖面积，主盘管长度按间距反比估算；连接管固定'};
  }
  const m=loop.lengthEstimate;
  const next=m.fixedLengthM+m.panels.reduce((a,x)=>a+x.baseLengthM*x.baseSpacingMm/(x.roomId===roomId?newMm:p.rooms.find(r=>r.id===x.roomId).ground.spacingMm),0);
  if(!Number.isFinite(next)||next<1||next>500)throw Error('估算回路长度超出1～500m范围');revisions.push([loop,next]);
 }
 room.ground.spacingMm=newMm;for(const [loop,next]of revisions)loop.lengthM=next;
 return revisions.map(([l])=>({id:l.id,lengthM:l.lengthM}));
}
