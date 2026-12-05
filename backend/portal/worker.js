const types = {'index.html':'text/html','styles.css':'text/css','app.js':'text/javascript'};
const encoder = new TextEncoder();
const DEMO_USERS = {
  'MDP-1042': ['Ananya Sharma', 'guest'],
  'MDP-1043': ['Rohan Mehta', 'guest'],
  'MDP-OFFICE': ['MDP Office', 'office']
};
const demoPass = 'CampusDemo26!';
const demoAccounts = [
  { id: 'MDP-1042', label: 'Guest' },
  { id: 'MDP-OFFICE', label: 'MDP Office' }
];
const passwordIterations = 100000;
const iso = () => new Date().toISOString();
const dayNow = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const newID = () => crypto.randomUUID();
const bytes = n => Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('');
const cookie = (req,key) => req.headers.get('cookie')?.match(new RegExp('(?:^|; )'+key+'=([^;]*)'))?.[1] || '';
const setCookie = (req,key,value,maxAge) => key+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(new URL(req.url).protocol==='https:'?'; Secure':'');
const sha = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))),v=>v.toString(16).padStart(2,'0')).join('');
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://*.chatgpt.com https://chatgpt.com"};
function json(data,status=200,cookies=[]) {
  const response = new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
  cookies.forEach(value=>response.headers.append('Set-Cookie',value));
  return response;
}
function error(message,status=400) { throw Object.assign(new Error(message),{status}); }
async function passwordHash(password,salt=bytes(16),iterations=passwordIterations) {
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const result=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations,hash:'SHA-256'},key,256));
  return iterations+':'+salt+':'+Array.from(result,v=>v.toString(16).padStart(2,'0')).join('');
}
async function checkPassword(password,stored) {
  if(!stored) {
    await passwordHash(password,'00000000000000000000000000000000');
    return false;
  }
  const parts=stored.split(':');
  if(parts.length===2) {
    // Local previews created before deployment used the original 310,000-round format.
    const legacy=await passwordHash(password,parts[0],310000);
    return equal(legacy.slice(legacy.indexOf(':')+1),stored);
  }
  return equal(await passwordHash(password,parts[1],Number(parts[0])),stored);
}
function equal(a,b) {
  if(a.length!==b.length) return false;
  let diff=0;
  for(let i=0;i<a.length;i++) diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
function field(body,key,max) {
  const value=typeof body[key]==='string'?body[key].trim():'';
  if(!value||value.length>max) error('Enter a valid '+key+' (maximum '+max+' characters).');
  return value;
}
function choice(body,key,options) {
  const value=field(body,key,50);
  if(!options.includes(value)) error('Choose a valid '+key+'.');
  return value;
}
function validPassword(body,key='password') {
  const value=body[key];
  if(typeof value!=='string'||value.length<12||value.length>128) error('Use a password of 12 to 128 characters.');
  return value;
}
const scheduleTypes=['Class','Break','Activity','Campus'];
const announcementTypes=['Timing change','Activity reminder','General update','Class cancellation','Class rescheduled','Class update','Trip update','Sports update','Activity update'];
const ticketTypes=['Schedule','Guest house','Campus facilities','Other'];

async function initDemo(db,scope) {
  const date=dayNow();
  const day = offset => new Date(Date.parse(date+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
  const timestamp=iso();
  const insert=db.prepare('INSERT INTO schedule VALUES (?,?,?,?,?,?,?,?,?)');
  const add=db.prepare('INSERT INTO announcements VALUES (?,?,?,?,?,?)');
  const statements=[
    db.prepare('INSERT OR IGNORE INTO demo_workspaces VALUES (?,?)').bind(scope,timestamp),
    insert.bind(scope+'-s1',scope,'Breakfast at the Guest House','Break',date,'07:30','08:45','Guest House Dining Hall','Breakfast is available before the first session.'),
    insert.bind(scope+'-s2',scope,'Welcome & Programme Briefing','Class',date,'09:00','10:00','MDP Classroom 1','Please arrive 10 minutes early.'),
    insert.bind(scope+'-s3',scope,'Leading High-Performance Teams','Class',date,'10:30','12:00','MDP Classroom 1','Faculty session and group discussion.'),
    insert.bind(scope+'-s4',scope,'Lunch Break','Break',date,'12:30','13:30','MDP Dining Hall','Lunch for programme participants.'),
    insert.bind(scope+'-s5',scope,'Badminton & Campus Sports','Activity',day(1),'17:30','18:30','Indoor Sports Complex','Bring non-marking sports shoes, sportswear and a water bottle.'),
    insert.bind(scope+'-s6',scope,'Lucknow Heritage City Visit','Activity',day(2),'15:00','18:00','Guest House Reception','Wear comfortable walking shoes and meet in the lobby by 14:45.'),
    add.bind(scope+'-a1',scope,'Tomorrow’s sports session','Activity reminder','Bring non-marking sports shoes, comfortable sportswear, and a water bottle. Meet at the Indoor Sports Complex at 5:30 PM.',timestamp),
    add.bind(scope+'-a2',scope,'Welcome to IIM Lucknow','General update','Your day-by-day programme and campus activities are available in the portal. Contact the MDP Office through Support if you need help.',timestamp)
  ];
  await db.batch(statements);
}
async function signIn(req,db,user,cookies=[]) {
  const token=bytes(32);
  const previous=cookie(req,'mdp_session');
  const statements=[db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(await sha(token),user.id,Date.now()+43200000)];
  if(previous) statements.push(db.prepare('DELETE FROM sessions WHERE token=?').bind(await sha(previous)));
  await db.batch(statements);
  return json({ok:true},200,[...cookies,setCookie(req,'mdp_session',token,43200)]);
}
function displayUser(user) {
  return {id:user.id.startsWith('demo-')?user.id.split(':')[1]:user.id,name:user.name,role:user.role,demo:user.scope!=='live'};
}
async function tryDemo(req,env,demoID) {
  const db=env.DB;
  let demoKey=cookie(req,'mdp_demo');
  if(!/^[a-f0-9]{48}$/.test(demoKey)) demoKey=bytes(24);
  const demoScope='demo-'+await sha(demoKey);
  const scoped=await db.prepare('SELECT scope FROM demo_workspaces WHERE scope=?').bind(demoScope).first();
  if(!scoped) {
    try { await initDemo(db,demoScope); }
    catch(e) {
      if(!await db.prepare('SELECT scope FROM demo_workspaces WHERE scope=?').bind(demoScope).first()) throw e;
    }
  }
  const [name,userRole]=DEMO_USERS[demoID];
  const id=demoScope+':'+demoID;
  // Sample passwords are published and checked before manual sign-in. These rows only identify the workspace role.
  await db.prepare('INSERT OR IGNORE INTO users VALUES (?,?,?,?,?)').bind(id,name,userRole,'sample',demoScope).run();
  return signIn(req,db,{id},[setCookie(req,'mdp_demo',demoKey,604800)]);
}
async function dashboard(db,user) {
  const scope=user.scope;
  const query=[
    db.prepare('SELECT * FROM schedule WHERE scope=? ORDER BY day,starts,id').bind(scope),
    db.prepare('SELECT a.*, CASE WHEN ar.user_id IS NULL THEN 0 ELSE 1 END AS seen FROM announcements a LEFT JOIN announcement_reads ar ON ar.announcement_id=a.id AND ar.user_id=? WHERE a.scope=? ORDER BY a.created DESC,a.id').bind(user.id,scope),
    user.role==='office'
      ?db.prepare('SELECT t.*,u.name AS guest_name FROM tickets t JOIN users u ON u.id=t.user_id WHERE t.scope=? ORDER BY t.updated DESC').bind(scope)
      :db.prepare('SELECT * FROM tickets WHERE scope=? AND user_id=? ORDER BY updated DESC').bind(scope,user.id),
    user.role==='office'
      ?db.prepare("SELECT id,name FROM users WHERE scope=? AND role='guest' ORDER BY name").bind(scope)
      :db.prepare('SELECT id,name FROM users WHERE id=?').bind(user.id)
  ];
  const [schedule,announcements,tickets,users]=await db.batch(query);
  return {user:displayUser(user),today:dayNow(),schedule:schedule.results,announcements:announcements.results,tickets:tickets.results,guests:user.role==='office'?users.results.map(row=>({...row,id:row.id.includes(':')?row.id.split(':')[1]:row.id})):[]};
}
async function api(req,env,path) {
  const db=env.DB;
  const method=req.method;
  const get=method==='GET';
  if(!get&&method!=='POST') error('Method unavailable.',405);
  if(!get&&req.headers.get('origin')!==new URL(req.url).origin) error('Request origin is invalid.',403);
  let body={};
  if(!get) {
    if(!req.headers.get('content-type')?.startsWith('application/json')) error('Use a JSON request.',415);
    if(Number(req.headers.get('content-length'))>24000) error('Request is too large.',413);
    const raw=await req.text();
    if(raw.length>24000) error('Request is too large.',413);
    try { body=JSON.parse(raw); } catch { error('Invalid request.'); }
    if(!body||typeof body!=='object'||Array.isArray(body)) error('Invalid request.');
  }
  if(get&&path==='/api/config') {
    const demo=env.MDP_DEMO!=='off';
    return json({demo,samples:demo?demoAccounts.map(account=>({...account,password:demoPass})):[]});
  }
  if(!get&&path==='/api/demo'&&env.MDP_DEMO!=='off') {
    const role=choice(body,'role',['guest','guest2','office']);
    return tryDemo(req,env,{guest:'MDP-1042',guest2:'MDP-1043',office:'MDP-OFFICE'}[role]);
  }
  if(!get&&path==='/api/login') {
    const id=field(body,'id',50).toUpperCase();
    const password=body.password;
    if(typeof password!=='string'||password.length>128) error('Invalid MDP ID or password.',401);
    if(env.MDP_DEMO!=='off'&&Object.hasOwn(DEMO_USERS,id)) {
      if(!equal(password,demoPass)) error('Invalid MDP ID or password.',401);
      return tryDemo(req,env,id);
    }
    let user=await db.prepare('SELECT * FROM users WHERE id=? AND scope=?').bind(id,'live').first();
    if(!user&&id==='MDP-ADMIN'&&env.MDP_OFFICE_PASSWORD?.length>=16&&equal(await sha(password),await sha(env.MDP_OFFICE_PASSWORD))) {
      await db.prepare('INSERT OR IGNORE INTO users VALUES (?,?,?,?,?)').bind(id,'MDP Office','office',await passwordHash(password),'live').run();
      user=await db.prepare('SELECT * FROM users WHERE id=? AND scope=?').bind(id,'live').first();
    }
    if(!await checkPassword(password,user?.password)) error('Invalid MDP ID or password.',401);
    return signIn(req,db,user);
  }
  const token=cookie(req,'mdp_session');
  const digest=token?await sha(token):'';
  if(!get&&path==='/api/logout') {
    if(digest) await db.prepare('DELETE FROM sessions WHERE token=?').bind(digest).run();
    return json({ok:true},200,[setCookie(req,'mdp_session','',0)]);
  }
  const user=digest?await db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expiry>?').bind(digest,Date.now()).first():null;
  if(!user||(env.MDP_DEMO==='off'&&user.scope!=='live')) error('Sign in to continue.',401);
  const office=user.role==='office';
  const scope=user.scope;
  const requireOffice=()=>{if(!office) error('Office access required.',403);};
  if(get&&path==='/api/dashboard') return json(await dashboard(db,user));
  if(!get&&path==='/api/password') {
    if(scope!=='live') error('Sample account passwords are fixed.');
    const current=validPassword(body,'current');
    const password=validPassword(body);
    if(!await checkPassword(current,user.password)) error('The current password is incorrect.');
    await db.batch([
      db.prepare('UPDATE users SET password=? WHERE id=?').bind(await passwordHash(password),user.id),
      db.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').bind(user.id,digest)
    ]);
    return json({ok:true});
  }
  if(!get&&path==='/api/guests') {
    requireOffice();
    const id=field(body,'id',36).toUpperCase();
    if(!/^MDP-[A-Z0-9-]+$/.test(id)||id==='MDP-ADMIN'||Object.hasOwn(DEMO_USERS,id)) error('Use an available ID beginning with MDP-.');
    const fullId=scope==='live'?id:scope+':'+id;
    const name=field(body,'name',80);
    const existing=await db.prepare('SELECT id FROM users WHERE id=?').bind(fullId).first();
    if(existing) error('This MDP ID already exists.',409);
    const password=validPassword(body);
    await db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').bind(fullId,name,'guest',await passwordHash(password),scope).run();
    return json({ok:true},201);
  }
  if(!get&&path==='/api/schedule') {
    requireOffice();
    const id=body.id?field(body,'id',110):newID();
    const title=field(body,'title',120);
    const category=choice(body,'category',scheduleTypes);
    const day=field(body,'day',10);
    const starts=field(body,'starts',5);
    const ends=field(body,'ends',5);
    const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
    const parsed=new Date(day+'T00:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||Number.isNaN(+parsed)||parsed.toISOString().slice(0,10)!==day||!time.test(starts)||!time.test(ends)||ends<=starts) error('Choose a valid date and an end time after the start.');
    const place=field(body,'place',120);
    const notes=typeof body.notes==='string'?body.notes.trim():'';
    if(notes.length>1000) error('Keep notes under 1,000 characters.');
    const previous=body.id?await db.prepare('SELECT title,category,day,starts,ends,place,notes FROM schedule WHERE id=? AND scope=?').bind(id,scope).first():null;
    if(body.id&&!previous) error('Schedule entry unavailable.',404);
    const values=[title,category,day,starts,ends,place,notes];
    const write=previous
      ?db.prepare('UPDATE schedule SET title=?,category=?,day=?,starts=?,ends=?,place=?,notes=? WHERE id=? AND scope=? AND title=? AND category=? AND day=? AND starts=? AND ends=? AND place=? AND notes=?').bind(...values,id,scope,previous.title,previous.category,previous.day,previous.starts,previous.ends,previous.place,previous.notes)
      :db.prepare('INSERT INTO schedule VALUES (?,?,?,?,?,?,?,?,?)').bind(id,scope,...values);
    const statements=[write];
    const activity=category==='Activity';
    const timeChange=previous&&(previous.day!==day||previous.starts!==starts||previous.ends!==ends||previous.place!==place);
    const activityChange=activity&&(!previous||previous.category!=='Activity'||previous.notes!==notes);
    if(body.notify||timeChange||activityChange) {
      const kind=category==='Class'?(timeChange?'Class rescheduled':'Class update'):timeChange?'Activity update':activity?'Activity reminder':'General update';
      const timing=day+', '+starts+'–'+ends+' IST · '+place;
      const message=(timeChange?'Previous: '+previous.day+', '+previous.starts+'–'+previous.ends+' IST · '+previous.place+'\nNew: '+timing:(previous?'Updated schedule: ':'Added to the schedule: ')+timing)+(notes?'\n\n'+notes:'');
      if(body.id) {
        statements.push(db.prepare('INSERT INTO announcements SELECT ?,?,?,?,?,? WHERE changes()=1').bind(newID(),scope,title,kind,message,iso()));
      } else {
        statements.push(db.prepare('INSERT INTO announcements VALUES (?,?,?,?,?,?)').bind(newID(),scope,title,kind,message,iso()));
      }
    }
    const [result]=await db.batch(statements);
    if(body.id&&!result.meta.changes) error('This entry changed. Refresh the schedule and try again.',409);
    return json({ok:true});
  }
  if(!get&&path==='/api/schedule/remove') {
    requireOffice();
    const id=field(body,'id',110);
    const reason=typeof body.reason==='string'?body.reason.trim():'';
    if(reason.length>1000) error('Keep the reason under 1,000 characters.');
    const [,result]=await db.batch([
      db.prepare(`INSERT INTO announcements
        SELECT ?,scope,title,CASE category WHEN 'Class' THEN 'Class cancellation' ELSE 'Activity update' END,
        'Cancelled: ' || day || ', ' || starts || '–' || ends || ' IST · ' || place || CASE WHEN ? <> '' THEN char(10) || char(10) || ? ELSE '' END,?
        FROM schedule WHERE id=? AND scope=? AND category IN ('Class','Activity')`).bind(newID(),reason,reason,iso(),id,scope),
      db.prepare('DELETE FROM schedule WHERE id=? AND scope=?').bind(id,scope)
    ]);
    if(!result.meta.changes) error('Schedule entry unavailable.',404);
    return json({ok:true});
  }
  if(!get&&path==='/api/announcements') {
    requireOffice();
    await db.prepare('INSERT INTO announcements VALUES (?,?,?,?,?,?)').bind(newID(),scope,field(body,'title',120),choice(body,'category',announcementTypes),field(body,'message',3000),iso()).run();
    return json({ok:true},201);
  }
  if(!get&&path==='/api/announcements/read') {
    const id=field(body,'id',110);
    await db.prepare('INSERT OR IGNORE INTO announcement_reads SELECT id,? FROM announcements WHERE id=? AND scope=?').bind(user.id,id,scope).run();
    return json({ok:true});
  }
  if(!get&&path==='/api/tickets') {
    if(office) error('Guest access required.',403);
    const id=newID();
    const now=iso();
    await db.batch([
      db.prepare('INSERT INTO tickets VALUES (?,?,?,?,?,?,?,?,?)').bind(id,user.id,scope,field(body,'subject',120),choice(body,'category',ticketTypes),'Open',now,now,1),
      db.prepare('INSERT INTO messages VALUES (?,?,?,?,?)').bind(newID(),id,user.id,field(body,'message',3000),now)
    ]);
    return json({id},201);
  }
  const match=path.match(/^\/api\/tickets\/([a-f0-9-]{36})$/);
  if(match) {
    const ticket=await db.prepare('SELECT t.*,u.name AS guest_name FROM tickets t JOIN users u ON u.id=t.user_id WHERE t.id=? AND t.scope=? AND (?=1 OR t.user_id=?)').bind(match[1],scope,Number(office),user.id).first();
    if(!ticket) error('Support request unavailable.',404);
    if(get) {
      const messages=await db.prepare('SELECT m.body,m.created,u.name,u.role FROM messages m JOIN users u ON u.id=m.author_id WHERE m.ticket_id=? ORDER BY m.created,m.rowid').bind(ticket.id).all();
      return json({ticket,messages:messages.results});
    }
    if(body.read===true&&!office) {
      if(typeof body.updated!=='string') error('A request timestamp is required.');
      await db.prepare('UPDATE tickets SET guest_read=1 WHERE id=? AND updated=?').bind(ticket.id,body.updated).run();
      return json({ok:true});
    }
    if(ticket.status==='Resolved') error('This request has been resolved.',409);
    const now=iso();
    const message=field(body,'message',3000);
    const id=newID();
    const [inserted]=await db.batch([
      db.prepare("INSERT INTO messages SELECT ?,id,?,?,? FROM tickets WHERE id=? AND status='Open'").bind(id,user.id,message,now,ticket.id),
      db.prepare("UPDATE tickets SET status=?,updated=?,guest_read=? WHERE id=? AND EXISTS (SELECT 1 FROM messages WHERE id=?)").bind(office&&body.resolve?'Resolved':'Open',now,office?0:1,ticket.id,id)
    ]);
    if(!inserted.meta.changes) error('This request has been resolved.',409);
    return json({ok:true});
  }
  error('Page unavailable.',404);
}
export default {
  async fetch(req,env) {
    const path=new URL(req.url).pathname;
    if(path.startsWith('/api/')) {
      try { return await api(req,env,path); }
      catch(e) {
        if(!e.status) console.error(e.message);
        return json({error:e.status?e.message:'The portal could not complete that request. Please try again.'},e.status||500);
      }
    }
    const file=path==='/'?'index.html':path.slice(1);
    if(Object.hasOwn(photos,file)) {
      const bytes=Uint8Array.from(atob(photos[file]),character=>character.charCodeAt(0));
      return new Response(bytes,{headers:{...headers,'Content-Type':'image/jpeg','Cache-Control':'private, max-age=86400'}});
    }
    if(!Object.hasOwn(types,file)) return new Response('Page unavailable',{status:404,headers});
    return new Response(assets[file],{headers:{...headers,'Content-Type':types[file]+'; charset=utf-8'}});
  }
};
