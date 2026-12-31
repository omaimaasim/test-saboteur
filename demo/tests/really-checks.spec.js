// The same features, with checks that can fail.
import { test, expect } from '@playwright/test';

test.beforeEach(({ page }) => page.goto('/'));

test('product list shows all three products', async ({ page }) => {
  await expect(page.locator('#products').getByRole('listitem')).toHaveCount(3);
});

test('cart adds up two products', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Paper lamp' }).click();
  await page.getByRole('button', { name: 'Add Clay mug' }).click();
  await expect(page.getByTestId('total')).toHaveText('$68.00');
});

test('SAVE10 takes 10% off', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Paper lamp' }).click();
  await page.getByLabel('Coupon code').fill('SAVE10');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByTestId('total')).toHaveText('$45.00');
});

test('order is confirmed with a number', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Clay mug' }).click();
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('status')).toHaveText(/^Order \d+ confirmed$/);
});
