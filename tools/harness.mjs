import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {Application,operationCatalog,workspaceDestinations} from '../dist/sdk/application.js';
import {sequence} from './sequence.mjs';
import {scenario} from './scenario.mjs';

const [action='discover',file] = process.argv.slice(2);
if (['discover','describe'].includes(action)) {
  const app = new Application({}, {}, workspaceDestinations(['slot-a','slot-b']));
  const result = action==='discover' ? app.discover() :
    operationCatalog.find(operation=>operation.id===file);
  if (!result) throw new Error('Unknown operation');
  console.log(JSON.stringify(result,null,2));
} else if (action==='sequence'||action==='replay-sequence') {
  if(!file) throw new Error('Pass a version 1 synthetic recipe JSON file.');
  const evidence=await sequence(JSON.parse(await readFile(file,'utf8')));
  const path=process.argv[4];
  if(action==='replay-sequence') {
    if(!path||!isDeepStrictEqual(JSON.parse(JSON.stringify(evidence)),JSON.parse(await readFile(path,'utf8')))) {
      throw new Error('Sequence evidence does not match the qualified run.');
    }
  } else if(path) await writeFile(path,JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify(evidence,null,2));
} else if (['run','replay','coverage','inspect'].includes(action)) {
  const evidence=await scenario();
  if (action==='replay') {
    const previous=JSON.parse(await readFile(file,'utf8'));
    if (!isDeepStrictEqual(previous,evidence)) throw new Error('Replay differs from the recorded evidence.');
  }
  const result=action==='coverage'?{exercised:evidence.coverage,total:operationCatalog.length}:
    action==='inspect'?{stateDigest:evidence.stateDigest,fixtureDigest:evidence.fixtureDigest}:evidence;
  const json=JSON.stringify(result,null,2)+'\n';
  if (action==='run'&&file) await writeFile(file,json);
  process.stdout.write(json);
} else {
  throw new Error('Use discover, describe <operation>, run [trace.json], replay <trace.json>, coverage, inspect, sequence <fixture.json> [trace.json], or replay-sequence <fixture.json> <trace.json>.');
}
