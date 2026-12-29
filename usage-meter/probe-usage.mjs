import { open, login, OUT, BASE } from "./login.mjs";
import { writeFileSync } from "node:fs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = {};

async function measure(page) {
  return page.evaluate(() => {
    const all = [...document.querySelectorAll("aside")];
    const aside = all.find((a) => a.querySelector('section[aria-label="Ask"]') || a.querySelector('section[aria-label="Usage"]')) || all.find((a) => /inset-y-0/.test(String(a.className))) || null;
    if (!aside) return { error: "no panel aside" };
    const scroller = [...aside.querySelectorAll("div")].find((d) => {
      const c = String(d.className);
      return c.includes("min-h-0") && c.includes("flex-1") && c.includes("overflow-y-auto");
    });
    const ask = aside.querySelector('section[aria-label="Ask"]');
    const sticky = ask ? ask.parentElement : null;
    const usage = aside.querySelector('section[aria-label="Usage"]');
    const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1) }; };
    const cs = (el) => { if (!el) return null; const s = getComputedStyle(el); return { position: s.position, top: s.top, marginTop: s.marginTop, marginBottom: s.marginBottom, paddingTop: s.paddingTop, zIndex: s.zIndex, overflowY: s.overflowY, maxHeight: s.maxHeight, display: s.display }; };
    const stickyR = R(sticky), usageR = R(usage), scrollerR = R(scroller);
    const spans = usage ? [...usage.querySelectorAll("span")].map((s) => ({ text: (s.textContent || "").trim(), r: R(s) })) : [];
    let hit = null;
    if (usage) {
      const r = usage.getBoundingClientRect();
      const x = Math.max(1, Math.min(window.innerWidth - 2, r.left + 30));
      const y = Math.max(1, Math.min(window.innerHeight - 2, r.top + r.height / 2));
      const el = document.elementFromPoint(x, y);
      hit = el ? { atX: +x.toFixed(1), atY: +y.toFixed(1), tag: el.tagName, cls: String(el.className).slice(0, 100), text: (el.textContent || "").trim().slice(0, 80), inUsage: usage.contains(el), inSticky: sticky ? sticky.contains(el) : false } : null;
    }
    // Hit-test every text span in Usage at its vertical middle, left edge + 4px and mid width.
    const spanHits = spans.filter((s) => s.text && s.r && s.r.h > 0).map((s) => {
      const y = Math.max(1, Math.min(window.innerHeight - 2, s.r.top + s.r.h / 2));
      const x = Math.max(1, Math.min(window.innerWidth - 2, s.r.left + 4));
      const el = document.elementFromPoint(x, y);
      return { text: s.text, rect: s.r, coveredTop: +(stickyR ? Math.max(0, stickyR.bottom - s.r.top) : 0).toFixed(1), coveredByStickyAtMid: el ? (sticky ? sticky.contains(el) : false) : null, hitTag: el ? el.tagName : null };
    });
    return {
      vw: window.innerWidth, vh: window.innerHeight,
      aside: R(aside), scroller: scrollerR, scrollerScrollTop: scroller ? scroller.scrollTop : null, scrollerScrollHeight: scroller ? scroller.scrollHeight : null, scrollerClientHeight: scroller ? scroller.clientHeight : null,
      sticky: stickyR, stickyStyle: cs(sticky), ask: R(ask), usage: usageR, usageStyle: cs(usage),
      overlapPx: stickyR && usageR ? +(stickyR.bottom - usageR.top).toFixed(1) : null,
      usageText: usage ? (usage.innerText || "").replace(/\s+/g, " ").trim() : null,
      spans: spanHits,
      hitAtUsageMid: hit,
      stickyTextPreview: sticky ? (sticky.innerText || "").replace(/\s+/g, " ").trim().slice(0, 160) : null,
      askExpanded: ask ? ask.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded") : null,
    };
  });
}

async function clipShot(page, name, clip) {
  await page.screenshot({ path: `${OUT}/${name}.png`, clip });
  return `${name}.png`;
}

