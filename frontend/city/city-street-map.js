const streetViewport = $('map');
let streetLayers;
let streetDrag;
let fittedCategory;
const streetTiles = new Map();
const tileSize = 256;

function cityPlaces() {
  return data.filter(place => place.cat === category && Number.isFinite(place.lat) && Number.isFinite(place.lng));
}

function fitCityMap() {
  const points = [campus, ...cityPlaces().map(place => [place.lat, place.lng])];
  const w = streetViewport.clientWidth;
  const h = streetViewport.clientHeight;
  if (!w || !h || category === 'Festivals') return;
  for (let level = 14; level >= 10; level--) {
    const xs = points.map(point => project(...point, level)[0]);
    const ys = points.map(point => project(...point, level)[1]);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);
    if (level === 10 || (right - left < w - 92 && bottom - top < h - 92)) {
      zoom = level;
      center = unproject((left + right) / 2, (top + bottom) / 2, level);
      fittedCategory = category;
      break;
    }
  }
}

function updateStreetTileStatus() {
  if (!streetLayers) return;
  const visible = [...streetTiles.values()];
  streetLayers.status.hidden = !visible.length || !visible.every(img => img.complete && img.naturalWidth === 0);
}

function streetMapLayers() {
  if (streetLayers) return streetLayers;
  const scene = document.createElement('div');
  scene.className = 'street-scene';
  const tiles = document.createElement('div');
  tiles.className = 'street-tiles';
  tiles.setAttribute('aria-hidden', 'true');
  const pins = document.createElement('div');
  pins.className = 'street-pins';
  scene.append(tiles, pins);
  const toolbar = document.createElement('div');
  toolbar.className = 'street-tools';
  toolbar.setAttribute('aria-label', 'Lucknow map controls');
  toolbar.innerHTML = '<button type="button" data-street-action="in" aria-label="Zoom in">+</button><button type="button" data-street-action="out" aria-label="Zoom out">−</button><button type="button" data-street-action="fit" aria-label="Fit campus and destinations" title="Fit campus and destinations">Fit</button>';
  toolbar.addEventListener('click', event => {
    const action = event.target.closest('[data-street-action]')?.dataset.streetAction;
    if (action === 'fit') { fitCityMap(); drawCityMap(); }
    if (action === 'in' || action === 'out') moveStreetZoom(action === 'in' ? 1 : -1);
  });
  const attribution = document.createElement('div');
  attribution.className = 'street-attribution';
  attribution.innerHTML = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
  const status = document.createElement('div');
  status.className = 'street-status';
  status.hidden = true;
  status.setAttribute('role', 'status');
  status.innerHTML = 'Street map unavailable. Choose a destination for directions. <a href="https://www.openstreetmap.org/#map=12/26.894/80.934" target="_blank" rel="noopener">Open OpenStreetMap</a>';
  streetViewport.tabIndex = 0;
  streetViewport.setAttribute('role', 'region');
  streetViewport.setAttribute('aria-label', 'Interactive street map of Lucknow');
  streetViewport.append(scene, toolbar, attribution, status);
  streetLayers = { scene, tiles, pins, toolbar, status };
  return streetLayers;
}

