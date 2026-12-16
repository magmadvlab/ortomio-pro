// Only the planner's full-page navigation. Never store a user's responses,
// credentials or farm data, and never retry a write outside the signed-in app.
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      url.origin !== self.location.origin || !/^\/app\/nutrition\/?$/.test(url.pathname)) return
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
<html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OrtoMio · Piano senza connessione</title>
<style>body{font:1.1rem/1.5 system-ui;color:#153b32;max-width:32rem;margin:10vh auto;padding:1.5rem}button{background:#116448;color:white;padding:.8rem 1rem;border:0;border-radius:.5rem;font:inherit}</style>
<main><strong>OrtoMio · Quaderno di campagna</strong><h1>Connessione assente</h1>
<p>Le bozze salvate su questo dispositivo restano nel browser. Non cancellarne i dati.</p>
<p>Quando torna la rete, riapri il piano con lo stesso account per verificare gli invii e riprendere le bozze.</p>
<button type="button">Riprova adesso</button></main>
<script>
function reopen(){
  const url=new URL(location.href)
  if(url.searchParams.get('action')==='new-phyto')url.searchParams.delete('action')
  url.searchParams.set('tab','treatments')
  location.replace(url.href)
}
document.querySelector('button').onclick=reopen
addEventListener('online',reopen,{once:true})
</script></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
  'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}})))
})
