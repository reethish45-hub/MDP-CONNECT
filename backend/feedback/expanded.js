import { AREAS,defaultSurveys } from './config.js';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const one=(db,sql,...args)=>q(db,sql,...args).first();
const rows=async(db,sql,...args)=>(await q(db,sql,...args).all()).results;
const run=(db,sql,...args)=>q(db,sql,...args).run();
function fail(status,message){throw Object.assign(new Error(message),{status});}
function fields(body,keys){if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!keys.includes(k)))fail(422,'Please check the submitted details.');}
function str(b,k,min=1,max=200){if(typeof b[k]!=='string'||b[k].trim().length<min||b[k].trim().length>max)fail(422,`Please check ${k.replaceAll('_',' ')}.`);return b[k].trim();}
function choose(b,k,options,fallback){const value=b[k]??fallback;if(!options.includes(value))fail(422,`Please check ${k}.`);return value;}
function date(value,optional=false){if(optional&&!value)return '';if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value+'T00:00:00Z')))fail(422,'Choose a valid date.');return value;}
const parse=v=>JSON.parse(v);
export async function ensureExpanded(db,S){
  if(await one(db,"SELECT value FROM app_meta WHERE key='expanded_v2'"))return;
  const people=await rows(db,"SELECT u.id,s.programme,s.check_in,s.check_out,s.user_id AS stay_id FROM users u LEFT JOIN stays s ON s.user_id=u.id WHERE u.role='Guest'");
  const statements=[];const ids=new Map();
  for(const p of people){const name=p.programme||'MDP Programme';if(!ids.has(name)){const id='PROG-'+String(ids.size+1);ids.set(name,id);statements.push(q(db,'INSERT OR IGNORE INTO programmes(id,name,start_date,end_date,surveys,survey_version,active) VALUES (?,?,?,?,?,1,1)',id,name,p.check_in||S.today(),p.check_out||S.today(),JSON.stringify(defaultSurveys())));}const id=ids.get(name);statements.push(q(db,"INSERT OR IGNORE INTO enrolments(user_id,programme_id,residential,dining,approval,details_locked,email) VALUES (?,?,?,?, 'Approved',1,'')",p.id,id,p.stay_id?1:0,1));statements.push(q(db,'UPDATE complaints SET programme_id=? WHERE user_id=? AND programme_id IS NULL',id,p.id));}
  statements.push(q(db,"INSERT OR IGNORE INTO app_meta(key,value) VALUES ('expanded_v2',?)",S.stamp()));await db.batch(statements);
}
async function enrolment(db,user){const e=await one(db,'SELECT e.*,p.name AS programme_name,p.start_date,p.end_date,p.surveys,p.survey_version,p.active FROM enrolments e JOIN programmes p ON p.id=e.programme_id WHERE user_id=?',user.id);if(!e)fail(403,'Please contact the MDP office to complete your enrolment.');return e;}
function areaFor(e,id){const area=AREAS.find(a=>a.id===id);if(!area)fail(422,'Choose a feedback area.');if(id==='accommodation'&&!e.residential&&!e.dining)fail(403,'Stay and dining are not part of your registration.');return area;}
async function notifyStaff(db,S,title,message,target,complaintId=null){await run(db,"INSERT INTO notifications(user_id,title,message,target,complaint_id,created_at) SELECT id,?,?,?,?,? FROM users WHERE role='Officer'",title,message,target,complaintId,S.stamp());}
async function accessRequest(db,user,id){const item=await one(db,'SELECT * FROM complaints WHERE id=?',id);if(!item)fail(404,'This request was not found.');if(user.role==='Guest'&&item.user_id!==user.id)fail(403,'You can only view or update your own requests.');return item;}
export async function expandState(db,user,base){
 const own=user.role==='Guest';
 const programmes=(await rows(db,'SELECT * FROM programmes ORDER BY start_date DESC')).map(p=>({...p,surveys:parse(p.surveys)}));
 const participants=own?[]:await rows(db,"SELECT u.id,u.login,u.name,e.programme_id,e.residential,e.dining,e.approval,e.details_locked,e.email,s.room,s.building,s.check_in,s.check_out,p.name AS programme_name FROM users u JOIN enrolments e ON e.user_id=u.id JOIN programmes p ON p.id=e.programme_id LEFT JOIN stays s ON s.user_id=u.id WHERE u.role='Guest' ORDER BY u.name");
 const entries=await rows(db,'SELECT f.*,u.name AS guest_name,u.login AS guest_id,p.name AS programme_name,s.room FROM feedback_entries f JOIN users u ON u.id=f.user_id JOIN programmes p ON p.id=f.programme_id LEFT JOIN stays s ON s.user_id=u.id'+(own?' WHERE f.user_id=?':'')+' ORDER BY f.created_at DESC',...(own?[user.id]:[]));
 const newFeedback=entries.map(f=>({...f,id:'new-'+f.id,entry_id:f.id,ratings:parse(f.ratings),questions:parse(f.questions),highlights:parse(f.highlights),session_id:f.session_key,legacy:false}));
 const oldFeedback=base.feedback.map(f=>({...f,id:'legacy-'+f.id,area:'accommodation',programme_id:participants.find(p=>p.id===f.user_id)?.programme_id||null,programme_name:participants.find(p=>p.id===f.user_id)?.programme_name||'',ratings:[f.cleanliness,f.comfort,f.dining,f.service],questions:['Cleanliness','Room comfort','Dining','Staff service'],legacy:true}));
 const messages=await rows(db,'SELECT m.id,m.complaint_id,m.user_id,m.message,m.internal,m.created_at,u.name AS author,u.role FROM request_messages m JOIN users u ON u.id=m.user_id'+(own?' WHERE m.internal=0 AND m.complaint_id IN (SELECT id FROM complaints WHERE user_id=?)':'')+' ORDER BY m.id',...(own?[user.id]:[]));
 base.complaints=base.complaints.map(c=>({...c,messages:messages.filter(m=>m.complaint_id===c.id)}));
 base.feedback=[...newFeedback,...oldFeedback].sort((a,b)=>b.created_at.localeCompare(a.created_at));
 if(own){const e=await enrolment(db,user);base.enrolment={...e,surveys:parse(e.surveys)};base.programmes=programmes.filter(p=>p.id===e.programme_id);base.areas=AREAS.filter(a=>a.id!=='accommodation'||e.residential||e.dining);base.profile={name:user.name,login:user.login,email:e.email,approval:e.approval,locked:true,residential:!!e.residential,dining:!!e.dining};for(const f of base.feedback)if(f.legacy){f.programme_id=e.programme_id;f.programme_name=e.programme_name;}}
 else{base.programmes=programmes;base.participants=participants;base.areas=AREAS;}
 const programIds=base.programmes.map(p=>p.id);base.sessions=(await rows(db,'SELECT * FROM programme_sessions ORDER BY date,title')).filter(s=>!own||programIds.includes(s.programme_id));
 base.guest_count=own?undefined:participants.length;
 return base;
}
export async function expandedRoute(req,env,S){
 const db=env.DB,url=new URL(req.url),path=url.pathname,method=req.method;
 if(path==='/api/participant/feedback'&&method==='POST'){
  const user=await S.authenticate(db,req,'Guest',true),e=await enrolment(db,user),b=await S.readBody(req);fields(b,['area','session_id','overall','ratings','highlights','comment','survey_version','rating_scale']);const area=areaFor(e,b.area),survey=parse(e.surveys)[area.id];
  if(!survey?.enabled||!survey.open||(survey.opens&&S.today()<survey.opens)||(survey.closes&&S.today()>survey.closes))fail(403,'This feedback form is currently closed. Please contact the MDP office.');
  const scale=b.rating_scale===undefined?5:b.rating_scale;if(scale!==5&&scale!==10)fail(422,'Invalid rating scale.');
  if(!Number.isInteger(b.overall)||b.overall<1||b.overall>scale)fail(422,'Choose your overall experience.');
  if(b.survey_version!==e.survey_version)fail(409,'The survey was updated. Please go back and start this feedback again.');
  const questions=survey.questions.filter((_,i)=>area.id!=='accommodation'||(i!==0||e.residential)&&(i!==1||e.dining));
  if(!Array.isArray(b.ratings)||b.ratings.length!==questions.length||b.ratings.some(v=>v!==null&&(!Number.isInteger(v)||v<1||v>scale)))fail(422,'Please answer each question or choose Not applicable.');
  const highlights=b.highlights??[];if(!Array.isArray(highlights)||highlights.length>4||highlights.some(h=>!area.highlights.includes(h)))fail(422,'Choose one of the listed highlights.');
  const session=b.session_id?str(b,'session_id',1,80):'';if(session&&(area.id!=='academics'||!await one(db,'SELECT id FROM programme_sessions WHERE id=? AND programme_id=?',session,e.programme_id)))fail(422,'Choose a session from your programme.');
  if(!session&&area.id==='accommodation'&&await one(db,'SELECT id FROM feedback WHERE user_id=? AND day=?',user.id,S.today()))fail(409,'You have already shared stay feedback today. Thank you.');
  try{await run(db,'INSERT INTO feedback_entries(id,user_id,programme_id,area,day,session_key,overall,ratings,questions,highlights,comment,survey_version,created_at,rating_scale) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',S.random().slice(0,20),user.id,e.programme_id,area.id,S.today(),session,b.overall,JSON.stringify(b.ratings),JSON.stringify(questions),JSON.stringify([...new Set(highlights)]),b.comment===undefined?'':str(b,'comment',0,2000),e.survey_version,S.stamp(),scale);}catch(error){if(String(error).includes('UNIQUE'))fail(409,'You have already shared this feedback today. Thank you.');throw error;}
  await notifyStaff(db,S,b.overall<=scale*0.4?'Feedback needs attention':'New participant feedback',`${user.name} shared ${area.name.toLowerCase()} feedback.`,'feedback');return S.json({message:'Thank you. Your feedback has reached the MDP office.'},201);
 }
 if(path==='/api/participant/requests'&&method==='POST'){
  const user=await S.authenticate(db,req,'Guest',true),e=await enrolment(db,user),b=await S.readBody(req);fields(b,['area','issue','location','details','priority','session_id']);if(b.area!=='accommodation')fail(403,'Support is available only for guesthouse issues. Please use Feedback for other programme areas.');if(b.session_id)fail(422,'Programme sessions are not part of guesthouse support.');const area=areaFor(e,b.area),issue=choose(b,'issue',area.issues),location=str(b,'location',2,150),details=b.details===undefined?'':str(b,'details',0,2000),priority=choose(b,'priority',['Normal','High'],'Normal');
  if(!area.places.filter(p=>p!=='My room'||e.residential).includes(location)){const stay=e.residential?await one(db,'SELECT room FROM stays WHERE user_id=?',user.id):null;if(!stay||location!=='My room · '+stay.room)fail(422,'Choose a guesthouse location from the listed options.');}
  if(!e.residential&&['Room cleaning needed','Room maintenance','Fresh towels or amenities'].includes(issue))fail(403,'Room support is only available for residential participants.');
  if(area.id==='accommodation'&&!e.dining&&issue==='Food or dietary concern')fail(403,'Dining is not part of your registration.');
  let session='';if(b.session_id){const s=await one(db,'SELECT title FROM programme_sessions WHERE id=? AND programme_id=?',str(b,'session_id',1,80),e.programme_id);if(!s)fail(422,'Choose your programme session.');session=s.title;}
  const id='MDP-'+S.random().slice(0,8).toUpperCase(),now=S.stamp();
  await run(db,'INSERT INTO complaints(id,user_id,category,title,description,location,priority,created_at,updated_at,area,programme_id,assigned_to) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',id,user.id,area.short,issue,issue+(session?' · Session: '+session:'')+(details?'\n'+details:''),location,priority,now,now,area.id,e.programme_id,area.team);return S.json({id,message:'Your request has reached the MDP office. We will keep you updated.'},201);
 }
 const messagePath=path.match(/^\/api\/requests\/([^/]+)\/messages$/);
 if(messagePath&&method==='POST'){
  const user=await S.authenticate(db,req,undefined,true),item=await accessRequest(db,user,decodeURIComponent(messagePath[1])),b=await S.readBody(req);fields(b,['message','internal']);const message=str(b,'message',3,2000),internal=user.role==='Officer'&&b.internal===true;if(user.role==='Guest'&&b.internal)fail(403,'Internal notes are for MDP officers only.');
  const queries=[q(db,'INSERT INTO request_messages(complaint_id,user_id,message,internal,created_at) VALUES (?,?,?,?,?)',item.id,user.id,message,internal?1:0,S.stamp())];
  if(!internal){if(user.role==='Guest')queries.push(q(db,"INSERT INTO notifications(user_id,title,message,complaint_id,target,created_at) SELECT id,'Participant reply',?,?,?,? FROM users WHERE role='Officer'",`${user.name}: ${message}`,item.id,'request:'+item.id,S.stamp()));else queries.push(q(db,'INSERT INTO notifications(user_id,title,message,complaint_id,target,created_at) VALUES (?,?,?,?,?,?)',item.user_id,'The MDP office replied',message,item.id,'request:'+item.id,S.stamp()));}
  await db.batch(queries);return S.json({message:internal?'Internal note saved. Only officers can see it.':'Message sent and notification delivered.'});
 }
 const reopen=path.match(/^\/api\/requests\/([^/]+)\/reopen$/);
 if(reopen&&method==='POST'){
  const user=await S.authenticate(db,req,'Guest',true),item=await accessRequest(db,user,decodeURIComponent(reopen[1]));if(item.status!=='Resolved')fail(409,'This request is already being attended to.');
  const result=await run(db,'UPDATE complaints SET reopen_requested=1 WHERE id=? AND reopen_requested=0',item.id);if(result.meta.changes){await notifyStaff(db,S,'Reopening requested',`${user.name} says this issue still needs attention.`,'request:'+item.id,item.id);await run(db,'INSERT INTO request_messages(complaint_id,user_id,message,internal,created_at) VALUES (?,?,?,0,?)',item.id,user.id,'This issue still needs attention. Please review the resolution.',S.stamp());}return S.json({message:'The officer has been asked to review your request.'});
 }
 const manage=path.match(/^\/api\/officer\/requests\/([^/]+)$/);
 if(manage&&method==='PATCH'){
  const user=await S.authenticate(db,req,'Officer',true),b=await S.readBody(req);fields(b,['status','assigned_to','priority','expected_date','note','version']);const item=await accessRequest(db,user,decodeURIComponent(manage[1]));if(!Number.isInteger(b.version)||b.version<1)fail(422,'Refresh this request before updating.');
  const status=choose(b,'status',['Open','Acknowledged','In progress','Resolved']),assigned=str(b,'assigned_to',2,100),priority=choose(b,'priority',['Normal','High']),due=date(b.expected_date,true),note=str(b,'note',3,2000),now=S.stamp();
  const result=await run(db,'UPDATE complaints SET status=?,assigned_to=?,priority=?,expected_date=?,status_note=?,updated_at=?,resolved_at=?,reopen_requested=0,version=version+1 WHERE id=? AND version=?',status,assigned,priority,due,note,now,status==='Resolved'?now:null,item.id,b.version);if(!result.meta.changes)fail(409,'Another officer updated this request. Close and reopen it to see the latest details.');return S.json({message:'Request updated. The participant has been notified.'});
 }
 if(path==='/api/participant/profile'&&method==='PATCH'){
  await S.authenticate(db,req,'Guest',true);fail(403,'Participant details are completely locked. Profile changes are currently unavailable.');
 }
 if(path==='/api/officer/programmes'&&method==='POST'){
  await S.authenticate(db,req,'Officer',true);const b=await S.readBody(req);fields(b,['name','start_date','end_date']);const start=date(b.start_date),end=date(b.end_date);if(end<start)fail(422,'The programme end date must follow its start date.');await run(db,'INSERT INTO programmes(id,name,start_date,end_date,surveys,survey_version,active) VALUES (?,?,?,?,?,1,1)','PROG-'+S.random().slice(0,8),str(b,'name',3,180),start,end,JSON.stringify(defaultSurveys()));return S.json({message:'Programme created.'},201);
 }
 if(path==='/api/officer/sessions'&&method==='POST'){
  await S.authenticate(db,req,'Officer',true);const b=await S.readBody(req);fields(b,['programme_id','title','faculty','date']);if(!await one(db,'SELECT id FROM programmes WHERE id=?',b.programme_id))fail(404,'Programme not found.');await run(db,'INSERT INTO programme_sessions(id,programme_id,title,faculty,date) VALUES (?,?,?,?,?)','S-'+S.random().slice(0,10),b.programme_id,str(b,'title',3,180),b.faculty===undefined?'':str(b,'faculty',0,150),date(b.date));return S.json({message:'Session added.'},201);
 }
 const surveyPath=path.match(/^\/api\/officer\/surveys\/([^/]+)$/);
 if(surveyPath&&method==='PUT'){
  await S.authenticate(db,req,'Officer',true);const b=await S.readBody(req);fields(b,['area','enabled','open','opens','closes','questions']);const p=await one(db,'SELECT * FROM programmes WHERE id=?',decodeURIComponent(surveyPath[1]));if(!p)fail(404,'Programme not found.');const area=AREAS.find(a=>a.id===b.area);if(!area||typeof b.enabled!=='boolean'||typeof b.open!=='boolean'||!Array.isArray(b.questions)||b.questions.length!==3||b.questions.some(s=>typeof s!=='string'||s.trim().length<5||s.length>180))fail(422,'Enter three clear questions and valid survey settings.');const opens=date(b.opens,true),closes=date(b.closes,true);if(opens&&closes&&closes<opens)fail(422,'Check the survey dates.');const surveys=parse(p.surveys);surveys[area.id]={enabled:b.enabled,open:b.open,opens,closes,questions:b.questions.map(s=>s.trim())};await run(db,'UPDATE programmes SET surveys=?,survey_version=survey_version+1 WHERE id=?',JSON.stringify(surveys),p.id);return S.json({message:'Survey settings saved. Earlier answers retain their original question labels.'});
 }
 const participantPath=path.match(/^\/api\/officer\/participants(?:\/(\d+))?$/);
 if(participantPath&&method==='PATCH'){
  await S.authenticate(db,req,'Officer',true);fail(403,'Participant details are completely locked. Officers cannot change existing profiles.');
 }
 if(participantPath&&['POST','PATCH'].includes(method)){
  await S.authenticate(db,req,'Officer',true);const b=await S.readBody(req);fields(b,['login','name','email','programme_id','residential','dining','approval','room','building','check_in','check_out','password']);const old=participantPath[1]?await one(db,"SELECT * FROM users WHERE id=? AND role='Guest'",Number(participantPath[1])):null;if(method==='PATCH'&&!old)fail(404,'Participant not found.');if(method==='POST'&&participantPath[1])fail(405,'Choose a valid action.');const name=str(b,'name',2,120),login=str(b,'login',3,80),email=str(b,'email',0,200),programme=await one(db,'SELECT * FROM programmes WHERE id=?',b.programme_id);if(!programme)fail(422,'Choose a programme.');if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(422,'Enter a valid email.');if(typeof b.residential!=='boolean'||typeof b.dining!=='boolean')fail(422,'Choose participation options.');const approval=choose(b,'approval',['Pending approval','Approved']);
  if(old){const oldE=await one(db,'SELECT * FROM enrolments WHERE user_id=?',old.id);if(oldE.programme_id!==programme.id)fail(409,'Existing programme records must remain linked to their original programme. Create a separate participant account for a new programme.');}
  if(await one(db,'SELECT id FROM users WHERE lower(login)=lower(?) AND id<>?',login,old?.id||-1))fail(409,'That Participant ID is already in use.');
  const id=old?.id||Math.floor(Date.now()+Math.random()*1000),queries=[];if(old)queries.push(q(db,'UPDATE users SET login=?,name=? WHERE id=?',login,name,id));else{const password=str(b,'password',10,200);queries.push(q(db,"INSERT INTO users(id,login,name,role,password_hash) VALUES (?,?,?,'Guest',?)",id,login,name,await S.hashPassword(password)));}
  queries.push(q(db,'INSERT INTO enrolments(user_id,programme_id,residential,dining,approval,details_locked,email) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET residential=excluded.residential,dining=excluded.dining,approval=excluded.approval,details_locked=MAX(enrolments.details_locked,excluded.details_locked),email=excluded.email',id,programme.id,b.residential?1:0,b.dining?1:0,approval,approval==='Approved'?1:0,email));
  if(b.residential){const checkIn=date(b.check_in),checkOut=date(b.check_out);if(checkOut<checkIn)fail(422,'Check the accommodation dates.');queries.push(q(db,'INSERT INTO stays(user_id,guest_id,room,building,programme,check_in,check_out) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET guest_id=excluded.guest_id,room=excluded.room,building=excluded.building,programme=excluded.programme,check_in=excluded.check_in,check_out=excluded.check_out',id,login,str(b,'room',1,30),str(b,'building',2,100),programme.name,checkIn,checkOut));}
  await db.batch(queries);return S.json({message:old?'Participant details saved.':'Participant and sign-in account created.'},old?200:201);
 }
 return null;
}
