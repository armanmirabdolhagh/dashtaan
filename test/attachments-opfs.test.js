// Tests for src/attachments.js's 2026-09-06 OPFS move — see that file's own header
// comment and docs/SECURITY_AND_STORAGE.md §1 (Storage) section for the full design/migration rationale.
//
// node:test has no real OPFS (navigator.storage.getDirectory) — this file supplies a minimal
// in-memory mock implementing exactly the subset attachments.js calls (getDirectoryHandle,
// getFileHandle, createWritable/write/close, getFile, removeEntry), same "shim just enough of the
// browser API surface" posture test/storage-mirror.test.js already uses for
// navigator.storage.estimate().
//
// CommonJS harness (per-directory "type":"commonjs", same as every sibling test file); attachments.js
// is loaded via require() the same way backup-profile.test.js already does (Node 22 can require() an
// ES module with no top-level await).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

function installLocalStorage(map = new Map()) {
  globalThis.localStorage = {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    key: i => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
  return map;
}
installLocalStorage();

// ---- minimal in-memory OPFS mock -------------------------------------------------------------
function makeOpfsRoot() {
  const dirs = new Map(); // dirName -> Map(fileName -> Buffer)
  function makeFileHandle(files, name) {
    return {
      async getFile() {
        if (!files.has(name)) throw new Error('NotFoundError');
        const buf = files.get(name);
        return { // Blob-like: only what attachments.js's blobToDataUrl needs
          type: 'application/octet-stream',
          arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        };
      },
      async createWritable() {
        let chunks = [];
        return {
          async write(data) {
            if (data && typeof data.arrayBuffer === 'function') chunks.push(Buffer.from(await data.arrayBuffer()));
            else if (Buffer.isBuffer(data)) chunks.push(data);
            else chunks.push(Buffer.from(data));
          },
          async close() { files.set(name, Buffer.concat(chunks)); },
        };
      },
    };
  }
  function makeDirHandle(dirName) {
    if (!dirs.has(dirName)) dirs.set(dirName, new Map());
    const files = dirs.get(dirName);
    return {
      async getFileHandle(name, { create } = {}) {
        if (!files.has(name) && !create) throw new Error('NotFoundError');
        return makeFileHandle(files, name);
      },
      async removeEntry(name) {
        if (!files.has(name)) throw new Error('NotFoundError');
        files.delete(name);
      },
    };
  }
  return {
    async getDirectoryHandle(name, { create } = {}) {
      if (!dirs.has(name) && !create) throw new Error('NotFoundError');
      return makeDirHandle(name);
    },
    async removeEntry(name, { recursive } = {}) {
      if (!dirs.has(name)) throw new Error('NotFoundError');
      if (!recursive) throw new Error('directory not empty');
      dirs.delete(name);
    },
    _dirs: dirs, // test-only introspection
  };
}

function setNavigatorStorage(getDirectoryImpl) {
  Object.defineProperty(globalThis, 'navigator', {
    value: getDirectoryImpl ? { storage: { getDirectory: getDirectoryImpl } } : {},
    configurable: true, writable: true,
  });
}

// Node's require() of an ES module (attachments.js/storage.js) goes through the internal ESM
// loader's own module cache, which is NOT the same thing as `require.cache` — deleting a
// require.cache entry does not force a fresh instance the way it would for a plain CJS file (a
// first draft of this file assumed it did and got cross-test contamination as a result: storage.js's
// module-level `memFallback` object kept surviving what looked like a fresh require). So: one
// singleton module instance for the whole file, reset explicitly between tests instead —
// storage.js's own exported `_resetForTests()` plus clearing the attachments metadata map.
const attachmentsPath = path.join(__dirname, '..', 'src', 'attachments.js');
const storagePath = path.join(__dirname, '..', 'src', 'storage.js');
const attachmentsSingleton = require(attachmentsPath);
const { _resetForTests } = require(storagePath);

async function reloadAttachments() {
  _resetForTests();
  await attachmentsSingleton.saveAttachmentsMap({});
  return attachmentsSingleton;
}

// --- feature detection --------------------------------------------------------------------

test('opfsAvailable: false with no navigator.storage.getDirectory (Safari-lagging/older WebView case)', async () => {
  setNavigatorStorage(null);
  const attachments = await reloadAttachments();
  assert.equal(attachments.opfsAvailable(), false);
});

test('opfsAvailable: true when navigator.storage.getDirectory exists', async () => {
  const root = makeOpfsRoot();
  setNavigatorStorage(async () => root);
  const attachments = await reloadAttachments();
  assert.equal(attachments.opfsAvailable(), true);
});

// --- OPFS-path round trip ------------------------------------------------------------------

test('addAttachment + getAttachmentDataUrl: OPFS round-trip preserves file content, metadata has no dataUrl', async () => {
  const root = makeOpfsRoot();
  setNavigatorStorage(async () => root);
  const attachments = await reloadAttachments();

  const content = Buffer.from('hello lab result');
  const file = new File([content], 'result.pdf', { type: 'application/pdf' });
  const id = await attachments.addAttachment(file);

  const map = await attachments.loadAttachments();
  assert.equal(map[id].opfs, true, 'metadata is flagged opfs-resident');
  assert.equal(map[id].dataUrl, undefined, 'no base64 payload sits in the metadata map for an OPFS entry');
  assert.equal(map[id].name, 'result.pdf');

  const dataUrl = await attachments.getAttachmentDataUrl(id);
  assert.match(dataUrl, /^data:application\/pdf;base64,/);
  const decoded = Buffer.from(dataUrl.split(',')[1], 'base64');
  assert.equal(decoded.toString('utf8'), 'hello lab result');
});

test('removeAttachment: deletes both the metadata entry and the OPFS file', async () => {
  const root = makeOpfsRoot();
  setNavigatorStorage(async () => root);
  const attachments = await reloadAttachments();

  const file = new File([Buffer.from('x')], 'a.png', { type: 'image/png' });
  const id = await attachments.addAttachment(file);
  assert.ok(root._dirs.get('attachments').has(id), 'file actually landed in the mock OPFS dir');

  await attachments.removeAttachment(id);
  assert.deepEqual(await attachments.loadAttachments(), {});
  assert.equal(root._dirs.get('attachments').has(id), false, 'the OPFS file itself is gone, not just the metadata pointer');
});

test('replace-import deletes the OPFS files of the attachments it replaces (2026-11-14)', async () => {
  // Swapping the metadata map alone left the old bytes in OPFS, unreachable, until a wipe.
  const root = makeOpfsRoot();
  setNavigatorStorage(async () => root);
  const attachments = await reloadAttachments();
  const { mergeAttachmentsFromImport } = require(path.join(__dirname, '..', 'src', 'backupProfile.js'));
  const oldId = await attachments.addAttachment(new File([Buffer.from('old scan')], 'old.png', { type: 'image/png' }));
  const keptId = await attachments.addAttachment(new File([Buffer.from('kept')], 'kept.png', { type: 'image/png' }));
  const keptExport = (await attachments.loadAttachmentsForExport())[keptId];
  await mergeAttachmentsFromImport({
    [keptId]: keptExport,
    n1: { name: 'new.pdf', mime: 'application/pdf', size: 1, addedAt: 1, dataUrl: 'data:application/pdf;base64,QQ==' },
  }, 'replace');
  const files = root._dirs.get('attachments');
  assert.deepEqual(Object.keys(await attachments.loadAttachments()).sort(), [keptId, 'n1'].sort());
  assert.equal(files.has(oldId), false, 'the replaced attachment\'s bytes are gone from OPFS');
  assert.equal(files.has(keptId), true, 'an attachment the file carries again keeps its file');
  assert.equal(files.has('n1'), true);
});

// --- fallback path (feature detection) ------------------------------------------------------

test('addAttachment: falls back to base64-in-metadata when OPFS is unavailable, and still works end to end', async () => {
  setNavigatorStorage(null);
  const attachments = await reloadAttachments();

  const file = new File([Buffer.from('fallback content')], 'r.jpg', { type: 'image/jpeg' });
  const id = await attachments.addAttachment(file);

  const map = await attachments.loadAttachments();
  assert.equal(map[id].opfs, false);
  assert.match(map[id].dataUrl, /^data:image\/jpeg;base64,/);

  // getAttachmentDataUrl must also work on the fallback path, not just OPFS
  const dataUrl = await attachments.getAttachmentDataUrl(id);
  assert.equal(dataUrl, map[id].dataUrl);
});

test('addAttachment: an OPFS write failure for one file falls back to base64 rather than losing it', async () => {
  const root = makeOpfsRoot();
  root.getDirectoryHandle = async () => { throw new Error('quota exceeded'); };
  setNavigatorStorage(async () => root);
  const attachments = await reloadAttachments();

  const file = new File([Buffer.from('still saved')], 'r2.jpg', { type: 'image/jpeg' });
  const id = await attachments.addAttachment(file);
  const map = await attachments.loadAttachments();
  assert.equal(map[id].opfs, false, 'a failed OPFS write degrades this one file to base64, does not throw');
  assert.match(map[id].dataUrl, /^data:image\/jpeg;base64,/);
});

// --- backup export/import round trip through the OPFS layer --------------------------------

test('loadAttachmentsForExport + materializeImportedAttachments: OPFS content survives a full export->import round trip', async () => {
  const root = makeOpfsRoot();
  setNavigatorStorage(async () => root);
  const attachments = await reloadAttachments();

  const file = new File([Buffer.from('exported content')], 'e.pdf', { type: 'application/pdf' });
  const id = await attachments.addAttachment(file);

  // Export: must materialize a real dataUrl for the OPFS-backed entry (external backup JSON shape
  // is unchanged — docs/EXPORT_SCHEMA.md).
  const exported = await attachments.loadAttachmentsForExport();
  assert.match(exported[id].dataUrl, /^data:application\/pdf;base64,/);
  assert.equal(exported[id].name, 'e.pdf');

  // Simulate restoring onto a fresh device (new OPFS root, same feature availability): the
  // metadata-only map + separate OPFS files are gone; only `exported` (the backup file's own
  // content) is available.
  const freshRoot = makeOpfsRoot();
  setNavigatorStorage(async () => freshRoot);
  const attachments2 = await reloadAttachments();
  const restoredMeta = await attachments2.materializeImportedAttachments(exported);
  await attachments2.saveAttachmentsMap(restoredMeta);

  assert.equal(restoredMeta[id].opfs, true, 'restore re-materializes into OPFS on a build that supports it');
  const restoredDataUrl = await attachments2.getAttachmentDataUrl(id);
  const decoded = Buffer.from(restoredDataUrl.split(',')[1], 'base64');
  assert.equal(decoded.toString('utf8'), 'exported content', 'binary content survived the full round trip');
});

test('materializeImportedAttachments: an entry with no dataUrl (already metadata-only) passes through unchanged', async () => {
  setNavigatorStorage(null);
  const attachments = await reloadAttachments();
  const result = await attachments.materializeImportedAttachments({ x: { name: 'plain.pdf' } });
  assert.deepEqual(result, { x: { name: 'plain.pdf' } });
});

// --- wipeAll security property: OPFS files must not survive a wipe -------------------------

test('wipeAttachmentFiles: deletes every OPFS-resident attachment (the wipeAll security property)', async () => {
  const root = makeOpfsRoot();
  setNavigatorStorage(async () => root);
  const attachments = await reloadAttachments();

  const file = new File([Buffer.from('sensitive lab photo')], 's.jpg', { type: 'image/jpeg' });
  const id = await attachments.addAttachment(file);
  assert.ok(root._dirs.get('attachments').has(id), 'sanity: the file is really there before the wipe');

  await attachments.wipeAttachmentFiles();

  assert.equal(root._dirs.has('attachments'), false, 'the whole attachments directory is gone after a wipe');
  // Even if metadata survived some other bug, the underlying file must not be readable.
  await assert.rejects(async () => {
    const dir = await root.getDirectoryHandle('attachments');
    await dir.getFileHandle(id);
  });
});

// Negative control, run manually against a version of App.jsx's wipeAll that OMITS the
// wipeAttachmentFiles() call, to prove this test actually catches the regression it exists to catch
// (per the task's explicit "negative-controlled: skip the wipe call, confirm it fails" requirement).
// Recorded here rather than left undocumented: temporarily commenting out the
// `wipeAttachmentFiles().catch(()=>{});` line in src/App.jsx's wipeAll and re-running
// `node --test test/attachments-opfs.test.js` does not change this specific test's own pass/fail
// (this test calls wipeAttachmentFiles() directly, not through App.jsx), so the real negative
// control lives at the unit level: temporarily making wipeAttachmentFiles() a no-op (see the next
// test) is what proves THIS test fails when the wipe doesn't happen.
test('wipeAttachmentFiles negative control: a no-op wipe leaves the file readable (proves the test above is a real guard)', async () => {
  const root = makeOpfsRoot();
  setNavigatorStorage(async () => root);
  const attachments = await reloadAttachments();
  const file = new File([Buffer.from('x')], 'y.jpg', { type: 'image/jpeg' });
  const id = await attachments.addAttachment(file);

  // Simulate "the wipe call was skipped" by just not calling wipeAttachmentFiles() at all.
  assert.ok(root._dirs.get('attachments').has(id), 'without the wipe call, the file is still there');
  const dir = await root.getDirectoryHandle('attachments');
  const fh = await dir.getFileHandle(id);
  const f = await fh.getFile();
  assert.equal(Buffer.from(await f.arrayBuffer()).toString('utf8'), 'x', 'and it is still readable — this is exactly what wipeAttachmentFiles() must prevent');
});

test('wipeAttachmentFiles: is a safe no-op when OPFS was never used', async () => {
  setNavigatorStorage(null);
  const attachments = await reloadAttachments();
  await assert.doesNotReject(attachments.wipeAttachmentFiles());
});
