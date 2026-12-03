import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as routing from './redraw-spacing.mjs';
import {auditDrawing, pathLength} from './routing-core.mjs';

const read = name => JSON.parse(fs.readFileSync(new URL(name, import.meta.url), 'utf8'));
const home = read('routing-home.json');
const sample = read('sample.json');
const model = read('home-drawing-model.json');
assert.equal(typeof routing.redrawRoomSpacing, 'function', 'Room spacing must regenerate the actual reference geometry');

const before = JSON.stringify(sample);
const next = await routing.redrawRoomSpacing(sample, home, model, 'big', 100);
assert.equal(next.project.rooms.find(r => r.id === 'big').ground.spacingMm, 100);
assert.equal(next.drawing.autoZones.find(z => z.id === 'panel4').spacingMm, 100);
assert.equal(next.drawing.autoZones.find(z => z.id === 'panel5').spacingMm, 100);
assert.equal(next.drawing.autoZones.find(z => z.id === 'panel6').spacingMm, 100);
for (const path of next.drawing.paths) {
  const original = home.paths.find(p => p.id === path.id);
  const loop = next.project.loops.find(l => l.id === path.id);
  assert.equal(loop.lengthM, pathLength(path.points) + path.riserM);
  assert.deepEqual(path.points[0], original.points[0]);
  assert.deepEqual(path.points.at(-1), original.points.at(-1));
  if (['C4', 'C5'].includes(path.id)) {
    assert(pathLength(path.points) > pathLength(original.points));
    assert.notDeepEqual(path.points, original.points);
  } else assert.deepEqual(path, original);
}
assert(next.project.loops.find(l => l.id === 'C4').segments.some(s => s.layoutPart === 'dry-return'));
assert.equal(next.layout.spacingByRoom.big, 100);
assert.equal(auditDrawing(next.drawing).errors, 0);
assert.equal(JSON.stringify(sample), before);
const wet = await routing.redrawRoomSpacing(next.project, next.drawing, model, 'bath', 120);
assert.equal(wet.layout.spacingByRoom.bath, 120);
assert.equal(wet.layout.spacingByRoom.big, 100);
assert.equal(wet.audit.errors, 0);
const wetPath=wet.drawing.paths.find(p=>p.id==='C4').points;
const oldPath=next.drawing.paths.find(p=>p.id==='C4').points;
const anchors=[[5.3,14.87],[5.1,14.87]];
for(const [i,testAnchor] of anchors.entries()){
 const index=path=>path.findIndex(p=>p[0]===testAnchor[0]&&p[1]===testAnchor[1]);
 assert(index(wetPath)>0);
 assert.deepEqual(i?wetPath.slice(index(wetPath)):wetPath.slice(0,index(wetPath)+1),
                  i?oldPath.slice(index(oldPath)):oldPath.slice(0,index(oldPath)+1));
}
assert.notDeepEqual(wetPath,oldPath);
console.log('Reference redraw passed: affected loops, fixed ports, wet/dry separation, geometry lengths and atomic draft.');
