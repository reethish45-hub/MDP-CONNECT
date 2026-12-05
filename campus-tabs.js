const campusTabs = [...document.querySelectorAll('[data-campus-tab]')];
const mapParts = document.querySelectorAll('main > .layout, main > .note');
const facilitiesDirectory = document.querySelector('.facilities');
const landmarkGuide = document.getElementById('landmark-guide');
const diagram = document.getElementById('landmark-diagram');
const mapStage = document.getElementById('campus-stage');
const mapCanvas = mapStage.querySelector('canvas');
const landmarkButtons = document.getElementById('landmark-buttons');
const landmarkDetail = document.getElementById('landmark-detail');
const search = document.getElementById('landmark-search');
const gallery = document.getElementById('campus-photos');
const brochure = 'https://www.iiml.ac.in/admission/uploads/Mdp/DD_FILE/MDP-Calendar-2019-20.pdf#page=84';
const commonsPhoto = name => 'https://commons.wikimedia.org/wiki/File:' + name;

const landmarks = [
  { name:'Main Gate', short:'Main Gate', x:88, y:48, type:'Entrance', color:'entrance',
    directions:'The main entrance is at the east end of Campus Road. Continue west for the guest houses and academic buildings.',
    photo:'/campus/photos/main-gate.jpg', credit:'Anbu121', source:commonsPhoto('Entry_gate_of_IIM_Lucknow.jpg'), license:'3.0' },
  { name:'Chanakya Guest House', short:'Chanakya', x:58, y:33, type:'Guest accommodation', color:'stay',
    directions:'On the north side of Campus Road, near the central bend. Patanjali is across the road.',
    photo:'/campus/photos/chanakya.jpg', credit:'IIM Lucknow · 2019–20 brochure', source:brochure },
  { name:'Patanjali Guest House', short:'Patanjali', x:62, y:48, type:'Guest accommodation', color:'stay',
    directions:'On the south side of Campus Road, opposite the Chanakya area.',
    photo:'/campus/photos/patanjali.jpg', credit:'IIM Lucknow · 2019–20 brochure', source:brochure },
  { name:'Manthan MDP Block', short:'Manthan', x:18, y:49, type:'Programme facilities', color:'study',
    directions:'On the west side of campus, just northwest of the Health Centre. Check your schedule for the room name.',
    photo:'/photos/mdp-centre.jpg', credit:'Anbu121', source:commonsPhoto('MDP_centre_of_IIM_Lucknow.jpg'), license:'3.0' },
  { name:'Health Centre', short:'Health Centre', x:23, y:58, type:'Campus services', color:'service',
    directions:'Southeast of Manthan, near the bend in the west-side campus road.' },
  { name:'PGP Block', short:'PGP Block', x:44, y:61, type:'Teaching facilities', color:'study',
    directions:'South of Campus Road and immediately north of the library and Computer Centre area.',
    photo:'/campus/photos/pgp-block.jpg', credit:'DeekshaKhanna137', source:commonsPhoto('Bodhigrah_-_I.jpg'), license:'3.0' },
  { name:'Gyanodaya Library', short:'Gyanodaya', x:46, y:75, type:'Library and study spaces', color:'study',
    directions:'In the southern academic area, next to the Computer Centre and just south of the PGP Block.',
    photo:'/photos/gyanodaya.jpg', credit:'Mrc iiml · Public domain', source:commonsPhoto('Gyanodaya.JPG') },
  { name:'Playground', short:'Playground', x:19, y:16, type:'Outdoor sports', color:'sport',
    directions:'In the northwest corner of the campus plan, immediately west of the northern hostels.' }
];

function selectCampusTab(tab) {
  landmarkGuide.hidden = tab !== 'landmarks';
  facilitiesDirectory.hidden = tab !== 'facilities';
  mapParts.forEach(part => { part.hidden = tab !== 'map'; });
  campusTabs.forEach(button => button.setAttribute('aria-pressed', button.dataset.campusTab === tab));
  if (tab === 'map') document.getElementById('fit').click();
}
campusTabs.forEach(button => button.addEventListener('click', () => selectCampusTab(button.dataset.campusTab)));
drawCampusMap(mapCanvas);

