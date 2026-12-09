/* Supabase Edge adapter: service credentials stay in the server environment. */
import {validateDiagramInput} from './diagram-check.mjs';
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const hash=async value=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));
async function equal(a,b){return typeof a==='string'&&typeof b==='string'&&(await hash(a))===(await hash(b))}
const uuid=id=>/^[a-f0-9-]{36}$/.test(id||'');
class Failure extends Error{constructor(status,message){super(message);this.status=status}}
async function jsonBody(request,max=3000000){if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new Failure(415,'Send JSON.');const reader=request.body?.getReader();if(!reader)throw new Failure(400,'No response supplied.');let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new Failure(413,'The response is too large.')}chunks.push(value)}const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}try{const data=JSON.parse(new TextDecoder().decode(bytes));if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data}catch{throw new Failure(400,'Invalid response data.')}}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s)}
export function createSupabaseSubmissionHandler(config,dependencies={}){
 const fetcher=dependencies.fetch||fetch;
 const originList=(config.SUBMISSION_ALLOWED_ORIGINS||'https://andrewcraigbeijing.github.io').split(',').map(s=>s.trim());
 const base=(config.SUPABASE_URL||'').replace(/\/$/,''),secret=config.SUPABASE_SERVICE_ROLE_KEY;
 const ready=Boolean(base.startsWith('https://')&&secret&&config.STUDENT_CLASS_CODE?.length>=8);
 async function api(path,options={}){const r=await fetcher(base+path,{...options,headers:{apikey:secret,Authorization:'Bearer '+secret,...options.headers},signal:AbortSignal.timeout(25000)});if(!r.ok)throw new Failure(503,'The submission store is unavailable. Keep a local copy and try again.');return r}
 const db=async(path,options={})=>(await api('/rest/v1/'+path,{...options,headers:{'Content-Type':'application/json',...options.headers}})).json();
 const rpc=(name,body={})=>db('rpc/'+name,{method:'POST',body:JSON.stringify(body)});
 const objectPath=id=>'/storage/v1/object/econ-diagrams/'+id+'.jpg';
 async function removeImage(id){await api('/storage/v1/object/econ-diagrams',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:[id+'.jpg']})})}
 async function detail(row,peer=false){const entry=row.payload;let image=null;if(entry.imagePath){const bytes=new Uint8Array(await(await api(objectPath(row.id))).arrayBuffer());image={mimeType:'image/jpeg',data:base64(bytes)}}return peer?{topic:entry.topic,assignment:entry.assignment,kind:entry.kind,level:entry.level,answer:entry.answer,image,feedback:row.feedback}:{...entry,image,feedback:row.feedback,...(row.review_code?{reviewCode:row.review_code}:{})}}
 return async request=>{
  const supplied=request.headers.get('Origin'),allowed=originList.includes(supplied);
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(allowed?{'Access-Control-Allow-Origin':supplied,Vary:'Origin'}:{})};
  const reply=(data,status=200)=>Response.json(data,{status,headers});
  if(supplied&&!allowed)return reply({error:'Website origin not allowed.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization,X-Class-Code,apikey,x-client-info'}});
  if(!ready)return reply({error:'Submissions are not connected yet. Keep a local copy.'},503);
  const suffix=new URL(request.url).pathname.replace(/^\/(?:functions\/v1\/)?submissions/,'');
  try{
   const accounts=await db('econ_teachers?select=id,name,key_hash&active=eq.true');
   if(accounts.some(t=>t.key_hash===''))return reply({error:'Invalid teacher configuration.'},503);
   if(accounts.some(t=>t.key_hash===undefined)||accounts.some(t=>!t.id||!t.name))throw new Failure(503,'Invalid teacher configuration.');
   const classHash=await hash(config.STUDENT_CLASS_CODE);
   if(accounts.some(t=>t.key_hash===classHash))throw new Failure(503,'Use a separate class code and teacher login key.');
   if(!accounts.length)return reply({error:'Teacher accounts have not been configured yet.'},503);
   const teachers=accounts.map(({id,name})=>({id,name}));
   const bearer=request.headers.get('Authorization')||'';
   const keyHash=bearer.startsWith('Bearer ')?await hash(bearer.slice(7)):null;
   const account=accounts.find(t=>t.key_hash===keyHash),teacher=account?{id:account.id,name:account.name}:null;
   const classAccess=await equal(request.headers.get('X-Class-Code'),config.STUDENT_CLASS_CODE);
   if(suffix==='/health'&&request.method==='GET')return reply({ready:true});
   if(suffix==='/teachers'&&request.method==='GET'){if(!teacher&&!classAccess)return reply({error:'Enter the correct class submission code to load teachers.'},403);return reply({teachers})}
   if(suffix===''&&request.method==='POST'){
    if(!supplied||!classAccess)return reply({error:'The class submission code is incorrect.'},403);
    const body=await jsonBody(request),text=(key,min,max)=>typeof body[key]==='string'&&body[key].trim().length>=min&&body[key].length<=max;
    if(!text('student',1,100)||!text('className',1,100)||!text('assignment',1,200)||!text('topic',1,250)||!['SL','HL'].includes(body.level)||!['writing','evaluation','vocabulary','diagram','identification'].includes(body.kind)||typeof body.answer!=='string'||body.answer.length>20000||(!body.answer.trim()&&!body.image))return reply({error:'Complete the student, class, assignment and response fields.'},400);
    const peer=body.audience==='peers',recipient=teachers.find(t=>t.id===body.teacherId)||(teachers.length===1&&!body.teacherId?teachers[0]:null);
    if(!peer&&!recipient)return reply({error:'Select a teacher from the current teacher list.'},400);
    let image=null;if(body.image){try{image=validateDiagramInput({context:'Student diagram submitted for review.',diagramId:'other',level:body.level,image:body.image}).image}catch{return reply({error:'The diagram image is invalid or too large.'},400)}}
    const id=crypto.randomUUID(),createdAt=new Date().toISOString(),reviewCode=peer?hex(crypto.getRandomValues(new Uint8Array(16))):null;
    const entry={id,createdAt,student:body.student.trim(),className:body.className.trim(),assignment:body.assignment.trim(),topic:body.topic.trim(),level:body.level,kind:body.kind,teacherId:peer?null:recipient.id,teacherName:peer?'Peer assessment':recipient.name,audience:peer?'peers':'teacher',answer:body.answer,imagePath:image?id+'.jpg':null};
    if(image)await api(objectPath(id),{method:'POST',headers:{'Content-Type':'image/jpeg','x-upsert':'false'},body:Uint8Array.from(atob(image.data),c=>c.charCodeAt(0))});
    // Don't delete an image on a network timeout: the transaction may have committed.
    // A confirmed quota refusal is safe to clean up; unknown outcomes need owner inspection.
    const saved=await rpc('econ_save_submission',{entry,peer_code:reviewCode});
    if(saved.error){if(image)await removeImage(id);return reply({error:saved.error},saved.status||503)}
    return reply({...saved,...(peer?{reviewCode}:{}),message:peer?'Received for peer assessment.':'Received by your teacher’s inbox.'},201);
   }
   const peerMatch=suffix.match(/^\/peers\/([a-f0-9]{32})$/);
   if(peerMatch&&['GET','POST'].includes(request.method)){
    if(!classAccess)return reply({error:'Enter the correct class submission code.'},403);
    if(request.method==='POST'){
     if(!supplied)return reply({error:'Send feedback from the study website.'},400);
     const body=await jsonBody(request,16000),fields=['strength','improvement','nextStep'];
     if(!fields.every(k=>typeof body[k]==='string'&&body[k].trim().length&&body[k].length<=2000))return reply({error:'Complete all three feedback fields (maximum 2,000 characters each).'},400);
     const review={id:crypto.randomUUID(),createdAt:new Date().toISOString(),...Object.fromEntries(fields.map(k=>[k,body[k].trim()]))};
     const result=await rpc('econ_append_feedback',{code:peerMatch[1],review});return reply(result,result.error?result.status||503:201);
    }
    const rows=await db('econ_submissions?select=*&review_code=eq.'+peerMatch[1]);if(!rows.length)return reply({error:'Peer response not found. Check the review code.'},404);return reply(await detail(rows[0],true));
   }
   if(!teacher)return reply({error:'Teacher sign-in required.'},401);
   if(suffix===''&&request.method==='GET')return reply({submissions:await rpc('econ_list_submissions'),teacher,teachers});
   const id=suffix.slice(1);if(uuid(id)&&['GET','DELETE'].includes(request.method)){
    const rows=await db('econ_submissions?select=*&id=eq.'+id);if(!rows.length)return reply({error:'Submission not found.'},404);
    if(request.method==='GET')return reply(await detail(rows[0]));
    if(rows[0].payload.imagePath)await removeImage(id);
    await api('/rest/v1/econ_submissions?id=eq.'+id,{method:'DELETE'});return reply({deleted:true});
   }
   return reply({error:'Not found.'},404);
  }catch(error){return reply({error:error instanceof Failure?error.message:'The inbox could not save or read this work. Keep a local copy and try again.'},error instanceof Failure?error.status:503)}
 };
}
