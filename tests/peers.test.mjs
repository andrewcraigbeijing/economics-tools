import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createSubmissionService} from '../backend/submissions.mjs';
const origin='https://school.example',code='class-test-code',key='teacher-test-key-at-least-24-characters';
const work={student:'Private student',className:'Private class',assignment:'Tax',topic:'Indirect tax',kind:'writing',level:'HL',answer:'Supply shifts upward.',audience:'peers'};
function request(suffix='',method='GET',body,extra={}){return new Request(origin+'/api/submissions'+suffix,{method,headers:{Origin:origin,'Content-Type':'application/json','X-Class-Code':code,...extra},...(body?{body:JSON.stringify(body)}:{})})}
test('Peer code gates anonymous work and feedback; persists across restart; teachers can inspect/delete',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'econ-peer-'));const config={PUBLIC_ORIGIN:origin,SUBMISSIONS_DATA_DIR:dir,STUDENT_CLASS_CODE:code,TEACHER_ACCESS_KEY:key};
 try{let service=createSubmissionService(config);const response=await service.handle(request('','POST',work));assert.equal(response.status,201);const receipt=await response.json();assert.match(receipt.reviewCode,/^[a-f0-9]{32}$/);const suffix='/peers/'+receipt.reviewCode;
 assert.equal((await service.handle(request(suffix,'GET',null,{'X-Class-Code':'wrong'}))).status,403);
 assert.equal((await service.handle(request('/peers/'+'0'.repeat(32)))).status,404);
 let data=await(await service.handle(request(suffix))).json();assert.equal(data.answer,work.answer);for(const field of ['student','className','id','teacherId','reviewCode'])assert.ok(!(field in data));
 assert.equal((await service.handle(request('/'+receipt.id))).status,401);
 assert.equal((await service.handle(request(suffix,'POST',{strength:'Good'}))).status,400);
 const feedback={strength:'Clear shift.',improvement:'Label the tax wedge.',nextStep:'Explain incidence using PED.'};assert.equal((await service.handle(request(suffix,'POST',feedback))).status,201);
 service=createSubmissionService(config);data=await(await service.handle(request(suffix))).json();assert.equal(data.feedback[0].nextStep,feedback.nextStep);
 const teacher=await(await service.handle(request('/'+receipt.id,'GET',null,{Authorization:'Bearer '+key}))).json();assert.equal(teacher.student,work.student);assert.equal(teacher.feedback.length,1);
 assert.equal((await service.handle(request(suffix,'POST',feedback,{Origin:'https://evil.example'}))).status,403);
 assert.equal((await service.handle(request(suffix,'POST',{...feedback,strength:'x'.repeat(2001)}))).status,400);
 const list=await(await service.handle(request('','GET',null,{Authorization:'Bearer '+key}))).json();assert.equal(list.submissions[0].audience,'peers');
 assert.equal((await service.handle(request('/'+receipt.id,'DELETE',null,{Authorization:'Bearer '+key}))).status,200);assert.equal((await service.handle(request(suffix))).status,404);
 }finally{await rm(dir,{recursive:true,force:true})}
});
