import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../..');
const prefix = '.rrze-elements-blocks__';
const markup = execFileSync('php', [resolve(__dirname, 'cards.php')], { encoding: 'utf8' });
const mobileWidths = [280, 320, 375, 430];

test.use({ reducedMotion: 'reduce' });

/**
 * Opens production renderers and assets under the two themes' different box models.
 * @param page - Browser page for this test.
 * @param theme - Theme class that selects the gutter and box-sizing rules.
 */
async function openCards(page: Page, theme: string) {
  // Embed the shipped assets so the fixture works offline with Firefox's file-origin policy.
  const styles = ['rrze-elements-blocks.css', 'rrze-elements-blocks-elemental-compatibility.css']
    .map(name => readFileSync(resolve(root, 'assets/css', name), 'utf8')).join('\n');
  const scripts = ['gsap/gsap.min.js', 'gsap/ScrollToPlugin.min.js', 'carousel/rrze-carousel.min.js',
    'content-slider/rrze-content-slider.min.js']
    .map(name => `<script>${readFileSync(resolve(root, 'assets/js', name), 'utf8')}</script>`).join('\n');
  await page.setContent( `<!doctype html><html><head><meta charset="utf-8">
    <style>
      body { margin: 0; --faue_minimal_inline-margin: 20px; --wide-max-width: 1260px; }
      .wp-theme-FAU-Einrichtungen main { margin-inline: 15px; max-width: 667px; }
      .wp-theme-FAU-Einrichtungen * { box-sizing: border-box; }
    </style>
    <style>${styles}</style>
    </head><body class="wp-theme-${theme}"><main>${markup}</main>
    <script>
      // WordPress adds the block class to the renderer's explicit wrapper attributes.
      document.querySelectorAll('${prefix}carousel').forEach(section => section.classList.add('wp-block-rrze-elements-carousel'));
    </script>${scripts}</body></html>`);
}

/**
 * Measures the painted face and its content against the carousel's own scrollport.
 * @param card - Original list card after native snapping or navigation has settled.
 * @returns Visible gaps, face width and largest content overflow in CSS pixels.
 */
function measureCard(card: Locator) {
  return card.evaluate((item) => {
    const list = item.parentElement!;
    const stage = list.parentElement!;
    const face = item.querySelector<HTMLElement>('.rrze-elements-blocks__carousel_feature_card-content')!;
    const rect = face.getBoundingClientRect();
    const viewport = stage.getBoundingClientRect();
    const caption = item.querySelector<HTMLElement>('.rrze-elements-blocks__carousel_feature_card_scientific-text')!;
    const icon = item.querySelector('.rrze-elements-blocks__carousel_feature_card_link_control_icon-container')!;
    return {
      left: rect.left - viewport.left, right: viewport.right - rect.right, width: rect.width,
      stage: stage.clientWidth, gutter: parseFloat(getComputedStyle(list).paddingInlineStart),
      overflow: Math.max(face.scrollWidth - face.clientWidth, caption.scrollWidth - caption.clientWidth,
        caption.offsetWidth - rect.width, icon.getBoundingClientRect().right - rect.right),
    };
  });
}

for (const theme of ['FAU-Elemental', 'FAU-Einrichtungen']) {
  test(`carousel cards fit and keep both end gutters in ${theme}`, async ({ page }) => {
    await openCards(page, theme);
    for (const width of [...mobileWidths, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      for (const carousel of await page.locator(prefix + 'carousel').all()) {
        const stage = carousel.locator(prefix + 'carousel-content');
        const cards = stage.locator('[data-card-layout="list"]');
        const next = carousel.getByRole('button', { name: /Weiter/ });
        await stage.evaluate(el => el.scrollTo({ left: 0, behavior: 'instant' }));
        const first = await measureCard(cards.first());
        const preferred = (width > 1024 ? 520 : 312) + (theme === 'FAU-Elemental' ? 64 : 0);
        const expected = Math.min(preferred, first.stage - 2 * first.gutter);
        expect(Math.abs(first.width - expected)).toBeLessThan(1);
        if (width >= 1280) expect(first.width).toBeGreaterThanOrEqual(320);
        expect(Math.abs(first.left - first.gutter)).toBeLessThan(1);
        expect(first.right).toBeGreaterThanOrEqual(first.gutter - 1);
        expect(first.overflow).toBeLessThanOrEqual(1);

        // At the narrowest size exercise the actual controls. Other sizes use native scrolling.
        if (width === mobileWidths[0]) {
          await next.click();
          await next.click();
          await expect.poll(() => stage.evaluate(el => el.scrollWidth - el.clientWidth - el.scrollLeft)).toBeLessThan(1);
          await expect(next).toBeDisabled();
        } else {
          await stage.evaluate(el => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }));
        }
        const last = await measureCard(cards.last());
        expect(Math.abs(last.width - first.width)).toBeLessThan(1);
        expect(Math.abs(last.right - last.gutter)).toBeLessThan(1);
        expect(last.left).toBeGreaterThanOrEqual(last.gutter - 1);
        expect(last.overflow).toBeLessThanOrEqual(1);
      }
    }
  });
}

test('the active slider card stays centered through navigation and resizing', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openCards(page, 'FAU-Elemental');
  const slider = page.locator(prefix + 'content-slider');
  await slider.locator('[data-slider-direction="1"]').click();
  for (const width of [...mobileWidths, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(slider.locator(prefix + 'content-slider-position')).toHaveText('2 / 3');
    const card = slider.locator('[data-slider-active]');
    await expect(card).toContainText('Teaching');
    await expect.poll(() => card.evaluate(item => {
      const viewport = item.parentElement!.parentElement!.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      const centerError = Math.abs((rect.left + rect.right - viewport.left - viewport.right) / 2);
      const widthError = Math.abs(rect.width - Math.min(960, viewport.width * .8));
      return Math.max(centerError, widthError);
    })).toBeLessThan(1);
  }
});
