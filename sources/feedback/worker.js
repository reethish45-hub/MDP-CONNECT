import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex,hexToBytes } from '@noble/hashes/utils.js';
import assets from '../generated/assets.js';
import seedData from '../seed-data.json';
import { ensureExpanded,expandState,expandedRoute } from './expanded.js';

const COOKIE='guesthouse_care_session';
const STATUSES=['Open','Acknowledged','In progress','Resolved'];
const CATEGORIES=['Housekeeping','Room & amenities','Food & dining','Wi-Fi','Maintenance','Other'];
const HIGHLIGHTS=['Friendly staff','Comfortable room','Great food','Peaceful surroundings','Quick support','Clean spaces'];
const stamp=()=>new Date(Date.now()+19800000).toISOString().replace('Z','+05:30');
const today=()=>stamp().slice(0,10);
const seconds=()=>Date.now()/1000;
const random=()=>bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
const digest=s=>bytesToHex(sha256(new TextEncoder().encode(s)));
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
const cookie=(token,age=28800)=>`${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const publicUser=u=>Object.fromEntries(['id','login','name','role'].map(k=>[k,u[k]]));
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
function fail(code,message){throw new HttpError(code,message);}
function allowed(body,keys){if(!body||typeof body!=='object'||Array.isArray(body))fail(422,'Please check the submitted details.');if(Object.keys(body).some(k=>!keys.includes(k)))fail(422,'This request contains unsupported fields.');}
function text(body,key,min=1,max=200){const value=body[key];if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)fail(422,`Enter a valid ${key}.`);return value.trim();}
function choice(body,key,choices,fallback){const value=body[key]??fallback;if(!choices.includes(value))fail(422,`Invalid ${key}.`);return value;}
const statement=(DB,sql,...values)=>DB.prepare(sql).bind(...values);
const first=(DB,sql,...values)=>statement(DB,sql,...values).first();
const all=async(DB,sql,...values)=>(await statement(DB,sql,...values).all()).results;
const run=(DB,sql,...values)=>statement(DB,sql,...values).run();
const initialisations=new WeakMap();

async function seed(DB){
 if(await first(DB,"SELECT value FROM app_meta WHERE key='import_v1'"))return;
 const queries=[statement(DB,"INSERT OR IGNORE INTO app_meta(key,value) VALUES ('importing','1')")];
 for(const table of ['users','stays','complaints','complaint_updates','feedback','notifications']){
  for(const row of seedData[table]){const keys=Object.keys(row);queries.push(statement(DB,`INSERT OR IGNORE INTO ${table}(${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`,...keys.map(k=>row[k])));}
 }
 queries.push(statement(DB,"DELETE FROM app_meta WHERE key='importing'"));
 queries.push(statement(DB,"INSERT OR IGNORE INTO app_meta(key,value) VALUES ('import_v1',?)",stamp()));
 await DB.batch(queries);
}
async function authenticate(DB,req,role,mutate=false){
 const token=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';
 const row=await first(DB,'SELECT u.*,a.csrf,a.expires_at FROM auth_sessions a JOIN users u ON u.id=a.user_id WHERE a.token_hash=?',digest(token));
 if(!row||row.expires_at<=seconds())fail(401,'Please sign in to continue.');
 if(role&&row.role!==role)fail(403,'Your account cannot access this portal.');
 if(mutate&&!same(req.headers.get('X-CSRF-Token')||'',row.csrf))fail(403,'Session validation failed. Refresh and try again.');
 row.token_hash=digest(token);return row;
}
async function complaintRows(DB,userId){
 const clauses=userId===undefined?[]:[userId];
 const rows=await all(DB,'SELECT c.*,u.name AS guest_name,COALESCE(s.guest_id,u.login) AS guest_id,s.room,s.building,p.name AS programme_name FROM complaints c JOIN users u ON u.id=c.user_id LEFT JOIN stays s ON s.user_id=u.id LEFT JOIN enrolments e ON e.user_id=u.id LEFT JOIN programmes p ON p.id=e.programme_id'+(clauses.length?' WHERE c.user_id=?':'')+' ORDER BY c.created_at DESC,c.id DESC',...clauses);
 const updates=await all(DB,'SELECT complaint_id,status,note,created_at FROM complaint_updates'+(clauses.length?' WHERE complaint_id IN (SELECT id FROM complaints WHERE user_id=?)':'')+' ORDER BY id',...clauses);
 return rows.map(c=>({...c,updates:updates.filter(u=>u.complaint_id===c.id).map(({complaint_id,...u})=>u)}));
}
async function feedbackRows(DB,userId){
 const rows=await all(DB,'SELECT f.*,u.name AS guest_name,s.guest_id,s.room FROM feedback f JOIN users u ON u.id=f.user_id JOIN stays s ON s.user_id=u.id'+(userId===undefined?'':' WHERE f.user_id=?')+' ORDER BY f.created_at DESC',...(userId===undefined?[]:[userId]));
 return rows.map(f=>({...f,highlights:JSON.parse(f.highlights)}));
}
async function state(DB,user){
 const guest=user.role==='Guest';
 const [complaints,feedback,notifications]=await Promise.all([complaintRows(DB,guest?user.id:undefined),feedbackRows(DB,guest?user.id:undefined),all(DB,'SELECT id,title,message,complaint_id,read,created_at,target FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100',user.id)]);
 if(guest)return expandState(DB,user,{complaints,feedback,notifications,today:today(),stay:await first(DB,'SELECT guest_id,room,building,programme,check_in,check_out FROM stays WHERE user_id=?',user.id)});
 return expandState(DB,user,{complaints,feedback,notifications,today:today()});
}
async function verify(password,saved){const [salt,expected]=saved.split('$');const actual=bytesToHex(await pbkdf2Async(sha256,password,hexToBytes(salt),{c:600000,dkLen:32,asyncTick:10}));return same(actual,expected);}
async function readBody(req){
 if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))fail(415,'Submit a JSON request.');
 const value=await req.text();if(new TextEncoder().encode(value).length>32768)fail(413,'Request too large.');
 try{return JSON.parse(value);}catch{fail(422,'Invalid JSON request.');}
}
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8',...headers}});
async function hashPassword(password){const salt=random().slice(0,32);return salt+'$'+bytesToHex(await pbkdf2Async(sha256,password,hexToBytes(salt),{c:600000,dkLen:32,asyncTick:10}));}
const SERVICES={authenticate,readBody,json,stamp,today,random,publicUser,hashPassword};
async function handle(req,env){
 const DB=env.DB;if(!DB)fail(503,'The hosted database is not connected.');
 if(!initialisations.has(DB))initialisations.set(DB,seed(DB).catch(error=>{initialisations.delete(DB);throw error;}));await initialisations.get(DB);await ensureExpanded(DB,SERVICES);
 const url=new URL(req.url),path=url.pathname,method=req.method;
 if(!['GET','HEAD','OPTIONS'].includes(method)){
  if(req.headers.get('Origin')&&req.headers.get('Origin')!==url.origin)fail(403,'Cross-site requests are not allowed.');
  const length=Number(req.headers.get('Content-Length')||0);if(!Number.isFinite(length))fail(400,'Invalid request.');if(length>32768)fail(413,'Request too large.');
 }
 const expanded=await expandedRoute(req,env,SERVICES);if(expanded)return expanded;
 if(path==='/api/health'&&method==='GET')return json({status:'ok',database:'cloudflare-d1',application:'Guesthouse Care'});
 if(path==='/api/login'&&method==='POST'){
  const body=await readBody(req);allowed(body,['portal','identifier','password']);
  const portal=choice(body,'portal',['Guest','Officer']),identifier=text(body,'identifier',1,150).toLowerCase(),password=text(body,'password',1,200);
  const key=digest((req.headers.get('CF-Connecting-IP')||'hosted')+':'+identifier);
  const previous=await first(DB,'SELECT * FROM login_attempts WHERE key=?',key);
  if(previous&&previous.failures>=10&&seconds()-previous.last_attempt<900)fail(429,'Too many attempts. Please try again in 15 minutes.');
  const user=await first(DB,'SELECT * FROM users WHERE lower(login)=?',identifier);
  const valid=await verify(password,user?.password_hash||'0'.repeat(32)+'$'+'0'.repeat(64));
  if(!valid||!user||user.role!==portal){
   const count=previous&&seconds()-previous.last_attempt<900?previous.failures+1:1;
   await run(DB,'INSERT INTO login_attempts(key,failures,last_attempt) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET failures=excluded.failures,last_attempt=excluded.last_attempt',key,count,seconds());
   fail(401,'The sign-in details do not match this portal.');
  }
  const token=random(),csrf=random();
  const oldToken=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';
  await DB.batch([statement(DB,'DELETE FROM auth_sessions WHERE expires_at<? OR token_hash=?',seconds(),digest(oldToken)),statement(DB,'INSERT INTO auth_sessions(token_hash,user_id,csrf,expires_at) VALUES (?,?,?,?)',digest(token),user.id,csrf,seconds()+28800),statement(DB,'DELETE FROM login_attempts WHERE key=?',key)]);
  return json({user:publicUser(user),csrf},200,{'Set-Cookie':cookie(token)});
 }
 if(path==='/api/session'&&method==='GET'){const user=await authenticate(DB,req);return json({user:publicUser(user),csrf:user.csrf});}
 if(path==='/api/logout'&&method==='POST'){const user=await authenticate(DB,req,undefined,true);await run(DB,'DELETE FROM auth_sessions WHERE token_hash=?',user.token_hash);return json({message:'Signed out.'},200,{'Set-Cookie':cookie('',0)});}
 if((path==='/api/guest/state'||path==='/api/participant/state'||path==='/api/officer/state')&&method==='GET'){const user=await authenticate(DB,req,path.includes('/officer/')?'Officer':'Guest');return json(await state(DB,user));}
 if(path==='/api/notifications/read'&&method==='POST'){const user=await authenticate(DB,req,undefined,true);await run(DB,'UPDATE notifications SET read=1 WHERE user_id=?',user.id);return json({message:'Notifications marked as read.'});}
 if(path==='/api/guest/complaints'&&method==='POST'){
  const user=await authenticate(DB,req,'Guest',true),body=await readBody(req);allowed(body,['category','title','description','location','priority']);
  const stay=await first(DB,'SELECT * FROM stays WHERE user_id=?',user.id);
  if(!stay)fail(403,'This accommodation request is not available for non-residential participants.');
  if(today()<stay.check_in||today()>stay.check_out)fail(403,'Complaints can be submitted during your registered stay.');
  const id='GC-'+random().slice(0,10).toUpperCase(),stampNow=stamp();
  await run(DB,'INSERT INTO complaints(id,user_id,category,title,description,location,priority,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',id,user.id,choice(body,'category',CATEGORIES),text(body,'title',4,140),text(body,'description',10,3000),text(body,'location',2,150),choice(body,'priority',['Normal','High'],'Normal'),stampNow,stampNow);
  return json({id,message:'Your complaint has reached the MDP office. We’ll keep you updated here.'},201);
 }
 const update=path.match(/^\/api\/officer\/complaints\/([^/]+)$/);
 if(update&&method==='PATCH'){
  await authenticate(DB,req,'Officer',true);const body=await readBody(req);allowed(body,['status','assigned_to','note','version']);
  const status=choice(body,'status',STATUSES),assigned=body.assigned_to===undefined?'MDP office':text(body,'assigned_to',2,100),note=text(body,'note',3,2000);
  if(!Number.isSafeInteger(body.version)||body.version<1)fail(422,'Invalid complaint version.');
  const id=decodeURIComponent(update[1]),item=await first(DB,'SELECT id FROM complaints WHERE id=?',id);if(!item)fail(404,'Complaint not found.');
  const before=await first(DB,'SELECT status FROM complaints WHERE id=?',id),time=stamp();
  const result=await run(DB,'UPDATE complaints SET status=?,assigned_to=?,status_note=?,updated_at=?,resolved_at=?,version=version+1 WHERE id=? AND version=?',status,assigned,note,time,status==='Resolved'?time:null,id,body.version);
  if(!result.meta.changes)fail(409,'This complaint was updated elsewhere. Refresh and review the latest status.');
  return json({message:before.status===status?'Complaint notes updated.':'Complaint updated. The guest has been notified.'});
 }
 if(path==='/api/guest/feedback'&&method==='POST'){
  const user=await authenticate(DB,req,'Guest',true),body=await readBody(req);allowed(body,['overall','cleanliness','comfort','dining','service','highlights','comment']);
  const keys=['overall','cleanliness','comfort','dining','service'];for(const key of keys)if(!Number.isInteger(body[key])||body[key]<1||body[key]>5)fail(422,'Choose a rating between 1 and 5.');
  const highlights=body.highlights??[];if(!Array.isArray(highlights)||highlights.length>6||highlights.some(v=>!HIGHLIGHTS.includes(v)))fail(422,'Choose a listed highlight.');
  const comment=body.comment===undefined?'':text(body,'comment',0,2000);
  const stay=await first(DB,'SELECT * FROM stays WHERE user_id=?',user.id),day=today();if(!stay)fail(403,'Accommodation feedback is not available for non-residential participants.');if(day<stay.check_in||day>stay.check_out)fail(403,'Feedback can be submitted during your registered stay.');
  try{await run(DB,'INSERT INTO feedback(user_id,day,overall,cleanliness,comfort,dining,service,highlights,comment,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',user.id,day,...keys.map(k=>body[k]),JSON.stringify([...new Set(highlights)]),comment,stamp());}
  catch(error){if(String(error).includes('UNIQUE'))fail(409,'You have already shared today’s feedback. Thank you!');throw error;}
  return json({message:'Thank you for helping us make every stay better.'},201);
 }
 if(path.startsWith('/api/'))fail(404,'API route not found.');
 if(!['GET','HEAD'].includes(method))fail(405,'Method not allowed.');
 if(path==='/guest'||path==='/participant'||path==='/officer'){
  try{await authenticate(DB,req,path==='/officer'?'Officer':'Guest');}catch(error){if(error.status===401)return new Response(null,{status:303,headers:{Location:'/?portal='+(path==='/officer'?'officer':'guest')}});throw error;}
 }
 const name=['/','/guest','/participant','/officer'].includes(path)?'index.html':path==='/app.js'?'app.js':path==='/styles.css'?'styles.css':null;
 if(!name)fail(404,'Page not found.');
 return new Response(method==='HEAD'?null:assets[name],{headers:{'Content-Type':name.endsWith('html')?'text/html; charset=utf-8':name.endsWith('css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'}});
}
export default {async fetch(req,env){let response;try{response=await handle(req,env);}catch(error){if(!error.status)console.error('Guesthouse Care request failed:',error.message);response=json({detail:error.status?error.message:'The service could not complete the request. Please try again.'},error.status||500);}const headers=new Headers(response.headers);headers.set('Cache-Control',new URL(req.url).pathname.startsWith('/api/')?'no-store':'no-cache');headers.set('X-Content-Type-Options','nosniff');headers.set('X-Frame-Options','DENY');headers.set('Referrer-Policy','same-origin');return new Response(response.body,{status:response.status,headers});}};
