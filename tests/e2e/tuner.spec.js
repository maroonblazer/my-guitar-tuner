import { test, expect } from '@playwright/test';

test.describe('Guitar Tuner E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Mock getUserMedia to avoid actual microphone access
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => ({
        getTracks: () => [{ stop: () => {} }],
        getAudioTracks: () => [{ stop: () => {} }]
      });
      
      navigator.mediaDevices.enumerateDevices = async () => [
        {
          deviceId: 'spark2',
          kind: 'audioinput',
          label: 'Spark 2 USB Audio Interface',
          groupId: 'group1'
        }
      ];
    });

    // Navigate to the application
    await page.goto('/index.html');
    
    // Wait for the application to load
    await page.waitForSelector('.tuner-display');
  });

  test('Application loads successfully', async ({ page }) => {
    // Check that main elements are present
    await expect(page.locator('.tuner-display')).toBeVisible();
    await expect(page.locator('#needleMeter')).toBeVisible();
    await expect(page.locator('.note-display')).toBeVisible();
    await expect(page.locator('.frequency-display')).toBeVisible();
  });

  test('UI elements have correct initial state', async ({ page }) => {
    // Check initial note display
    const noteDisplay = page.locator('#noteName');
    await expect(noteDisplay).toHaveText('--');
    
    // Check initial frequency display
    const frequencyDisplay = page.locator('#currentFreq');
    await expect(frequencyDisplay).toContainText('0.00');
    
    // Check tuning selector is visible and has standard tuning
    const tuningSelector = page.locator('#tuningSelect');
    await expect(tuningSelector).toBeVisible();
    await expect(tuningSelector).toHaveValue('standard');
  });

  test('Theme toggle functionality', async ({ page }) => {
    const themeToggle = page.locator('#themeToggle');
    const body = page.locator('body');
    
    // Click theme toggle
    await themeToggle.click();
    
    // Should have changed themes (check if class changed)
    const bodyClasses = await body.getAttribute('class');
    expect(bodyClasses).toBeTruthy();
    
    // Click again to switch back
    await themeToggle.click();
    
    // Should have toggled again
    const newBodyClasses = await body.getAttribute('class');
    expect(newBodyClasses !== bodyClasses).toBeTruthy();
  });

  test('Canvas needle element is present and sized correctly', async ({ page }) => {
    const canvas = page.locator('#needleMeter');
    
    // Check canvas is visible
    await expect(canvas).toBeVisible();
    
    // Check canvas has reasonable dimensions
    const boundingBox = await canvas.boundingBox();
    expect(boundingBox.width).toBeGreaterThan(200);
    expect(boundingBox.height).toBeGreaterThan(100);
  });

  test('Keyboard navigation works correctly', async ({ page }) => {
    // Test tab order
    await page.keyboard.press('Tab');
    
    // First tab should focus tuning selector
    const tuningSelector = page.locator('#tuningSelect');
    await expect(tuningSelector).toBeFocused();
    
    // Next tab should focus theme toggle
    await page.keyboard.press('Tab');
    const themeToggle = page.locator('#themeToggle');
    await expect(themeToggle).toBeFocused();
  });

  test('No JavaScript errors on load', async ({ page }) => {
    const errors = [];
    page.on('console', message => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    
    page.on('pageerror', error => {
      errors.push(error.message);
    });
    
    // Wait a moment for any async errors
    await page.waitForTimeout(1000);
    
    // Check that no errors occurred
    expect(errors.length).toBe(0);
  });

  test('Application layout is responsive', async ({ page }) => {
    // Test at different viewport sizes
    const viewports = [
      { width: 1920, height: 1080 }, // Desktop
      { width: 1024, height: 768 },  // Tablet landscape
      { width: 768, height: 1024 },  // Tablet portrait
    ];
    
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(100); // Allow layout to adjust
      
      // Check that main elements are still visible and properly sized
      await expect(page.locator('.tuner-display')).toBeVisible();
      await expect(page.locator('#needleMeter')).toBeVisible();
      
      const canvas = page.locator('#needleMeter');
      const boundingBox = await canvas.boundingBox();
      
      // Canvas should adapt to viewport but maintain minimum size
      expect(boundingBox.width).toBeGreaterThan(200);
      expect(boundingBox.height).toBeGreaterThan(100);
    }
  });

  test('Page loads within reasonable time', async ({ page }) => {
    const startTime = Date.now();
    
    await page.goto('/index.html');
    await page.waitForSelector('.tuner-display');
    
    const loadTime = Date.now() - startTime;
    
    // Should load within 3 seconds
    expect(loadTime).toBeLessThan(3000);
  });
});