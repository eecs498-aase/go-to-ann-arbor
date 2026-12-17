import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 800, height: 540 }, trace: 'off' });

test('city renders and the map opens and closes', async ({ page }, info) => {
  const sampleSeconds = Number(process.env.GAME_SAMPLE_SECONDS ?? 5);
  expect(sampleSeconds).toBeGreaterThan(0);
  expect(Number.isFinite(sampleSeconds)).toBe(true);
  test.setTimeout(360_000 + sampleSeconds * 1000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => {
    // Lamp generates this optional snapshot identifier only in packaged builds.
    if (r.status() === 404 && r.url() === info.project.use.baseURL + '/lamp-build.js') return;
    if (r.status() >= 400 && r.url().startsWith(info.project.use.baseURL)) errors.push(r.url());
  });
  page.on('console', m => {
    if (m.text().includes('[init]')) console.log(m.text());
  });
  const start = Date.now();
  await page.goto('/?tier=phone');
  await expect(page.locator('#loading-overlay')).toHaveClass(/hidden/, { timeout: 270_000 });
  await info.attach('startup-ms', { body: String(Date.now() - start), contentType: 'text/plain' });
  await page.keyboard.press('m');
  await expect(page.locator('#fullmap-modal')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#map-quest-list button')).toHaveCount(13);
  await page.keyboard.press('Escape');
  await expect(page.locator('#fullmap-modal')).toBeHidden({ timeout: 15000 });
  const metrics = await page.evaluate(async duration => {
    const intervals = [];
    const heap = [];
    const start = performance.now();
    let previous = start;
    let nextSample = 0;
    while (previous - start < duration || intervals.length < 2) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const now = performance.now();
      intervals.push(now - previous);
      previous = now;
      if (now - start >= nextSample || now - start >= duration) {
        heap.push({ elapsedMs: now - start, usedBytes: performance.memory?.usedJSHeapSize ?? null });
        nextSample = now - start + 5000;
      }
    }
    intervals.sort((a, b) => a - b);
    return {
      frames: intervals.length, elapsedMs: previous - start, heap,
      medianMs: intervals[Math.floor(intervals.length / 2)],
      p95Ms: intervals[Math.ceil(intervals.length * 0.95) - 1],
      longestMs: intervals.at(-1),
    };
  }, sampleSeconds * 1000);
  await info.attach('frame-and-heap-samples', {
    body: JSON.stringify(metrics, null, 2), contentType: 'application/json',
  });
  expect(metrics.elapsedMs).toBeGreaterThanOrEqual(sampleSeconds * 1000);
  expect(errors).toEqual([]);
});
