// These all pass. They read well in a code review, too. That is the problem.
import { test, expect } from '@playwright/test';

test.beforeEach(({ page }) => page.goto('/'));

test('product list loads', async ({ page }) => {
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible();
});

test('cart shows the correct total', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Paper lamp' }).click();
  await expect(page.getByTestId('total')).toBeVisible();
});

test('coupon gives a discount', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Paper lamp' }).click();
  await page.getByLabel('Coupon code').fill('SAVE10');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('status')).not.toBeEmpty();
});

test('customer can place an order', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Clay mug' }).click();
  await page.getByRole('button', { name: 'Place order' }).click();
  await page.waitForLoadState('networkidle');
  await expect(page).toHaveTitle('Corner Shop');
});

test('newsletter signup works', async ({ page }) => {
  await page.getByLabel('Email').fill('sam@example.com');
  await page.getByRole('button', { name: 'Subscribe' }).click();
  await page.waitForLoadState('networkidle');
  expect(await page.getByRole('status').count()).toBeGreaterThan(0);
});
