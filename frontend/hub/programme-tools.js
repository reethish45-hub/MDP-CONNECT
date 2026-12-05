function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action, primary = false) {
  const node = element('button', text, primary ? 'btn' : 'btn secondary');
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function link(text, href, external = false) {
  const node = element('a', text, 'btn secondary');
  node.href = href;
  if (external) {
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
  }
  return node;
}

function panel(title, ...contents) {
  const node = element('section', '', 'panel');
  node.append(element('h2', title), ...contents);
  return node;
}

const paragraph = text => element('p', text);
const dateLabel = new Intl.DateTimeFormat('en-IN', {dateStyle: 'full', timeZone: 'UTC'});
const weekdayLabel = new Intl.DateTimeFormat('en-IN', {weekday: 'long', timeZone: 'UTC'});
const shortDateLabel = new Intl.DateTimeFormat('en-IN', {day: 'numeric', month: 'short', timeZone: 'UTC'});
const programmeDateLabel = new Intl.DateTimeFormat('en-IN', {dateStyle: 'medium', timeZone: 'UTC'});
const timeInLucknow = new Intl.DateTimeFormat('en-GB', {hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata', hourCycle: 'h23'});
const formatDate = (value, formatter = dateLabel) => value ? formatter.format(new Date(value + 'T00:00:00Z')) : 'Awaiting confirmation';
const detailOrPending = value => value || 'Awaiting a programme update from the MDP office.';

function timeBlock(item) {
  const time = element('div', '', 'session-time');
  time.append(element('strong', item.starts), element('small', `to ${item.ends} IST`));
  return time;
}

function keyValues(entries) {
  const list = element('dl', '', 'info-list');
  for (const [key, value] of entries) {
    const group = element('div');
    group.append(element('dt', key), element('dd', value));
    list.append(group);
  }
  return list;
}

function items(rows, render, empty) {
  if (!rows.length) return paragraph(empty);
  const list = element('ul', '', 'items');
  for (const row of rows) {
    const item = element('li');
    item.append(...render(row));
    list.append(item);
  }
  return list;
}

function scheduleList(rows, empty) {
  if (!rows.length) return paragraph(empty);
  const list = element('ol', '', 'session-list');
  for (const session of rows) {
    const item = element('li', '', 'session-row');
    item.dataset.category = session.category;
    const detail = element('div', '', 'session-copy');
    detail.append(element('strong', session.title), element('p', session.place || 'Venue to be confirmed', 'session-venue'));
    if (session.notes) detail.append(paragraph(session.notes));
    item.append(timeBlock(session), detail, element('span', session.category, 'session-category'));
    list.append(item);
  }
  return list;
}

function download(filename, contents, type) {
  const href = URL.createObjectURL(new Blob([contents], {type}));
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function timetableCsv(schedule) {
  const csvField = value => {
    const text = String(value ?? '');
    const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const fields = ['day', 'starts', 'ends', 'title', 'category', 'place', 'notes'];
  const rows = [['Date', 'Starts (IST)', 'Ends (IST)', 'Session', 'Type', 'Venue', 'Notes'], ...schedule.map(item => fields.map(key => item[key]))];
  return '\ufeff' + rows.map(row => row.map(csvField).join(',')).join('\r\n');
}

function groupByDay(rows, getDay) {
  const days = new Map();
  for (const row of rows) {
    const day = getDay(row);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(row);
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function todayView(guide, dashboard) {
  const {schedule, today, announcements} = dashboard;
  const todayRows = schedule.filter(item => item.day === today);
  const next = schedule.find(item => item.category === 'Class' &&
    (item.day > today || (item.day === today && item.starts >= timeInLucknow.format(new Date()))));
  const meals = todayRows.filter(item => item.category === 'Break' && /breakfast|brunch|lunch|dinner|supper|tea|coffee|meal|dining/i.test(item.title));
  const nextClass = panel('Next class');
  nextClass.classList.add('next-class');
  if (next) {
    nextClass.append(element('p', next.day === today ? 'Today' : formatDate(next.day), 'next-class-date'),
      element('h3', next.title), keyValues([['Time', `${next.starts}–${next.ends} IST`],
        ['Venue', next.place || 'Venue to be confirmed']]));
  } else {
    nextClass.append(element('h3', 'No upcoming classes'), paragraph('Check the full timetable for other programme events.'));
  }
  nextClass.append(link('Open the timetable', '#programme'));
  const dining = panel(meals.length ? 'Meals today' : 'Dining guide');
  if (meals.length) dining.append(scheduleList(meals));
  else if (!guide.details.dining) dining.append(paragraph('For today’s meal times and dining venue, check with guesthouse reception or the MDP office.'));
  dining.classList.add('meal-panel');
  if (guide.details.dining) dining.append(keyValues([[guide.fields.dining, guide.details.dining]]));
  if (!meals.length) {
    const diningLinks = element('div', '', 'row');
    diningLinks.append(link('My stay details', '#stay'), link('Find your way on campus', '/campus', true));
    dining.append(diningLinks);
  }
  const notices = panel('Latest schedule notices', items(announcements.filter(notice =>
    ['Class cancellation', 'Class rescheduled', 'Class update', 'Timing change'].includes(notice.category)).slice(0, 3),
  notice => [element('small', notice.category, 'session-category'), element('strong', notice.title), paragraph(notice.message)],
  'There are no class changes posted.'), link('See all class updates', '#class-updates'));
  notices.classList.add('today-notices');
  const quick = element('div', '', 'today-grid');
  quick.append(nextClass, dining);
  const daily = panel('Today’s timetable', element('p', formatDate(today), 'programme-section-date'),
    scheduleList(todayRows, 'There are no sessions on today’s published timetable.'));
  return [quick, daily, notices];
}

function stayView(guide, officer) {
  const stay = guide.stay;
  const details = keys => keyValues(keys.map(key => [guide.fields[key], detailOrPending(guide.details[key])]));
  const lodging = panel('Guesthouse');
  lodging.classList.add('stay-booking');
  if (stay) {
    const booking = element('div', '', 'stay-reservation');
    booking.append(element('h3', stay.building || 'Building to be confirmed'),
      keyValues([['Room', stay.room || 'Awaiting confirmation'], ['Check-in', formatDate(stay.check_in, programmeDateLabel)],
        ['Checkout', formatDate(stay.check_out, programmeDateLabel)]]));
    lodging.append(booking);
  } else {
    lodging.append(paragraph(officer ? 'Guests see the room and building assigned to their account here.' : 'There is no guesthouse booking linked to your account.'));
  }
  const amenities = panel('Wi-Fi & dining', details(['wifi', 'dining']));
  const travel = panel('Arrival & Departure');
  travel.classList.add('stay-travel');
  travel.id = 'arrival-departure';
  travel.tabIndex = -1;
  const travelSteps = element('div', '', 'stay-travel-grid');
  for (const [title, keys] of [['Arrival', ['gate', 'checkIn', 'pickup']], ['Departure', ['checkOut', 'dropoff']]]) {
    const group = element('section', '', 'stay-travel-step');
    group.append(element('h3', title), details(keys));
    travelSteps.append(group);
  }
  travel.append(travelSteps);
  const actions = element('div', '', 'row');
  actions.append(button('Arrival & Departure', () => { travel.focus({preventScroll: true}); travel.scrollIntoView({block: 'start'}); }),
    link('Open Campus Map', '/campus', true), link('Contact Feedback & Support', '#support'));
  return [lodging, actions, amenities, travel];
}

function programmeView(guide, dashboard, preview) {
  const info = guide.programme;
  const schedule = info && !preview
    ? dashboard.schedule.filter(item => item.day >= info.start_date && item.day <= info.end_date)
    : dashboard.schedule;
  const overview = panel(info?.name || 'Programme details');
  overview.classList.add('programme-cover');
  overview.append(info ? keyValues([['Starts', formatDate(info.start_date, programmeDateLabel)],
    ['Ends', formatDate(info.end_date, programmeDateLabel)]]) : paragraph('A programme has yet to be linked to this account.'),
  link('Open Class Materials', '#materials'));
  const timetable = panel('Programme timetable');
  if (schedule.length) {
    timetable.append(button('Download timetable (CSV)', () => download('iim-lucknow-timetable.csv', timetableCsv(schedule), 'text/csv;charset=utf-8')));
    for (const [day, rows] of groupByDay(schedule, item => item.day)) {
      const group = element('section', '', 'programme-day');
      const date = element('h3', '', 'programme-day-heading');
      date.append(element('span', formatDate(day, weekdayLabel)), element('span', formatDate(day, shortDateLabel)));
      group.append(date, scheduleList(rows));
      timetable.append(group);
    }
  } else {
    timetable.append(paragraph('The timetable has yet to be published for these dates.'));
  }
  const faculty = panel('Faculty', items(guide.faculty, item => [element('strong', item.faculty),
    element('small', `${item.title} · ${formatDate(item.date)}`)], 'Faculty details will appear when the MDP office publishes them.'));
  const certificate = panel('Participation certificate', guide.certificate
    ? link('Open the certificate portal', guide.certificate, true)
    : paragraph('Certificate access will appear here if the MDP office makes it available for this programme.'));
  const information = element('div', '', 'cards');
  information.append(faculty, certificate);
  return [overview, timetable, information];
}

function materialsView(guide, preview) {
  const sections = [link('Back to MDP Portal', '#portal')];
  for (const [day, rows] of groupByDay(guide.materials, item => item.day)) {
    sections.push(panel(formatDate(day), items(rows, item => [element('small', item.type),
      link(item.title, item.url, true)])));
  }
  if (!guide.materials.length) {
    const empty = panel('Programme materials', paragraph(preview
      ? 'This preview includes an example reading. Programme materials appear here when the MDP office publishes them.'
      : 'There are no materials published for this programme yet.'));
    if (preview) empty.append(button('Download sample reading', () => download('sample-class-reading.txt',
      'Sample pre-class reading\n\nThink of a team that handled a difficult deadline well. What did the leader communicate? Where did people make decisions themselves? Bring one example and one question to the discussion.\n', 'text/plain;charset=utf-8')));
    sections.push(empty);
  }
  return sections;
}

function field(label, control) {
  const wrapper = element('label', label, 'field');
  wrapper.append(control);
  return wrapper;
}

function materialRow(material, materialTypes) {
  const row = element('fieldset', '', 'editor-grid');
  const day = element('input');
  day.type = 'date';
  day.required = true;
  day.value = material.day || '';
  const title = element('input');
  title.value = material.title || '';
  title.maxLength = 150;
  title.required = true;
  const type = element('select');
  for (const name of materialTypes) type.append(new Option(name, name));
  type.value = material.type || materialTypes[0];
  const url = element('input');
  url.type = 'url';
  url.maxLength = 1000;
  url.required = true;
  url.value = material.url || '';
  row.append(element('legend', 'Class material'), field('Session date', day), field('Title', title), field('Type', type), field('HTTPS link', url));
  return {row, day, title, type, url};
}

function guideEditor(guide, request, preview) {
  const form = element('form', '', 'stack');
  const grid = element('div', '', 'editor-grid');
  const fields = Object.entries(guide.fields).map(([key, label]) => {
    const input = element('textarea');
    input.rows = 2;
    input.maxLength = 1500;
    input.value = guide.details[key] || '';
    grid.append(field(label, input));
    return [key, input];
  });
  const materials = element('div', '', 'stack');
  const rows = new Set();
  const add = button('Add class material', () => addMaterial({}, true));
  function addMaterial(item, focus = false) {
    const entry = materialRow(item, guide.materialTypes);
    rows.add(entry);
    entry.row.append(button('Remove material', () => {
      rows.delete(entry);
      entry.row.remove();
      add.disabled = false;
      add.focus();
    }));
    materials.append(entry.row);
    add.disabled = rows.size >= 30;
    if (focus) entry.day.focus();
  }
  for (const item of guide.materials) addMaterial(item);
  const certificate = element('input');
  certificate.type = 'url';
  certificate.maxLength = 1000;
  certificate.value = guide.certificate;
  const status = element('p', '', 'status');
  status.setAttribute('role', 'status');
  const publish = element('button', 'Publish programme guide', 'btn');
  publish.type = 'submit';
  const actions = element('div', '', 'row');
  actions.append(publish);
  form.append(grid, element('h3', 'Class Materials'), materials, add, field('Certificate portal HTTPS link', certificate),
    paragraph('Use a certificate portal that gives participants access to their own certificate.'), actions, status);
  if (preview) form.prepend(paragraph('Sample officers can review the editor. The live preview does not publish sample changes.'));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    publish.disabled = true;
    status.textContent = '';
    try {
      const data = await request('/api/programme-guide?programme=' + encodeURIComponent(guide.programme.id), {
        version: guide.version, details: Object.fromEntries(fields.map(([key, input]) => [key, input.value.trim()])),
        materials: [...rows].map(item => ({day: item.day.value, title: item.title.value.trim(), type: item.type.value, url: item.url.value.trim()})),
        certificate: certificate.value.trim()
      });
      guide.version = data.version;
      status.textContent = 'Published to guests enrolled in this programme.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      publish.disabled = false;
    }
  });
  return panel('Publish guest information', form);
}

export async function showProgrammeTools(container, page, request, officer, preview) {
  const needsSchedule = page === 'today' || page === 'programme';
  let dashboard;
  let selection = '';
  const config = element('div', '', 'stack');
  const content = element('div', '', 'stack');
  const select = element('select');
  select.addEventListener('change', () => load(select.value));
  container.append(config, content);

  async function load(programme = '') {
    selection = programme;
    select.disabled = true;
    const loading = paragraph('Loading programme information…');
    loading.setAttribute('role', 'status');
    content.replaceChildren(loading);
    try {
      const [guide, schedule] = await Promise.all([
        request('/api/programme-guide' + (programme ? '?programme=' + encodeURIComponent(programme) : '')),
        needsSchedule ? dashboard || request('/portal-api/dashboard') : null
      ]);
      if (!container.isConnected) return;
      dashboard = schedule;
      if (officer && page !== 'today' && guide.programmes.length) {
        select.replaceChildren(...guide.programmes.map(item => new Option(item.name, item.id)));
        select.value = guide.programme.id;
        if (!config.hasChildNodes()) config.append(panel('Choose a programme', field('Programme', select)));
      }
      const views = {
        today: () => todayView(guide, dashboard), stay: () => stayView(guide, officer),
        programme: () => programmeView(guide, dashboard, preview), materials: () => materialsView(guide, preview)
      };
      content.replaceChildren(...views[page]());
      if (officer && guide.programme) {
        if (page === 'programme') content.prepend(guideEditor(guide, request, preview));
        else if (page === 'stay' || page === 'materials') content.append(panel('Manage guest information', link('Open the programme editor', '#programme')));
      }
    } catch (error) {
      content.replaceChildren(panel('Programme information unavailable', paragraph(error.message), button('Try again', () => load(selection))));
    } finally {
      select.disabled = false;
    }
  }

  await load();
}
