// node tests/sms-optin-page.test.mjs  — static checks for the SMS opt-in work. Exit 1 on any failure.
import fs from "node:fs"; import assert from "node:assert/strict";
const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));
const strip = (h) => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
let bad = 0; const t = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { bad++; console.log("FAIL", name, "-", e.message); } };

t("every page's last footer links to /sms-optin", () => {
  const miss = pages.filter((f) => !/sms-optin/.test(fs.readFileSync(f, "utf8").split("<footer").pop()));
  assert.deepEqual(miss, []);
});
t("legal row: Text Messaging (SMS) comes right after Privacy", () => {
  for (const f of pages) { const foot = fs.readFileSync(f, "utf8").split("<footer").pop();
    assert.match(foot, /Privacy<\/a>(?: ·\s*)?\s*<a href="(?:\/|)sms-optin(?:\.html)?">Text Messaging \(SMS\)<\/a>/, f); }
});
t("about.html Atrovia column: Text Messaging (SMS) under Privacy and Terms, and those two links are real", () => {
  const s = fs.readFileSync("about.html", "utf8");
  assert.ok(s.includes('<h5>Atrovia</h5><a href="about.html">About</a><a href="about.html#contact">Contact</a><a href="privacy.html">Privacy</a><a href="eula.html">Terms</a><a href="sms-optin.html">Text Messaging (SMS)</a></div>'));
});
t("the checkbox label is exactly the agreed wording and the JS posts the same string", () => {
  const WANT = "By checking this box, I agree to receive text messages from Atrovia about quotes, invoices, payment links, receipts and refunds. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out at any time, HELP for help. Mobile information will not be shared with third parties for promotional or marketing purposes. Consent is not a condition of purchase. See our Privacy Policy and Terms.";
  const html = fs.readFileSync("sms-optin.html", "utf8");
  assert.equal(strip(html.match(/<span id="consent-text">([\s\S]*?)<\/span>/)[1]), WANT);
  assert.equal(fs.readFileSync("sms-optin.js", "utf8").match(/const CONSENT_TEXT = "([^"]*)"/)[1], WANT);
  assert.match(html, /<a href="\/privacy">Privacy Policy<\/a> and <a href="\/eula">Terms<\/a>/);
});
t("the success message is the agreed one, and the old wording is gone", () => {
  const js = fs.readFileSync("sms-optin.js", "utf8");
  assert.ok(js.includes(`const SUCCESS_MESSAGE = "You're signed up for Atrovia texts. We'll send a confirmation text to your number shortly.";`));
  assert.ok(!js.includes("Check your phone"));
});
t("the checkbox is unchecked and the button disabled in the markup; no inline script (CSP)", () => {
  const html = fs.readFileSync("sms-optin.html", "utf8");
  assert.doesNotMatch(html, /type="checkbox"[^>]*checked/); assert.match(html, /id="go" disabled/);
  assert.equal([...html.matchAll(/<script(?![^>]*\bsrc=)/g)].length, 0);
});
t("business info is on the page, identically", () => {
  assert.match(fs.readFileSync("sms-optin.html", "utf8"), /Atrovia Corporation, 937 N\. Amphlett Blvd\., San Mateo, CA 94401 · <a href="mailto:admin@atrovia\.co">admin@atrovia\.co<\/a> · <a href="tel:\+18884390639">\+1 888-439-0639<\/a>/);
  for (const f of pages) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /support@atrovia|939 N/, f);
});
t("privacy and terms carry the new sections; the no-sharing sentence is kept", () => {
  const p = fs.readFileSync("privacy.html", "utf8"), e = fs.readFileSync("eula.html", "utf8");
  assert.match(p, /<h3 id="sms">Text messaging \(SMS\)<\/h3>/); assert.match(p, /do not sell, rent or share your mobile phone number or SMS consent/);
  assert.match(e, /<h3 id="sms-terms">9\.2 SMS Terms<\/h3>/); assert.match(e, /Carriers are not liable for delayed or undelivered messages/);
});
t("privacy and terms both say mobile information is not shared with third parties for promotional or marketing purposes; no page still says STOP to cancel", () => {
  const W = "Mobile information will not be shared with third parties for promotional or marketing purposes.";
  for (const f of ["privacy.html", "eula.html", "sms-optin.html", "sms-optin.js"]) assert.ok(fs.readFileSync(f, "utf8").includes(W), f);
  for (const f of pages) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /STOP to cancel/, f);
});
t("vercel.json: the CSP allows the endpoint host, and /sms-optin is routed", () => {
  const v = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
  assert.ok(v.rewrites.some((r) => r.source === "/sms-optin"));
  const csp = v.headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
  assert.match(csp, /connect-src[^;]*https:\/\/api\.atrovia\.co/); assert.match(csp, /script-src 'self'/);
});
process.exit(bad ? 1 : 0);
