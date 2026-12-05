const cityTabs = document.querySelector('.city-tabs');
const visitForm = $('plan');
const cityVisits = document.createElement('section');
cityVisits.className = 'city-visits';
cityVisits.hidden = true;
cityVisits.innerHTML = '<p class="tag">PROGRAMME OUTINGS</p><h2>City visits</h2><p>Check the meeting point, timings and planned stops before you set off.</p>';
cityVisits.append($('trips'));
$('faculty').before(cityVisits);
joinStatus.remove();
cityTabs.after(cityMessage);
cityMessage.classList.add('planner-message');
let activeCityView;
let visitStops = [];
let editingVisit;
let draftOnly = true;

function showCityView(view) {
  if (view === 'plan' && citySession?.user.role !== 'Officer') return;
  activeCityView = view;
  $('student').hidden = view !== 'guide';
  $('faculty').hidden = view !== 'plan';
  $('faculty').style.display = view === 'plan' ? 'block' : 'none';
  cityVisits.hidden = view !== 'visits';
  cityTabs.querySelectorAll('[data-city-view]').forEach(button => button.setAttribute('aria-pressed', button.dataset.cityView === view));
  cityMessage.textContent = '';
  if (view === 'plan') faculty();
  if (view === 'guide') render();
}
cityTabs.querySelectorAll('[data-city-view]').forEach(button => {
  button.onclick = () => showCityView(button.dataset.cityView);
});

