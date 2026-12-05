import { showProgrammeTools } from './programme-tools.js';

const icons = {
  building: '<path d="M3 9h18L12 3 3 9Zm2 11h14M6 11v6m4-6v6m4-6v6m4-6v6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  book: '<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z"/>',
  support: '<path d="M20 11a8 8 0 0 1-8 8 9 9 0 0 1-3-.5L4 20l1.2-4.5A8 8 0 1 1 20 11Z"/><path d="M9 11h6m-6 3h4"/>'
};
for (const element of document.querySelectorAll('[data-icon]')) {
  element.innerHTML = '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24">' + icons[element.dataset.icon] + '</svg>';
}

const sections = {
  today: { title: 'Today at IIM Lucknow', label: 'Daily overview', guest: 'See your next class, today’s venues and meals, and the latest schedule notices.' },
  portal: { title: 'MDP Portal', label: 'Your programme', guest: 'See your schedule, announcements, and messages from the MDP office.', officer: 'Manage the programme schedule, publish updates, and respond to participants.', path: '/sections/portal' },
  programme: { title: 'My Programme', label: 'Programme details', guest: 'See your timetable and faculty and find your participation certificate when available.', officer: 'Review the timetable and publish programme information, materials, and certificate access.' },
  stay: { title: 'My Stay', label: 'Your campus stay', guest: 'Find your guesthouse details, dining and Wi-Fi information, and arrival and departure instructions.', officer: 'Preview the stay information published for each programme.' },
  materials: { title: 'Class Materials', label: 'MDP Portal', guest: 'Find slides, readings, case studies, and assignments organised by day.', officer: 'Review the materials guests can access for each programme.' },
  city: { title: 'Programme city visits', label: 'Beyond the campus', guest: 'Check the meeting point, itinerary, and registration for programme city visits.', officer: 'Plan itineraries and manage programme city visits.', path: '/sections/city' },
  'class-updates': { title: 'Class updates', label: 'Your programme', guest: 'Check class cancellations, rescheduling, and other class notices.', officer: 'Post class notices. Use the MDP Portal schedule to reschedule or cancel a class.', path: '/sections/portal?updates=classes' },
  'activity-updates': { title: 'Trips & activities', label: 'Beyond the classroom', guest: 'See updates about trips, sports, and other programme activities.', officer: 'Post trip, sports, and activity updates for programme guests.', path: '/sections/portal?updates=activities' },
  support: { title: 'Feedback & Support', label: 'Your programme experience', guest: 'Share feedback about your programme or request help with your guesthouse stay.', officer: 'Review feedback, manage guesthouse requests, and register participants.', path: '/sections/support' },
  guides: { title: 'Visitor guides', label: 'Campus and city', guest: 'Explore campus landmarks and places around Lucknow. The guides open in a new tab so your dashboard stays open.' }
};
const get = id => document.getElementById(id);
const login = get('login');
const form = get('login-form');
const workspace = get('workspace');
const workarea = get('workarea');
const menu = document.querySelector('.menu-toggle');
const links = [...document.querySelectorAll('.nav-main a')];
let chosenRole = 'guest';
let session = null;
let signingIn = false;
let preview = false;
let frameObserver;

async function request(path, body) {
  const response = await fetch(path, body === undefined ? (path === '/api/session' ? {cache: 'no-store'} : {}) : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(session?.csrf ? { 'X-CSRF-Token': session.csrf } : {}) },
    body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.detail || 'The service is unavailable. Please try again.'), { status: response.status });
  return data;
}

function showRole(role) {
  chosenRole = role;
  const officer = role === 'officer';
  document.querySelectorAll('[data-role]').forEach(button => button.setAttribute('aria-pressed', button.dataset.role === role));
  get('login-label').textContent = officer ? 'MDP officer access' : 'Guest access';
  get('id-label').textContent = officer ? 'Officer email' : 'Participant or Guest ID';
  get('login-guidance').textContent = officer ? 'Enter your officer email and password.' : 'Enter your Participant ID or Guest ID and password.';
  get('demo-info').hidden = !preview;
  get('demo-copy').textContent = officer ? 'Explore the officer dashboard with sample data.' : 'Explore a guest’s programme with sample data.';
  get('demo-open').textContent = officer ? 'Open officer preview' : 'Open guest preview';
  get('login-status').hidden = true;
}
document.querySelectorAll('[data-role]').forEach(button => button.addEventListener('click', () => showRole(button.dataset.role)));

