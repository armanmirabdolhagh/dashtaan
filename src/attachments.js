// On-device attachment BLOB storage for the Test/Doctor archive (added 2026-08-07, moved to OPFS
// 2026-09-06 — see docs/SECURITY_AND_STORAGE.md §1 (Storage) section).
//
// Originally every attachment was a base64 data URL sitting inside the SAME IndexedDB object store
// as the main profile blob (storage.js's `store`), under the dedicated 'attachments' key. That
// picked up two costs the 2026-09-05 mirror fix (excluding 'attachments' from the localStorage
// mirror) only partly addressed: (1) base64 carries a permanent ~33% size overhead over the raw
// file, and (2) IndexedDB and localStorage typically share ONE per-origin storage bucket, so a
// growing attachments map was still competing with her actual cycle history for the same quota,
// just without the mirror-specific corruption risk.
//
// Fix: attachment BINARY content now lives in the Origin Private File System (OPFS,
// `navigator.storage.getDirectory()`) when available — real binary storage, no base64 inflation,
// and (on Chromium, this app's primary target per AGENTS.md) its own storage accounting separate
// from the general origin bucket. `storage.js`'s 'attachments' key now holds METADATA ONLY for
// OPFS-backed entries: {name, mime, size, addedAt, opfs:true} — no `dataUrl`. The binary sits in
// one file per attachment id under an OPFS directory.
//
// FEATURE-DETECTED FALLBACK, not an OPFS-only path: `navigator.storage.getDirectory` is
// Chromium-broad but historically lagged on Safari and is unverified across the WebView variants
// this app's own users run (AGENTS.md: low-end Android, sometimes old WebViews). Any environment
// without it falls straight back to the ORIGINAL base64-in-IndexedDB behavior byte-for-byte
// (`opfs:false`, `dataUrl` present on the metadata record) — same "fails closed to the known-good
// path" posture as `hijri.isAvailable()` and the postpartum day-cap-skip logic AGENTS.md documents
// elsewhere. A write that starts down the OPFS path and throws partway also falls back to base64
// for that one file, rather than losing it.
//
// MIGRATION DECISION (2026-09-06, deliberate): existing base64 attachments
// from before this change are LEFT AS-IS — read transparently (an entry with no `opfs` flag is
// treated as base64-resident, exactly like before) — rather than bulk-migrated into OPFS on load.
// Only NEW attachments (`addAttachment` from here on) go to OPFS. Reasoning: a bulk migration of
// binary content on every app load is a heavier, riskier background operation than the 2026-09-05
// mirror-key-deletion precedent it was compared against (deleting a stale localStorage key is far
// cheaper and lower-risk than re-writing N files through OPFS on someone's low-end phone on every
// boot), and getting it wrong risks corrupting or losing an existing lab-result photo — a worse
// outcome than "some old attachments keep their small, already-accepted base64 overhead forever".
// This is a known, explicit limitation, not an oversight: an old attachment never moves to OPFS
// unless re-uploaded.
//
// Backup/export shape is UNCHANGED (see docs/EXPORT_SCHEMA.md): the exported/imported JSON still
// carries `attachments: {id: {name,mime,size,dataUrl,addedAt}}` for every entry, OPFS-backed or
// not — `loadAttachmentsForExport()` reads each OPFS file back into a data URL at export time
// (never stored that way persistently), and `saveAttachmentsMap()` (the import path) writes
// incoming dataUrls straight back into metadata-only + OPFS storage when OPFS is available, so a
// restored backup ends up OPFS-resident on a build that supports it.
import { store } from './storage.js';

const ATTACHMENTS_KEY='attachments';
const OPFS_DIR_NAME='attachments';
// ~8MB raw file; base64 inflates the stored size further. A hard ceiling here keeps one huge photo
// from silently ballooning storage usage or blocking the UI thread during FileReader encoding.
const MAX_ATTACHMENT_BYTES=8_000_000;

function opfsAvailable(){
  try{ return !!(typeof navigator!=='undefined' && navigator.storage && typeof navigator.storage.getDirectory==='function'); }
  catch{ return false; }
}

async function opfsDir({create=true}={}){
  const root=await navigator.storage.getDirectory();
  return root.getDirectoryHandle(OPFS_DIR_NAME,{create});
}

