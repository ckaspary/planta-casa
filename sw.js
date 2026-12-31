// Abre os arquivos criptografados dentro do navegador, só depois do código certo. Sem a chave, deixa passar para a tela do código.
const B = new URL(self.registration.scope).pathname, BANCO = 'planta:' + B, SALVA = /^\/projetos\/[\w-]+\/export\/(escolhas|ocultos|prioritarios|meus)\.json$/;
const banco = () => new Promise((ok, no) => { const r = indexedDB.open(BANCO, 1); r.onupgradeneeded = () => r.result.createObjectStore('d'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const usa = async (modo, f) => { const b = await banco(); try { return await new Promise((ok, no) => { const r = f(b.transaction('d', modo).objectStore('d')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } finally { b.close(); } };
const abre = async (k, buf) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
let lista = null;
async function manifesto(k, novo) { if (lista && !novo) return lista; const r = await fetch(B + 'manifesto.bin', { cache: 'no-store' }); if (!r.ok) throw new Error('sem lista'); return lista = JSON.parse(new TextDecoder().decode(await abre(k, await r.arrayBuffer()))); }
async function arquivo(k, m, path) { const a = m.arquivos[path]; if (!a) return null; const r = await fetch(B + 'c/' + a.n); if (!r.ok) return new Response('', { status: 502 }); let c = await abre(k, await r.arrayBuffer()); if (a.z) c = await new Response(new Blob([c]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return new Response(c, { headers: { 'Content-Type': a.t, 'Last-Modified': m.versao } }); }
async function responde(req, path) {
  const nav = req.mode === 'navigate', porta = () => fetch(B + 'index.html', { cache: 'no-store' }), k = await usa('readonly', s => s.get('chave')).catch(() => null); if (!k) return nav ? porta() : fetch(req);
  if (path === '/save') { const q = new URL(req.url).searchParams, onde = `/projetos/${q.get('p')}/export/${q.get('name')}`; if (!SALVA.test(onde)) return new Response('', { status: 400 }); const t = await req.text(); await usa('readwrite', s => s.put(t, onde)); return new Response('ok'); }
  let m; try { m = await manifesto(k, nav); } catch (e) { if (nav) { if (e.name === 'OperationError') await usa('readwrite', s => s.delete('chave')); return porta(); } return new Response('', { status: 503 }); }   // código trocado: pede de novo
  if (req.method === 'HEAD') { const r = await fetch(B + 'versao.json', { cache: 'no-store' }); return new Response(null, { headers: { 'Last-Modified': r.ok ? await r.json() : m.versao } }); }
  if (path === '/') path = '/index.html'; if (SALVA.test(path)) { const t = await usa('readonly', s => s.get(path)); if (t != null) return new Response(t, { headers: { 'Content-Type': 'application/json' } }); }
  return await arquivo(k, m, path) || (nav ? Response.redirect(B, 302) : new Response('', { status: 404 }));
}
self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (u.origin !== location.origin) return; let p = decodeURIComponent(u.pathname); if (p.startsWith(B)) p = '/' + p.slice(B.length); if (['/manifesto.bin', '/versao.json', '/sw.js'].includes(p) || p.startsWith('/c/')) return; e.respondWith(responde(e.request, p)); });
