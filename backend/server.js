function sendAsset(request, path, user) {
  const asset = hubAssets[path];
  if (!asset) return new Response('Page unavailable.', { status: 404 });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method unavailable.', { status: 405 });
  const headers = {
    'Content-Type': asset.type,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
    'Referrer-Policy': 'same-origin'
  };
  if (asset.type.startsWith('text/html')) {
    const streetMap = ['/sections/city', '/sections/visitor-city'].includes(path);
    const inlineScript = path === '/sections/campus' || streetMap ? " 'unsafe-inline'" : '';
    const mapImages = streetMap ? ' https://tile.openstreetmap.org' : '';
    if (streetMap) headers['Referrer-Policy'] = 'strict-origin-when-cross-origin';
    headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'" + inlineScript + "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:" + mapImages + "; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://*.chatgpt.com https://chatgpt.com";
  }
  const data = asset.encoded ? Uint8Array.from(atob(asset.data), char => char.charCodeAt(0))
    : path === '/sections/city' ? asset.data.replaceAll('__HUB_USER_ID__', String(Number(user.id))) : asset.data;
  return new Response(request.method === 'HEAD' ? null : data, { headers });
}

async function portalRoute(req, env, path) {
  const db = env.DB;
  await service.initialize(db, env);
  const account = await service.authenticate(db, req, undefined, req.method !== 'GET');
  const preview = env.MDP_PREVIEW !== 'off';
  const scope = preview ? 'preview' : 'live';
  if (preview && !await db.prepare('SELECT scope FROM demo_workspaces WHERE scope=?').bind(scope).first()) {
    try { await schedulePortal.initDemo(db, scope); }
    catch (error) { if (!await db.prepare('SELECT scope FROM demo_workspaces WHERE scope=?').bind(scope).first()) throw error; }
  }
  const user = { id: String(account.id), name: account.name, role: account.role === 'Officer' ? 'office' : 'guest', scope };
  await db.prepare("INSERT INTO portal_users(id,name,role,password,scope) VALUES(?,?,?,'unified',?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,role=excluded.role,scope=excluded.scope WHERE name<>excluded.name OR role<>excluded.role OR scope<>excluded.scope").bind(user.id, user.name, user.role, scope).run();
  const response = await schedulePortal.api(req, env, '/api/' + path.slice('/portal-api/'.length), user);
  if (path === '/portal-api/dashboard') {
    const data = await response.json();
    data.user.id = account.login;
    data.user.demo = preview;
    return schedulePortal.json(data);
  }
  return response;
}

const cleanString = (value, limit) => typeof value === 'string' && value.length <= limit;
const safeId = id => typeof id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(id);
const groups = new Set(['Places', 'Foods', 'Shops', 'Transport', 'Festivals']);
const localTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(+day) && day.toISOString().slice(0, 10) === value;
}
function validVisit(item) {
  if (!cleanString(item.title, 180) || !item.title.trim() || !validDate(item.date) || !localTime(item.time) ||
      !cleanString(item.transport, 180) || !item.transport.trim() || !Array.isArray(item.stops) || !item.stops.length || item.stops.length > 40) return false;
  // Accept city visits created before return time, meeting point, and timed stops were added.
  if (item.end === undefined && item.stops.every(stop => cleanString(stop, 180))) return true;
  if (!localTime(item.end) || item.end <= item.time || !cleanString(item.meeting, 180) || !item.meeting.trim() ||
      (item.contact !== undefined && !cleanString(item.contact, 180)) || (item.notes !== undefined && !cleanString(item.notes, 1200))) return false;
  let previous = item.time;
  for (const stop of item.stops) {
    if (!stop || !cleanString(stop.name, 180) || !stop.name.trim() || (stop.note !== undefined && !cleanString(stop.note, 200))) return false;
    if (stop.time === '' || stop.time === undefined) continue;
    if (!localTime(stop.time) || stop.time < previous || stop.time > item.end) return false;
    previous = stop.time;
  }
  return true;
}
function validCityItem(item, kind) {
  if (!item || !safeId(item.id)) return false;
  if (kind === 'destinations') {
    return cleanString(item.name, 180) && groups.has(item.cat) && Number.isFinite(item.lat) && Math.abs(item.lat) <= 90 && Number.isFinite(item.lng) && Math.abs(item.lng) <= 180 && cleanString(item.desc, 1800) && (item.date === undefined || cleanString(item.date, 120));
  }
  return validVisit(item);
}