// ---------- DESKTOP 1440x900 ----------
{
  const browser = await open({ width: 1440, height: 900, mobile: false });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await login(page, "demo@example.com");
  await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
  await sleep(4500);
  await page.waitForFunction(() => [...document.querySelectorAll("aside")].some((a) => /inset-y-0/.test(String(a.className)) && a.querySelector('section[aria-label="Usage"]')), { timeout: 20000 }).catch(() => {});
  const m0 = await measure(page);
  await page.screenshot({ path: `${OUT}/usage-desktop-full.png` });
  let clip = null;
  if (m0.aside && m0.sticky) {
    const top = Math.max(0, Math.floor(m0.sticky.bottom - 70));
    clip = { x: Math.max(0, Math.floor(m0.aside.left)), y: top, width: Math.ceil(m0.aside.w), height: 150 };
    await clipShot(page, "usage-desktop-zoom", clip);
  }
  // Fold the Ask section via its header toggle to confirm cause / workaround.
  const folded = await page.evaluate(() => {
    const ask = document.querySelector('aside section[aria-label="Ask"]');
    const b = ask?.querySelector("button[aria-expanded]");
    if (!b) return false;
    b.click();
    return true;
  });
  await sleep(500);
  const mFolded = await measure(page);
  if (mFolded.aside && mFolded.sticky) {
    const top = Math.max(0, Math.floor(mFolded.sticky.bottom - 70));
    await clipShot(page, "usage-desktop-ask-folded-zoom", { x: Math.max(0, Math.floor(mFolded.aside.left)), y: top, width: Math.ceil(mFolded.aside.w), height: 150 });
  }
  // Re-open Ask, then scroll the panel down to show Usage goes under the sticky block.
  await page.evaluate(() => {
    const ask = document.querySelector('aside section[aria-label="Ask"]');
    ask?.querySelector("button[aria-expanded]")?.click();
  });
  await sleep(400);
  await page.evaluate(() => {
    const aside = [...document.querySelectorAll("aside")].find((a) => /inset-y-0/.test(String(a.className)));
    const scroller = aside ? [...aside.querySelectorAll("div")].find((d) => { const c = String(d.className); return c.includes("min-h-0") && c.includes("flex-1") && c.includes("overflow-y-auto"); }) : null;
    if (scroller) scroller.scrollTop = 160;
  });
  await sleep(300);
  const mScrolled = await measure(page);
  await page.screenshot({ path: `${OUT}/usage-desktop-scrolled160.png` });
  results.desktop = { url: page.url(), m0, foldedClicked: folded, mFolded, mScrolled, clip };
  console.log("DESKTOP m0 overlapPx=", m0.overlapPx, "sticky=", JSON.stringify(m0.sticky), "usage=", JSON.stringify(m0.usage));
  console.log("DESKTOP m0 spans=", JSON.stringify(m0.spans));
  console.log("DESKTOP m0 hit=", JSON.stringify(m0.hitAtUsageMid));
  console.log("DESKTOP folded overlapPx=", mFolded.overlapPx, "sticky=", JSON.stringify(mFolded.sticky), "usage=", JSON.stringify(mFolded.usage));
  console.log("DESKTOP scrolled overlapPx=", mScrolled.overlapPx, "sticky=", JSON.stringify(mScrolled.sticky), "usage=", JSON.stringify(mScrolled.usage), "scrollTop=", mScrolled.scrollerScrollTop);
  await browser.close();
}

// ---------- MOBILE 375x812 ----------
{
  const browser = await open({ width: 375, height: 812, mobile: true });
  const page = await browser.newPage();
  await login(page, "demo@example.com");
  await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
  await sleep(4500);
  const beforeOpen = await measure(page);
  const opened = await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => (x.textContent || "").trim() === "This chat");
    if (!b) return false;
    b.click();
    return true;
  });
  await sleep(1500);
  await page.waitForFunction(() => [...document.querySelectorAll("aside")].some((a) => /inset-y-0/.test(String(a.className)) && a.querySelector('section[aria-label="Usage"]')), { timeout: 20000 }).catch(() => {});
  const m0 = await measure(page);
  await page.screenshot({ path: `${OUT}/usage-mobile-full.png` });
  let clip = null;
  if (m0.aside && m0.sticky) {
    const top = Math.max(0, Math.floor(m0.sticky.bottom - 70));
    clip = { x: 0, y: top, width: 375, height: 150 };
    await clipShot(page, "usage-mobile-zoom", clip);
  }
  const folded = await page.evaluate(() => {
    const ask = document.querySelector('aside section[aria-label="Ask"]');
    const b = ask?.querySelector("button[aria-expanded]");
    if (!b) return false;
    b.click();
    return true;
  });
  await sleep(500);
  const mFolded = await measure(page);
  if (mFolded.aside && mFolded.sticky) {
    const top = Math.max(0, Math.floor(mFolded.sticky.bottom - 70));
    await clipShot(page, "usage-mobile-ask-folded-zoom", { x: 0, y: top, width: 375, height: 150 });
  }
  results.mobile = { beforeOpen, opened, m0, foldedClicked: folded, mFolded, clip };
  console.log("MOBILE beforeOpen aside=", JSON.stringify(beforeOpen.aside), "err=", beforeOpen.error);
  console.log("MOBILE opened=", opened);
  console.log("MOBILE m0 overlapPx=", m0.overlapPx, "sticky=", JSON.stringify(m0.sticky), "usage=", JSON.stringify(m0.usage));
  console.log("MOBILE m0 spans=", JSON.stringify(m0.spans));
  console.log("MOBILE m0 hit=", JSON.stringify(m0.hitAtUsageMid));
  console.log("MOBILE folded overlapPx=", mFolded.overlapPx, "sticky=", JSON.stringify(mFolded.sticky), "usage=", JSON.stringify(mFolded.usage));
  await browser.close();
}

writeFileSync("../usage-probe.json", JSON.stringify(results, null, 1));
console.log("wrote usage-probe.json");
