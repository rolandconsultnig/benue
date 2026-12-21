import { test, expect } from '@playwright/test';

test.describe('CEWERS Smoke Tests', () => {
  
  test('API Health Check', async ({ request }) => {
    // Test the API directly
    const response = await request.get('http://localhost:4000/api/health');
    expect(response.ok()).toBeTruthy();
    
    const body = await response.json();
    expect(body.status).toBe('ok');
    expect(body.info.database.status).toBe('up');
  });

  test('Public Portal Loads and Offers Incident Reporting', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/CEWERS/i);
    await expect(page.getByRole('heading', { name: /Early warning/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Report an incident/i }).first()).toBeVisible();
  });

});
