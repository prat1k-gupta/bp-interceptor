# BotPenguin API Interceptor

A Chrome extension that intercepts API requests from BotPenguin, captures the responses, and allows you to view and export the data.

## Features

- 🔍 Captures API responses from BotPenguin's flow API endpoints
- 🔑 Extracts and securely stores authentication tokens
- 📋 Provides a convenient way to copy JSON data and tokens
- 🔄 Prevents duplicate requests and handles automatic data refreshing
- 🛡️ Implements safeguards to avoid request loops

## Installation

### Development/Local Installation

1. Clone this repository or download the code
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" using the toggle in the top right
4. Click "Load unpacked" and select the directory containing this extension
5. The extension icon should now appear in your browser toolbar

## Usage

1. Navigate to `https://chat.freestand.in/bot-builder/canvas` or any BotPenguin interface
2. The extension will automatically intercept API calls to the BotPenguin flow endpoints
3. When a response is captured, you'll see a green notification
4. Click the extension icon to open the popup interface
5. View the captured data in the preview area
6. Use the "Copy JSON Data" button to copy the complete response to your clipboard
7. Use the "Copy Token" button to copy the authentication token if needed

## How It Works

### Architecture Overview

The extension uses a combination of Chrome's WebRequest API and XHR prototype modification to capture requests and responses:

```
WEBPAGE ⟷ CONTENT SCRIPT ⟷ BACKGROUND SCRIPT ⟷ POPUP UI
```

### Components

#### 1. Background Script (background.js)

The background script runs continuously and monitors network traffic using Chrome's WebRequest API. It:

- Listens for requests to BotPenguin API endpoints
- Captures authentication tokens from request headers
- Stores captured data in the extension's storage
- Manages the request processing lifecycle

API References:
- [chrome.webRequest](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest)
- [chrome.storage](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage)

#### 2. Content Script (content.js)

The content script is injected into web pages and interacts directly with the page's JavaScript context. It:

- Modifies the XMLHttpRequest prototype to intercept requests
- Captures response bodies directly from XHR responses
- Extracts authentication tokens from request headers
- Sends captured data to the background script
- Displays notifications for successful captures

API References:
- [XMLHttpRequest](https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest)
- [Content Scripts](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts)

#### 3. Popup UI (popup.html, popup.js)

The popup interface appears when clicking the extension icon. It:

- Displays the current status (active/inactive)
- Shows a preview of the captured data
- Provides buttons to copy the data or token
- Updates in real-time when new data is captured

API References:
- [Popups](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Popups)
- [chrome.tabs](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs)

### Data Flow

1. User navigates to BotPenguin website
2. Browser makes API requests to BotPenguin servers
3. Extension intercepts these requests through:
   - WebRequest API in the background script
   - XHR prototype modification in the content script
4. Response data is captured and stored in extension storage
5. UI is updated to show the captured data
6. User can view and copy the data through the popup interface

### Preventing Request Loops

The extension implements multiple safeguards to prevent infinite request loops:

1. URL-based tracking with timestamps
2. Request type filtering
3. Source/initiator checking
4. Timeout-based throttling

## Technical Details

### Network Request Interception Methods

#### Chrome WebRequest API

```javascript
chrome.webRequest.onSendHeaders.addListener(function(details) {
  // Captures request headers (like Authorization tokens)
}, { urls: ["*://api.v7.botpenguin.com/*"] }, ["requestHeaders"]);
```

#### XHR Prototype Modification

```javascript
// Override the send method to capture response data
XMLHttpRequest.prototype.send = function() {
  this.addEventListener('load', function() {
    // Access response body when loaded
    const responseData = JSON.parse(this.responseText);
    // Process the response data
  });
  return originalSend.apply(this, arguments);
};
```

### Storage

The extension uses Chrome's `storage.local` API to persist data between sessions:

```javascript
chrome.storage.local.set({
  flowData: responseData,       // The API response
  authToken: token,             // The auth token
  lastUpdated: timestamp        // When it was last updated
});
```

## Troubleshooting

### No Data Being Captured

If the extension isn't capturing any data:

1. Make sure you're on the correct website (`https://chat.freestand.in/bot-builder/canvas`)
2. Check that the extension is enabled in Chrome's extension manager
3. The target API might have changed its URL pattern - check the browser's network tab

### UI Not Updating

If the popup UI doesn't reflect the latest data:

1. Close and reopen the popup
2. Refresh the page you're on
3. Check Chrome's console for any error messages

## License

This project is available under the MIT License.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

---

Developed for BotPenguin API data capture and analysis. 