async function cityRoute(req, env, url) {
  const db = env.DB;
  await service.initialize(db, env);
  const modifying = req.method !== 'GET';
  const user = await service.authenticate(db, req, undefined, modifying);
  if (url.pathname === '/api/city' && req.method === 'GET') {
    const [documents, registrations] = await Promise.all([
      db.prepare('SELECT kind,payload,version FROM city_documents').all(),
      db.prepare('SELECT trip_id FROM city_registrations WHERE user_id=?').bind(user.id).all()
    ]);
    return service.json({
      documents: Object.fromEntries(documents.results.map(row => [row.kind, { items: JSON.parse(row.payload), version: row.version }])),
      registered: registrations.results.map(row => row.trip_id)
    });
  }
  if (req.method !== 'POST') return service.json({ detail: 'Method unavailable.' }, 405);
  if (req.headers.get('Origin') !== url.origin) return service.json({ detail: 'Invalid request origin.' }, 403);
  const body = await service.readBody(req);
  if (url.pathname === '/api/city/registration') {
    if (user.role !== 'Guest') return service.json({ detail: 'Guest access required.' }, 403);
    if (!safeId(body.id) || typeof body.joined !== 'boolean') return service.json({ detail: 'Invalid registration.' }, 422);
    if (body.joined) {
      const result = await db.prepare("INSERT OR IGNORE INTO city_registrations SELECT ?,? WHERE EXISTS(SELECT 1 FROM city_documents,json_each(payload) WHERE kind='trips' AND json_extract(value,'$.id')=?)").bind(body.id, user.id, body.id).run();
      if (!result.meta.changes && !await db.prepare('SELECT 1 FROM city_registrations WHERE trip_id=? AND user_id=?').bind(body.id, user.id).first()) return service.json({ detail: 'This visit is no longer available.' }, 404);
    } else {
      await db.prepare('DELETE FROM city_registrations WHERE trip_id=? AND user_id=?').bind(body.id, user.id).run();
    }
    return service.json({ ok: true });
  }
  if (url.pathname !== '/api/city' || user.role !== 'Officer') return service.json({ detail: 'MDP officer access required.' }, 403);
  const { kind, items, version } = body;
  if (!['destinations', 'trips'].includes(kind) || !Number.isInteger(version) || version < 0 ||
      !Array.isArray(items) || items.length > 150 || !items.every(item => validCityItem(item, kind)) ||
      new Set(items.map(item => item.id)).size !== items.length) return service.json({ detail: 'Review the visit or destination details and try again.' }, 422);
  const payload = JSON.stringify(items);
  const statement = version
    ? db.prepare('UPDATE city_documents SET payload=?,version=version+1 WHERE kind=? AND version=?').bind(payload, kind, version)
    : db.prepare('INSERT OR IGNORE INTO city_documents(kind,payload,version) VALUES(?,?,1)').bind(kind, payload);
  const result = await statement.run();
  if (!result.meta.changes) return service.json({ detail: 'This list changed in another session. Reload before editing it.' }, 409);
  return service.json({ version: version + 1 });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path === '/api/hub/config' && req.method === 'GET') return service.json({ preview: env.MDP_PREVIEW !== 'off' }, 200, { 'Cache-Control': 'no-store' });
      const protectedMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        (path.startsWith('/portal-api/') || (path.startsWith('/api/') && !['/api/login', '/api/logout'].includes(path)));
      // Preview mode may display demo data, but authenticated participants and officers can submit changes by default.
      // Set MDP_PREVIEW_MUTATIONS='off' only when an intentionally read-only demo is required.
      if (protectedMutation && env.MDP_PREVIEW_MUTATIONS === 'off') {
        return service.json({ detail: 'This sample workspace is read-only.' }, 403, { 'Cache-Control': 'no-store' });
      }
      if (path.startsWith('/api/city')) return await cityRoute(req, env, url);
      if (path === '/api/programme-guide') return await programmeGuideRoute(req, env, url);
      if (path.startsWith('/portal-api/')) return await portalRoute(req, env, path);
      if (path.startsWith('/api/')) return service.worker.fetch(req, env);
      let user;
      if (path.startsWith('/sections/') && !['/sections/campus', '/sections/visitor-city'].includes(path)) {
        try {
          await service.initialize(env.DB, env);
          user = await service.authenticate(env.DB, req);
        } catch (error) {
          if (error.status === 401) return Response.redirect(new URL('/signin', url).href, 303);
          throw error;
        }
      }
      return sendAsset(req, path, user);
    } catch (error) {
      if (!error.status) console.error('MDP Hub request failed', path, error.message);
      return service.json({ detail: error.status ? error.message : 'Service temporarily unavailable. Please try again.' }, error.status || 500, { 'Cache-Control': 'no-store' });
    }
  }
};
