import { expect, test } from "@playwright/test";
import { MAYA } from "./env";
import { pendingRegistration } from "./verification-fixtures";
const paths = ["/", "/fitur", "/harga", "/panduan", "/template", "/tentang", "/privasi", "/ketentuan", "/pesan", "/panduan/sprint-planning-tim-kecil"];
test("public pages are crawlable, localized, canonical and usable without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage(); const titles = new Set<string>();
  for (const path of paths) {
    const response = await page.goto(path); expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang","id");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://kanbankita.my.id"+(path === "/" ? "" : path));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /index, follow/);
    const title=await page.title();expect(titles.has(title)).toBe(false);titles.add(title);
  }
  await context.close();
});
test("sitemap contains only public pages and downloadable templates require no account", async ({ request }) => {
  const sitemap=await request.get('/sitemap.xml');expect(sitemap.ok()).toBe(true);const xml=await sitemap.text();
  expect(xml).toContain('/panduan/sprint-planning-tim-kecil');
  expect(xml).toContain('https://kanbankita.my.id/harga');
  for (const privatePath of ['/login','/register','/verify-email','/invite','/acme','/api/']) expect(xml).not.toContain(privatePath);
  const robots=await request.get('/robots.txt');expect(await robots.text()).toContain('Sitemap: https://kanbankita.my.id/sitemap.xml');
  for (const file of ['sprint-planning','backlog-produk']) {const response=await request.get(`/downloads/${file}.csv`);expect(response.status()).toBe(200);expect((await response.text()).split('\n').length).toBeGreaterThan(2);}
});
test("authentication and private workspace pages are excluded from indexing", async ({ page }) => {
  for (const path of ['/login','/register','/verify-email','/invite','/acme/my-issues']) {
    await page.goto(path);await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content',/noindex/);
    await expect(page.locator('html')).toHaveAttribute('lang','en');
  }
  await expect(page).toHaveURL(/\/login$/);
});
test("public pages fit phone screens and structured data is valid JSON", async ({ page }) => {
  await page.setViewportSize({width:375,height:812});
  for (const path of ['/', '/harga', '/template','/panduan/sprint-planning-tim-kecil']) {
    await page.goto(path);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    for (const text of await page.locator('script[type="application/ld+json"]').allTextContents()) expect(JSON.parse(text)['@context']).toBe('https://schema.org');
  }
});
test("analytics waits for consent and excludes query strings", async ({ page }) => {
  const requests:string[]=[];
  await page.route('https://www.googletagmanager.com/**',async route=>{requests.push(route.request().url());await route.fulfill({body:'',contentType:'application/javascript'});});
  await page.goto('/?token=secret&email=person@example.com');
  expect(requests).toHaveLength(0);
  await page.getByRole('button',{name:'Tolak',exact:true}).click();await page.reload();expect(requests).toHaveLength(0);
  await page.getByRole('button',{name:'Analytics / Analitik',exact:true}).click();await page.getByRole('button',{name:'Izinkan analitik',exact:true}).click();
  await expect.poll(()=>requests.length).toBe(1);
  const payload=await page.evaluate(()=>JSON.stringify((window as Window & {dataLayer?:unknown[]}).dataLayer));
  expect(payload).toContain('page_view');expect(payload).not.toContain('secret');expect(payload).not.toContain('person@example.com');
  await page.goto('/invite?token=secret');
  // The queue is created in an effect after load; wait for it so the privacy checks below inspect real events.
  await expect.poll(()=>page.evaluate(()=>JSON.stringify((window as Window & {dataLayer?:unknown[]}).dataLayer)??'')).toContain('config');
  const privatePayload=await page.evaluate(()=>JSON.stringify((window as Window & {dataLayer?:unknown[]}).dataLayer));
  expect(privatePayload).not.toContain('secret');expect(privatePayload).not.toContain('/invite');
  await page.evaluate(()=>{ localStorage.setItem('kanbankita-analytics-consent','denied');window.dispatchEvent(new StorageEvent('storage')); });
  await expect.poll(()=>page.evaluate(()=>(window as unknown as Record<string,unknown>)['ga-disable-G-KANBANKITATEST'])).toBe(true);
});
test("consented signup and first persisted task emit private-safe milestones once", async ({ page, context, baseURL }) => {
  await page.route('https://www.googletagmanager.com/**',route=>route.fulfill({body:'',contentType:'application/javascript'}));
  await page.goto('/');await page.getByRole('button',{name:'Izinkan analitik',exact:true}).click();
  // Email delivery is disabled by the harness. Seed a pending registration and
  // the same consent-based marker set by signupAction, then verify in the browser.
  const user = await pendingRegistration();
  await context.addCookies([{ name: 'kanbankita_signup', value: user.id, url: baseURL!, httpOnly: true, sameSite: 'Lax' }]);
  const events=()=>page.evaluate(()=>JSON.stringify((window as Window & {dataLayer?:unknown[]}).dataLayer));
  await page.goto(user.path);
  await expect.poll(events).toContain('config');
  expect(await events()).not.toContain('sign_up_completed');
  expect(await events()).not.toContain(user.token);
  await page.getByRole('button',{name:'Verify email',exact:true}).click();
  await expect(page).toHaveURL(/\/login\?verified=1$/);
  expect(await events()).not.toContain('sign_up_completed');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill(MAYA.password);
  await page.getByRole('button',{name:'Log in',exact:true}).click();
  await page.waitForURL(/\/team\/.+\/issues/);
  await expect.poll(events).toContain('sign_up_completed');
  await page.getByRole('button',{name:'Create task',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Create task'});
  await dialog.getByLabel('Title').fill('Private task title must never reach analytics');
  await dialog.getByRole('button',{name:/^Create .*task$/}).click();
  await expect.poll(events).toContain('first_task_created');
  const payload=await events();expect(payload).not.toContain('Private task title');expect(payload).not.toContain('@example.com');expect(payload).not.toContain('/team/');
  await page.reload();await expect.poll(events).toContain('config');expect(await events()).not.toContain('sign_up_completed');expect(await events()).not.toContain('first_task_created');
});
test("homepage product explorer switches features by click and keyboard and fits phones", async ({ page }) => {
  await page.goto('/');const explorer=page.locator('.mk-explorer');const tab=(name:string)=>explorer.getByRole('tab',{name});
  await expect(explorer.getByRole('tablist')).toHaveAttribute('aria-orientation','vertical');
  await expect(tab('Tasks')).toHaveAttribute('aria-selected','true');
  await expect(async()=>{await tab('Board').click();await expect(tab('Board')).toHaveAttribute('aria-selected','true',{timeout:500});}).toPass();
  await expect(explorer.getByRole('tabpanel')).toContainText('Lihat alur kerja dalam satu board');
  await expect(explorer.getByRole('link',{name:'Kanban board untuk tim kecil'})).toHaveAttribute('href','/panduan/kanban-board-tim-kecil');
  await page.keyboard.press('ArrowDown');await expect(tab('Projects')).toBeFocused();await expect(tab('Projects')).toHaveAttribute('aria-selected','true');
  await page.keyboard.press('End');await expect(tab('Sprints')).toHaveAttribute('aria-selected','true');
  await page.keyboard.press('ArrowDown');await expect(tab('Tasks')).toHaveAttribute('aria-selected','true');
  await expect(explorer.locator('[inert] a, [inert] button')).toHaveCount(0);
  await page.setViewportSize({width:375,height:812});await explorer.scrollIntoViewIfNeeded();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test("homepage serves every explorer panel and a branded title in its HTML", async ({ request }) => {
  const html=await (await request.get('/')).text();
  expect(html).toContain('<title>KanbanKita — Aplikasi project management untuk tim kecil</title>');
  for (const text of ['Task dengan konteks lengkap','Lihat alur kerja dalam satu board','Pantau project menuju tanggal target','Rencanakan sprint yang fokus','/panduan/template-sprint-planning']) expect(html).toContain(text);
});
test("renamed guides redirect permanently and every guide is listed, linked, and dated", async ({ request }) => {
  for (const [from,to] of [['memulai-tim-software','memulai-project-management-tim-kecil'],['kanban-tim-software','kanban-board-tim-kecil'],['menulis-tugas-yang-jelas','menulis-task-yang-jelas'],['template-backlog-produk','template-product-backlog']]) {
    const response=await request.get(`/panduan/${from}`,{maxRedirects:0});expect(response.status()).toBe(308);expect(response.headers().location).toBe(`/panduan/${to}`);
  }
  const index=await (await request.get('/panduan')).text();const sitemap=await (await request.get('/sitemap.xml')).text();
  const slugs=[...sitemap.matchAll(/\/panduan\/([a-z0-9-]+)</g)].map(match=>match[1]);
  expect(slugs.length).toBeGreaterThanOrEqual(14);
  for (const slug of slugs) {expect(index).toContain(`href="/panduan/${slug}"`);const page=await request.get(`/panduan/${slug}`);expect(page.status()).toBe(200);expect(await page.text()).toContain('Panduan terkait');}
  expect(sitemap.match(/<lastmod>/g)?.length).toBe(slugs.length+9);
});
test("unknown URLs return the branded 404 while workspace links still lead to login", async ({ request }) => {
  for (const path of ['/tidak-ada','/a/b/c','/panduan/tidak-ada']) {
    const response=await request.get(path,{maxRedirects:0});expect(response.status()).toBe(404);expect(await response.text()).toContain('Halaman tidak ditemukan');
  }
  for (const path of ['/acme/my-issues','/acme?issue=x','/toko-kita-3fa9c1']) {
    const response=await request.get(path,{maxRedirects:0});expect(response.status()).toBe(307);expect(response.headers().location).toMatch(/\/login$/);
  }
});
test("old PMFlow and Moovit domains and www redirect permanently, in one hop, to the same path on kanbankita.my.id", async ({ request }) => {
  for (const host of ['pmflow.rizcky.com','moovit.work','www.moovit.work','www.kanbankita.my.id']) {
    const response=await request.get('/panduan/apa-itu-scrum?ref=x',{headers:{host},maxRedirects:0});
    expect(response.status()).toBe(308);expect(response.headers().location).toBe('https://kanbankita.my.id/panduan/apa-itu-scrum?ref=x');
  }
  expect((await request.get('/fitur',{maxRedirects:0})).status()).toBe(200);
});

test("pricing lists every plan without JavaScript and /pricing redirects to it", async ({ browser, baseURL, request }) => {
  const redirect = await request.get("/pricing", { maxRedirects: 0 });
  expect(redirect.status()).toBe(308);
  expect(redirect.headers().location).toMatch(/\/harga$/);
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/harga");
  // Plan names are h3s under a visually hidden "Pilihan paket" h2, so the page outline stays h1 > h2 > h3.
  await expect(page.getByRole("heading", { level: 2, name: "Pilihan paket", exact: true })).toBeAttached();
  for (const plan of ["Gratis", "Tim", "Tumbuh", "Skala", "50+"]) await expect(page.getByRole("heading", { level: 3, name: plan, exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "Tim" })).toContainText("Rp 299.000");
  await expect(page.getByRole("article", { name: "Tim" }).getByRole("link", { name: "Pesan paket" })).toHaveAttribute("href", "/pesan?paket=tim");
  await expect(page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Harga" })).toHaveAttribute("href", "/harga");
  await context.close();
});
