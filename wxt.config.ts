import { defineConfig } from 'wxt';

// Permissions stay minimal on purpose (see PLAN.md). Retailer host permissions are added in M4.
export default defineConfig({
  srcDir: '.',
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
        gecko_android: {
          strict_min_version: '142.0',
        },
      },
    }),
  }),
});