function drawCityMap() {
  const w = streetViewport.clientWidth;
  const h = streetViewport.clientHeight;
  if (!w || !h || category === 'Festivals') return;
  if (fittedCategory !== category) fitCityMap();
  const layers = streetMapLayers();
  const [cx, cy] = project(...center, zoom);
  const left = cx - w / 2, top = cy - h / 2;
  const visible = new Set();
  const bound = 2 ** zoom;
  for (let x = Math.max(0, Math.floor(left / tileSize)); x <= Math.min(bound - 1, Math.floor((left + w) / tileSize)); x++) {
    for (let y = Math.max(0, Math.floor(top / tileSize)); y <= Math.min(bound - 1, Math.floor((top + h) / tileSize)); y++) {
      const key = `${zoom}/${x}/${y}`;
      visible.add(key);
      let image = streetTiles.get(key);
      if (!image) {
        image = document.createElement('img');
        image.alt = '';
        image.draggable = false;
        image.addEventListener('load', updateStreetTileStatus);
        image.addEventListener('error', updateStreetTileStatus);
        image.src = 'https://tile.openstreetmap.org/' + key + '.png';
        streetTiles.set(key, image);
        layers.tiles.append(image);
      }
      image.style.left = Math.round(x * tileSize - left) + 'px';
      image.style.top = Math.round(y * tileSize - top) + 'px';
    }
  }
  for (const [key, image] of streetTiles) {
    if (visible.has(key)) continue;
    image.remove();
    streetTiles.delete(key);
  }
  const placeMarkers = [
    { id:'campus', name:'IIM Lucknow', lat:campus[0], lng:campus[1] },
    ...cityPlaces()
  ];
  layers.pins.replaceChildren();
  placeMarkers.forEach((place, index) => {
    const [x, y] = project(place.lat, place.lng, zoom);
    if (x < left + 8 || y < top + 26 || x > left + w - 8 || y > top + h - 8) return;
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'street-pin' + (index === 0 ? ' street-campus-pin' : '');
    marker.style.left = Math.round(x - left) + 'px';
    marker.style.top = Math.round(y - top) + 'px';
    marker.setAttribute('aria-label', place.name);
    marker.setAttribute('aria-pressed', String(place.id === selected));
    const dot = document.createElement('span');
    dot.className = 'street-pin-dot';
    const number = document.createElement('span');
    number.textContent = index === 0 ? 'IIM' : String(index);
    dot.append(number);
    const label = document.createElement('span');
    label.className = 'street-pin-label';
    label.textContent = place.name;
    marker.append(dot, label);
    marker.addEventListener('click', () => {
      if (index === 0) { center = [...campus]; drawCityMap(); }
      else detail(place.id);
    });
    layers.pins.append(marker);
  });
  layers.toolbar.querySelector('[data-street-action=in]').disabled = zoom >= 16;
  layers.toolbar.querySelector('[data-street-action=out]').disabled = zoom <= 10;
  updateStreetTileStatus();
}

function focusCityDestination(place) {
  if (!streetViewport.clientWidth || category === 'Festivals') return;
  center = [place.lat, place.lng];
  zoom = Math.max(zoom, 13);
  drawCityMap();
}

function moveStreetZoom(amount) {
  zoom = Math.max(10, Math.min(16, zoom + amount));
  drawCityMap();
}

function moveStreetMap(dx, dy) {
  const [x, y] = project(...center, zoom);
  center = unproject(x - dx, y - dy, zoom);
  drawCityMap();
}

streetViewport.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('button,a')) return;
  streetDrag = {id:event.pointerId,x:event.clientX,y:event.clientY};
  streetViewport.setPointerCapture(event.pointerId);
  streetViewport.classList.add('street-dragging');
});
streetViewport.addEventListener('pointermove', event => {
  if (streetDrag?.id !== event.pointerId) return;
  streetLayers.scene.style.transform = `translate(${event.clientX - streetDrag.x}px,${event.clientY - streetDrag.y}px)`;
});
streetViewport.addEventListener('pointerup', event => {
  if (streetDrag?.id !== event.pointerId) return;
  moveStreetMap(event.clientX - streetDrag.x, event.clientY - streetDrag.y);
});
streetViewport.addEventListener('lostpointercapture', () => {
  streetDrag = undefined;
  streetLayers.scene.style.transform = '';
  streetViewport.classList.remove('street-dragging');
});
streetViewport.addEventListener('keydown', event => {
  if (event.target !== streetViewport) return;
  const steps = {ArrowUp:[0,70],ArrowDown:[0,-70],ArrowLeft:[70,0],ArrowRight:[-70,0]};
  if (Object.hasOwn(steps, event.key)) moveStreetMap(...steps[event.key]);
  else if (event.key === '+' || event.key === '=') moveStreetZoom(1);
  else if (event.key === '-') moveStreetZoom(-1);
  else if (event.key === 'Home') { fitCityMap(); drawCityMap(); }
  else return;
  event.preventDefault();
});
new ResizeObserver(drawCityMap).observe(streetViewport);
