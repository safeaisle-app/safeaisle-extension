// Background worker. The daily recall-index update is added in M2/M3.
export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void browser.storage.local.set({ enabled: true });
  });
});
