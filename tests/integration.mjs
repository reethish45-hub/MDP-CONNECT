import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
const project = new URL('../', import.meta.url);
const {default: worker} = await import(new URL('dist/server/index.js', project));

function database() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  const migrations = new URL('backend/drizzle/', project);
  const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', migrations), 'utf8'));
  for (const { tag } of journal.entries) db.exec(readFileSync(new URL(tag + '.sql', migrations), 'utf8'));
  return {
    prepare(sql) {
      const prepared = db.prepare(sql);
      const call = values => ({
        async first() { return prepared.get(...values) ?? null; },
        async all() { return { results: prepared.all(...values) }; },
        async run() { return /^\s*SELECT\b/i.test(sql) ? { results: prepared.all(...values) } : { meta: prepared.run(...values) }; }
      });
      return { bind: (...values) => call(values), ...call([]) };
    },
    async batch(queries) {
      db.exec('BEGIN');
      try {
        const results = [];
        for (const query of queries) results.push(await query.run());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}
const env = { DB: database(), MDP_PREVIEW_MUTATIONS: 'on' };
const origin = 'https://mdp.test';
function client() {
  let cookie, csrf;
  return async function request(path, body, expected = 200) {
    const response = await worker.fetch(new Request(origin + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    }), env);
    assert.equal(response.status, expected, path + ': ' + (response.status === expected ? '' : await response.clone().text()));
    const token = response.headers.get('Set-Cookie');
    if (token) cookie = token.split(';')[0];
    if (response.headers.get('Content-Type')?.startsWith('application/json')) {
      const result = await response.json();
      csrf = result.csrf ?? csrf;
      return result;
    }
    return response;
  };
}
if (process.argv.includes('--preview')) {
  const previewPort = Number(process.env.MDP_CHECK_PORT || 8314);
  const previewOrigin = 'http://localhost:' + previewPort;
  createServer(async (req, res) => {
    try {
      const headers = new Headers(Object.entries(req.headers).flatMap(([key, value]) => Array.isArray(value) ? value.map(item => [key, item]) : value ? [[key, value]] : []));
      headers.set('Host', 'localhost:' + previewPort);
      const input = new Request(previewOrigin + req.url, { method: req.method, headers, ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: req, duplex: 'half' }) });
      const output = await worker.fetch(input, env);
      for (const [name, value] of output.headers) res.setHeader(name, value);
      res.writeHead(output.status);
      res.end(Buffer.from(await output.arrayBuffer()));
    } catch (error) {
      res.writeHead(500);
      res.end(error.message);
    }
  }).listen(previewPort, '127.0.0.1', () => console.log(previewOrigin));
} else {
  for (const marker of ["key='import_v1'", "key='expanded_v2'"]) {
    const db = database();
    const originalPrepare = db.prepare;
    const gate = Promise.withResolvers();
    const held = Promise.withResolvers();
    let shouldHold = true;
    db.prepare = sql => {
      const statement = originalPrepare(sql);
      if (!shouldHold || !sql.includes(marker)) return statement;
      shouldHold = false;
      return { ...statement, bind: (...args) => {
        const query = statement.bind(...args);
        return { ...query, first: async () => {
          held.resolve();
          await gate.promise;
          return query.first();
        } };
      } };
    };
    const session = () => worker.fetch(new Request(origin + '/api/session'), { DB: db });
    const firstRequest = session();
    await held.promise;
    const secondRequest = session();
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('A second request waited on an earlier request’s initialization.')), 1500).unref());
      assert.equal((await Promise.race([secondRequest, timeout])).status, 401);
    } finally {
      gate.resolve();
    }
    assert.equal((await firstRequest).status, 401);
  }
  const guest = client(), officer = client(), other = client();
  assert.match(await (await guest('/')).text(), /Welcome to IIM Lucknow/);
  assert.match(await (await guest('/signin')).text(), /Sign in to your programme/);
  const workspace = await (await guest('/workspace')).text();
  assert.match(workspace, /id="login" hidden/);
  assert.doesNotMatch(workspace, /Continue to workspace|Existing session/);
  assert.match(workspace, /href="#class-updates" data-page="class-updates"/);
  assert.match(workspace, /href="#activity-updates" data-page="activity-updates"/);
  assert.match(workspace, /id="workspace-guide-cards"/);
  assert.match(await (await guest('/campus')).text(), /\/sections\/campus/);
  assert.match(await (await guest('/lucknow')).text(), /\/sections\/visitor-city/);
  assert.match(await (await guest('/sections/campus')).text(), /landmark-diagram/);
  const publicCity = await (await guest('/sections/visitor-city')).text();
  assert.match(publicCity, /city\/gallery.js/);
  assert.doesNotMatch(publicCity, /planner\.js|id="faculty"|function checkin/);
  assert.match(publicCity, /https:\/\/tile\.openstreetmap\.org\//);
  assert.doesNotMatch(publicCity, /Illustrative city map/);
  for (const match of publicCity.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new Script(match[1]);
  assert.equal((await guest('/sections/support', undefined, 303)).headers.get('Location'), origin + '/signin');
  await guest('/sections/city', undefined, 303);
  await guest('/api/city', undefined, 401);
  await guest('/api/programme-guide', undefined, 401);
  await guest('/api/participant/state', undefined, 401);
  await guest('/sections/portal', undefined, 303);
  await guest('/api/login', { portal: 'Officer', identifier: 'GH2401', password: 'Stay@2401' }, 401);
  await guest('/api/login', { portal: 'Guest', identifier: 'GH2401', password: 'Stay@2401' });
  const signInWithSession = await (await guest('/signin')).text();
  assert.match(signInWithSession, /<div class="login" id="login">/);
  assert.doesNotMatch(signInWithSession, /Continue to workspace|Existing session|You’re signed in/);
  await officer('/api/login', { portal: 'Officer', identifier: 'officer@example.com', password: 'Officer@2026!' });
  await other('/api/login', { portal: 'Guest', identifier: 'GH2402', password: 'Stay@2402' });
  for (const path of ['/sections/portal', '/sections/campus', '/sections/city', '/sections/support']) {
    const response = await guest(path);
    const html = await response.text();
    for (const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new Script(match[1]);
    await officer(path);
  }
  for (const path of ['/portal/app.js', '/feedback/app.js', '/city/connected.js', '/campus/map-drawing.js', '/campus/tabs.js']) new Script(await (await guest(path)).text());
  assert.match(await (await guest('/app.js')).text(), /import .*programme-tools/);
  assert.match(await (await guest('/programme-tools.js')).text(), /export async function showProgrammeTools/);
  const guestGuide = await guest('/api/programme-guide');
  assert.equal(guestGuide.stay.guest_id, 'GH2401');
  assert.deepEqual(guestGuide.programmes, []);
  const guidePath = '/api/programme-guide?programme=' + encodeURIComponent(guestGuide.programme.id);
  assert.equal((await officer(guidePath)).stay, null);
  await guest(guidePath, undefined, 403);
  const edits = {version: 0, details: {gate: 'Main gate, bring your programme confirmation'}, materials: [{day: '2026-12-05', title: 'Pre-class reading', type: 'Reading', url: 'https://example.com/reading.pdf'}], certificate: 'https://example.com/certificates'};
  await guest(guidePath, edits, 403);
  await officer(guidePath, {...edits, certificate: 'javascript:alert(1)'}, 422);
  await officer(guidePath, edits);
  await officer(guidePath, edits, 409);
  const publishedGuide = await guest('/api/programme-guide');
  assert.deepEqual(publishedGuide.details, edits.details);
  assert.deepEqual(publishedGuide.materials, edits.materials);
  assert.equal(publishedGuide.certificate, edits.certificate);
  assert.equal((await other('/api/programme-guide')).stay.guest_id, 'GH2402');
  const initial = await guest('/portal-api/dashboard');
  assert.equal(initial.user.role, 'guest');
  assert.ok(initial.schedule.length > 0);
  const session = { title: 'Verified officer schedule entry', category: 'Class', day: initial.today, starts: '11:10', ends: '12:00', place: 'MDP Centre' };
  await guest('/portal-api/schedule', session, 403);
  await officer('/portal-api/schedule', session);
  const entry=(await guest('/portal-api/dashboard')).schedule.find(item => item.title === session.title);
  assert.ok(entry);
  await officer('/portal-api/schedule', { ...session, id:entry.id, starts:'13:00', ends:'14:00', place:'Room 2' });
  const classNotice = (await guest('/portal-api/dashboard')).announcements.find(item => item.category === 'Class rescheduled' && item.title === session.title);
  assert.match(classNotice.message, /Previous:.*11:10–12:00/);
  assert.match(classNotice.message, /New:.*13:00–14:00.*Room 2/);
  await officer('/portal-api/schedule/remove', {id:entry.id,reason:'Faculty unavailable'});
  await officer('/portal-api/schedule/remove', {id:entry.id}, 404);
  const resultAfterCancellation = await guest('/portal-api/dashboard');
  assert.ok(!resultAfterCancellation.schedule.some(item => item.id === entry.id));
  assert.equal(resultAfterCancellation.announcements.filter(item => item.title === session.title && item.category === 'Class cancellation' && item.message.includes('Faculty unavailable')).length, 1);
  for (const category of ['Trip update','Sports update','Activity update']) {
    await officer('/portal-api/announcements', {title:category,category,message:'Show this to guests'}, 201);
  }
  assert.ok((await guest('/portal-api/dashboard')).announcements.some(item => item.category === 'Sports update'));
  await guest('/portal-api/announcements', {title:'Disallowed',category:'Class cancellation',message:'Guests may not post'}, 403);
  await guest('/api/officer/state', undefined, 403);
  const state = await guest('/api/participant/state');
  const survey = state.enrolment.surveys.academics;
  const rating = {area:'academics', survey_version:state.enrolment.survey_version, rating_scale:10, overall:10, ratings:survey.questions.map(()=>9)};
  await guest('/api/participant/feedback', {...rating, overall:11}, 422);
  await guest('/api/participant/feedback', rating, 201);
  const saved = (await officer('/api/officer/state')).feedback.find(entry=>entry.area==='academics' && entry.rating_scale===10);
  assert.equal(saved.overall,10);
  assert.deepEqual(saved.ratings,rating.ratings);
  assert.ok(state.areas.length >= 4);
  assert.equal(state.stay.guest_id, 'GH2401');
  const support = { area: 'accommodation', issue: 'Room cleaning needed', location: 'Guesthouse reception', priority: 'Normal', details: 'Test request' };
  const request = await guest('/api/participant/requests', support, 201);
  assert.ok((await officer('/api/officer/state')).complaints.some(item => item.id === request.id));
  assert.ok(!(await other('/api/participant/state')).complaints.some(item => item.id === request.id));
  const trip = { id: 'verified-visit', title: 'City visit', date: initial.today, time: '15:00', transport: 'Campus bus', stops: ['Bara Imambara'] };
  await guest('/api/city', { kind: 'trips', items: [trip], version: 0 }, 403);
  await officer('/api/city', { kind: 'trips', items: [trip], version: 0 });
  assert.equal((await guest('/api/city')).documents.trips.items[0].id, trip.id);
  await guest('/api/city/registration', { id: trip.id, joined: true });
  assert.deepEqual((await guest('/api/city')).registered, [trip.id]);
  assert.deepEqual((await other('/api/city')).registered, []);
  const detailed = { ...trip, id: 'timed-visit', end: '17:30', meeting: 'Chanakya reception', notes: 'Bring water', stops: [{name:'Bara Imambara',time:'15:45',note:'Main entrance'},{name:'Rumi Darwaza',time:'16:30'}] };
  await officer('/api/city', { kind: 'trips', items: [trip, { ...detailed, end: '16:00' }], version: 1 }, 422);
  await officer('/api/city', { kind: 'trips', items: [trip, detailed], version: 1 });
  assert.equal((await guest('/api/city')).documents.trips.items[1].stops[0].time, '15:45');
  for (const name of ['bara-imambara','rumi-darwaza','british-residency','ambedkar-park']) {
    const photo = await guest('/city/photos/' + name + '.jpg');
    const bytes = new Uint8Array(await photo.arrayBuffer());
    assert.ok(bytes.length > 10000 && bytes[0] === 255 && bytes[1] === 216);
  }
  for (const name of ['main-gate','pgp-block','chanakya','patanjali']) {
    const image = await guest('/campus/photos/' + name + '.jpg');
    const bytes = new Uint8Array(await image.arrayBuffer());
    assert.ok(bytes.length > 10000 && bytes[0] === 255 && bytes[1] === 216);
  }
  await guest('/api/logout', {});
  await guest('/portal-api/dashboard', undefined, 401);
  env.MDP_PREVIEW_MUTATIONS = 'off';
  await officer('/portal-api/schedule', session, 403);
  await officer('/api/city', { kind: 'trips', items: [], version: 1 }, 403);
  await officer('/api/logout', {});
  console.log('Passed unified authentication, both role views, four sections, schedule permissions, private requests, and shared city visits.');
}
