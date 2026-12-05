const root=document.querySelector('#app');
const modal=document.querySelector('#dialog');
const toastBox=document.querySelector('#toast');
const state={data:null,page:'overview',day:null,week:null,samples:[]};
const classUpdateTypes=['Class cancellation','Class rescheduled','Class update'];
const activityUpdateTypes=['Trip update','Sports update','Activity update','General update'];
const updateViews=[['all','All updates'],['classes','Class updates'],['activities','Trips & activities']];
const previewUpdatesKey='mdp-portal-sample-updates';
const requestedUpdates=new URLSearchParams(location.search).get('updates');
const dedicatedUpdates=['classes','activities'].includes(requestedUpdates);
let updatesView=dedicatedUpdates?requestedUpdates:'all';
if(dedicatedUpdates) {
  state.page='updates';
  document.body.dataset.portalMode='update-feed';
  document.body.dataset.updateFeed=requestedUpdates;
}
function sampleUpdates() {
  try {
    const saved=JSON.parse(localStorage.getItem(previewUpdatesKey)||'[]');
    return Array.isArray(saved)?saved.filter(update=>update&&update.preview===true&&typeof update.created==='string'&&typeof update.title==='string'&&typeof update.message==='string'&&[...classUpdateTypes,...activityUpdateTypes].includes(update.category)):[];
  } catch {return [];}
}
function allPortalUpdates() {
  const updates=state.data.announcements;
  if(!state.data.user.demo) return updates;
  const local=sampleUpdates();
  const samples=(updates.some(a=>updateView(a)==='classes')||local.some(a=>updateView(a)==='classes'))?[]:[
    {category:'Class cancellation',title:'Sample: Case discussion cancelled',message:'Example notice: The 11:00 am IST case discussion in MDP Classroom 1 has been cancelled.',preview:true,seen:true,created:state.data.today+'T05:00:00Z'},
    {category:'Class rescheduled',title:'Sample: Workshop moved to 3:30 pm',message:'Example notice: The workshop previously scheduled for 2:00 pm IST will now start at 3:30 pm IST in MDP Classroom 2.',preview:true,seen:true,created:state.data.today+'T06:00:00Z'}
  ];
  return [...local,...updates,...samples].sort((a,b)=>b.created.localeCompare(a.created));
}
function updateView(update) {
  const relatedClass=update.category==='Timing change'&&state.data.schedule.some(entry=>entry.category==='Class'&&entry.title===update.title);
  return classUpdateTypes.includes(update.category)||relatedClass?'classes':'activities';
}
const paths={
  campus:'<path d="M3 9h18L12 3 3 9Zm2 3v6m5-6v6m4-6v6m5-6v6M2 21h20"/>',
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  chat:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-3.5-.7L3 21l1.7-5.4a8.5 8.5 0 1 1 16.3-4.1Z"/><path d="M8 11h8m-8 4h5"/>',
  pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>'
};
const icon=name=>'<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
const brand=()=>'<div class="brand"><div class="monogram">'+icon('campus')+'</div><div class="lockup"><strong>IIM Lucknow</strong><small>MDP Portal</small></div></div>';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const slug=s=>s.toLowerCase().replaceAll(' ','-');
const pill=s=>'<span class="pill '+esc(slug(s))+'">'+esc(s)+'</span>';
const btn=(label,action,cls='soft',extra='')=>'<button type="button" class="button '+cls+'" data-action="'+action+'" '+extra+'>'+label+'</button>';
const empty=text=>'<div class="empty">'+esc(text)+'</div>';
const date=s=>new Date(s+'T00:00:00Z');
const add=(s,days)=>new Date(+date(s)+days*86400000).toISOString().slice(0,10);
const monday=s=>add(s,-((date(s).getUTCDay()+6)%7));
const dayText=(s,opts)=>new Intl.DateTimeFormat('en-IN',{timeZone:'UTC',...opts}).format(date(s));
const timeText=s=>new Intl.DateTimeFormat('en-IN',{timeZone:'UTC',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date('2000-01-01T'+s+':00Z')).toUpperCase();
const dateTime=s=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date(s));
const todayLabel=s=>dayText(s,{weekday:'long',day:'numeric',month:'long'});
let toastTimer,refreshing=false;
const office=()=>state.data?.user.role==='office';
const counts=()=>({updates:state.data.announcements.filter(a=>!a.seen).length,support:state.data.tickets.filter(t=>office()?t.status==='Open':!t.guest_read).length});
const navigation=[
  ['overview','Overview','home'],['schedule','Schedule','calendar'],['updates','Updates','bell'],['support','Support','chat']
];
const campusPhotos={
  'mdp-centre':{
    title:'MDP Centre',alt:'The exterior of the Management Development Centre at IIM Lucknow',
    author:'Anbu121',source:'MDP_centre_of_IIM_Lucknow.jpg',licensed:true
  },
  'academic-block':{
    title:'Academic Block I',alt:'The red-brick academic block and walkway at IIM Lucknow',
    author:'Anbu121',source:'Academic_block_I_of_IIM_Lucknow.jpg',licensed:true
  },
  gyanodaya:{
    title:'Gyanodaya Library',alt:'The Gyanodaya library at IIM Lucknow',
    author:'Mrc iiml',source:'Gyanodaya.JPG'
  },
  'campus-evening':{
    title:'Campus at dusk',alt:'The evening sky above the lawn at IIM Lucknow',
    author:'Pavaspethia',source:'Indian_Institute_of_Management,_Lucknow_1.jpg'
  }
};
async function api(route,data) {
  const response=await fetch('/api/'+route,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result=await response.json();
  if(!response.ok) throw Object.assign(new Error(result.error||'The portal is unavailable.'),{status:response.status});
  return result;
}
function toast(message) {
  clearTimeout(toastTimer);toastBox.textContent=message;toastBox.hidden=false;
  toastTimer=setTimeout(()=>toastBox.hidden=true,4500);
}
async function refresh(renderNow=true) {
  state.data=await api('dashboard');
  state.day??=state.data.today;
  state.week??=monday(state.day);
  if(renderNow) render();
}
function showLogin(message='') {
  const samples=state.samples.length?'<div class="demo"><h3>Try the sample portal</h3><p class="sub demo-note">Choose a role below or sign in with a sample MDP ID.</p>'+
    state.samples.map(account=>'<div class="row">'+btn(esc(account.label),'demo','soft','data-id="'+esc(account.id)+'"')+'<code>'+esc(account.id)+'</code></div>').join('')+
    '<p class="sub demo-note">Sample password for both accounts <strong>'+esc(state.samples[0].password)+'</strong></p></div>':'';
  root.innerHTML='<div class="login"><section class="login-story">'+brand()+'<div class="story-copy"><span class="eyebrow">Management Development Programme</span><h1>Welcome to campus.</h1><p>Your schedule, campus activities and direct access to the MDP Office.</p></div><p class="story-footer">MDP Centre · '+photoCredit(campusPhotos['mdp-centre'])+' · cropped to fit</p></section><main id="main" class="login-main"><div class="login-card"><h2>Sign in to MDP</h2><p class="sub">Use the MDP ID and password provided by the office.</p><form class="stack" data-form="login"><label>MDP ID<input name="id" required maxlength="50" autocomplete="username" placeholder="Enter your MDP ID"></label><label>Password<input type="password" name="password" required maxlength="128" autocomplete="current-password" placeholder="Enter your password"></label><p class="form-error" role="alert">'+esc(message)+'</p><button class="button full">Sign in</button></form>'+samples+'</div></main></div>';
}
function render(keepFocus=false) {
  if(!state.data){showLogin();return;}
  const focused=keepFocus?document.activeElement:null;
  const locator=focused?.dataset?.action?Array.from(focused.attributes).filter(a=>a.name.startsWith('data-')).map(a=>'<'+a.name+'>'+a.value).join(''):'';
  const nav=navigation;
  const n=counts();
  const {user}=state.data;
  const selected=nav.find(a=>a[0]===state.page)||nav[0];
  const initials=user.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('');
  const menu=nav.map(([key,label,symbol])=>'<button type="button" class="nav-btn tone-'+key+(state.page===key?' active':'')+'" data-action="page" data-page="'+key+'" '+(state.page===key?'aria-current="page"':'')+'><span class="nav-icon">'+icon(symbol)+'</span>'+label+(n[key]?'<span class="count" aria-label="'+n[key]+' new items">'+n[key]+'</span>':'')+'</button>').join('');
  const account='<div class="account">'+(user.demo?'<p class="preview-label">Sample workspace</p>':'')+'<div class="account-row"><div class="avatar">'+esc(initials)+'</div><div><strong class="small">'+esc(user.name)+'</strong><span class="small muted">'+esc(user.id)+'</span></div></div></div>';
  const bell='<button aria-label="Updates'+(n.updates?' ('+n.updates+' unread)':'')+'" type="button" class="notice-icon tone-updates" data-action="page" data-page="updates">'+icon('bell')+(n.updates?'<span class="count">'+n.updates+'</span>':'')+'</button>';
  const content={overview:overviewPage,schedule:schedulePage,updates:updatesPage,support:supportPage}[selected[0]]();
  root.innerHTML='<div class="shell workspace-'+user.role+' view-'+selected[0]+'"><aside class="sidebar">'+brand()+'<span class="eyebrow nav-label">'+(office()?'Office workspace':'Guest workspace')+'</span><nav aria-label="Main navigation">'+menu+'</nav>'+account+'</aside><div class="workarea"><header class="topbar"><div class="breadcrumb"><span>MDP Portal /</span>'+selected[1]+'</div><div class="top-actions">'+bell+(!user.demo?btn('Password','password'):'')+btn('Sign out','logout','soft signout')+'</div></header><main id="main" class="container tone-'+selected[0]+'">'+content+'</main></div></div>';
  if(locator) Array.from(root.querySelectorAll('[data-action]')).find(e=>Array.from(e.attributes).filter(a=>a.name.startsWith('data-')).map(a=>'<'+a.name+'>'+a.value).join('')===locator)?.focus({preventScroll:true});
}
function pageHead(title,description,action='') {
  const symbol=navigation.find(([key])=>key===state.page)[2];
  const photo=campusPhotos[{schedule:'academic-block',updates:'campus-evening',support:'gyanodaya'}[state.page]];
  return '<div class="page-head row wrap"><div class="page-title"><span class="heading-icon">'+icon(symbol)+'</span><div><h1>'+title+'</h1><p class="sub">'+description+'</p></div></div>'+action+
    '<div class="page-photo-credit">'+photo.title+' · '+photoCredit(photo)+' · cropped to fit</div></div>';
}
function panel(title,description,content,action='',tone='') {
  return '<section class="panel'+(tone?' tone-'+tone:'')+'"><div class="panel-head row"><div><h2>'+title+'</h2>'+(description?'<p class="sub">'+description+'</p>':'')+'</div>'+action+'</div><div class="panel-body">'+content+'</div></section>';
}
function eventRow(event) {
  return '<article class="event"><div class="time">'+timeText(event.starts)+'<small>'+timeText(event.ends)+'</small></div><div><h3>'+esc(event.title)+'</h3><div class="location">'+icon('pin')+esc(event.place)+'</div>'+(event.notes?'<p class="notes">'+esc(event.notes)+'</p>':'')+'</div><div class="event-actions">'+pill(event.category)+(office()?btn('Edit','edit','link','data-id="'+esc(event.id)+'"'):'')+'</div></article>';
}
function daySchedule(view='overview') {
  const start=view==='overview'?monday(state.data.today):state.week;
  const picked=view==='overview'?state.data.today:state.day;
  const events=state.data.schedule.filter(e=>e.day===picked);
  const dates=Array.from({length:7},(_,i)=>{
    const d=add(start,i);
    return '<button type="button" class="date-btn '+(d===picked?'active ':'')+(d===state.data.today?'today':'')+'" data-action="day" data-day="'+d+'" aria-label="'+todayLabel(d)+'" aria-pressed="'+(d===picked)+'"><small>'+dayText(d,{weekday:'short'})+'</small><strong>'+d.slice(-2)+'</strong></button>';
  }).join('');
  return '<div class="dates" aria-label="Choose a day">'+dates+'</div><div class="row daybar"><h3>'+todayLabel(picked)+'</h3><span class="sub">India time (IST)</span></div>'+(events.length?events.map(eventRow).join(''):empty('No sessions or activities planned for this day.'));
}
function updateCard(update,compact=false) {
  const unread=!update.seen&&!update.preview;
  const markAsRead=unread&&!office()&&!compact?btn('Mark as read','read','link','data-id="'+esc(update.id)+'"'):'';
  if(dedicatedUpdates&&requestedUpdates==='classes') {
    const type=update.category==='Class cancellation'?'cancellation':update.category==='Class rescheduled'?'rescheduled':'general';
    return '<article class="message-card class-notice '+(unread?'unread':'')+'" data-notice-type="'+type+'"><header class="class-notice-meta">'+pill(update.category)+
      '<div>'+(update.preview?'<span>Sample notice</span>':'')+'<time datetime="'+esc(update.created)+'">'+dateTime(update.created)+'</time></div></header>'+
      '<h3>'+esc(update.title)+'</h3><p class="class-notice-copy">'+esc(update.message)+'</p>'+markAsRead+'</article>';
  }
  return '<article class="message-card '+(unread?'unread':'')+'"><div class="row wrap">'+pill(update.category)+'<span class="small muted">'+(update.preview?'Browser preview · ':'')+dateTime(update.created)+'</span></div><h3>'+esc(update.title)+'</h3>'+(compact?'':'<p class="sub">'+esc(update.message)+'</p>')+markAsRead+'</article>';
}
function photoCredit(photo) {
  const link=(url,label)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
  return link('https://commons.wikimedia.org/wiki/File:'+photo.source,photo.author)+
    (photo.licensed?' · '+link('https://creativecommons.org/licenses/by-sa/3.0/','CC BY-SA 3.0'):' · Public domain');
}
function photoTile(key,hero=false) {
  const photo=campusPhotos[key];
  return '<button type="button" class="campus-photo" data-action="photo" data-id="'+key+'" aria-label="View '+photo.title+' photo">'+
    '<img src="/photos/'+key+'.jpg" alt="'+photo.alt+'" '+(hero?'':'loading="lazy"')+'>'+
    '<span>'+photo.title+'</span></button>';
}
function campusGallery() {
  return '<section class="campus-gallery" aria-labelledby="campus-heading"><h2 id="campus-heading">Around campus</h2>'+
    '<div class="gallery-photos">'+Object.keys(campusPhotos).map(key=>photoTile(key)).join('')+'</div></section>';
}
function overviewPage() {
  const {user,today,schedule,tickets}=state.data;
  const announcements=allPortalUpdates();
  const upcoming=schedule.filter(e=>e.category==='Activity'&&e.day>=today).slice(0,2);
  const createLogin=office()?btn('Create guest login','new-guest'):'';
  const hero='<section class="hero"><div class="hero-copy"><span class="eyebrow">'+todayLabel(today)+'</span><h1>'+(office()?'MDP Office dashboard':'Welcome, '+esc(user.name.split(/\s+/)[0])+'.')+'</h1><p>'+(office()?'Manage the programme and keep guests informed.':'See what’s happening today and stay up to date with your programme.')+'</p>'+createLogin+'</div>'+
    '<div class="hero-photos" aria-label="Photos of IIM Lucknow">'+photoTile('mdp-centre',true)+photoTile('academic-block',true)+'</div></section>';
  const stats=office()?'<div class="stats">'+[[schedule.filter(e=>e.day===today).length,'Today’s sessions','schedule'],[announcements.length,'Announcements','updates'],[tickets.filter(t=>t.status==='Open').length,'Open support requests','support']].map(([count,label,tone])=>'<div class="panel stat tone-'+tone+'"><strong>'+count+'</strong><span>'+label+'</span></div>').join('')+'</div>':'';
  const quick=office()?btn(icon('plus')+' Add event','add',''):btn('Full schedule','page','link','data-page="schedule"');
  const right='<div class="stack">'+panel('Latest updates','',announcements.length?announcements.slice(0,2).map(a=>updateCard(a,true)).join(''):empty('No updates have been posted.'),btn('View all','page','link','data-page="updates"'),'updates')+(upcoming.length&&!office()?panel('Upcoming activities','',upcoming.map(eventRow).join(''),'','activities'):'')+(!office()?'<section class="support-tile tone-support"><h3>Need help from the MDP Office?</h3><p>Send a private request and see your reply here.</p>'+btn('Contact the office','new-ticket','link')+'</section>':'')+'</div>';
  return hero+stats+'<div class="grid">'+panel('Today’s schedule','Your programme at a glance',daySchedule(),quick,'schedule')+right+'</div>'+campusGallery();
}
function schedulePage() {
  const end=add(state.week,6);
  return pageHead('Weekly schedule','Classes, breaks and activities for your programme.',office()?btn(icon('plus')+' Add event','add',''):'')+
    panel(dayText(state.week,{day:'numeric',month:'short'})+' – '+dayText(end,{day:'numeric',month:'short',year:'numeric'}),'',daySchedule('schedule'),'<div class="row">'+btn('Previous','week','soft','data-offset="-7" aria-label="Previous week"')+btn('Next','week','soft','data-offset="7" aria-label="Next week"')+'</div>');
}
function updatesPage() {
  const updates=allPortalUpdates().filter(update=>updatesView==='all'||updateView(update)===updatesView);
  const replies=office()?[]:state.data.tickets.filter(t=>!t.guest_read);
  const filters='<div class="row wrap" role="group" aria-label="Choose update category">'+updateViews.map(([key,label])=>btn(label,'update-filter',key===updatesView?'':'soft','data-page="'+key+'" aria-pressed="'+(key===updatesView)+'"')).join('')+'</div>';
  const actions=office()?'<div class="row wrap">'+
    (updatesView!=='activities'?btn('Post class update','announce','','data-page="classes"'):'')+
    (updatesView!=='classes'?btn('Post trip or activity update','announce','soft','data-page="activities"'):'')+'</div>':'';
  const viewTitle=updateViews.find(([key])=>key===updatesView)[1];
  const messages=panel(dedicatedUpdates?'Latest notices':viewTitle,'',updates.length?updates.map(a=>updateCard(a)).join(''):empty('No updates in this category yet.'));
  const support=updatesView==='all'&&replies.length?panel('Private support replies','Only you and the MDP Office can see these replies.',replies.map(ticketCard).join(''),'','support'):'';
  const outings=updatesView==='activities'?'<div class="row wrap">'+btn(office()?'Open city visit planner':'View programme city visits','workspace','soft','data-page="city"')+btn('Open visitor guides','workspace','soft','data-page="guides"')+'</div>':'';
  const header=dedicatedUpdates?(actions||''):pageHead('Updates',office()?'Post class notices and updates about trips, sports, and other activities.':'Read class changes and notices about trips, sports, and other activities.',actions);
  return '<div class="stack">'+header+(dedicatedUpdates?'':filters)+outings+messages+support+'</div>';
}
function ticketCard(ticket) {
  return '<article class="ticket-card row wrap"><div><div class="row wrap">'+pill(ticket.status)+(!ticket.guest_read&&!office()?'<span class="count">New reply</span>':'')+'</div><h3>'+esc(ticket.subject)+'</h3><p class="sub">'+(office()?esc(ticket.guest_name)+' · ':'')+esc(ticket.category)+' · '+dateTime(ticket.updated)+'</p></div>'+btn('View request','ticket','soft','data-id="'+esc(ticket.id)+'"')+'</article>';
}
function supportPage() {
  const tickets=state.data.tickets;
  return pageHead('Support',office()?'Respond privately to individual guest requests.':'Ask the MDP Office about your programme or stay.',office()?'':btn(icon('plus')+' New request','new-ticket',''))+panel(office()?'Guest requests':'Your requests','',tickets.length?tickets.map(ticketCard).join(''):empty(office()?'No guest requests yet.':'You haven’t sent a support request yet.'));
}
const input=(label,name,value='',type='text',extra='')=>'<label>'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+extra+'></label>';
const options=(label,name,choices,selected)=>'<label>'+label+'<select name="'+name+'">'+choices.map(s=>'<option '+(s===selected?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>';
const textarea=(label,name,value='',extra='')=>'<label>'+label+'<textarea name="'+name+'" '+extra+'>'+esc(value)+'</textarea></label>';
function dialog(title,body) {
  modal.innerHTML='<div class="dialog-head row"><h2 id="dialog-title">'+title+'</h2><button type="button" data-action="close" aria-label="Close dialog">×</button></div>'+body;
  if(!modal.open) modal.showModal();
}
function showPhoto(key) {
  const photo=campusPhotos[key];
  if(!photo) return;
  dialog(photo.title,'<figure class="photo-detail"><img src="/photos/'+key+'.jpg" alt="'+photo.alt+'">'+
    '<figcaption>'+photoCredit(photo)+'</figcaption></figure>');
}
function form(type,body,submit,extra='') {
  return '<form class="stack" data-form="'+type+'" '+extra+'>'+body+'<p class="form-error" role="alert"></p><button class="button full">'+submit+'</button></form>';
}
function scheduleDialog(event={}) {
  dialog(event.id?'Edit schedule entry':'Add to schedule',form('schedule',
    input('Title','title',event.title,'text','required maxlength="120"')+
    '<div class="form-grid">'+options('Category','category',['Class','Break','Activity','Campus'],event.category)+input('Date','day',event.day||state.day,'date','required')+
    input('Start time (IST)','starts',event.starts,'time','required')+input('End time (IST)','ends',event.ends,'time','required')+'</div>'+
    input('Location','place',event.place,'text','required maxlength="120"')+textarea('Notes or what to bring','notes',event.notes,'maxlength="1000"')+
    '<p class="sub">Guests automatically get an update for timing, date or venue changes, and for new activities.</p>'+
    '<label class="check"><input type="checkbox" name="notify"> Also notify guests about other edits</label>'+
    (event.id?btn(event.category==='Class'?'Cancel class':'Remove entry','delete','soft danger','data-id="'+esc(event.id)+'"'):''),
    'Save schedule entry',event.id?'data-id="'+esc(event.id)+'"':''));
}
function announcementDialog(view) {
  const classNotice=view==='classes';
  const preview=state.data.user.demo;
  dialog(classNotice?'Post class update':'Post trip or activity update',form('announcements',input('Title','title','','text','required maxlength="120"')+
    options('Update type','category',classNotice?classUpdateTypes:activityUpdateTypes,classNotice?'Class update':'Trip update')+
    textarea('Message','message','','required maxlength="3000" placeholder="'+(classNotice?'Include the class name, original timing, and the new timing if rescheduled.':'Include the date, time, meeting point, and anything guests should bring.')+'"')+
    '<p class="sub">'+(preview?'Sample updates are visible to guests on this browser only.':'This message will appear in every guest’s Updates inbox.')+'</p>'+
    (classNotice?'<p class="sub">Use Schedule to cancel or reschedule the class entry itself.</p>':''),
    preview?'Save sample update':'Send to all guests'));
}
function newTicketDialog() {
  dialog('Contact the MDP Office',form('tickets',input('Subject','subject','','text','required maxlength="120"')+
    options('Category','category',['Schedule','Guest house','Campus facilities','Other'])+
    textarea('How can we help?','message','','required maxlength="3000"')+
    '<p class="sub">Your request and any replies are visible to you and the MDP Office.</p>','Send request'));
}
async function ticketDialog(id) {
  const {ticket,messages}=await api('tickets/'+id);
  const thread='<div class="thread">'+messages.map(m=>'<article class="thread-message '+m.role+'"><div class="row wrap"><strong>'+esc(m.name)+'</strong><span class="small muted">'+dateTime(m.created)+'</span></div><p>'+esc(m.body)+'</p></article>').join('')+'</div>';
  const reply=ticket.status==='Open'?form('reply',textarea('Reply','message','','required maxlength="3000"')+
    (office()?'<label class="check"><input type="checkbox" name="resolve"> Mark resolved with this reply</label>':''),'Send reply','data-id="'+id+'"'):'';
  if(!office()&&!ticket.guest_read) {
    await api('tickets/'+id,{read:true,updated:ticket.updated});
    await refresh();
  }
  dialog(esc(ticket.subject),'<div class="stack"><div class="row wrap">'+pill(ticket.status)+'<span class="sub">'+esc(ticket.category)+'</span></div>'+thread+reply+'</div>');
  const threadBox=modal.querySelector('.thread');
  threadBox.scrollTop=threadBox.scrollHeight;
}
function guestDialog() {
  const password='MDP-'+Array.from(crypto.getRandomValues(new Uint8Array(10)),x=>x.toString(16).padStart(2,'0')).join('');
  dialog('Create guest login',form('guests',input('Full name','name','','text','required maxlength="80"')+
    input('MDP ID','id','','text','required maxlength="36" placeholder="MDP-2026-01"')+
    input('Temporary password','password',password,'text','required minlength="12" maxlength="128" autocomplete="off"')+
    '<p class="sub">Share the ID and temporary password privately with the guest.</p>','Create account'));
}
function passwordDialog() {
  dialog('Change password',form('password',input('Current password','current','','password','required autocomplete="current-password"')+
    input('New password','password','','password','required minlength="12" maxlength="128" autocomplete="new-password"'),'Save password'));
}
function go(page) {
  if(!navigation.some(n=>n[0]===page)) return;
  state.page=page;
  render();
  window.scrollTo(0,0);
  const heading=document.querySelector('#main h1');
  heading?.setAttribute('tabindex','-1');
  heading?.focus({preventScroll:true});
}
document.addEventListener('click',async event=>{
  const target=event.target.closest('[data-action]');
  if(!target) return;
  const {action,id,page,offset,day}=target.dataset;
  try {
    if(action==='demo') {
      const sample=state.samples.find(account=>account.id===id);
      const buttons=root.querySelectorAll('.login-card button');buttons.forEach(b=>b.disabled=true);
      try {await api('login',{id,password:sample.password});state.page='overview';await refresh();}
      finally {buttons.forEach(b=>b.disabled=false);}
    }else if(action==='logout') {
      await api('logout',{});state.data=null;state.day=null;state.week=null;showLogin();
    }else if(action==='page') go(page);
    else if(action==='day') {state.day=day;state.week=monday(day);state.page='schedule';render(true);}
    else if(action==='week') {state.week=add(state.week,Number(offset));state.day=state.week;render(true);}
    else if(action==='close') modal.close();
    else if(action==='photo') showPhoto(id);
    else if(action==='add') scheduleDialog();
    else if(action==='edit') {const entry=state.data.schedule.find(e=>e.id===id);if(entry)scheduleDialog(entry);}
    else if(action==='delete') {
      const entry=state.data.schedule.find(item=>item.id===id);
      if(!entry) return;
      const isClass=entry.category==='Class';
      const notify=isClass||entry.category==='Activity';
      dialog(isClass?'Cancel this class?':'Remove this entry?',form('remove','<p class="sub">'+(notify?'The entry will be removed from the schedule and guests will receive a cancellation notice.':'The entry will be removed from the weekly schedule.')+'</p>'+
        (notify?textarea('Reason or next steps (optional)','reason','','maxlength="1000"'):''),
        isClass?'Cancel class and notify guests':'Remove entry','data-id="'+esc(id)+'"'));
    }
    else if(action==='update-filter'&&updateViews.some(([key])=>key===page)) {updatesView=page;render(true);}
    else if(action==='workspace'&&['city','guides'].includes(page)) parent.postMessage('mdp-open-'+page,location.origin);
    else if(action==='announce') announcementDialog(page);
    else if(action==='new-ticket') newTicketDialog();
    else if(action==='new-guest') guestDialog();
    else if(action==='password') passwordDialog();
    else if(action==='ticket') await ticketDialog(id);
    else if(action==='read') {await api('announcements/read',{id});await refresh();toast('Update marked as read.');}
  }catch(e){toast(e.message);}
});
document.addEventListener('submit',async event=>{
  const target=event.target.closest('form[data-form]');
  if(!target) return;
  event.preventDefault();
  const type=target.dataset.form;
  const id=target.dataset.id;
  const body=Object.fromEntries(new FormData(target));
  const submit=target.querySelector('button:not([type="button"])');
  const feedback=target.querySelector('.form-error');
  const routes={reply:'tickets/'+id,remove:'schedule/remove'};
  const messages={schedule:'Schedule entry saved.',announcements:'Announcement sent to all guests.',tickets:'Request sent to the MDP Office.',reply:'Reply sent to this request.',remove:'Schedule entry removed.',guests:'Guest account created.',password:'Password changed.'};
  feedback.textContent='';
  submit.disabled=true;
  try {
    if(id) body.id=id;
    if(type==='announcements'&&state.data.user.demo) {
      if(!body.title.trim()||!body.message.trim()) throw new Error('Enter a title and message.');
      const update={...body,id:crypto.randomUUID(),created:new Date().toISOString(),seen:true,preview:true};
      localStorage.setItem(previewUpdatesKey,JSON.stringify([update,...sampleUpdates()].slice(0,40)));
      state.page='updates';updatesView=updateView(update);modal.close();render();
      toast('Sample update saved in this browser.');
      return;
    }
    const result=await api(routes[type]||type,body);
    if(type==='login') {state.page='overview';await refresh();return;}
    if(type==='schedule'){state.day=body.day;state.week=monday(body.day);state.page='schedule';}
    if(type==='tickets')state.page='support';
    if(type==='announcements'){state.page='updates';updatesView=updateView(body);}
    modal.close();
    await refresh();
    if(type==='reply'||type==='tickets')await ticketDialog(id||result.id);
    if(type==='guests')dialog('Guest account created','<div class="stack"><p>Share these details privately with '+esc(body.name)+'.</p><p><strong>MDP ID</strong> '+esc(body.id.toUpperCase())+'<br><strong>Temporary password</strong> '+esc(body.password)+'</p>'+btn('Done','close','')+'</div>');
    toast(messages[type]);
  }catch(e){if(target.isConnected)feedback.textContent=e.message;else toast(e.message);}
  finally{submit.disabled=false;}
});
async function poll() {
  if(refreshing||!state.data||document.hidden||modal.open) return;
  refreshing=true;
  try {
    const next=await api('dashboard');
    if(state.data&&next.user.id===state.data.user.id&&next.user.role===state.data.user.role&&JSON.stringify(next)!==JSON.stringify(state.data)) {
      state.data=next;render(true);
    }
  }catch(e){if(e.status===401&&state.data){state.data=null;showLogin('Your session has ended. Sign in again.');}}
  finally{refreshing=false;}
}
async function start() {
  root.innerHTML='<p class="loading" role="status">Loading MDP Portal…</p>';
  try {state.samples=(await api('config')).samples??[];await refresh();}
  catch(e){showLogin(e.status===401?'':e.message);}
  setInterval(poll,15000);
  window.addEventListener('focus',poll);
}
start();