function mapCloseUp(place) {
  const preview = document.createElement('canvas');
  preview.width = 420;
  preview.height = 250;
  const ctx = preview.getContext('2d');
  const centerX = mapCanvas.width * place.x / 100;
  const centerY = mapCanvas.height * place.y / 100;
  ctx.drawImage(mapCanvas, centerX - 230, centerY - 137, 460, 274, 0, 0, 420, 250);
  ctx.beginPath();
  ctx.arc(210, 125, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#275d55';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.stroke();
  return preview.toDataURL('image/jpeg', .84);
}

const controls = [];
const list = [];
const minZoom = 1;
const maxZoom = 2.75;
let campusZoom = minZoom;
let pan = { x: 0, y: 0 };
let selected = 0;
let drag;
const zoomStatus = document.getElementById('campus-zoom-status');
const zoomIn = document.getElementById('campus-zoom-in');
const zoomOut = document.getElementById('campus-zoom-out');

function refreshMapView() {
  const maxX = diagram.clientWidth * (campusZoom - 1) / 2;
  const maxY = diagram.clientHeight * (campusZoom - 1) / 2;
  pan.x = Math.max(-maxX, Math.min(maxX, pan.x));
  pan.y = Math.max(-maxY, Math.min(maxY, pan.y));
  mapStage.style.transform = `translate(${pan.x}px,${pan.y}px) scale(${campusZoom})`;
  mapStage.style.setProperty('--pin-scale', 1 / campusZoom);
  diagram.dataset.zoomed = String(campusZoom > minZoom);
  zoomStatus.textContent = Math.round(campusZoom * 100) + '%';
  zoomIn.disabled = campusZoom === maxZoom;
  zoomOut.disabled = campusZoom === minZoom;
}
function centerPlace() {
  const place = landmarks[selected];
  pan = { x: (0.5 - place.x / 100) * diagram.clientWidth * campusZoom, y: (0.5 - place.y / 100) * diagram.clientHeight * campusZoom };
  refreshMapView();
}
function setCampusZoom(value) {
  campusZoom = Math.max(minZoom, Math.min(maxZoom, value));
  centerPlace();
}
zoomIn.addEventListener('click', () => setCampusZoom(campusZoom + .35));
zoomOut.addEventListener('click', () => setCampusZoom(campusZoom - .35));
document.getElementById('campus-fit').addEventListener('click', () => setCampusZoom(minZoom));
diagram.addEventListener('pointerdown', event => {
  if (campusZoom === minZoom || event.button !== 0 || event.target.closest('button')) return;
  drag = { id: event.pointerId, x: event.clientX - pan.x, y: event.clientY - pan.y };
  diagram.setPointerCapture(event.pointerId);
  diagram.dataset.dragging = 'true';
});
diagram.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  pan = { x: event.clientX - drag.x, y: event.clientY - drag.y };
  refreshMapView();
});
diagram.addEventListener('lostpointercapture', () => {
  drag = undefined;
  diagram.dataset.dragging = 'false';
});
diagram.addEventListener('keydown', event => {
  if (event.target !== diagram) return;
  if (event.key === '+' || event.key === '=') setCampusZoom(campusZoom + .35);
  else if (event.key === '-') setCampusZoom(campusZoom - .35);
  else if (event.key === 'Home') setCampusZoom(minZoom);
  else {
    const directions = { ArrowUp:[0,60], ArrowDown:[0,-60], ArrowLeft:[60,0], ArrowRight:[-60,0] };
    const offset = directions[event.key];
    if (!offset || campusZoom === minZoom) return;
    pan.x += offset[0];
    pan.y += offset[1];
    refreshMapView();
  }
  event.preventDefault();
});
new ResizeObserver(() => {
  if (!landmarkGuide.hidden) refreshMapView();
}).observe(diagram);

function selectLandmark(index) {
  selected = index;
  const place = landmarks[index];
  controls.forEach(button => button.setAttribute('aria-pressed', button.dataset.index === String(index)));
  const google = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place.name + ', IIM Lucknow, Prabandh Nagar');
  landmarkDetail.innerHTML = `<div class="landmark-visual"><img src="${place.image}" alt="${place.mediaLabel} of ${place.name}"><span>${place.mediaLabel}</span></div><div class="landmark-info"><p class="landmark-kind">${place.type}</p><h3>${place.name}</h3><p>${place.directions}</p><a href="${google}" target="_blank" rel="noopener">Open in Google Maps</a></div>`;
  if (campusZoom > minZoom) centerPlace();
}

landmarks.forEach((place, index) => {
  place.image = place.photo || mapCloseUp(place);
  place.mediaLabel = place.source === brochure ? 'Archive photo' : place.photo ? 'Photo' : 'Map close-up';
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.className = 'landmark-pin';
  pin.setAttribute('aria-label', place.name);
  pin.dataset.color = place.color;
  pin.innerHTML = `<span class="map-pin-dot"><span>${index + 1}</span></span><span class="map-pin-label">${place.short}</span>`;
  pin.style.left = place.x + '%';
  pin.style.top = place.y + '%';
  mapStage.append(pin);

  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'landmark-row';
  row.innerHTML = `<span class="landmark-number" data-color="${place.color}">${index + 1}</span><span><strong>${place.name}</strong><small>${place.type}</small></span>`;
  landmarkButtons.append(row);
  list.push(row);

  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'landmark-gallery-card';
  card.innerHTML = `<div class="landmark-visual"><img src="${place.image}" alt="" loading="lazy"><span>${place.mediaLabel}</span></div><span class="landmark-card-name">${place.name}</span>`;
  gallery.append(card);
  for (const button of [pin, row, card]) {
    button.dataset.index = index;
    button.addEventListener('click', () => selectLandmark(index));
    controls.push(button);
  }
  card.addEventListener('click', () => landmarkDetail.scrollIntoView({ block: 'nearest' }));
});

search.addEventListener('input', () => {
  const query = search.value.trim().toLowerCase();
  list.forEach((row, index) => {
    const place = landmarks[index];
    row.hidden = ![place.name, place.short, place.type].join(' ').toLowerCase().includes(query);
  });
  document.getElementById('landmark-empty').hidden = list.some(row => !row.hidden);
});
const credits = landmarks.filter(place => place.source).map(place =>
  `<li><a href="${place.source}" target="_blank" rel="noopener">${place.name}</a> by ${place.credit}${place.license ? `, <a href="https://creativecommons.org/licenses/by-sa/${place.license}/" target="_blank" rel="noopener">CC BY-SA ${place.license}</a>` : ''}</li>`
).join('');
document.getElementById('campus-credits').innerHTML = `<p>Photos cropped to fit. Map close-ups are illustrations from this campus guide.</p><ul>${credits}</ul><a href="https://www.iiml.ac.in/contact-us/campus-map" target="_blank" rel="noopener">IIM Lucknow’s official campus plan</a>`;
selectCampusTab('landmarks');
selectLandmark(0);
refreshMapView();
