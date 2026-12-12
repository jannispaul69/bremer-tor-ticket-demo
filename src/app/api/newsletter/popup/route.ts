import { adminDb } from "@/lib/supabase/admin";
import { BTT_ACCENT } from "@/lib/mailBrand";
import { BREMER_TOR_LOGO } from "@/lib/areaLogos";

/**
 * Newsletter-Popup zum Einbinden auf den Websites der Häuser (Wix: Einstellungen > Benutzerdefinierter Code):
 *   <script src="https://<shop>/api/newsletter/popup?haus=hudson-eventloft" async></script>
 * Optionen: &verzoegerung=8 (Sekunden), &test=1 (sofort zeigen, ohne Merken).
 * Erscheint nach der Verzögerung oder wenn die Maus die Seite verlässt; nach Schließen 30 Tage Ruhe, nach Anmeldung nie wieder.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const haus = (u.searchParams.get("haus") ?? "alle").slice(0, 60);
  const delay = Math.min(120, Math.max(0, Number(u.searchParams.get("verzoegerung") ?? 8) || 0));
  const test = u.searchParams.get("test") === "1";
  // Adresse des Shops aus der Anfrage selbst (das Skript läuft auf fremden Seiten, alle URLs müssen absolut sein)
  const origin = `${req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "")}://${req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host}`;
  const absUrl = (p: string | null | undefined) => (!p ? "" : /^https?:\/\//.test(p) ? p : origin + p);
  let cfg = { haus: "alle", name: "Bremer Tor Tickets", accent: BTT_ACCENT, logo: "" as string, drink: true };
  if (haus !== "alle") {
    const { data } = await adminDb().from("areas").select("slug, name, accent, logo_url, nl_drink").eq("slug", haus).eq("active", true).maybeSingle();
    if (data) cfg = { haus: data.slug, name: data.name, accent: data.accent || BTT_ACCENT, logo: data.logo_url === BREMER_TOR_LOGO ? data.logo_url : absUrl(data.logo_url?.replace(/^(\/logos\/[a-z0-9-]+)\.webp$/, "$1.png")), drink: data.nl_drink !== false };
  }
  const conf = JSON.stringify({ ...cfg, api: `${origin}/api/newsletter/anmelden`, privacy: `${origin}/datenschutz`, delay, test }).replace(/</g, "\\u003c");
  const js = `(function(){"use strict";
var C=${conf};var K="btt-nl-"+C.haus;
try{if(!C.test){var s=JSON.parse(localStorage.getItem(K)||"null");if(s&&(s.done||Date.now()<s.until))return;}}catch(e){}
if(window.__bttNl)return;window.__bttNl=1;
var shown=false;
function save(v){try{if(!C.test)localStorage.setItem(K,JSON.stringify(v));}catch(e){}}
function show(){if(shown)return;shown=true;
var host=document.createElement("div");host.style.cssText="position:fixed;inset:0;z-index:2147483000";document.body.appendChild(host);
var r=host.attachShadow?host.attachShadow({mode:"open"}):host;
var a=C.accent;
r.innerHTML='<style>*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}'
+'.bg{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px;animation:f .25s ease}'
+'.box{position:relative;width:100%;max-width:400px;background:#141518;color:#f2f2f3;border-radius:18px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.5);animation:u .3s ease}'
+'.hd{background:#101014;padding:22px;text-align:center;border-bottom:4px solid '+a+'}.hd img{max-height:52px;max-width:220px}.hd b{font-size:18px;letter-spacing:.04em}'
+'.bd{padding:22px}h2{margin:0 0 6px;font-size:22px;line-height:1.2}p{margin:0 0 14px;color:#b4b6bd;font-size:14px;line-height:1.5}'
+'.gift{display:flex;gap:10px;align-items:center;background:rgba(255,255,255,.06);border:1px solid '+a+';border-radius:12px;padding:10px 12px;margin:0 0 14px;font-size:14px}.gift span{font-size:22px}'
+'input{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #33353b;background:#0d0e11;color:#fff;font-size:15px;margin:0 0 10px}'
+'button.go{width:100%;padding:13px;border:0;border-radius:10px;background:'+a+';color:#101014;font-weight:700;font-size:15px;cursor:pointer}'
+'.x{position:absolute;top:8px;right:10px;background:none;border:0;color:#fff;font-size:26px;cursor:pointer;line-height:1;opacity:.7}'
+'small{display:block;color:#7d8088;font-size:11px;margin-top:10px;line-height:1.4}small a{color:#9fa2a9}.hp{position:absolute;left:-5000px}'
+'.ok{text-align:center;padding:10px 0}.ok div{font-size:40px}.err{color:#f87171;font-size:13px;margin:-4px 0 10px}'
+'@keyframes f{from{opacity:0}}@keyframes u{from{transform:translateY(16px);opacity:0}}</style>'
+'<div class="bg" part="bg"><div class="box" role="dialog" aria-modal="true" aria-label="Newsletter"><button class="x" aria-label="Schließen">×</button>'
+'<div class="hd">'+(C.logo?'<img alt="" src="'+C.logo+'">':'<b>'+esc(C.name)+'</b>')+'</div><div class="bd">'
+'<h2>Nichts mehr verpassen</h2><p>Neue Events, Vorverkaufsstarts und Aktionen '+(C.haus==="alle"?"unserer Häuser":"vom "+esc(C.name))+' direkt in dein Postfach.</p>'
+(C.drink?'<div class="gift"><span>🥂</span><div><b>Freigetränk für dich</b><br>Nach der Bestätigung geht dein nächstes Getränk auf uns.</div></div>':'')
+'<form novalidate><input class="hp" name="website" tabindex="-1" autocomplete="off"><input name="first_name" placeholder="Vorname (optional)" autocomplete="given-name" maxlength="80">'
+'<input name="email" type="email" required placeholder="E-Mail-Adresse" autocomplete="email" maxlength="200"><div class="err" hidden></div><button class="go" type="submit">Anmelden</button></form>'
+'<small>Mit Klick auf „Anmelden“ willige ich ein, dass mir '+(C.haus==="alle"?"Bremer Tor Tickets":esc(C.name))+' Infos zu Veranstaltungen und Aktionen per E-Mail schickt. Du bekommst zuerst eine Mail zur Bestätigung (Double-Opt-in). Abmelden jederzeit über den Link in jeder Mail. Mehr in der <a href="'+C.privacy+'" target="_blank" rel="noopener">Datenschutzerklärung</a>.</small></div></div></div>';
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function close(){host.remove();document.removeEventListener("keydown",kd);}
function kd(e){if(e.key==="Escape"){save({until:Date.now()+30*864e5});close();}}
document.addEventListener("keydown",kd);
r.querySelector(".x").onclick=function(){save({until:Date.now()+30*864e5});close();};
r.querySelector(".bg").onclick=function(e){if(e.target===this){save({until:Date.now()+30*864e5});close();}};
var f=r.querySelector("form"),er=r.querySelector(".err");
f.onsubmit=function(e){e.preventDefault();var d={haus:C.haus,email:f.email.value.trim(),first_name:f.first_name.value.trim(),website:f.website.value};
if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(d.email)){er.textContent="Bitte eine gültige E-Mail-Adresse eingeben.";er.hidden=false;return;}
var b=f.querySelector("button");b.disabled=true;b.textContent="Einen Moment …";
fetch(C.api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}).then(function(x){return x.json()}).then(function(j){
if(!j.ok)throw 0;save({done:1});
r.querySelector(".bd").innerHTML='<div class="ok"><div>📬</div><h2>Fast geschafft!</h2><p>'+(j.status==="confirmed"?"Du bist schon angemeldet. Danke!":"Bitte bestätige deine Anmeldung über den Link in der Mail, die wir dir gerade geschickt haben."+(C.drink?" Danach bekommst du dein Freigetränk.":""))+'</p><button class="go">Schließen</button></div>';
r.querySelector(".ok .go").onclick=close;
}).catch(function(){b.disabled=false;b.textContent="Anmelden";er.textContent="Das hat nicht geklappt. Bitte später noch einmal versuchen.";er.hidden=false;});};
setTimeout(function(){var i=r.querySelector('input[name="email"]');i&&i.focus();},300);}
if(C.test){(document.readyState==="loading")?document.addEventListener("DOMContentLoaded",show):show();return;}
setTimeout(show,C.delay*1000);
document.addEventListener("mouseout",function(e){if(!e.relatedTarget&&e.clientY<=0)show();});
})();`;
  return new Response(js, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" },
  });
}
