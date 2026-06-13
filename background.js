chrome.commands.onCommand.addListener((command) => {
  if (command === 'activate-capture') activateCapture();
});

chrome.action.onClicked.addListener(() => {
  activateCapture();
});

async function activateCapture() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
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
  chrome.tabs.sendMessage(tab.id, { type: 'CHROMAPIX_START' });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'CHROMAPIX_CAPTURE') {
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' })
      .then(sendResponse);
    return true; // indique une réponse asynchrone
  }
});
