import fs from 'node:fs/promises';
import {deriveReferenceLayout,applyReferenceLayout} from './reference-layout.mjs';
import {validateProject} from './project.mjs';

const file = name => new URL(name, import.meta.url);
const read = async name => JSON.parse(await fs.readFile(file(name), 'utf8'));
const write = (name, value, indent) => fs.writeFile(file(name), JSON.stringify(value, null, indent) + '\n');
const [drawing, model, baseline, open, trial] = await Promise.all([
  read('routing-home.json'),
  read('home-drawing-model.json'),
  read('reference/default-v35.json'),
  read('drawing-opening-sensitivity.json'),
  read('routing-trial.json'),
]);

const layout=deriveReferenceLayout(drawing,model,Object.fromEntries(baseline.rooms.map(r=>[r.id,r.areaM2])));

function updateProject(input,name){
  const p=applyReferenceLayout(input,drawing,layout);
  p.name=name;
  const replaced=/回路分段有效面积|厨房经行管余热|水力与套管|两卧室与卫生间新布管|厨房1m通道几何适配|最新布线|水力复核|新布管|有效面积|有效供热面积|干湿分区|厨房过路管/;
  p.notes.parameterStatus=p.notes.parameterStatus.filter(n=>!replaced.test(n.label));
  p.notes.parameterStatus.push(
    {status:'图面',label:'最新布线',value:'两卧室120mm、湿区100mm、客餐厅150mm。C4先走大卧室上区，再进湿区、经干区回水。',basis:'长度取完整中心线加每路供回水上墙合计1.2m。'},
    {status:'由图估算',label:'有效供热面积',value:'按管线两侧各半个计算间距覆盖，20mm网格，裁去房间外和障碍物，并按最近管线分配重叠。',basis:'干区回水300mm、一般连接150mm为等效间距。面积用于热平衡，需结合地面构造、套管及现场条件核对。'},
    {status:'待现场核对',label:'厨房过路管',value:'按实际过路管覆盖计入热工，取100mm等效间距，不再假定每根裸管2.8m。',basis:'未量化保护套管对散热的削弱，密集管段仍应核对保护构造。'},
  );
  return validateProject(p);
}

const sample=updateProject(baseline,'五回路示例｜卧室120mm、卫生间湿区100mm');
const opening=updateProject(open,'五回路示例｜敞口空气交换对照');
const hydraulic=updateProject(trial,'五回路示例｜20kPa水力及边界假设');
await Promise.all([
  write('sample.json',sample,2), write('pipe-layout.json',layout),
  write('drawing-opening-sensitivity.json',opening,2), write('routing-trial.json',hydraulic),
]);
console.log('Generated five-loop thermal example, room pipe views and comparison cases from the reference drawing');
