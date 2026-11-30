import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const layout=JSON.parse(await fs.readFile(new URL('pipe-layout.json',import.meta.url),'utf8'));
const ids=layout.rooms.map(r=>r.id);
const length=v=>v.parts.reduce((sum,p)=>sum+p.lengthM,0);
assert.equal(ids.length,5);
assert(Math.abs(ids.reduce((sum,id)=>sum+length(layout.views[id]),0)-length(layout.views.whole))<.005,'Room clipping conserves all planar pipe length');
assert.deepEqual([...new Set(layout.views.small.parts.map(p=>p.loopId))],['C3']);
assert.deepEqual([...new Set(layout.views.big.parts.map(p=>p.loopId))].sort(),['C4','C5']);
assert(layout.views.bath.parts.some(p=>p.loopId==='C4'&&p.kind==='coil'));
assert.equal(layout.views.kitchen.parts.length,10);
assert(layout.views.kitchen.parts.every(p=>p.kind==='transit'));
for(const id of ids){const view=layout.views[id];for(const p of view.parts)for(const line of p.lines)for(const [x,y] of line)assert(view.rects.some(([l,t,r,b])=>x>=l-.002&&x<=r+.002&&y>=t-.002&&y<=b+.002),'No unrelated room pipes survive clipping');}
const offlinePage=await fs.readFile(new URL('index.html',import.meta.url),'utf8');
assert(!offlinePage.includes('data:image/png;base64,'),'Offline page must not embed original floor-plan screenshots');
console.log('Pipe views passed: five-room coverage, ten kitchen tails, C4/C5 continuity, planar length conservation and room clipping');
