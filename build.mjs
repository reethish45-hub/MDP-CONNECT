import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const binary = file => readFileSync(new URL(file, import.meta.url)).toString('base64');
const assets = {};
function asset(path, type, data, encoded = false) {
  assets[path] = { type, data, encoded };
}
function replace(source, from, to) {
  if (!(typeof from === 'string' ? source.includes(from) : from.test(source))) throw new Error('Missing source marker: ' + from);
  return source.replace(from, () => to);
}
const script = 'text/javascript; charset=utf-8';
const css = 'text/css; charset=utf-8';
const html = 'text/html; charset=utf-8';
const font = "Inter,'Segoe UI',sans-serif";
const typography = ":where(html,body) :not(svg,symbol,path){font-family:Inter,'Segoe UI',Arial,sans-serif!important}";
const common = typography + 'html,body,button,input,select,textarea,h1,h2,h3,h4{font-family:' + font + '!important}html{min-height:0!important}body{margin:0;min-height:0!important;font-size:16px!important}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #7552b6;outline-offset:3px}';
const portal = 'frontend/portal/';
const feedback = 'frontend/feedback/';
const campus = 'frontend/campus/';
const city = 'frontend/city/';

function visitorPage(title, theme, content) {
  return read('frontend/visitors/visitor.html')
    .replace('%%TITLE%%', title)
    .replace('%%THEME%%', theme)
    .replace('%%BRAND_MARK%%', theme === 'visitor-home'
      ? '<span class="brand-mark brand-campus"><img src="/photos/academic-block.jpg" alt="Academic Block I"></span>'
      : '<span class="brand-mark" aria-hidden="true">IIM</span>')
    .replace('%%CAMPUS_CURRENT%%', theme === 'campus-guide' ? 'aria-current="page"' : '')
    .replace('%%CITY_CURRENT%%', theme === 'city-guide' ? 'aria-current="page"' : '')
    .replace('%%CONTENT%%', () => content);
}
function visitorGuide(title, label, description, frame) {
  return read('frontend/visitors/visitor-guide.html')
    .replaceAll('%%TITLE%%', title).replace('%%LABEL%%', label).replace('%%DESCRIPTION%%', description)
    .replace('%%FRAME%%', frame);
}
const visitorCards = read('frontend/visitors/visitor-cards.html');
asset('/', html, visitorPage('Visitor Guide', 'visitor-home', read('frontend/visitors/visitor-home.html').replace('%%VISITOR_CARDS%%', () => visitorCards.replaceAll('%%LINK_TARGET%%', ''))));
asset('/campus', html, visitorPage('Campus Map', 'campus-guide', visitorGuide('Campus Map', 'IIM Lucknow · Prabandh Nagar', 'Find guest houses, academic buildings, and facilities on the main campus.', '/sections/campus')));
asset('/lucknow', html, visitorPage('Lucknow Unlocked', 'city-guide', visitorGuide('Lucknow Unlocked', 'Beyond the campus', 'Discover heritage sites, food, markets, transport, and festivals around Lucknow.', '/sections/visitor-city')));
asset('/visitor.css', css, read('frontend/visitors/visitor.css'));
asset('/visitor.js', script, read('frontend/visitors/visitor.js'));
const workspacePage = read('frontend/hub/index.html').replace('%%VISITOR_CARDS%%', () => visitorCards.replaceAll('%%LINK_TARGET%%', 'target="_blank" rel="noopener"'));
asset('/signin', html, workspacePage);
asset('/workspace', html, replace(workspacePage, '<div class="login" id="login">', '<div class="login" id="login" hidden>'));
asset('/app.css', css, read('frontend/hub/app.css') + typography);
asset('/app.js', script, read('frontend/hub/app.js'));
asset('/programme-tools.js', script, read('frontend/hub/programme-tools.js'));
asset('/sections/portal', html, read(portal + 'index.html').replace('/styles.css', '/portal/styles.css').replace('/app.js', '/portal/app.js'));
asset('/portal/styles.css', css, read(portal + 'styles.css') + common + read('frontend/portal/section-portal.css'));
for (const name of ['academic-block', 'campus-evening', 'mdp-centre', 'gyanodaya']) {
  asset('/photos/' + name + '.jpg', 'image/jpeg', binary(portal + 'photos/' + name + '.jpg'), true);
}
let portalClient = read(portal + 'app.js');
portalClient = replace(portalClient, "  const response=await fetch('/api/'+route,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});",
  "  const response=await fetch('/portal-api/'+route,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':hubCSRF},body:JSON.stringify(data)});");
