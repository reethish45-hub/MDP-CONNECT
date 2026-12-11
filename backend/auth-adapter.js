const bytesToHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const hexToBytes = hex => Uint8Array.from(hex.match(/.{2}/g), pair => Number.parseInt(pair, 16));
const demoLogins = new Set(seedData.users.map(user => user.login.toLowerCase()));
const liveDatabases = new WeakSet();
const initializedDatabases = new WeakSet();
async function derivePassword(password, salt) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 },
    key,
    256
  );
  return new Uint8Array(bits);
}
async function bootstrapOfficer(db, env) {
  const email = env.MDP_OFFICER_EMAIL?.trim().toLowerCase();
  const password = env.MDP_OFFICER_PASSWORD;
  if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || demoLogins.has(email) || !password || password.length < 16 || password.length > 128) return;
  if (await first(db, 'SELECT id FROM users WHERE lower(login)=?', email)) return;
  await run(db, "INSERT OR IGNORE INTO users(id,login,name,role,password_hash) VALUES (?,?,?,'Officer',?)", Date.now(), email, 'MDP Office', await hashPassword(password));
}
async function initialize(db, env) {
  if (!db) fail(503, 'The hosted database is unavailable.');
  if (env.MDP_PREVIEW === 'off') liveDatabases.add(db);
  if (initializedDatabases.has(db)) return;
  // Worker I/O promises belong to the request that created them.
  await seed(db, env);
  await ensureExpanded(db, SERVICES);
  initializedDatabases.add(db);
}