function setMenu(open) {
  workspace.classList.toggle('menu-open', open);
  menu.setAttribute('aria-expanded', open);
  workarea.inert = open;
  if (open) links.find(link => link.hasAttribute('aria-current'))?.focus();
}
menu.addEventListener('click', () => setMenu(!workspace.classList.contains('menu-open')));
document.querySelector('.menu-close').addEventListener('click', () => {
  setMenu(false);
  menu.focus();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && workspace.classList.contains('menu-open')) {
    setMenu(false);
    menu.focus();
  }
});

function showPage(focus = false) {
  if (!session) return;
  const key = location.hash.slice(1);
  if (key === 'campus') {
    location.replace('/campus');
    return;
  }
  const page = Object.hasOwn(sections, key) ? key : session.user.role === 'Officer' ? 'portal' : 'today';
  const info = sections[page];
  const surface = get('surface');
  setMenu(false);
  if (surface.dataset.section === page) return;
  frameObserver?.disconnect();
  surface.dataset.section = page;
  workarea.dataset.page = page;
  get('breadcrumb').textContent = info.title;
  for (const link of links) {
    if (link.dataset.page === page || (page === 'materials' && link.dataset.page === 'portal')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const heading = document.createElement('header');
  heading.className = 'hero';
  const label = document.createElement('p');
  label.className = 'eyebrow';
  label.textContent = info.label;
  const title = document.createElement('h1');
  title.textContent = page === 'city' && session.user.role === 'Officer' ? 'City visit planner' : info.title;
  const description = document.createElement('p');
  description.textContent = session.user.role === 'Officer' ? info.officer || info.guest : info.guest;
  const sectionIcon = {today: 'clock', programme: 'book', stay: 'building', 'class-updates': 'calendar'}[page];
  if (sectionIcon) {
    heading.classList.add('dashboard-masthead');
    const copy = document.createElement('div');
    copy.className = 'dashboard-masthead-copy';
    copy.append(label, title, description);
    const illustration = document.createElement('span');
    illustration.className = 'dashboard-masthead-symbol';
    illustration.setAttribute('aria-hidden', 'true');
    illustration.innerHTML = '<svg viewBox="0 0 24 24">' + icons[sectionIcon] + '</svg>';
    heading.append(copy, illustration);
    const photo = {
      programme: ['mdp-centre', 'MDP Centre', 'MDP_centre_of_IIM_Lucknow.jpg', 'Anbu121 · CC BY-SA 3.0'],
      stay: ['gyanodaya', 'Gyanodaya Library', 'Gyanodaya.JPG', 'Mrc iiml · public domain']
    }[page];
    if (photo) {
      heading.style.setProperty('--campus-photo', "url('/photos/" + photo[0] + ".jpg')");
      const credit = document.createElement('a');
      credit.className = 'masthead-photo-credit';
      credit.href = 'https://commons.wikimedia.org/wiki/File:' + photo[2];
      credit.target = '_blank';
      credit.rel = 'noopener';
      credit.textContent = photo[1] + ' · ' + photo[3] + ' · cropped';
      heading.append(credit);
    }
  } else {
    heading.append(label, title, description);
  }
  if (page === 'portal') {
    const materials = document.createElement('a');
    materials.className = 'btn secondary hero-link';
    materials.href = '#materials';
    materials.textContent = 'Class Materials';
    heading.append(materials);
  }
  if (page === 'guides') {
    surface.replaceChildren(heading, get('workspace-guide-cards').content.cloneNode(true));
  } else if (info.path) {
    mountSectionFrame(info, page, heading, surface);
  } else {
    const content = document.createElement('div');
    content.className = 'programme-tools stack';
    surface.replaceChildren(heading, content);
    showProgrammeTools(content, page, request, session.user.role === 'Officer', preview);
  }
  if (focus) {
    window.scrollTo(0, 0);
    workarea.focus({preventScroll: true});
  }
}

function mountSectionFrame(info, page, heading, surface) {
  const frame = document.createElement('iframe');
  frame.className = 'content-frame';
  frame.title = info.title + ' tools';
  frame.src = info.path + (page === 'support' && session.openParticipants ? '#participants' : '');
  session.openParticipants = false;
  surface.replaceChildren(heading, frame);
  frame.addEventListener('load', () => {
    const child = frame.contentDocument;
    const panel = child?.body;
    if (!panel) return;
    if (frame.contentWindow.location.pathname === '/signin') {
      showEndedSession(frame);
      return;
    }
    function resize() { frame.style.height = Math.max(390, panel.getBoundingClientRect().height + 2) + 'px'; }
    frameObserver = new ResizeObserver(resize);
    frameObserver.observe(panel);
    child.defaultView.addEventListener('hashchange', () => heading.scrollIntoView());
    resize();
  });
}

function showWorkspace(data, focus = false) {
  session = data;
  get('profile-role').textContent = data.user.role === 'Officer' ? 'MDP Officer' : 'Guest';
  get('profile-id').textContent = data.user.name;
  get('preview-status').hidden = !preview;
  document.querySelector('.skip').href = '#workarea';
  login.hidden = true;
  workspace.hidden = false;
  showPage(focus);
}

function enterWorkspace(data) {
  const requested = location.hash.slice(1);
  const section = Object.hasOwn(sections, requested) ? requested : data.user.role === 'Officer' ? 'portal' : 'today';
  history.replaceState(null, '', '/workspace#' + section);
  showWorkspace(data, true);
}

function showLogin() {
  session = null;
  frameObserver?.disconnect();
  get('surface').replaceChildren();
  delete get('surface').dataset.section;
  workspace.hidden = true;
  login.hidden = false;
  document.querySelector('.skip').href = '#main-content';
  form.reset();
  get('login-status').hidden = true;
  const requested = location.hash.slice(1);
  history.replaceState(null, '', '/signin' + (Object.hasOwn(sections, requested) ? '#' + requested : ''));
}

async function showEndedSession(frame) {
  const previous = session;
  if (!previous || frame !== get('surface').querySelector('iframe')) return;
  let active;
  try {
    active = await request('/api/session');
  } catch (error) {
    if (error.status !== 401) return;
  }
  if (previous !== session || frame !== get('surface').querySelector('iframe')) return;
  if (active && active.user.id === previous.user.id && active.user.role === previous.user.role) {
    const surface = get('surface');
    const retry = document.createElement('button');
    retry.className = 'btn secondary';
    retry.type = 'button';
    retry.textContent = 'Try opening this section again';
    retry.addEventListener('click', () => {
      delete surface.dataset.section;
      showPage(true);
    });
    frameObserver?.disconnect();
    frame.replaceWith(retry);
    retry.focus();
    return;
  }
  showLogin();
  const status = get('login-status');
  status.textContent = active ? 'The active account changed. Sign in again to continue.' : 'Your session ended. Sign in again to continue.';
  status.hidden = false;
}

window.addEventListener('hashchange', () => {
  if (location.hash !== '#workarea') showPage(true);
});
window.addEventListener('message', event => {
  const frame = get('surface').querySelector('iframe');
  if (event.origin !== location.origin || event.source !== frame?.contentWindow) return;
  if (event.data === 'mdp-session-ended') showEndedSession(frame);
  if (session && ['mdp-open-city','mdp-open-guides'].includes(event.data)) location.hash = event.data.slice('mdp-open-'.length);
  if (event.data === 'mdp-participants' && session?.user.role === 'Officer') {
    session.openParticipants = true;
    location.hash = 'support';
  }
});
links.forEach(link => link.addEventListener('click', () => {
  setMenu(false);
  if (link.hash === location.hash) workarea.focus({preventScroll: true});
}));
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (signingIn) return;
  signingIn = true;
  const submit = form.querySelector('[type=submit]');
  const sample = get('demo-open');
  const values = new FormData(form);
  const status = get('login-status');
  status.hidden = true;
  submit.disabled = true;
  sample.disabled = true;
  try {
    const data = await request('/api/login', { portal: chosenRole === 'officer' ? 'Officer' : 'Guest', identifier: values.get('id'), password: values.get('password') });
    enterWorkspace(data);
    form.reset();
  } catch (error) {
    status.textContent = error.message;
    status.hidden = false;
  } finally {
    signingIn = false;
    submit.disabled = false;
    sample.disabled = false;
  }
});
get('demo-open').addEventListener('click', () => {
  const officer = chosenRole === 'officer';
  form.elements.id.value = officer ? 'officer@example.com' : 'GH2401';
  form.elements.password.value = officer ? 'Officer@2026!' : 'Stay@2401';
  form.requestSubmit();
});
get('sign-out').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await request('/api/logout', {});
    showLogin();
    history.replaceState(null, '', '/signin');
    form.elements.id.focus();
  } catch (error) {
    if (error.status === 401) showLogin();
    else button.textContent = 'Retry sign out';
  } finally {
    button.disabled = false;
  }
});
showRole(chosenRole);
request('/api/hub/config').then(config => {
  preview = config.preview;
  get('demo-info').hidden = !preview;
  get('preview-status').hidden = !preview;
}).catch(() => {});

if (location.pathname === '/workspace') {
  request('/api/session').then(data => showWorkspace(data)).catch(() => showLogin());
}