portalClient = replace(portalClient, "else if(action==='new-guest') guestDialog();",
  "else if(action==='new-guest') parent.postMessage('mdp-participants',location.origin);");
portalClient = replace(portalClient, "  try {state.samples=(await api('config')).samples??[];await refresh();}",
  "  try {const res=await fetch('/api/session');if(!res.ok)throw Object.assign(new Error('Please sign in.'),{status:res.status});hubCSRF=(await res.json()).csrf;await refresh();}");
portalClient = replace(portalClient, /function showLogin\(message=''\)\s*\{[\s\S]*?(?=\nfunction render)/,
  `function showLogin(message='') {
    root.innerHTML='<p class="loading" role="status"></p>';
    root.firstElementChild.textContent=message||'Your session has ended.';
    if(!message)parent.postMessage('mdp-session-ended',location.origin);
  }`);
asset('/portal/app.js', script, 'let hubCSRF;\n' + portalClient);

asset('/sections/support', html, read(feedback + 'index.html').replace('/styles.css', '/feedback/styles.css').replace('/app.js', '/feedback/app.js'));
asset('/feedback/styles.css', css, read(feedback + 'portal.css') + '\n' + read(feedback + 'atelier.css') + '\n' + common + read('frontend/feedback/section-feedback.css'));
let feedbackClient = read(feedback + 'portal.js');
feedbackClient = replace(feedbackClient, /function frame\(content\)\{[\s\S]*?(?=\nfunction loginPage)/, read('frontend/feedback/feedback-frame.js'));
feedbackClient = replace(feedbackClient, "history.replaceState(null,'','/');render();", "parent.postMessage('mdp-session-ended',location.origin);");
feedbackClient = replace(feedbackClient, "}catch{render();}}\n", "}catch(error){$('app').textContent=error.message||'Please sign in to continue.';}}\n");
asset('/feedback/app.js', script, feedbackClient);

let campusPage = read(campus + 'index.html');
campusPage = replace(campusPage, '</style>', common + read('frontend/campus/section-campus.css') + '</style>');
campusPage = replace(campusPage, '<main>', '<main>' + read('frontend/campus/campus-guide.html'));
campusPage = replace(campusPage, '</body>', '<script src="/campus/map-drawing.js"></script><script src="/campus/tabs.js"></script></body>');
asset('/sections/campus', html, campusPage);
asset('/campus/tabs.js', script, read('frontend/campus/campus-tabs.js'));
asset('/campus/map-drawing.js', script, read('frontend/campus/campus-map-drawing.js'));
asset('/assets/campus-map.jpg', 'image/jpeg', binary(campus + 'campus-map.jpg'), true);
for (const name of ['main-gate', 'pgp-block', 'chanakya', 'patanjali']) {
  asset('/campus/photos/' + name + '.jpg', 'image/jpeg', binary(campus + 'photos/' + name + '.jpg'), true);
}

let cityPage = read(city + 'index.html');
cityPage = replace(cityPage, /function drawOffline\(\)\{[\s\S]*?(?=function distance\()/, read('frontend/city/city-street-map.js'));
cityPage = cityPage.replaceAll('drawOffline()', 'drawCityMap()');
cityPage = replace(cityPage, 'center=[...campus];zoom=12;render();if(map)map.setView(campus,12)', 'fitCityMap();render()');
cityPage = replace(cityPage, 'selected=id;drawCityMap();let url=', 'selected=id;focusCityDestination(d);let url=');
cityPage = cityPage.replace('Illustrative Lucknow city map', 'Street map of Lucknow');
cityPage = replace(cityPage, 'localStorage.getItem(k)', "localStorage.getItem('mdp-city-__HUB_USER_ID__-'+k)");
cityPage = replace(cityPage, 'localStorage.setItem(k,', "localStorage.setItem('mdp-city-__HUB_USER_ID__-'+k,");
cityPage = replace(cityPage, "read('destinations',[", '([');
cityPage = replace(cityPage, "trips=read('trips',[])", 'trips=[]');
cityPage = replace(cityPage, '</style>', common + read('frontend/city/section-city.css') + '</style>');
let publicCity = replace(cityPage, /<header>.*?<\/header>/, '');
publicCity = replace(publicCity, /<main id="faculty">[\s\S]*?<\/main>/, '');
publicCity = replace(publicCity, /<section style="padding:0 5% 30px">.*?<div id="trips"><\/div><\/section>/, '');
publicCity = replace(publicCity, /<footer>[\s\S]*?<\/footer>/, '');
publicCity = replace(publicCity, /let reviews=read\('reviews',\{\}\),photos=read\('photos',\{\}\),trips=\[\],arrived=read\('arrived',\{\}\),category=/, 'let category=');
publicCity = replace(publicCity, /;renderTrips\(\)\}/, ';}');
publicCity = replace(publicCity, /<button onclick="checkin[\s\S]+?(?=\x60\}\nfunction checkin)/, '');
publicCity = replace(publicCity, /function checkin[\s\S]*?<\/script><\/html>/, 'render();</script><script src="/city/gallery.js"></script></html>');
asset('/sections/visitor-city', html, publicCity);

cityPage = replace(cityPage, /<header>.*?<\/header>/, '<nav class="city-tabs" aria-label="Programme city visit sections"><button type="button" data-city-view="visits" aria-pressed="false">City visits</button><button type="button" id="switch" data-city-view="plan" aria-pressed="false" hidden>Plan a city visit</button><a href="/lucknow" target="_blank" rel="noopener">Open the public Lucknow guide</a></nav>');
cityPage = replace(cityPage, /<main id="faculty">[\s\S]*?<\/main>/, read('frontend/city/city-planner.html'));
cityPage = replace(cityPage, '<main id="student">', '<main id="student" hidden>');
cityPage = cityPage.replace('FACULTY WORKSPACE · DEMO', 'MDP OFFICE').replace('YOUR CITY. YOUR SIDE QUEST.', 'EXPLORE LUCKNOW').replace('Faculty portal ↗', 'City visit planner').replace('Student explorer ↗', 'Back to city guide');
cityPage = replace(cityPage, '</script></html>', '</script><script src="/city/connected.js"></script><script src="/city/gallery.js"></script><script src="/city/planner.js"></script></html>');
asset('/sections/city', html, cityPage);
asset('/city/connected.js', script, read('frontend/city/city-connected.js'));
asset('/city/gallery.js', script, read('frontend/city/city-gallery.js'));
asset('/city/planner.js', script, read('frontend/city/city-planner.js'));
for (const name of ['bara-imambara', 'rumi-darwaza', 'british-residency', 'ambedkar-park']) {
  asset('/city/photos/' + name + '.jpg', 'image/jpeg', binary(city + 'photos/' + name + '.jpg'), true);
}

let portalWorker = read('backend/portal/worker.js').replace(/\busers\b/g, 'portal_users');
portalWorker = replace(portalWorker, 'async function api(req,env,path) {', 'async function api(req,env,path,user) {');
portalWorker = replace(portalWorker, /  if\(get&&path==='\/api\/config'\)[\s\S]*?(?=  const office=user.role)/, '');
portalWorker = replace(portalWorker, /  if\(!get&&path==='\/api\/password'\)[\s\S]*?(?=  if\(!get&&path==='\/api\/schedule'\))/, '');
portalWorker = portalWorker.slice(0, portalWorker.indexOf('export default'));
const portalModule = 'const schedulePortal = (()=>{\n' + portalWorker + '\nreturn { api, initDemo, json };\n})();\n';

const seed = JSON.parse(read('backend/feedback/seed-data.json'));
const config = read('backend/feedback/config.js').replace(/^export /gm, '');
const expanded = read('backend/feedback/expanded.js').replace(/^import .*\n/gm, '').replace(/^export /gm, '');
let feedbackWorker = read('backend/feedback/worker.js').replace(/^import .*\n/gm, '').replace('export default {', 'const worker = {');
feedbackWorker = replace(feedbackWorker, 'const initialisations=new WeakMap();\n', '');
feedbackWorker = replace(feedbackWorker, 'const digest=s=>bytesToHex(sha256(new TextEncoder().encode(s)));',
  "const digest=async value=>bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));");
feedbackWorker = feedbackWorker.replace(/(?<!const )\bdigest\((token|oldToken)\)/g, 'await digest($1)');
feedbackWorker = replace(feedbackWorker, "const key=digest((req.headers", "const key=await digest((req.headers");
feedbackWorker = feedbackWorker.replaceAll("pbkdf2Async(sha256,password,hexToBytes(salt),{c:600000,dkLen:32,asyncTick:10})", "derivePassword(password,hexToBytes(salt))");
feedbackWorker = replace(feedbackWorker, 'async function seed(DB){', 'async function seed(DB,env){\n if(env.MDP_PREVIEW===\'off\'){await bootstrapOfficer(DB,env);return;}');
feedbackWorker = replace(feedbackWorker, 'for(const row of seedData[table]){const keys=Object.keys(row);',
  'for(const item of seedData[table]){const row=table===\'stays\'?{...item,check_in:today(),check_out:new Date(Date.now()+14*86400000).toISOString().slice(0,10)}:item;const keys=Object.keys(row);');
feedbackWorker = replace(feedbackWorker, 'const DB=env.DB;if(!DB)fail(503,\'The hosted database is not connected.\');\n if(!initialisations.has(DB))initialisations.set(DB,seed(DB).catch(error=>{initialisations.delete(DB);throw error;}));await initialisations.get(DB);await ensureExpanded(DB,SERVICES);',
  'const DB=env.DB;await initialize(DB,env);');
feedbackWorker = replace(feedbackWorker, "  const valid=await verify(password,user?.password_hash", "  if(env.MDP_PREVIEW==='off'&&demoLogins.has(identifier))fail(401,'The sign-in details do not match this portal.');\n  const valid=await verify(password,user?.password_hash");
feedbackWorker = replace(feedbackWorker, " if(!row||row.expires_at<=seconds())fail", " if(!row||row.expires_at<=seconds()||(liveDatabases.has(DB)&&demoLogins.has(row.login.toLowerCase())))fail");
const feedbackModule = `const service = (()=>{\nconst seedData=${JSON.stringify(seed)};\n${config}\nconst {ensureExpanded,expandState,expandedRoute}=(()=>{\n${expanded}\nreturn {ensureExpanded,expandState,expandedRoute};\n})();\n${feedbackWorker}\n${read('backend/auth-adapter.js')}\nreturn {worker, initialize, authenticate, json, readBody};\n})();\n`;
mkdirSync('dist/server', { recursive: true });
writeFileSync('dist/server/index.js', read('backend/vendor/hashing.js') + '\nconst hubAssets=' + JSON.stringify(assets) + ';\n' + portalModule + feedbackModule + read('backend/programme-data.js') + '\n' + read('backend/server.js'));

cpSync('backend/drizzle', 'dist/.openai/drizzle', { recursive: true });