async function opfsWriteFile(id, blobLike){
  const dir=await opfsDir({create:true});
  const handle=await dir.getFileHandle(id,{create:true});
  const writable=await handle.createWritable();
  try{ await writable.write(blobLike); } finally{ await writable.close(); }
}

async function opfsReadFile(id){
  const dir=await opfsDir({create:false});
  const handle=await dir.getFileHandle(id);
  return handle.getFile(); // a File (Blob) — no data touches this module's own memory as base64
}

async function opfsDeleteFile(id){
  try{
    const dir=await opfsDir({create:false});
    await dir.removeEntry(id);
  }catch{ /* already gone, or dir never existed — either way the file is not there */ }
}

// Deletes the ENTIRE attachments directory. Used by wipeAll(): OPFS is a storage substrate outside
// storage.js's IndexedDB object store, so store.clear() never reaches it — a wipe that leaves a readable
// lab-result photo in OPFS is a security failure under this app's threat model, not a cosmetic one.
async function wipeAttachmentFiles(){
  if(!opfsAvailable()) return;
  try{
    const root=await navigator.storage.getDirectory();
    await root.removeEntry(OPFS_DIR_NAME,{recursive:true});
  }catch{ /* never existed, or already gone */ }
}

function readFileAsDataUrl(file){
  return new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=()=>resolve(r.result);
    r.onerror=()=>reject(r.error||new Error('file read failed'));
    r.readAsDataURL(file);
  });
}

// No Buffer here on purpose — src/ is browser-only (AGENTS.md), and Buffer doesn't exist there.
// btoa/atob (already used by pushRelay.js) are the portable primitive both a real browser and
// node:test provide.
function arrayBufferToBase64(buf){
  const bytes=new Uint8Array(buf);
  let binary='';
  for(let i=0;i<bytes.length;i++) binary+=String.fromCharCode(bytes[i]);
  return btoa(binary);
}
function base64ToUint8Array(b64){
  const binary=atob(b64);
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
  return bytes;
}

// Reads a Blob/File back into a data URL. Prefers FileReader (works for real Blobs everywhere this
// app runs); node:test has no FileReader, so an arrayBuffer+base64 fallback backs the OPFS mock
// used by the test suite (see test/attachments-opfs.test.js).
async function blobToDataUrl(blob, mime){
  if(typeof FileReader!=='undefined') return readFileAsDataUrl(blob);
  const b64=arrayBufferToBase64(await blob.arrayBuffer());
  return `data:${mime||blob.type||'application/octet-stream'};base64,${b64}`;
}

function dataUrlToBlob(dataUrl){
  const comma=dataUrl.indexOf(',');
  const header=dataUrl.slice(0,comma);
  const b64=dataUrl.slice(comma+1);
  const mimeMatch=/data:(.*);base64/.exec(header);
  const mime=mimeMatch?mimeMatch[1]:'application/octet-stream';
  const bytes=base64ToUint8Array(b64);
  return new Blob([bytes],{type:mime});
}

async function loadAttachments(){
  const raw=await store.get(ATTACHMENTS_KEY);
  return (raw&&typeof raw==='object')?raw:{};
}

async function saveAttachmentsMap(map){
  await store.set(map, ATTACHMENTS_KEY);
}

// Stores `file`, returns the new attachment's id (a foreign key callers stash on the test/visit
// record). Throws on an oversized file — callers should catch and surface a toast rather than let
// a huge file silently blow past MAX_ATTACHMENT_BYTES.
async function addAttachment(file){
  if(!file) throw new Error('no file');
  if(file.size>MAX_ATTACHMENT_BYTES) throw new Error('file too large');
  const id=Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  const meta={name:file.name||'', mime:file.type||'application/octet-stream', size:file.size||0, addedAt:Date.now()};
  if(opfsAvailable()){
    try{
      await opfsWriteFile(id, file);
      meta.opfs=true;
    }catch{
      // OPFS present but this write failed (quota, permission, transient error) — fall back to the
      // original base64-in-IndexedDB path for this one file rather than losing it.
      meta.opfs=false;
      meta.dataUrl=await blobToDataUrl(file, meta.mime);
    }
  }else{
    meta.opfs=false;
    meta.dataUrl=await blobToDataUrl(file, meta.mime);
  }
  const map=await loadAttachments();
  map[id]=meta;
  await saveAttachmentsMap(map);
  return id;
}

