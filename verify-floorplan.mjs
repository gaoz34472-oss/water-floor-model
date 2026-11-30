import assert from 'node:assert/strict';
import {detectRoomCandidates,polygonArea,validateFloorPlan} from './floorplan.mjs';
import {parseProject,serializeProject} from './project.mjs';
import fs from 'node:fs';
assert.equal(polygonArea([[0,0],[1,0],[1,1],[0,1]]),1);
for(const dark of [false,true]){
 const w=100,h=100,p=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const wall=((x===10||x===89)&&y>=10&&y<=89)||((y===10||y===89)&&x>=10&&x<=89);const v=(dark?!wall:wall)?0:255;const i=(y*w+x)*4;p.set([v,v,v,255],i);}
 assert.equal(detectRoomCandidates(p,w,h,{dark,gap:1}).length,1);
 // Opening a large door defeats closed-region detection, as documented.
 for(let x=30;x<50;x++)p.set(dark?[0,0,0,255]:[255,255,255,255],(10*w+x)*4);
 assert.equal(detectRoomCandidates(p,w,h,{dark,gap:1}).length,0);
}
const p=JSON.parse(fs.readFileSync(new URL('sample.json',import.meta.url)));p.floorPlan={version:1,width:1000,height:700,image:'',metersPerPixel:null,regions:[]};assert.deepEqual(parseProject(serializeProject(p)).floorPlan,p.floorPlan);
assert.throws(()=>validateFloorPlan({...p.floorPlan,image:'data:image/svg+xml;base64,abc'}));
assert.throws(()=>validateFloorPlan({...p.floorPlan,regions:[{roomId:'living',points:[[0,0],[2,0],[1,1]]}]}));
console.log('Floorplan core tests passed: light/dark detection, open door limitation, area, round-trip, invalid data');
