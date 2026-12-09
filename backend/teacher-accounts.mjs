import {readFileSync} from 'node:fs';
import {createHash,timingSafeEqual} from 'node:crypto';
const digest=value=>createHash('sha256').update(value).digest('hex');
function same(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
export function teacherAccounts(config){
 let teachers=[],valid=true;
 if(config.TEACHER_REGISTRY_FILE){try{const data=JSON.parse(readFileSync(config.TEACHER_REGISTRY_FILE,'utf8'));if(!Array.isArray(data.teachers))throw Error('Invalid teacher registry');const ids=new Set(),hashes=new Set();for(const t of data.teachers){if(!/^[A-Za-z0-9_-]{1,100}$/.test(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>100||!/^([a-f0-9]{64})$/.test(t.keyHash)||ids.has(t.id)||hashes.has(t.keyHash)||t.keyHash===digest(config.STUDENT_CLASS_CODE||''))throw Error('Invalid teacher account');ids.add(t.id);hashes.add(t.keyHash);if(t.active!==false)teachers.push({id:t.id,name:t.name.trim(),keyHash:t.keyHash})}}catch{valid=false}}
 else if(config.TEACHER_ACCESS_KEY?.length>=24&&config.TEACHER_ACCESS_KEY!==config.STUDENT_CLASS_CODE)teachers=[{id:'teacher',name:config.TEACHER_DISPLAY_NAME||'Teacher',keyHash:digest(config.TEACHER_ACCESS_KEY)}];
 return {valid,teachers:teachers.map(({id,name})=>({id,name})),identify(header){if(!valid||!header?.startsWith('Bearer '))return null;const hash=digest(header.slice(7));const found=teachers.find(t=>same(t.keyHash,hash));if(found)return {id:found.id,name:found.name};if(config.TEACHER_REGISTRY_FILE&&config.TEACHER_ACCESS_KEY?.length>=24&&config.TEACHER_ACCESS_KEY!==config.STUDENT_CLASS_CODE&&same(hash,digest(config.TEACHER_ACCESS_KEY)))return {id:'owner',name:'Site owner'};return null}};
}
