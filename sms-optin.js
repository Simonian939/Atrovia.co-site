// The opt-in form. An external file because the site's CSP allows scripts from 'self' only.
// CONSENT_TEXT must be, character for character, what the server stores (atrovia-backend sms-optin-text.ts):
// the server refuses a post whose consent_text differs. tests/sms-optin-page.test.mjs checks it equals the label on the page.
const CONSENT_TEXT = "By checking this box, I agree to receive text messages from Atrovia about quotes, invoices, payment links, receipts and refunds. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out at any time, HELP for help. Mobile information will not be shared with third parties for promotional or marketing purposes. Consent is not a condition of purchase. See our Privacy Policy and Terms.";
// ONE place for the backend address: the public host that reaches atrovia-api-prod (:3011) at /webhooks/*. The CSP in vercel.json lists the same host under connect-src.
const SUCCESS_MESSAGE = "You're signed up for Atrovia texts. We'll send a confirmation text to your number shortly.";
const ENDPOINT = "https://api.atrovia.co/webhooks/sms-optin";
const form = document.getElementById("optin"), box = document.getElementById("consent"), go = document.getElementById("go"), out = document.getElementById("result");
let busy = false;
const show = (kind, text) => { out.hidden = false; out.className = "msg " + kind; out.textContent = text; };
const sync = () => { go.disabled = busy || !box.checked; };
box.addEventListener("change", sync);
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy || !box.checked) return;
  const phone = form.phone.value.trim();
  if (!phone) { show("err", "Please enter your mobile number."); form.phone.focus(); return; }
  busy = true; sync(); out.hidden = true;
  try {
    const r = await fetch(ENDPOINT, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: form.name.value.trim(), phone, consent: true, consent_text: CONSENT_TEXT, page_url: location.href }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { show("ok", SUCCESS_MESSAGE); form.reset(); busy = false; sync(); go.disabled = true; return; }
    show("err", j.message || "Something went wrong. Please try again, or email admin@atrovia.co.");
  } catch { show("err", "We couldn't reach the server. Please check your connection and try again."); }
  busy = false; sync();
});
