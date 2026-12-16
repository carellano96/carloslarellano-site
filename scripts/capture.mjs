// Full-page screenshots of live pages, saved to images/live/.
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
const pages = [
  ['partners', 'https://www.justworks.com/partners'],
  ['platform-demo', 'https://www.justworks.com/platform/demo'],
  ['global-hiring-guides', 'https://www.justworks.com/global-hiring-guides'],
  ['lp-justworks', 'https://www.justworks.com/lp/justworks'],
  ['us-based-contractors', 'https://www.justworks.com/us-based-contractors'],
  ['nyu-students', 'https://www.nyu.edu/students.html'],
];
mkdirSync('images/live', { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
});
for (const [name, url] of pages) {
  const page = await ctx.newPage();
  try {
    const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    console.log(name, res && res.status(), page.url(), await page.title());
    for (const t of ['Reject All', 'Decline', 'Reject', 'Accept All', 'Accept']) {
      const b = page.getByRole('button', { name: t, exact: true });
      if (await b.count()) { await b.first().click().catch(() => {}); break; }
    }
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 150)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `images/live/${name}.jpg`, fullPage: true, type: 'jpeg', quality: 72 });
  } catch (e) { console.log('FAILED', name, e.message); }
  await page.close();
}
await browser.close();
