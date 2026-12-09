#!/usr/bin/env node
/* Run on the trusted host. No raw login key is printed or written into the repository. */
import {mkdir,readFile,writeFile,rename,realpath} from 'node:fs/promises';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const args=process.argv.slice(2),names=[];let directory,rotate,disable,site='https://andrewcraigbeijing.github.io/economics-tools/';
for(let i=0;i<args.length;i++){const flag=args[i],value=args[++i];if(flag==='--directory')directory=value;else if(flag==='--add')names.push(value);else if(flag==='--rotate')rotate=value;else if(flag==='--disable')disable=value;else if(flag==='--site')site=value;else throw Error('Use --directory PATH and --add NAME (repeatable), --rotate ID, or --disable ID.');}
if(!directory||(!names.length&&!rotate&&!disable))throw Error('A private directory and at least one account action are required.');
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');directory=path.resolve(directory);if(directory===project||directory.startsWith(project+path.sep))throw Error('Teacher credentials must be generated outside the public repository.');
const url=new URL(site);if(url.protocol!=='https:')throw Error('Use an HTTPS website URL.');
await mkdir(directory,{recursive:true,mode:0o700});directory=await realpath(directory);const realProject=await realpath(project);if(directory===realProject||directory.startsWith(realProject+path.sep))throw Error('Private key directory resolves into the public repository.');const registry=path.join(directory,'teachers.json');let data;try{data=JSON.parse(await readFile(registry,'utf8'));if(!Array.isArray(data.teachers))throw Error('Invalid registry')}catch(e){if(e.code!=='ENOENT')throw e;data={teachers:[]}}
const deliveries=[];function issue(t){const key=randomBytes(32).toString('hex');t.keyHash=createHash('sha256').update(key).digest('hex');t.active=true;deliveries.push({id:t.id,name:t.name,key})}
for(const name of names){if(typeof name!=='string'||!name.trim()||name.length>100||/[\r\n]/.test(name))throw Error('Supply a teacher display name of 1–100 characters.');if(data.teachers.some(t=>t.name.toLowerCase()===name.trim().toLowerCase()))throw Error('That teacher name already exists; rotate the existing teacher ID instead.');const teacher={id:randomUUID(),name:name.trim()};issue(teacher);data.teachers.push(teacher)}
for(const [id,action]of [[rotate,'rotate'],[disable,'disable']])if(id){const t=data.teachers.find(t=>t.id===id);if(!t)throw Error('Teacher ID not found.');if(action==='rotate')issue(t);else t.active=false}
await mkdir(path.join(directory,'private-keys'),{recursive:true,mode:0o700});
for(const t of deliveries){const target=path.join(directory,'private-keys',t.id+'-'+Date.now()+'.txt');await writeFile(target,`Teacher: ${t.name}\nTeacher ID: ${t.id}\nLogin page: ${url.href.split('#')[0]}#teacher\nLogin key: ${t.key}\n\nKeep this key private. This teacher can access ALL student submissions.\n`,{mode:0o600,flag:'wx'});console.log('Private login handout created: '+target)}
const temp=registry+'.tmp';await writeFile(temp,JSON.stringify(data,null,2),{mode:0o600});await rename(temp,registry);console.log('Teacher registry saved: '+registry);console.log('Restart the submission server after changing accounts. Raw keys were not printed.');
