/* Private, persistent teacher submissions for one China-hosted Node process. */
import {mkdir,readFile,writeFile,rename,readdir,unlink} from 'node:fs/promises';
import {randomUUID,randomBytes,timingSafeEqual} from 'node:crypto';
import path from 'node:path';
import {validateDiagramInput} from './diagram-check.mjs';
import {teacherAccounts} from './teacher-accounts.mjs';
function equal(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
const validId=id=>/^[a-f0-9-]{36}$/.test(id||'');
export function createSubmissionService(config){
 const accounts=teacherAccounts(config);
 const ready=Boolean(config.SUBMISSIONS_DATA_DIR&&config.STUDENT_CLASS_CODE?.length>=8&&accounts.valid&&accounts.teachers.length);
 const dir=config.SUBMISSIONS_DATA_DIR;let queue=Promise.resolve(),metadata=null;
 async function loadMetadata(){if(metadata)return metadata;let files;try{files=await readdir(dir)}catch(e){if(e.code==='ENOENT')return metadata=[];throw e}const entries=[];for(const file of files.filter(f=>/^[a-f0-9-]{36}\.json$/.test(f))){const {image,answer,...entry}=JSON.parse(await readFile(path.join(dir,file),'utf8'));entries.push({...entry,hasImage:Boolean(image),preview:answer.slice(0,160)})}return metadata=entries}
 const serial=fn=>{const job=queue.then(fn);queue=job.catch(()=>{});return job};
 const origin=config.PUBLIC_ORIGIN||'http://127.0.0.1:3080';
 const origins=[origin,...(config.SUBMISSION_ALLOWED_ORIGINS||'').split(',')].map(s=>s.trim()).filter(Boolean);
 return {ready,async handle(request){
  const url=new URL(request.url),providedOrigin=request.headers.get('Origin');const cors=origins.includes(providedOrigin)?{'Access-Control-Allow-Origin':providedOrigin,Vary:'Origin'}:{};
  const reply=(body,status=200)=>Response.json(body,{status,headers:{...cors,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(providedOrigin&&!origins.includes(providedOrigin))return reply({error:'Website origin not allowed.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'Access-Control-Allow-Methods':'POST, GET, DELETE, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization, X-Class-Code'}});
  if(!ready)return reply({error:'Teacher submissions are not connected yet. Keep your work on this device or download a copy.'},503);
  const teacher=accounts.identify(request.headers.get('Authorization'));
  if(request.method==='GET'&&url.pathname==='/api/submissions/teachers'){if(!teacher&&!equal(request.headers.get('X-Class-Code'),config.STUDENT_CLASS_CODE))return reply({error:'Enter the correct class submission code to load teachers.'},403);return reply({teachers:accounts.teachers})}
  const id=url.pathname.split('/')[3];
  try{
   if(request.method==='POST'&&url.pathname==='/api/submissions'){
    if(!providedOrigin||!equal(request.headers.get('X-Class-Code'),config.STUDENT_CLASS_CODE))return reply({error:'The class submission code is incorrect.'},403);
    if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Send a JSON submission.'},415);
    const reader=request.body?.getReader();if(!reader)return reply({error:'No response was supplied.'},400);let size=0;const chunks=[];while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>3000000){await reader.cancel();return reply({error:'The submission is too large. Resize the image.'},413)}chunks.push(value)}
    let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return reply({error:'Submission could not be read.'},400)}
    if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'Invalid submission.'},400);
    const text=(key,min,max)=>typeof body[key]==='string'&&body[key].trim().length>=min&&body[key].length<=max;
    if(!text('student',1,100)||!text('className',1,100)||!text('assignment',1,200)||!text('topic',1,250)||!['SL','HL'].includes(body.level)||!['writing','evaluation','vocabulary','diagram','identification'].includes(body.kind)||typeof body.answer!=='string'||body.answer.length>20000)return reply({error:'Complete the student, class, assignment and response fields.'},400);
    const peer=body.audience==='peers';
    const recipient=accounts.teachers.find(t=>t.id===body.teacherId)||(accounts.teachers.length===1&&!body.teacherId?accounts.teachers[0]:null);if(!peer&&!recipient)return reply({error:'Select a teacher from the current teacher list.'},400);
    if(!body.answer.trim()&&!body.image)return reply({error:'Add a response or drawing before submitting.'},400);
    let image=null;if(body.image){try{image=validateDiagramInput({context:'Student diagram submitted for teacher review.',diagramId:'other',level:body.level,image:body.image}).image}catch{return reply({error:'The diagram image is invalid or too large.'},400)}}
    return await serial(async()=>{
     await mkdir(dir,{recursive:true,mode:0o700});const entries=await loadMetadata();
     // Bound disk growth without pretending the shared class code verifies student identity.
     if(entries.length>=Math.min(5000,Number(config.SUBMISSIONS_MAX_ITEMS)||2000))return reply({error:'The teacher inbox is full. Please ask your teacher to download/delete older work.'},507);
     let count=0;const today=new Date().toISOString().slice(0,10);for(const entry of entries){if(entry.createdAt.startsWith(today))count++}if(count>=500)return reply({error:'The class daily submission limit has been reached. Keep your work and try later.'},429);
     const entry={id:randomUUID(),createdAt:new Date().toISOString(),student:body.student.trim(),className:body.className.trim(),assignment:body.assignment.trim(),topic:body.topic.trim(),level:body.level,kind:body.kind,teacherId:peer?null:recipient.id,teacherName:peer?'Peer assessment':recipient.name,audience:peer?'peers':'teacher',...(peer?{reviewCode:randomBytes(16).toString('hex'),feedback:[]}:{}),answer:body.answer,image};
     const file=path.join(dir,entry.id+'.json'),temp=file+'.tmp';await writeFile(temp,JSON.stringify(entry),{mode:0o600});await rename(temp,file);const {image:storedImage,answer:storedAnswer,...entryMeta}=entry;entries.push({...entryMeta,hasImage:Boolean(storedImage),preview:storedAnswer.slice(0,160)});return reply({id:entry.id,createdAt:entry.createdAt,...(peer?{reviewCode:entry.reviewCode}:{}),message:peer?'Received for peer assessment.':'Received by your teacher’s inbox.'},201);
    });
   }
   const peerMatch=url.pathname.match(/^\/api\/submissions\/peers\/([a-f0-9]{32})$/);
   if(peerMatch&&['GET','POST'].includes(request.method)){
    if(!equal(request.headers.get('X-Class-Code'),config.STUDENT_CLASS_CODE))return reply({error:'Enter the correct class submission code.'},403);
    return await serial(async()=>{
     const meta=(await loadMetadata()).find(e=>e.audience==='peers'&&equal(e.reviewCode,peerMatch[1]));
     if(!meta)return reply({error:'Peer response not found. Check the review code.'},404);
     const file=path.join(dir,meta.id+'.json'),entry=JSON.parse(await readFile(file,'utf8'));
     if(request.method==='POST'){
      if(!providedOrigin||!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Send feedback from the study website.'},400);
      const reader=request.body?.getReader();if(!reader)return reply({error:'Add feedback.'},400);
      let size=0;const chunks=[];while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();return reply({error:'Feedback is too long.'},413)}chunks.push(value)}
      let feedback;try{feedback=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return reply({error:'Invalid feedback.'},400)}
      const fields=['strength','improvement','nextStep'];
      if(!feedback||!fields.every(k=>typeof feedback[k]==='string'&&feedback[k].trim().length>=1&&feedback[k].length<=2000))return reply({error:'Complete all three feedback fields (maximum 2,000 characters each).'},400);
      entry.feedback||=[];if(entry.feedback.length>=30)return reply({error:'This response already has the maximum 30 reviews.'},429);
      entry.feedback.push({id:randomUUID(),createdAt:new Date().toISOString(),...Object.fromEntries(fields.map(k=>[k,feedback[k].trim()]))});
      await writeFile(file+'.tmp',JSON.stringify(entry),{mode:0o600});await rename(file+'.tmp',file);
      return reply({message:'Peer feedback saved.'},201);
     }
     return reply({topic:entry.topic,assignment:entry.assignment,kind:entry.kind,level:entry.level,answer:entry.answer,image:entry.image,feedback:entry.feedback||[]});
    });
   }
   if(!teacher)return reply({error:'Teacher sign-in required.'},401);
   if(request.method==='GET'&&url.pathname==='/api/submissions'){
    return await serial(async()=>{const entries=[...await loadMetadata()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));return reply({submissions:entries,teacher,teachers:accounts.teachers})});
   }
   if(validId(id)&&url.pathname==='/api/submissions/'+id){
    if(request.method==='GET'){return reply(JSON.parse(await readFile(path.join(dir,id+'.json'),'utf8')))}
    if(request.method==='DELETE')return await serial(async()=>{await unlink(path.join(dir,id+'.json'));if(metadata)metadata=metadata.filter(e=>e.id!==id);return reply({deleted:true})});
   }
   return reply({error:'Not found.'},404);
  }catch(e){return reply({error:e.code==='ENOENT'?'Submission not found.':'The inbox could not save or read this work. Keep a local copy and try again.'},e.code==='ENOENT'?404:503)}
 }};
}
