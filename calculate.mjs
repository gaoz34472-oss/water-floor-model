import fs from 'node:fs/promises';
import {parseProject,calculateProject} from './project.mjs';
const p=parseProject(await fs.readFile(process.argv[2]??new URL('sample.json',import.meta.url),'utf8'));
console.log(JSON.stringify(calculateProject(p),null,2));
