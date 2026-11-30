// Offline raster proposal detection. Regions are candidates, never measured room boundaries.
export function polygonArea(points){return Math.abs(points.reduce((s,p,i)=>{const q=points[(i+1)%points.length];return s+p[0]*q[1]-q[0]*p[1];},0))/2;}
export function detectRoomCandidates(rgba,w,h,{threshold=150,dark=false,gap=2,minRatio=.008}={}){
 const wall=new Uint8Array(w*h),mask=new Uint8Array(w*h),seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
 for(let i=0;i<wall.length;i++){const v=.299*rgba[i*4]+.587*rgba[i*4+1]+.114*rgba[i*4+2];wall[i]=(dark?v>threshold:v<threshold)?1:0;}
 // Dilate walls to close small drafting gaps. Large open doors require manual outlining.
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(wall[y*w+x])for(let dy=-gap;dy<=gap;dy++)for(let dx=-gap;dx<=gap;dx++)if(x+dx>=0&&x+dx<w&&y+dy>=0&&y+dy<h)mask[(y+dy)*w+x+dx]=1;
 const result=[];
 for(let seed=0;seed<mask.length;seed++){
  if(mask[seed]||seen[seed])continue;let head=0,tail=1,minX=w,minY=h,maxX=0,maxY=0,edge=false;queue[0]=seed;seen[seed]=1;
  while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);if(!x||!y||x===w-1||y===h-1)edge=true;
   for(const j of [x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(j>=0&&!mask[j]&&!seen[j]){seen[j]=1;queue[tail++]=j;}
  }
  const box=(maxX-minX+1)*(maxY-minY+1);
  if(!edge&&tail>=w*h*minRatio&&tail<w*h*.7&&tail/box>.45)result.push({points:[[minX/w,minY/h],[(maxX+1)/w,minY/h],[(maxX+1)/w,(maxY+1)/h],[minX/w,(maxY+1)/h]],fill:tail/box,pixels:tail});
 }
 return result.sort((a,b)=>b.pixels-a.pixels).slice(0,20);
}
export function simplePolygon(points){
 if(polygonArea(points)<1e-8)return false;
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
  if(j===i+1||(i===0&&j===points.length-1))continue;
  const a=points[i],b=points[(i+1)%points.length],c=points[j],d=points[(j+1)%points.length];
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return false;
 }return true;
}
export function validateFloorPlan(f){
 if(!f||f.version!==1||!Array.isArray(f.regions)||f.regions.length>20)throw Error('户型数据格式无效');
 if(f.image && (typeof f.image!=='string'||f.image.length>1500000||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(f.image)))throw Error('户型图片格式或大小无效');
 if(!Number.isFinite(f.width)||!Number.isFinite(f.height)||f.width<1||f.height<1||f.width>1600||f.height>1600)throw Error('户型尺寸无效');
 if(f.metersPerPixel!=null&&(!Number.isFinite(f.metersPerPixel)||f.metersPerPixel<=0||f.metersPerPixel>10))throw Error('比例尺无效');
 const ids=new Set();for(const r of f.regions){if(typeof r.roomId!=='string'||ids.has(r.roomId))throw Error('户型房间引用重复或无效');ids.add(r.roomId);if(!Array.isArray(r.points)||r.points.length<3||r.points.length>100||r.points.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error('房间边界点无效');}
 for(const r of f.regions)if(!simplePolygon(r.points))throw Error('房间边界不能交叉或面积为零，请重画或拖动顶点修正');
 return f;
}
