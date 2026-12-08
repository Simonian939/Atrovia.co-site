// Browser test of /sms-optin with a mocked POST (the real backend only allows CORS from atrovia.co, so nothing here calls it).
//   PLAYWRIGHT_PATH=<path to a playwright install> SHOTS=<dir> node tests/sms-optin-page.e2e.cjs
// The site has no package.json; Playwright is borrowed from another checkout. Exit 1 on any failure.
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const root = process.cwd(), SHOTS = process.env.SHOTS || path.join(root, "test-results"), URLX = "https://api.atrovia.co/webhooks/sms-optin";
fs.mkdirSync(SHOTS, { recursive: true });
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/") p = "/index"; const f = path.join(root, p.endsWith(".js") ? p : p.replace(/\.html$/, "") + ".html");
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end("nf"); } r.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : "text/html"); r.end(fs.readFileSync(f)); });
let bad = 0; const t = async (n, fn) => { try { await fn(); console.log("ok  ", n); } catch (e) { bad++; console.log("FAIL", n, "-", e.message.split("\n")[0]); } };
srv.listen(0, async () => {
  const base = "http://localhost:" + srv.address().port, browser = await chromium.launch();
  const open = async (vp, mock) => { const pg = await (await browser.newContext({ viewport: vp })).newPage(); const posts = [];
    await pg.route(URLX, async (rt) => { posts.push({ method: rt.request().method(), url: rt.request().url(), body: JSON.parse(rt.request().postData() || "{}") }); await new Promise((x) => setTimeout(x, 250)); await mock(rt, posts.length); });
    await pg.goto(base + "/sms-optin"); return { pg, posts }; };
  const fill = async (pg) => { await pg.fill("#phone", "(831) 529-4490"); await pg.check("#consent"); };
  const json = (status, body) => (rt) => rt.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  const D = { width: 1280, height: 900 }, M = { width: 390, height: 844 };

  await t("unchecked on load; button disabled until ticked; disabled again when unticked", async () => {
    const { pg } = await open(D, json(201, { ok: true }));
    assert.equal(await pg.locator("#consent").isChecked(), false); assert.equal(await pg.locator("#go").isDisabled(), true);
    await pg.check("#consent"); assert.equal(await pg.locator("#go").isDisabled(), false);
    await pg.uncheck("#consent"); assert.equal(await pg.locator("#go").isDisabled(), true);
  });
  await t("success: posts the agreed JSON once (double click does not double submit)", async () => {
    const { pg, posts } = await open(D, json(201, { ok: true, confirmation: "pending", message: "(server wording, must not be what the page shows)" })); await fill(pg);
    await pg.click("#go"); await pg.click("#go", { force: true }).catch(() => {}); await pg.waitForSelector("#result.ok");
    assert.equal(await pg.locator("#result").innerText(), "You're signed up for Atrovia texts. We'll send a confirmation text to your number shortly.");
    assert.equal(posts.length, 1); assert.equal(posts[0].method, "POST"); assert.equal(posts[0].url, URLX);
    assert.deepEqual(Object.keys(posts[0].body).sort(), ["consent", "consent_text", "name", "page_url", "phone"]);
    assert.equal(posts[0].body.consent, true); assert.match(posts[0].body.consent_text, /^By checking this box, I agree to receive text messages from Atrovia/); assert.match(posts[0].body.page_url, /\/sms-optin$/);
    await pg.screenshot({ path: path.join(SHOTS, "desktop-success.png"), fullPage: true });
  });
  for (const [name, status, body, want] of [["409 duplicate", 409, { error: "already_subscribed", message: "This number is already signed up. Reply HELP to the text for help, or STOP to cancel." }, /already signed up/],
    ["429 rate limit", 429, { error: "rate_limited", message: "Too many tries from this connection. Please try again in an hour." }, /Too many tries/]]) {
    await t(name + ": the server's message is shown, the button works again", async () => {
      const { pg, posts } = await open(M, json(status, body)); await fill(pg); await pg.click("#go"); await pg.waitForSelector("#result.err");
      assert.match(await pg.locator("#result").innerText(), want); assert.equal(posts.length, 1); assert.equal(await pg.locator("#go").isDisabled(), false);
      await pg.screenshot({ path: path.join(SHOTS, "mobile-" + status + ".png"), fullPage: true });
    });
  }
  await t("network error: a plain message, and the form is usable again", async () => {
    const { pg } = await open(M, (rt) => rt.abort("failed")); await fill(pg); await pg.click("#go"); await pg.waitForSelector("#result.err");
    assert.match(await pg.locator("#result").innerText(), /couldn't reach the server/); assert.equal(await pg.locator("#go").isDisabled(), false);
    await pg.screenshot({ path: path.join(SHOTS, "mobile-network-error.png"), fullPage: true });
  });
  await t("an empty phone is not posted", async () => {
    const { pg, posts } = await open(D, json(201, {})); await pg.check("#consent"); await pg.click("#go"); await pg.waitForSelector("#result.err"); assert.equal(posts.length, 0);
  });
  for (const [label, vp] of [["desktop", D], ["mobile", M]]) {
    await t("screenshots at " + label + ": /sms-optin and both footer placements", async () => {
      const { pg } = await open(vp, json(201, {})); await pg.screenshot({ path: path.join(SHOTS, label + "-sms-optin.png"), fullPage: true });
      await pg.goto(base + "/about"); await pg.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await pg.waitForTimeout(1200);
      assert.ok(await pg.locator("footer a[href='sms-optin.html']").count() >= 2);   // the Atrovia column and the legal row
      await pg.screenshot({ path: path.join(SHOTS, label + "-footer-both-placements.png") });
    });
  }
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
});
