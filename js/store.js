// Data layer: Firebase Firestore (shared, live) or localStorage (demo mode).
import { firebaseConfig } from './config.js';

export const COLS = ['watches', 'reviews'];
const isPreview = ['localhost', '127.0.0.1'].includes(location.hostname) || location.hostname.endsWith('.local') || /^192\.168\./.test(location.hostname);
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';
const emptyData = () => ({ settings: {}, ...Object.fromEntries(COLS.map(c => [c, {}])) });

export const firebaseReady = () =>
  !!firebaseConfig?.apiKey && !firebaseConfig.apiKey.startsWith('PASTE') && !!firebaseConfig.projectId;

// ───────── Local (this device only) ─────────
class LocalStore {
  constructor() {
    this.mode = 'local';
    this.key = 'xmas-sb-local';
    this.listeners = new Set();
    this.data = this.load();
    window.addEventListener('storage', e => {
      if (e.key === this.key) { this.data = this.load(); this.emit(); }
    });
  }
  load() {
    try { return { ...emptyData(), ...JSON.parse(localStorage.getItem(this.key) || '{}') }; }
    catch { return emptyData(); }
  }
  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* storage full or blocked */ }
    this.emit();
  }
  emit() { for (const l of this.listeners) l(this.data); }
  async connect() { return true; }
  async exists() { return true; }
  async create() { return true; }
  subscribe(cb) { this.listeners.add(cb); cb(this.data); return () => this.listeners.delete(cb); }
  async put(col, id, doc) { this.data[col] = { ...this.data[col], [id]: doc }; this.save(); }
  async del(col, id) { const c = { ...this.data[col] }; delete c[id]; this.data[col] = c; this.save(); }
  async updateSettings(patch) { this.data.settings = deepMerge(this.data.settings || {}, patch); this.save(); }
  async clear(cols) { for (const c of cols) this.data[c] = {}; this.save(); }
}

// ───────── Firebase (shared between phones) ─────────
class FirebaseStore {
  constructor() {
    this.mode = 'firebase';
    this.listeners = new Set();
    this.data = emptyData();
    this.unsubs = [];
  }
  async connect(code) {
    if (!this.db) {
      const [{ initializeApp }, fs] = await Promise.all([
        import(`${SDK}/firebase-app.js`),
        import(`${SDK}/firebase-firestore.js`),
      ]);
      this.fs = fs;
      const app = initializeApp(firebaseConfig);
      try {
        this.db = fs.initializeFirestore(app, {
          localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
        });
      } catch {
        this.db = fs.getFirestore(app);
      }
    }
    this.code = code;
    return true;
  }
  // Fresh start (1 Dec 2026): scoreboards live under new ids, so all old scores are left behind.
  // Testing on this computer (localhost) uses its own separate scoreboards.
  get docId() { return (isPreview ? 'preview-' : 'v2-') + this.code; }
  familyRef() { return this.fs.doc(this.db, 'families', this.docId); }
  async exists() {
    const snap = await this.fs.getDoc(this.familyRef());
    return snap.exists();
  }
  async create() {
    await this.fs.setDoc(this.familyRef(), { createdAt: Date.now(), settings: {} }, { merge: true });
  }
  subscribe(cb) {
    this.listeners.add(cb);
    if (!this.unsubs.length) {
      const fs = this.fs;
      this.unsubs.push(fs.onSnapshot(this.familyRef(), snap => {
        this.data = { ...this.data, settings: snap.data()?.settings || {} };
        this.emit();
      }));
      for (const col of COLS) {
        this.unsubs.push(fs.onSnapshot(fs.collection(this.db, 'families', this.docId, col), snap => {
          const c = {};
          snap.forEach(d => { c[d.id] = d.data(); });
          this.data = { ...this.data, [col]: c };
          this.emit();
        }));
      }
    }
    cb(this.data);
    return () => this.listeners.delete(cb);
  }
  emit() { for (const l of this.listeners) l(this.data); }
  ref(col, id) { return this.fs.doc(this.db, 'families', this.docId, col, id); }
  async put(col, id, doc) { await this.fs.setDoc(this.ref(col, id), doc); }
  async del(col, id) { await this.fs.deleteDoc(this.ref(col, id)); }
  async updateSettings(patch) { await this.fs.setDoc(this.familyRef(), { settings: patch }, { merge: true }); }
  async clear(cols) {
    const ids = cols.flatMap(c => Object.keys(this.data[c] || {}).map(id => [c, id]));
    for (let i = 0; i < ids.length; i += 400) {
      const b = this.fs.writeBatch(this.db);
      for (const [c, id] of ids.slice(i, i + 400)) b.delete(this.ref(c, id));
      await b.commit();
    }
  }
}

function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? deepMerge(a?.[k] || {}, v) : v;
  }
  return out;
}

export function createStore() {
  return firebaseReady() ? new FirebaseStore() : new LocalStore();
}