// Materializes one attachment's data URL for display/download, reading the OPFS file back in for
// an OPFS-backed entry and returning the stored value directly for a base64-resident one (current
// behavior, and every pre-2026-09-06 attachment forever, per the migration decision above).
async function getAttachmentDataUrl(id){
  const map=await loadAttachments();
  const meta=map[id];
  if(!meta) return null;
  if(meta.opfs){
    try{
      const file=await opfsReadFile(id);
      return await blobToDataUrl(file, meta.mime);
    }catch{ return null; } // file missing/unreadable — surfaces as "no attachment", not a crash
  }
  return meta.dataUrl||null;
}

async function removeAttachment(id){
  if(!id) return;
  const map=await loadAttachments();
  const meta=map[id];
  if(!meta) return;
  delete map[id];
  await saveAttachmentsMap(map);
  if(meta.opfs) await opfsDeleteFile(id);
}

// Callers pass the attachment id plus the metadata record already in hand (from the attMap they
// already loaded for rendering) so this can materialize the data URL only when the download is
// actually requested, not on every render.
async function triggerDownload(id, meta){
  if(!id||!meta) return;
  const dataUrl=meta.opfs ? await getAttachmentDataUrl(id) : meta.dataUrl;
  if(!dataUrl) return;
  const a=document.createElement('a');
  a.href=dataUrl; a.download=meta.name||'attachment';
  a.click();
}

// Export-time only: returns a map with every entry carrying a real `dataUrl`, OPFS-backed or not,
// for the plaintext/encrypted backup JSON (docs/EXPORT_SCHEMA.md's shape is unchanged externally).
// Never stores the materialized dataUrls back — this is read-only reconstruction for the file
// about to be written.
async function loadAttachmentsForExport(){
  const map=await loadAttachments();
  const out={};
  for(const [id,meta] of Object.entries(map)){
    if(meta.opfs){
      const dataUrl=await getAttachmentDataUrl(id);
      out[id]=dataUrl ? {name:meta.name,mime:meta.mime,size:meta.size,addedAt:meta.addedAt,dataUrl} : null;
      if(out[id]==null) delete out[id]; // file vanished from OPFS somehow — don't export a broken stub
    }else{
      out[id]=meta;
    }
  }
  return out;
}

// Import-time: takes a plain {id: {..., dataUrl}} map from a backup file and writes each entry
// into OPFS-backed storage when available (metadata + binary file), else keeps the base64 shape —
// same feature-detected choice `addAttachment` makes for a freshly-picked file. Returns the
// metadata-only map suitable for saveAttachmentsMap().
async function materializeImportedAttachments(fileAttachments){
  const out={};
  for(const [id,entry] of Object.entries(fileAttachments||{})){
    if(!entry||typeof entry!=='object'){ continue; }
    // No dataUrl at all: already metadata-only (an entry from an export that read it back from
    // OPFS but the file has since gone missing, or a plain fixture) — pass through unchanged
    // rather than inventing extra fields, so a backup carrying exactly the pre-OPFS shape still
    // round-trips byte-for-byte when OPFS isn't in play.
    if(!entry.dataUrl){ out[id]=entry; continue; }
    if(opfsAvailable()){
      try{
        await opfsWriteFile(id, dataUrlToBlob(entry.dataUrl));
        const {name,mime,size,addedAt}=entry;
        out[id]={name,mime,size,addedAt,opfs:true};
        continue;
      }catch{ /* fall through to base64-resident below */ }
    }
    out[id]=entry; // OPFS unavailable/failed: keep the original base64 shape, exactly as before
  }
  return out;
}

export {
  loadAttachments, saveAttachmentsMap, addAttachment, removeAttachment, triggerDownload,
  getAttachmentDataUrl, loadAttachmentsForExport, materializeImportedAttachments,
  wipeAttachmentFiles, opfsAvailable, MAX_ATTACHMENT_BYTES,
  opfsDeleteFile as deleteAttachmentFile,
};
