/**
 * BotPenguin API Interceptor - Content Script
 * This script is injected into the web page and interacts with the page's JavaScript context.
 * It captures XHR requests directly from the page using prototype modification.
 */

// Send a startup message to confirm content script is loaded
chrome.runtime.sendMessage({
  action: "contentScriptLoaded",
  pageUrl: window.location.href
}, response => {
  console.log("Content script initialization confirmed:", response);
});

console.log("BotPenguin API Interceptor: Content script loaded and active on this page");

// Add a Copy button next to the Add API button
function addCopyButton() {
  //current tab url
  const currentUrl = window.location.href;
  const lastParam = currentUrl.split('/').pop();
  // Wait for the page to fully load
  setTimeout(() => {
    try {
      console.log("Searching for Add API button...");

      // MOST SPECIFIC: Look directly for the blue button shown in the screenshot
      // Based on the literal "Add API" text and blue button shown in top right of table
      let addApiButton = Array.from(document.querySelectorAll('button')).find(
        btn => btn.textContent.trim() === 'Add API' &&
          window.getComputedStyle(btn).backgroundColor.includes('rgb')
      );

      let addAttributeButton = Array.from(document.querySelectorAll('button')).find(
        btn => btn.textContent.trim() === 'Add Attribute' &&
          window.getComputedStyle(btn).backgroundColor.includes('rgb')
      );

      console.log("Found Add API button:", addApiButton);
      console.log("Found Add Attribute button:", addAttributeButton);

      if (addApiButton || addAttributeButton) {
        console.log("Found Add API button:", addApiButton);

        // Check if we already added our button
        if (document.getElementById('bp-copy-selected-btn')) {
          console.log("Copy button already exists");
          return;
        }

        // Create the new Copy button
        const copyButton = document.createElement('button');
        copyButton.textContent = 'Copy Selected';
        copyButton.id = 'bp-copy-selected-btn';
        // Match the styling from the screenshot (blue button)
        copyButton.style.cssText = `
          margin-right: 10px;
          background-color: #4285f4;
          color: white;
          border: none;
          padding: 8px 16px;
          border-radius: 4px;
          cursor: pointer;
          font-size: 14px;
          font-weight: 500;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        `;

        // Add hover effect
        copyButton.onmouseover = function () {
          this.style.backgroundColor = '#3367d6';
        };
        copyButton.onmouseout = function () {
          this.style.backgroundColor = '#4285f4';
        };

        // Add the copy functionality
        copyButton.addEventListener('click', function () {
          const selectedTexts = getSelectedRowData();
          if (!selectedTexts?.length) {
            showNotification('No rows selected. Please check at least one checkbox.', 'warning');
            return;
          }

          //send this to background script
          chrome.runtime.sendMessage({
            action: "copySelectedRowData",
            page: lastParam,
            selectedTexts: selectedTexts
          }, response => {
            if (response.success) {
              console.log("Background script response:", response.stats);
              if (lastParam === 'attribute') {
                showNotification(`Successfully created ${response.stats.totalAttributesCreated} attributes.`, 'success');
              } else {
                showNotification(`Successfully created ${response.stats.totalApisCreated} APIs.`, 'success');
              }
              //refresh the page
              window.location.reload();
            } else {
              console.log("Background script response:", response);
            }

          });
        });

        // Insert the copy button before the Add API button
        if (addApiButton) {
          addApiButton.parentNode.insertBefore(copyButton, addApiButton);
        }
        if (addAttributeButton) {
          addAttributeButton.parentNode.insertBefore(copyButton, addAttributeButton);
        }
        console.log("Copy button added successfully");
      } else {
        console.log("Add API button not found");
      }
    } catch (e) {
      console.error("Error adding copy button:", e);
    }
  }, 1000); // Wait 1 second for the page to load
}

// Call the function to add the copy button
addCopyButton();

// Keep checking for the button in case the page changes/reloads
setInterval(function () {
  if (!document.getElementById('bp-copy-selected-btn')) {
    addCopyButton();
  }
}, 5000); // Check every 5 seconds

// Keep track of recently processed URLs to avoid duplicate handling
const processedUrls = new Map();

/**
 * Listen for messages from the background script
 * Most functionality has been moved to direct interception, but maintaining this
 * for backward compatibility and potential future enhancements.
 * 
 * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/runtime/onMessage
 */
chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  console.log("Content script received message:", request);
  // Legacy support - no longer used but kept for backward compatibility
  if (request.action === "fetchFlowData" || request.action === "fetchAgencyData") {
    console.log('Legacy request handler triggered, these should no longer be called');
    sendResponse({ status: 'Deprecated' });
    return true;
  }
  // Default response if no action matched
  sendResponse({ error: "Unknown action", success: false });
  return true; // Required for async response
});

/**
 * Sets up XHR interception by modifying the XMLHttpRequest prototype
 * This allows us to capture request details, headers, and response bodies
 * 
 * @see https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest
 * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Function/apply
 */
