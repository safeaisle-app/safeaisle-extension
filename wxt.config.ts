import { defineConfig } from 'wxt';

// Permissions stay minimal on purpose (see PLAN.md). Retailer host permissions are added in M4.
export default defineConfig({
  srcDir: '.',
  // The Firefox sources zip (for AMO review) ignores .gitignore: keep store assets and recall lists out of it.
  zip: { excludeSources: ['store/**', 'dist-index*/**', '.output/**'] },
  manifest: ({ browser }) => ({
    name: 'Safe Aisle',
    description:
      'Warns you when a product you shop for on Amazon, Walmart, Target or eBay matches a U.S. CPSC recall.',
    homepage_url: 'https://safeaisle.app',
    permissions: ['storage', 'alarms'],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'extension@safeaisle.app',
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'] },
        },
        // Keeps web-ext lint clean (data_collection_permissions needs Android 142). Firefox for Android
        // is not offered for 1.0: untick Android in the AMO upload form.
        gecko_android: {
          strict_min_version: '142.0',
        },
      },
    }),
  }),
});
