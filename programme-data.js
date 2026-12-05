const programmeGuideFields = {
  wifi: 'Wi-Fi instructions',
  dining: 'Dining hours and location',
  gate: 'Campus gate and arrival directions',
  checkIn: 'Check-in time and instructions',
  pickup: 'Confirmed pickup arrangements',
  checkOut: 'Checkout time and instructions',
  dropoff: 'Confirmed drop-off arrangements'
};
const programmeMaterialTypes = ['Slides', 'Reading', 'Case study', 'Assignment'];

function guideHttpsLink(value) {
  if (typeof value !== 'string' || value.length > 1000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function programmeGuideRoute(req, env, url) {
  const db = env.DB;
  const saving = req.method === 'POST';
  if (!saving && req.method !== 'GET') return service.json({detail: 'Method unavailable.'}, 405);
  await service.initialize(db, env);
  const account = await service.authenticate(db, req, saving ? 'Officer' : undefined, saving);
  const officer = account.role === 'Officer';
  const result = (data, status = 200) => service.json(data, status, {'Cache-Control': 'no-store'});
  const columns = 'id,name,start_date,end_date';
  if (!officer && url.searchParams.has('programme')) return result({detail: 'Officer access is required.'}, 403);
  const programmes = officer
    ? (await db.prepare(`SELECT ${columns} FROM programmes ORDER BY start_date DESC,name`).all()).results
    : [];
  const requested = url.searchParams.get('programme');
  const programme = officer
    ? (requested === null ? programmes[0] : programmes.find(item => item.id === requested))
    : await db.prepare('SELECT p.id,p.name,p.start_date,p.end_date FROM enrolments e JOIN programmes p ON p.id=e.programme_id WHERE e.user_id=?').bind(account.id).first();
  if (officer && requested !== null && !programme) return result({detail: 'Programme unavailable.'}, 404);

  if (saving) {
    if (!programme || requested === null) return result({detail: 'Choose a programme before publishing.'}, 422);
    const input = await service.readBody(req);
    if (!input || typeof input !== 'object' || Array.isArray(input)) return result({detail: 'Review the programme guide before publishing.'}, 422);
    const {version, details, materials, certificate} = input;
    const invalidDetails = !details || typeof details !== 'object' || Array.isArray(details) ||
      Object.entries(details).some(([key, value]) => !Object.hasOwn(programmeGuideFields, key) || !cleanString(value, 1500));
    const invalidMaterials = !Array.isArray(materials) || materials.length > 30 || materials.some(item =>
      !item || !validDate(item.day) || !cleanString(item.title, 150) || !item.title.trim() ||
      !programmeMaterialTypes.includes(item.type) || !guideHttpsLink(item.url));
    if (!Number.isSafeInteger(version) || version < 0 || invalidDetails || invalidMaterials ||
        (certificate !== '' && !guideHttpsLink(certificate))) {
      return result({detail: 'Review the dates, titles, and HTTPS links. A programme can have up to 30 materials.'}, 422);
    }
    const payload = JSON.stringify({details, materials, certificate});
    const statement = version
      ? db.prepare('UPDATE programme_guides SET payload=?,version=version+1 WHERE programme_id=? AND version=?').bind(payload, programme.id, version)
      : db.prepare('INSERT OR IGNORE INTO programme_guides(programme_id,payload) VALUES(?,?)').bind(programme.id, payload);
    if (!(await statement.run()).meta.changes) return result({detail: 'Another officer updated this programme. Reopen the guide before publishing.'}, 409);
    return result({version: version + 1});
  }

  const guide = programme ? await db.prepare('SELECT payload,version FROM programme_guides WHERE programme_id=?').bind(programme.id).first() : null;
  const faculty = programme ? (await db.prepare("SELECT title,faculty,date FROM programme_sessions WHERE programme_id=? AND TRIM(faculty)<>'' ORDER BY date,title").bind(programme.id).all()).results : [];
  const stay = officer ? null : await db.prepare('SELECT guest_id,room,building,check_in,check_out FROM stays WHERE user_id=?').bind(account.id).first();
  return result({programme, programmes, faculty, stay, fields: programmeGuideFields, materialTypes: programmeMaterialTypes,
    version: guide?.version ?? 0, ...(guide ? JSON.parse(guide.payload) : {details: {}, materials: [], certificate: ''})});
}