const normalStop = stop => typeof stop === 'string' ? { name: stop, time: '', note: '' } : stop;
function visitDate(day) {
  return day ? new Date(day + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : 'Date to be set';
}
function visitTime(value) {
  if (!value) return '';
  return new Date('2000-01-01T' + value + ':00Z').toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
}
function visitSummary(trip) {
  const time = trip.time ? visitTime(trip.time) + (trip.end ? ' – ' + visitTime(trip.end) : '') + ' IST' : 'Timing to be set';
  const rows = trip.stops.map(normalStop).map(stop => `<li><span class="itinerary-dot"></span><div>${stop.time ? `<small>${esc(visitTime(stop.time))} IST</small>` : ''}<strong>${esc(stop.name)}</strong>${stop.note ? `<p>${esc(stop.note)}</p>` : ''}</div></li>`).join('');
  return `<div class="visit-summary"><h3>${esc(trip.title || 'Your city visit')}</h3><p class="itinerary-date">${esc(visitDate(trip.date))} · ${esc(time)}</p><dl><div><dt>Meeting point</dt><dd>${esc(trip.meeting || 'IIM Lucknow')}</dd></div><div><dt>Transport</dt><dd>${esc(trip.transport || 'To be confirmed')}</dd></div>${trip.contact ? `<div><dt>Coordinator</dt><dd>${esc(trip.contact)}</dd></div>` : ''}</dl>${rows ? `<ol class="itinerary">${rows}</ol>` : '<p>Add a stop to build the itinerary.</p>'}${trip.notes ? `<div class="visit-note"><strong>Notes for guests</strong><p>${esc(trip.notes)}</p></div>` : ''}</div>`;
}
function planDraft() {
  return { ...Object.fromEntries(new FormData(visitForm)), stops: visitStops };
}
function drawVisitPreview() {
  $('visit-preview').innerHTML = visitSummary(planDraft());
}
function loadPlan(trip) {
  visitForm.reset();
  for (const key of ['title','date','time','end','meeting','transport','contact','notes']) visitForm.elements[key].value = trip[key] || '';
  visitStops = (trip.stops || []).map(normalStop);
  editingVisit = trip.id;
  cityMessage.textContent = '';
  faculty();
}
function editCityVisit(id) {
  const trip = trips.find(item => item.id === id);
  if (trip) loadPlan(trip);
}
function shiftVisitStop(index, direction) {
  const next = index + direction;
  if (next < 0 || next >= visitStops.length) return;
  [visitStops[index], visitStops[next]] = [visitStops[next], visitStops[index]];
  faculty();
}
function removeVisitStop(index) {
  visitStops.splice(index, 1);
  faculty();
}
faculty = function () {
  const selected = $('stop').value;
  $('stop').innerHTML = data.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('');
  if (data.some(item => item.id === selected)) $('stop').value = selected;
  $('manage').innerHTML = data.map(item => `<p>${esc(item.name)} <button type="button" onclick="del('${item.id}')">Remove</button></p>`).join('');
  $('stops').innerHTML = visitStops.map((stop, index) => `<li><span><strong>${esc(stop.name)}</strong>${stop.time ? ' · ' + esc(visitTime(stop.time)) : ''}${stop.note ? `<small>${esc(stop.note)}</small>` : ''}</span><span class="stop-actions"><button type="button" aria-label="Move stop ${index + 1} up" ${index === 0 ? 'disabled' : ''} onclick="shiftVisitStop(${index},-1)">↑</button><button type="button" aria-label="Move stop ${index + 1} down" ${index === visitStops.length - 1 ? 'disabled' : ''} onclick="shiftVisitStop(${index},1)">↓</button><button type="button" onclick="removeVisitStop(${index})">Remove</button></span></li>`).join('');
  $('plans').innerHTML = trips.length ? trips.map(trip => `<div class="published-visit"><strong>${esc(trip.title)}</strong><p>${esc(visitDate(trip.date))}</p><button type="button" onclick="editCityVisit('${trip.id}')">Edit itinerary</button> <button type="button" onclick="unpublishVisit('${trip.id}')" ${draftOnly ? 'disabled' : ''}>Unpublish</button></div>`).join('') : '<p>No published visits yet.</p>';
  $('publish-visit').textContent = draftOnly ? 'Save preview draft' : editingVisit ? 'Update city visit' : 'Publish city visit';
  drawVisitPreview();
};
renderTrips = function () {
  const guest = citySession?.user.role === 'Guest';
  $('trips').innerHTML = trips.length ? trips.map(trip => `<article class="planner-card">${visitSummary(trip)}${guest && !draftOnly ? `<button type="button" onclick="join('${trip.id}')">${registered.has(trip.id) ? 'Cancel my registration' : 'Register for this visit'}</button>` : ''}</article>`).join('') : '<div class="planner-card">No city visits have been published yet.</div>';
};
visitForm.addEventListener('input', drawVisitPreview);
$('clear-plan').onclick = () => loadPlan({});
$('addstop').onclick = () => {
  const destination = data.find(item => item.id === $('stop').value);
  if (!destination || visitStops.length >= 40) return;
  visitStops.push({ name: destination.name, time: $('stop-time').value, note: $('stop-note').value.trim() });
  $('stop-time').value = '';
  $('stop-note').value = '';
  faculty();
};
$('load-example').onclick = () => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + 86400000));
  loadPlan({ title: 'Old Lucknow Heritage Visit', date: day, time: '14:00', end: '18:30', meeting: 'Chanakya Guest House reception', transport: 'Campus bus', contact: 'MDP Office', notes: 'Wear comfortable walking shoes and bring water.', stops: [
    { name: 'Bara Imambara', time: '15:00', note: 'Meet at the main entrance.' },
    { name: 'Rumi Darwaza', time: '16:30', note: 'Short photo stop.' }
  ] });
};
visitForm.onsubmit = async event => {
  event.preventDefault();
  const trip = planDraft();
  const times = visitStops.map(stop => stop.time).filter(Boolean);
  if (!trip.title.trim() || !trip.meeting.trim() || !trip.transport.trim() || !visitStops.length || trip.end <= trip.time || times.some((time,index) => time < trip.time || time > trip.end || (index > 0 && time < times[index - 1]))) {
    cityMessage.textContent = 'Enter the visit details and at least one stop. Put stop times in order between the meeting and return times.';
    cityMessage.scrollIntoView({block:'nearest'});
    return;
  }
  if (draftOnly) {
    if (save('visit-draft', trip)) cityMessage.textContent = 'Preview draft saved in this browser. It is visible only here.';
  } else {
    trip.id = editingVisit || crypto.randomUUID();
    const proposed = editingVisit ? trips.map(item => item.id === editingVisit ? trip : item) : [...trips, trip];
    if (await commitCity('trips', proposed)) {
      loadPlan({});
      renderTrips();
      cityMessage.textContent = 'City visit published for guests.';
    }
  }
  cityMessage.scrollIntoView({block:'nearest'});
};
async function initCityPlanner() {
  try {
    const config = await cityApi('/api/hub/config');
    draftOnly = config.preview;
    if (citySession.user.role === 'Officer' && draftOnly) {
      const savedDraft = read('visit-draft', null);
      if (savedDraft) loadPlan(savedDraft);
    }
    renderTrips();
    if (!activeCityView) showCityView(citySession.user.role === 'Officer' ? 'plan' : 'visits');
    else if (activeCityView === 'plan') faculty();
  } catch (error) { cityMessage.textContent = error.message; }
}
if (citySession) initCityPlanner();
else document.addEventListener('city-ready', initCityPlanner, { once: true });
