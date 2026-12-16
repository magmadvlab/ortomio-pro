import { randomBytes } from 'node:crypto'

// Pagina isolata, senza analytics o script esterni. Il frammento non viene inviato nei log HTTP.
export function GET() {
  const nonce = randomBytes(18).toString('base64')
  return new Response(`<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Registro condiviso · OrtoMio</title>
<style nonce="${nonce}">
body{font:1rem/1.6 system-ui;background:#f4f7f3;color:#19352a;margin:0;padding:1.5rem}
main{max-width:31rem;margin:10vh auto;padding:clamp(1rem,5vw,2.5rem);border:1px solid #dfe5dc;border-radius:1rem;background:white}
h1{line-height:1.2;font-size:1.7rem}button{font:inherit;font-weight:600;background:#08634b;color:white;border:0;border-radius:.5rem;padding:.7rem 1rem;margin:.25rem;cursor:pointer}
</style></head><body><main><strong>OrtoMio Agricoltura</strong><h1>Registro fitosanitario</h1>
<p id="info">Per consultare il registro apri il link completo ricevuto dal titolare e abilita JavaScript.</p>
<form hidden method="post" action="/api/quaderno/shared">
<input type="hidden" name="token" autocomplete="off">
<button name="format" value="pdf">PDF</button><button name="format" value="csv">CSV</button><button name="format" value="json">JSON</button>
</form>
<script nonce="${nonce}">
const info=document.querySelector('#info')
const instructions=info.textContent
const form=document.querySelector('form')
const input=document.querySelector('input')
function useLink(){
  const token=location.hash.slice(1)
  const valid=/^[a-zA-Z0-9_-]{43}$/.test(token)
  input.value=valid?token:''
  form.hidden=!valid
  info.textContent=valid?'Scarica i trattamenti condivisi dal titolare. Ogni download viene registrato.':instructions
  history.replaceState(null,'',location.pathname)
}
window.addEventListener('hashchange',useLink)
useLink()
</script></main></body></html>`, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  } })
}
