import { test, expect } from '@playwright/test';

const accounts = [
  { role: 'student', email: 'john.doe@student.uonbi.ac.ke', route: '/student' },
  { role: 'company', email: 'hr@safaricom.co.ke', route: '/company-manager' },
  { role: 'company_supervisor', email: 'jane.smith@safaricom.co.ke', route: '/company' },
  { role: 'academic_supervisor', email: 'supervisor@uonbi.ac.ke', route: '/supervisor' },
  { role: 'institution_admin', email: 'admin@uonbi.ac.ke', route: '/institution' },
  { role: 'super_admin', email: 'superadmin@indutrack.ke', route: '/superadmin' },
];

const fillCredentials = async (page, email) => {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('password123');
  await page.locator('form button[type="submit"]').click();
};

for (const account of accounts) {
  test(`${account.role} can sign in and retain its authenticated portal session`, async ({ page }) => {
    await fillCredentials(page, account.email);
    await expect(page).toHaveURL(new RegExp(`${account.route}/?$`));
    await expect(page.getByText('Verifying session...')).toHaveCount(0);

    // Reload proves the authenticated state is restored from the Sanctum session.
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`${account.route}/?$`));
    await expect(page.getByText('Verifying session...')).toHaveCount(0);
  });
}

test('a student session cannot remain in the company-manager portal', async ({ page }) => {
  await fillCredentials(page, 'john.doe@student.uonbi.ac.ke');
  await expect(page).toHaveURL(new RegExp('/student/?$'));

  await page.goto('/company-manager');
  // Either the role home or login is a secure denial; the protected manager route must never remain active.
  await expect(page).toHaveURL(/\/(student|login)\/?$/);
  await expect(page).not.toHaveURL(/\/company-manager\/?$/);
});

test('role portal uses the available mobile viewport instead of a desktop sidebar offset', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile viewport geometry is asserted only in the mobile project.');
  const account = accounts.find(({ role }) => role === 'student');
  await fillCredentials(page, account.email);
  await expect(page).toHaveURL(new RegExp(`${account.route}/?$`));

  const viewportWidth = page.viewportSize().width;
  const main = await page.locator('main').boundingBox();
  expect(main).not.toBeNull();
  expect(main.x).toBeLessThanOrEqual(2);
  expect(main.width).toBeGreaterThanOrEqual(viewportWidth - 4);
});