function setupXHRInterceptor() {
  // Store original methods to call later
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  const originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;

  /**
   * Override the open method to capture URL and method
   * @see https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest/open
   */
  XMLHttpRequest.prototype.open = function (method, url) {
    this._url = url;
    this._method = method;
    this._requestHeaders = {};
    return originalOpen.apply(this, arguments);
  };

  /**
   * Override the setRequestHeader method to capture headers, especially the authorization token
   * @see https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest/setRequestHeader
   */
  XMLHttpRequest.prototype.setRequestHeader = function (header, value) {
    console.log("BotPenguin API Interceptor: Content script active - monitoring XHR requests");
    // Capture authorization header for token extraction
    if (header.toLowerCase() === 'authorization') {
      this._requestHeaders['authorization'] = value;

      // Store the token in extension storage
      chrome.runtime.sendMessage({
        action: "saveAuthToken",
        token: value
      });
    }
    return originalSetRequestHeader.apply(this, arguments);
  };

  /**
   * Override the send method to capture response data
   * @see https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest/send
   */
  XMLHttpRequest.prototype.send = function () {
    const xhr = this;

    // Intercept the load event to capture responses
    xhr.addEventListener('load', function () {
      // Only process BotPenguin flow API responses
      if (xhr._url && xhr._url.match(/api\.v7\.botpenguin\.com\/whatsapp-automation\/flows\/flow\/[a-zA-Z0-9]+/)) {
        const url = xhr._url;

        // Skip if we've processed this URL recently (within last 10 seconds)
        const now = Date.now();
        if (processedUrls.has(url)) {
          const lastProcessed = processedUrls.get(url);
          if (now - lastProcessed < 10000) { // 10 seconds
            return;
          }
        }

        // Mark as processed
        processedUrls.set(url, now);

        // Clean old entries from the processedUrls map every minute
        if (processedUrls.size > 20) {
          for (const [key, timestamp] of processedUrls.entries()) {
            if (now - timestamp > 60000) { // 1 minute
              processedUrls.delete(key);
            }
          }
        }

        try {
          // Only proceed if we have a valid response
          if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
            const responseData = JSON.parse(xhr.responseText);

            // Store the captured data
            chrome.runtime.sendMessage({
              action: "saveFlowData",
              data: responseData
            });

            showNotification('Flow data captured! Open extension to view.', 'success');
          }
        } catch (error) {
          console.error('Error parsing XHR response:', error);
        }
      }
    });

    return originalSend.apply(this, arguments);
  };
}

// Setup the XHR interceptor
setupXHRInterceptor();

/**
 * Display a notification to the user
 * Creates a temporary floating div element that shows a message and fades out
 * 
 * @param {string} message - The message to display
 * @param {string} type - 'success' or 'error' to control styling
 */
function showNotification(message, type = 'success') {
  // Check if we already have a notification
  const existingNotification = document.querySelector('.bp-extension-notification');
  if (existingNotification) {
    // Update existing notification
    existingNotification.textContent = message;
    existingNotification.style.backgroundColor = type === 'success' ? '#4CAF50' : '#F44336';

    // Reset the fade timeout
    clearTimeout(existingNotification._fadeTimeout);
    existingNotification._fadeTimeout = setTimeout(() => {
      existingNotification.style.opacity = '0';
      setTimeout(() => existingNotification.remove(), 500);
    }, 3000);

    return;
  }

  // Create a new notification
  const notification = document.createElement('div');
  notification.className = 'bp-extension-notification';
  notification.style.position = 'fixed';
  notification.style.top = '20px';
  notification.style.right = '20px';
  notification.style.padding = '15px';
  notification.style.backgroundColor = type === 'success' ? '#4CAF50' : '#F44336';
  notification.style.color = 'white';
  notification.style.borderRadius = '5px';
  notification.style.zIndex = '9999';
  notification.style.boxShadow = '0 2px 10px rgba(0,0,0,0.2)';
  notification.style.transition = 'opacity 0.5s';
  notification.innerText = message;

  document.body.appendChild(notification);

  // Store the timeout so we can clear it if needed
  notification._fadeTimeout = setTimeout(() => {
    notification.style.opacity = '0';
    setTimeout(() => notification.remove(), 500);
  }, 3000);
}

/**
 * Function to get text from second td when checkbox is checked
 * Directly runs in the page context since this is a content script
 */
function getSelectedRowData() {
  // Get all checkboxes in the table
  const checkboxes = document.querySelectorAll('tr td input[type="checkbox"]');
  console.log("Found checkboxes:", checkboxes.length);

  const selectedTexts = [];

  // Loop through each checkbox
  checkboxes.forEach((checkbox, idx) => {

    if (checkbox.checked && !checkbox.name) {
      // Find the parent row
      const row = checkbox.closest('tr');
      if (row) {
        // Get the second td cell in this row
        const secondTd = row.querySelector('td:nth-child(2)');
        if (secondTd) {
          // Get the anchor text or direct text content
          const anchor = secondTd.querySelector('a.view-payload');
          const text = anchor ? anchor.textContent.trim() : secondTd.textContent.trim();
          selectedTexts.push(text);
        }
      }
    }
  });

  // console.log("Selected texts:", selectedTexts);
  return selectedTexts;
}


