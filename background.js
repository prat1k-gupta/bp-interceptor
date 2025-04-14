/**
 * BotPenguin API Interceptor - Background Script
 * This script runs in the background and monitors network requests.
 * It uses Chrome's WebRequest API to intercept API calls to BotPenguin
 * and captures the response data for further processing.
 */

// Store captured requests in extension's storage instead of memory
// since service workers can be terminated and restarted

/**
 * Initialize extension data when installed or updated
 * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/runtime/onInstalled
 */
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ 
    capturedRequests: {},        // Store request data
    flowData: null,              // Store the flow API response
    agencyDetails: {},           // Store agency details
    authToken: null,             // Store auth token
    lastUpdated: null,           // Timestamp of last update
    requestProcessed: {}         // Track which requests we've already processed
  });
});

/**
 * Listen for request headers to capture the authorization token
 * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest/onSendHeaders
 */
chrome.webRequest.onSendHeaders.addListener(
  function(details) {
    // console.log("Capturing token", details.url);
    if (details.url.includes('api.v7.botpenguin.com')) {
      // Extract the Authorization header
      const authHeader = details.requestHeaders.find(
        header => header.name.toLowerCase() === 'authorization'
      );
      
      if (authHeader) {
        // Store the bearer token
        chrome.storage.local.set({ authToken: authHeader.value });
      }
    }
  },
  { urls: ["*://api.v7.botpenguin.com/*"] },
  ["requestHeaders"]
);

/**
 * Monitor requests before they're sent to track which ones we need to process
 * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest/onBeforeRequest
 */
chrome.webRequest.onBeforeRequest.addListener(
  function(details) {
    // console.log("Capturing request", details.url);
    // Only process original XHR requests from the website, not our extension's requests
    if (details.type !== 'xmlhttprequest' || details.initiator?.includes('chrome-extension')) {
      return { cancel: false };
    }
    
    // Capture flow requests with dynamic IDs
    if (details.url.match(/api\.v7\.botpenguin\.com\/whatsapp-automation\/flows\/flow\/[a-zA-Z0-9]+/)) {
      chrome.storage.local.get(['capturedRequests', 'requestProcessed'], function(result) {
        const capturedRequests = result.capturedRequests || {};
        const requestProcessed = result.requestProcessed || {};
        
        // Skip if we've already processed this URL recently (within last minute)
        const urlKey = details.url;
        const now = Date.now();
        if (requestProcessed[urlKey] && (now - requestProcessed[urlKey]) < 60000) {
          return;
        }
        
        // Mark this URL as processed with timestamp
        requestProcessed[urlKey] = now;
        
        capturedRequests[details.requestId] = {
          url: details.url,
          method: details.method,
          timestamp: new Date().toISOString(),
          type: 'flow-data'
        };
        
        chrome.storage.local.set({ 
          capturedRequests,
          requestProcessed
        });
      });
    }
    
    // Capture agency details requests
    if (details.url.includes('api.v7.botpenguin.com/agencies/details-for-customer/')) {
      chrome.storage.local.get(['capturedRequests', 'requestProcessed'], function(result) {
        const capturedRequests = result.capturedRequests || {};
        const requestProcessed = result.requestProcessed || {};
        
        // Skip if we've already processed this URL recently
        const urlKey = details.url;
        const now = Date.now();
        if (requestProcessed[urlKey] && (now - requestProcessed[urlKey]) < 60000) {
          return;
        }
        
        // Mark this URL as processed with timestamp
        requestProcessed[urlKey] = now;
        
        capturedRequests[details.requestId] = {
          url: details.url,
          method: details.method,
          timestamp: new Date().toISOString(),
          type: 'agency-details'
        };
        
        chrome.storage.local.set({ 
          capturedRequests,
          requestProcessed 
        });
      });
    }
    
    return { cancel: false };
  },
  { urls: ["*://api.v7.botpenguin.com/*"] },
  ["requestBody"]
);

/**
 * Capture the response bodies when requests complete
 * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest/onCompleted
 */
chrome.webRequest.onCompleted.addListener(
  function(details) {
    // Only process original XHR requests from the website, not our extension's requests
    if (details.type !== 'xmlhttprequest' || details.initiator?.includes('chrome-extension')) {
      return;
    }
    
    chrome.storage.local.get(['capturedRequests', 'requestProcessed'], function(result) {
      const capturedRequests = result.capturedRequests || {};
      
      if (capturedRequests[details.requestId]) {
        // Handle flow data requests - using a different approach to avoid re-requesting
        if (details.url.match(/api\.v7\.botpenguin\.com\/whatsapp-automation\/flows\/flow\/[a-zA-Z0-9]+/)) {
          
          // Get the auth token
          chrome.storage.local.get(['authToken'], function(tokenResult) {
            const authToken = tokenResult.authToken;
            
            if (!authToken) {
              console.error('No authorization token found for capturing response');
              return;
            }
            
            // Use fetch from the background script to avoid triggering another webRequest event
            fetch(details.url, {
              method: 'GET',
              headers: {
                'Accept': 'application/json',
                'Authorization': authToken,
                'X-Extension-Fetch': 'true' // Custom header to identify our extension's fetch
              }
            })
            .then(response => response.json())
            .then(data => {
              // Store the flow data directly
              chrome.storage.local.set({
                flowData: data,
                lastUpdated: new Date().toISOString()
              });
              
              // Clean up the processed requests periodically
              chrome.storage.local.get(['requestProcessed'], function(cleanupResult) {
                const requestProcessed = cleanupResult.requestProcessed || {};
                const now = Date.now();
                
                // Remove entries older than 5 minutes
                Object.keys(requestProcessed).forEach(key => {
                  if (now - requestProcessed[key] > 300000) { // 5 minutes
                    delete requestProcessed[key];
                  }
                });
                
                chrome.storage.local.set({ requestProcessed });
              });
            })
            .catch(error => {
              console.error('Error fetching flow data from background:', error);
            });
          });
        }
      }
    });
  },
  { urls: ["*://api.v7.botpenguin.com/*"] }
);

/**
 * Handle messages from content script
 * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/runtime/onMessage
 */
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === "saveFlowData") {
    chrome.storage.local.set({
      flowData: request.data,
      lastUpdated: new Date().toISOString()
    });
  }
  
  if (request.action === "saveAgencyData") {
    chrome.storage.local.get(['agencyDetails'], function(result) {
      const agencyDetails = result.agencyDetails || {};
      agencyDetails[request.agencyId] = request.data;
      chrome.storage.local.set({ agencyDetails });
    });
  }
  
  if (request.action === "saveAuthToken") {
    if (request.token) {
      chrome.storage.local.set({ 
        authToken: request.token 
      });
    }
  }
}); 