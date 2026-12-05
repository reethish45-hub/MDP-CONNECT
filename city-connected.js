const cityDefaults = data.slice();
const joinStatus = $('trips').parentElement;
const cityMessage = document.createElement('p');
cityMessage.setAttribute('role', 'status');
cityMessage.style.padding = '0 16px';
joinStatus.before(cityMessage);
let citySession, cityVersions = {}, registered = new Set(), pending = false;

async function cityApi(path, body) {
  const response = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': citySession.csrf },
    body: JSON.stringify(body)
  });
  if (response.status === 401) parent.postMessage('mdp-session-ended', location.origin);
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail || 'Unable to save this change.');
  return result;
}

function showCityData(result) {
  const { destinations, trips: published } = result.documents;
  cityVersions = { destinations: destinations?.version || 0, trips: published?.version || 0 };
  data = destinations?.items ?? cityDefaults;
  trips = published?.items ?? [];
  registered = new Set(result.registered);
  render();
  if (citySession.user.role === 'Officer') faculty();
}

renderTrips = function () {
  const guest = citySession?.user.role === 'Guest';
  $('trips').innerHTML = trips.length ? trips.map(trip => `<article class="card"><h3>${esc(trip.title)}</h3><p>${esc(trip.date)} · ${esc(trip.time)} · ${esc(trip.transport)}</p><p>Meet at IIM Lucknow</p><ol>${trip.stops.map(stop => `<li>${esc(stop)}</li>`).join('')}</ol>${guest ? `<button type="button" onclick="join('${trip.id}')">${registered.has(trip.id) ? 'Cancel my registration' : 'Register for this visit'}</button>` : ''}</article>`).join('') : '<div class="card">No city visits have been published yet.</div>';
};

async function commitCity(kind, items) {
  if (pending) return false;
  pending = true;
  cityMessage.textContent = '';
  try {
    const result = await cityApi('/api/city', { kind, items, version: cityVersions[kind] });
    cityVersions[kind] = result.version;
    if (kind === 'trips') trips = items;
    else data = items;
    faculty();
    cityMessage.textContent = 'Changes saved.';
    return true;
  } catch (error) {
    cityMessage.textContent = error.message;
    return false;
  } finally {
    pending = false;
  }
}

join = async function (id) {
  if (pending) return;
  const joined = !registered.has(id);
  pending = true;
  try {
    await cityApi('/api/city/registration', { id, joined });
    if (joined) registered.add(id);
    else registered.delete(id);
    renderTrips();
    cityMessage.textContent = joined ? 'Registration confirmed.' : 'Registration cancelled.';
  } catch (error) { cityMessage.textContent = error.message; }
  finally { pending = false; }
};
del = function (id) {
  if (confirm('Remove this destination?')) commitCity('destinations', data.filter(item => item.id !== id));
};
function unpublishVisit(id) {
  if (confirm('Unpublish this city visit?')) commitCity('trips', trips.filter(item => item.id !== id));
}
const originalFaculty = faculty;
faculty = function () {
  originalFaculty();
  $('plans').innerHTML = trips.map(trip => `<div class="card">${esc(trip.title)} · ${esc(trip.date)} <button type="button" onclick="unpublishVisit('${trip.id}')">Unpublish</button></div>`).join('');
};
$('add').onsubmit = async event => {
  event.preventDefault();
  const target = event.currentTarget;
  const record = Object.fromEntries(new FormData(target));
  if (record.cat !== 'Festivals' && (record.lat === '' || record.lng === '')) {
    cityMessage.textContent = 'Enter latitude and longitude for a destination on the map.';
    return;
  }
  const item = { ...record, id: crypto.randomUUID(), lat: Number(record.lat), lng: Number(record.lng) };
  if (await commitCity('destinations', [...data, item])) target.reset();
};
$('plan').onsubmit = async event => {
  event.preventDefault();
  const target = event.currentTarget;
  if (!stops.length) {
    cityMessage.textContent = 'Add at least one stop.';
    return;
  }
  const trip = { ...Object.fromEntries(new FormData(target)), id: crypto.randomUUID(), stops: [...stops] };
  if (await commitCity('trips', [...trips, trip])) {
    stops = [];
    target.reset();
    faculty();
  }
};
Promise.all([cityApi('/api/session'), cityApi('/api/city')]).then(([session, result]) => {
  citySession = session;
  $('switch').hidden = session.user.role !== 'Officer';
  showCityData(result);
  document.dispatchEvent(new Event('city-ready'));
}).catch(error => { cityMessage.textContent = error.message; });
