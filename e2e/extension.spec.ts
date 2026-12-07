import { RECALLS } from './recalls';
import { expect, test, ui } from './fixtures';

const AMAZON = 'https://www.amazon.com/Acme-Kettle/dp/B0E2E00001';

test.describe('warning levels', () => {
  test('exact model + brand: Recalled, with chip, panel, badge', async ({
    page,
    worker,
    tabIdFor,
    badge,
  }) => {
    void worker; // wait for the recall list
    await page.goto(AMAZON);
    const u = ui(page);
    await expect(u.label).toHaveText('Recalled');
    await expect(u.chip).toContainText('Recalled');
    await expect(u.panel).toContainText(RECALLS.kettle.title);
    await expect(u.panel).toContainText('CPSC recall E2E-1');
    await expect(u.panel.locator('a', { hasText: 'Wrong match?' })).toBeVisible();
    expect(await badge(await tabIdFor(page))).toBe('!');
  });

  test('exact UPC: Recalled', async ({ page, worker, tabIdFor, badge }) => {
    void worker;
    await page.goto('https://www.walmart.com/ip/harppa-high-chair/1001');
    await expect(ui(page).label).toHaveText('Recalled');
    await expect(ui(page).panel).toContainText(RECALLS.chair.title);
    expect(await badge(await tabIdFor(page))).toBe('!');
  });

  test('near-miss model: Very likely recalled, with the reason', async ({ page, worker }) => {
    void worker;
    await page.goto('https://www.amazon.com/Instant-Pot-Duo/dp/B0E2E00002');
    const u = ui(page);
    await expect(u.label).toHaveText('Very likely recalled');
    await expect(u.hint).toContainText(
      'Model IPDU060 on this page is close to recalled model IPDUO60',
    );
    await expect(u.chip).toContainText('Very likely recalled');
  });

  test('brand + name only: Possible recall', async ({ page, worker, tabIdFor, badge }) => {
    void worker;
    await page.goto('https://www.target.com/p/zenith-heater/-/A-1002');
    await expect(ui(page).label).toHaveText('Possible recall');
    await expect(ui(page).chip).toContainText('Possible recall');
    expect(await badge(await tabIdFor(page))).toBe('?');
  });

  test('a different model one character off: no warning', async ({
    page,
    worker,
    tabIdFor,
    badge,
  }) => {
    void worker;
    await page.goto('https://www.ebay.com/itm/1003');
    await expect(page.locator('h1')).toBeVisible();
    // Give the content script time to read the page and ask the background.
    await page.waitForTimeout(2500);
    await expect(page.locator('safe-aisle-chip, safe-aisle-warning')).toHaveCount(0);
    expect(await badge(await tabIdFor(page))).toBe('');
  });
});

test('search page: chips only on matching result cards, count on the badge', async ({
  page,
  worker,
  tabIdFor,
  badge,
}) => {
  void worker;
  await page.goto('https://www.amazon.com/s?k=kettle');
  await expect(page.locator('[data-asin="B0E2E00001"] safe-aisle-chip button.chip')).toContainText(
    'Recalled',
  );
  await expect(page.locator('safe-aisle-chip')).toHaveCount(1);
  await expect(page.locator('safe-aisle-warning')).toHaveCount(0); // no panel on search pages
  await expect.poll(async () => badge(await tabIdFor(page))).toBe('1');
});

test('closing the panel leaves an edge tab; the tab and the chip reopen it', async ({
  page,
  worker,
}) => {
  void worker;
  await page.goto(AMAZON);
  const u = ui(page);
  await expect(u.panel).toBeVisible();
  await u.close.click();
  await expect(u.panel).toHaveCount(0);
  await expect(u.tab).toHaveText('Safe Aisle: Recalled');
  await u.tab.click();
  await expect(u.panel).toBeVisible();
  await u.close.click();
  await u.chip.click();
  await expect(u.panel).toBeVisible();
  await expect(u.tab).toHaveCount(0);
});

test('popup shows the recall card, and "Show on page" reopens the panel', async ({
  page,
  worker,
  tabIdFor,
  openPopup,
}) => {
  void worker;
  await page.goto(AMAZON);
  const u = ui(page);
  await expect(u.panel).toBeVisible();
  await u.close.click();
  const popup = await openPopup(await tabIdFor(page));
  const card = popup.locator('#recall section.recall');
  await expect(card).toContainText('Recalled');
  await expect(card).toContainText(RECALLS.kettle.title);
  await expect(card).toContainText('CPSC recall E2E-1');
  await expect(card).toContainText(RECALLS.kettle.hazard);
  await expect(card.locator('a', { hasText: 'Read the CPSC notice' })).toHaveAttribute(
    'href',
    RECALLS.kettle.url,
  );
  await card.getByRole('button', { name: 'Show on page' }).click();
  await expect(u.panel).toBeVisible();
});

test('turning a site off in the popup stops checks there', async ({
  page,
  worker,
  tabIdFor,
  openPopup,
  badge,
}) => {
  void worker;
  await page.goto(AMAZON);
  await expect(ui(page).panel).toBeVisible();
  const popup = await openPopup(await tabIdFor(page));
  await popup.locator('#site-amazon').uncheck({ force: true });
  await expect
    .poll(() =>
      worker.evaluate(async () => (await chrome.storage.local.get('sites')).sites as unknown),
    )
    .toMatchObject({ amazon: false });
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(page.locator('safe-aisle-chip, safe-aisle-warning')).toHaveCount(0);
  expect(await badge(await tabIdFor(page))).toBe('');
  // Other sites keep working.
  await page.goto('https://www.walmart.com/ip/harppa-high-chair/1001');
  await expect(ui(page).label).toHaveText('Recalled');
});
