import { test, expect } from '@playwright/test';

const accounts = [
  { role: 'student', email: 'john.doe@student.uonbi.ac.ke', route: '/student' },
  { role: 'company', email: 'hr@safaricom.co.ke', route: '/company-manager' },
  { role: 'company_supervisor', email: 'jane.smith@safaricom.co.ke', route: '/company' },
  { role: 'academic_supervisor', email: 'supervisor@uonbi.ac.ke', route: '/supervisor' },
  { role: 'institution_admin', email: 'admin@uonbi.ac.ke', route: '/institution' },
  { role: 'super_admin', email: 'superadmin@indutrack.ke', route: '/superadmin' },
];

for (const account of accounts) {
  test(`${account.role} can sign in and retain its authenticated portal session`, async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email Address').fill(account.email);
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(new RegExp(`${account.route.replaceAll('/', '\\/')}\\/?$`));
    await expect(page.getByText('Verifying session...')).toHaveCount(0);

    // A reload must restore the user from the real Sanctum session, not only React state.
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`${account.route.replaceAll('/', '\\/')}\\/?$`));
    await expect(page.getByText('Verifying session...')).toHaveCount(0);
  });
}

test('a student session cannot remain in the company-manager portal', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email Address').fill('john.doe@student.uonbi.ac.ke');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/student\/?$/);

  await page.goto('/company-manager');
  await expect(page).toHaveURL(/\/student\/?$/);
});
