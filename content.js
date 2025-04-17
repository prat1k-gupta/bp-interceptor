/**
 * BotPenguin API Interceptor - Content Script
 * This script is injected into the web page and interacts with the page's JavaScript context.
 * It captures XHR requests directly from the page using prototype modification.
 */

console.log("BotPenguin API Interceptor: Content script loaded and active on this page");

// Keep track of recently processed URLs to avoid duplicate handling
const processedUrls = new Map();

/**
 * Listen for messages from the background script
 * Most functionality has been moved to direct interception, but maintaining this
 * for backward compatibility and potential future enhancements.
 * 
 * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/runtime/onMessage
 */
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  // Legacy support - no longer used but kept for backward compatibility
  if (request.action === "fetchFlowData" || request.action === "fetchAgencyData") {
    console.log('Legacy request handler triggered, these should no longer be called');
    sendResponse({status: 'Deprecated'});
  }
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
  XMLHttpRequest.prototype.open = function(method, url) {
    this._url = url;
    this._method = method;
    this._requestHeaders = {};
    return originalOpen.apply(this, arguments);
  };
  
  /**
   * Override the setRequestHeader method to capture headers, especially the authorization token
   * @see https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest/setRequestHeader
   */
  XMLHttpRequest.prototype.setRequestHeader = function(header, value) {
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
  XMLHttpRequest.prototype.send = function() {
    const xhr = this;
    
    // Intercept the load event to capture responses
    xhr.addEventListener('load', function() {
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

