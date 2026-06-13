chrome.commands.onCommand.addListener((command) => {
  if (command === 'activate-capture') activateCapture();
});

chrome.action.onClicked.addListener(() => {
  activateCapture();
});

async function activateCapture() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: [
          'content/color-namer.js',
          'content/extractor.js',
          'content/overlay.js',
          'content/popup-ui.js',
          'content/main.js',
        ],
      });
      // Scripts just injected — main.js auto-starts, nothing more needed
    } catch (e) {
      // Already injected — trigger recapture via message
      chrome.tabs.sendMessage(tab.id, { type: 'CHROMAPIX_RETRIGGER' });
    }
  } catch (e) {
    console.error('Chromapix activateCapture:', e);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'CHROMAPIX_CAPTURE') {
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' })
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true; // indique une réponse asynchrone
  }
});
