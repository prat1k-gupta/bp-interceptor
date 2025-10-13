/**
 * BotPenguin API Interceptor - Background Script
 * This script runs in the background and monitors network requests.
 * It uses Chrome's WebRequest API to intercept API calls to BotPenguin
 * and captures the response data for further processing.
 */

import { parseToFsFormInput, snakeToTitleCase } from "./helper.js";

console.log("BotPenguin API Interceptor: Background script loaded and active");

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
    requestProcessed: {},        // Track which requests we've already processed
    appMode: 'dev'               // Default to dev mode
  });
});

/**
 * Listen for messages from content scripts and popup
 */
chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
  // Track when content scripts are loaded
  if (message.action === "contentScriptLoaded") {
    console.log("Content script loaded on:", message.pageUrl);
    console.log("Content script sender:", sender);

    // Confirm receipt to the content script
    sendResponse({ status: "received", timestamp: new Date().toISOString() });

    // Track which tabs have content scripts loaded (optional)
    if (sender.tab && sender.tab.id) {
      // You could store this in local storage if needed
      console.log(`Content script active in tab ${sender.tab.id}`);
    }
  }

  // Handle app mode toggle between dev and prod
  if (message.action === "toggleAppMode") {
    const newMode = message.mode;
    const lastParam = message.lastParam;
    console.log(`Switching application mode to: ${newMode}`);
    console.log(`Last param: ${lastParam}`);
    try {
      const result = await handleToggleAppMode(newMode, lastParam);
      sendResponse(result);
    } catch (error) {
      console.error('Error toggling app mode:', error);
      sendResponse({ error: error.message });
    }
  }

  return true; // Keep the messaging channel open for async responses
});

/**
 * Listen for request headers to capture the authorization token
 * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest/onSendHeaders
 */
chrome.webRequest.onSendHeaders.addListener(
  function (details) {
    console.log("BotPenguin API Interceptor: Background script active - monitoring requests to BotPenguin API");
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
  function (details) {
    // console.log("Capturing request", details.url);
    // Only process original XHR requests from the website, not our extension's requests
    if (details.type !== 'xmlhttprequest' || details.initiator?.includes('chrome-extension')) {
      return { cancel: false };
    }

    // Capture flow requests with dynamic IDs
    if (details.url.match(/api\.v7\.botpenguin\.com\/whatsapp-automation\/flows\/flow\/[a-zA-Z0-9]+/)) {
      chrome.storage.local.get(['capturedRequests', 'requestProcessed'], function (result) {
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
      chrome.storage.local.get(['capturedRequests', 'requestProcessed'], function (result) {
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
  function (details) {
    // Only process original XHR requests from the website, not our extension's requests
    if (details.type !== 'xmlhttprequest' || details.initiator?.includes('chrome-extension')) {
      return;
    }

    chrome.storage.local.get(['capturedRequests', 'requestProcessed'], function (result) {
      const capturedRequests = result.capturedRequests || {};

      if (capturedRequests[details.requestId]) {
        // Handle flow data requests - using a different approach to avoid re-requesting
        if (details.url.match(/api\.v7\.botpenguin\.com\/whatsapp-automation\/flows\/flow\/[a-zA-Z0-9]+/)) {

          // Get the auth token
          chrome.storage.local.get(['authToken'], function (tokenResult) {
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
                chrome.storage.local.get(['requestProcessed'], function (cleanupResult) {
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
chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {

  console.log("Action received:", request.action);

  if (request.action === "saveFlowData") {
    chrome.storage.local.set({
      flowData: request.data,
      lastUpdated: new Date().toISOString()
    });
  }

  if (request.action === "saveAgencyData") {
    chrome.storage.local.get(['agencyDetails'], function (result) {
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

  // Handle API calls from popup.js
  if (request.action === "createInteraction") {
    handleCreateInteraction(request.flowData, request.samplingExpId)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ error: error.message }));
    return true; // Required for async sendResponse
  }

  if (request.action === "createCQRAPIs") {
    handleCreateCQRAPIs(request.interactionId,)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ error: error.message }));
    return true; // Required for async sendResponse
  }

  if (request.action === "updateInteraction") {
    handleUpdateInteraction(request.interactionId, request.flowData)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ error: error.message }));
    return true; // Required for async sendResponse
  }

  if (request.action === "copySelectedRowData") {
    console.log("Copying selected row data for page:", request)
    handleCopySelectedRowData(request.page, request.selectedTexts)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ error: error.message }));
    return true; // Required for async sendResponse
  }
});

/**
 * Create an interaction by calling the localhost API
 * @param {Object} flowData - The flow data to use
 * @param {string} samplingExpId - The sampling experience ID
 * @returns {Promise<Object>} - API response
 */
async function handleCreateInteraction(flowData, samplingExpId) {
  try {
    const url = 'https://sampling.freestand.in/api/trpc/form.createInteractionFromBP?batch=createInteractionFromBP';

    // Prepare the request data

    const formInput = parseToFsFormInput(flowData, samplingExpId);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(formInput)
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Error creating interaction:', error);
    throw error;
  }
}

/**
 * Create CQR APIs by calling the localhost API
 * @param {string} interactionId - The interaction ID
 * @returns {Promise<Object>} - API response
 */
async function handleCreateCQRAPIs(interactionId) {
  try {
    const url = 'https://sampling.freestand.in/api/trpc/form.createBotPenguinApis?batch=1createBotPenguinApis';


    //get auth token from storage
    const authToken = await chrome.storage.local.get('authToken');

    const requestBody = {
      "0": {
        "json": {
          "interactionId": interactionId,
          "authToken": authToken.authToken.replace("Bearer ", "")
        }
      }
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }
    const data = await response.json();

    console.log('API Response:', data);

    if (data.length > 0 && data[0]?.error?.json?.message) {
      const errorMessage = data[0].error.json.message;
      console.log('Error message:', errorMessage);
      if (!response.ok) {
        throw new Error(errorMessage);
      }
    }

    // Check if we have a successful result
    if (data.length > 0) {
      const stats = data[0].result.data.json.result;
      return {
        success: true,
        message: `Successfully created ${stats.totalApisCreated} APIs. ${stats.totalApisFailed ? `Failed to create ${stats.totalApisFailed} APIs.` : `Updated ${stats.totalApisUpdated} APIs.`}`,
        stats
      };
    } else {
      throw new Error('Invalid response format from server');
    }

  } catch (error) {
    console.error('Error creating CQR APIs:', error);
    throw error;
  }
}

/**
 * Update an interaction by calling the localhost API
 * @param {string} interactionId - The interaction ID
 * @param {Object} flowData - The flow data to use
 * @returns {Promise<Object>} - API response
 */
async function handleUpdateInteraction(interactionId, flowData) {
  try {
    const url = 'https://sampling.freestand.in/api/trpc/form.updateInteractionFromBP?batch=1updateInteractionFromBP';


    const formInput = parseToFsFormInput(flowData, '');

    const requestBody = {
      "0": {
        "json": {
          "interactionId": interactionId,
          "pages": formInput[0].json.pages
        }
      }
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();
    console.log('Update response:', data);
    if (data.length > 0) {
      const stats = data[0].result.data.json.result;
      return {
        success: true,
        message: `Successfully updated interaction. ${stats.totalPagesCreated} pages created. ${stats.totalQuestionsCreated} questions created.`,
        stats
      };
    } else {
      throw new Error('Invalid response format from server');
    }
  } catch (error) {
    console.error('Error updating interaction:', error);
    throw error;
  }
}

/** 
 * Copy selected row data to clipboard for API page
 * @param {string[]} selectedTexts - The selected texts
 * @returns {Promise<Object>} - API response
 */
async function handleCopySelectedRowDataApi(selectedTexts) {

  //auth token
  const authToken = await chrome.storage.local.get('authToken');

  if (!authToken.authToken) {
    throw new Error('No authorization token found for capturing response');
  }

  //Get all requests 
  const requestsUrl = 'https://api.v7.botpenguin.com/integrations/api-requests/get-requests'

  //hit post request to get requests
  const response = await fetch(requestsUrl, {
    method: 'POST',
    body: JSON.stringify({ page: 1, limit: 100, createdAt: true, search: '' }),
    headers: {
      'Content-Type': 'application/json',
      'Authorization': authToken.authToken
    }
  });

  const responseJson = await response.json();
  const data = responseJson.data;

  console.log('API Response:', data);
  console.log('Selected texts:', selectedTexts);
  //filter requests by selectedTexts
  const filteredRequests = data.filter(request => {
    const requestName = snakeToTitleCase(request.name);
    console.log('Request name:', requestName);
    return selectedTexts.includes(requestName);
  });

  const updatedFilteredRequests = filteredRequests.map(request => {
    delete request._id;
    delete request.createdAt;
    delete request.updatedAt;
    delete request.__v;
    delete request._customer;

    return {
      ...request,
      name: "(Copy) " + request.name
    }
  });

  updatedFilteredRequests.forEach(async (request) => {
    //create these on bp
    const createRequestsUrl = 'https://api.v7.botpenguin.com/integrations/api-requests/create'

    const createRequestsResponse = await fetch(createRequestsUrl, {
      method: 'POST',
      body: JSON.stringify(request),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authToken.authToken
      }
    });

    const createRequestsResponseJson = await createRequestsResponse.json();
    console.log('Create requests response:', createRequestsResponseJson);
    return createRequestsResponseJson;
  });

  return {
    success: true,
    message: `Successfully created ${updatedFilteredRequests.length} APIs.`,
    stats: {
      totalApisCreated: updatedFilteredRequests.length
    }
  };
}

/**
 * Copy selected row data to clipboard for attribute page
 * @param {string[]} selectedTexts - The selected texts
 * @returns {Promise<Object>} - API response
 */
async function handleCopySelectedRowDataAttribute(selectedTexts) {
  //get all attributes
  const authToken = await chrome.storage.local.get('authToken');

  if (!authToken.authToken) {
    throw new Error('No authorization token found for capturing response');
  }

  const attributesUrl = 'https://api.v7.botpenguin.com/inbox/attributes'

  //hit get request to get attributes
  const attributesResponse = await fetch(attributesUrl, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': authToken.authToken
    }
  });

  const attributesResponseJson = await attributesResponse.json();
  const attributes = attributesResponseJson.data;

  console.log('Attributes:', attributes);

  //filter attributes by selectedTexts
  const filteredAttributes = attributes.filter(attribute => {
    return selectedTexts.includes(attribute?.displayName);
  });

  console.log('Filtered attributes:', filteredAttributes);

  const updatedFilteredAttributes = filteredAttributes.map(attribute => {
    delete attribute._id;
    delete attribute.createdAt;
    delete attribute.updatedAt;
    delete attribute.__v;
    delete attribute._user;
    delete attribute.hide;

    return {
      ...attribute,
      displayName: "(Copy) " + attribute.displayName,
      key: "copy_" + attribute.key
    }
  });

  updatedFilteredAttributes.forEach(async (attribute) => {
    //create these on bp
    const createAttributesUrl = 'https://api.v7.botpenguin.com/inbox/attributes'

    const createAttributesResponse = await fetch(createAttributesUrl, {
      method: 'POST',
      body: JSON.stringify(attribute),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authToken.authToken
      }
    });

    const createAttributesResponseJson = await createAttributesResponse.json();
    console.log('Create attributes response:', createAttributesResponseJson);
  });

  return {
    success: true,
    message: `Successfully created ${filteredAttributes.length} attributes.`,
    stats: {
      totalAttributesCreated: filteredAttributes.length
    }
  };
}

/**
 * Copy selected row data to clipboard
 * @param {string} page - The page number
 * @param {string[]} selectedTexts - The selected texts
 * @returns {Promise<Object>} - API response
 */
async function handleCopySelectedRowData(page, selectedTexts) {

  console.log("Copying selected row data for page:", page);
  console.log("Selected texts:", selectedTexts);

  switch (page) {
    case 'api':
      const apiResponse = await handleCopySelectedRowDataApi(selectedTexts);
      return apiResponse;
    case 'attribute':
      const attributeResponse = await handleCopySelectedRowDataAttribute(selectedTexts);
      return attributeResponse;
    default:
      throw new Error('Invalid page');
  }
}

// Handle app mode toggle between dev and prod
async function handleToggleAppMode(mode, lastParam) {
  try {
    if (lastParam !== 'api') {
      return {
        success: false,
        message: 'This feature is only available on the API page.'
      };
    }
    
    // Get auth token from storage
    const tokenResult = await chrome.storage.local.get(['authToken']);
    const authToken = tokenResult.authToken;
    
    if (!authToken) {
      return {
        success: false,
        message: 'No authorization token found. Please login to BotPenguin first.'
      };
    }

    //Get all the api requests
    const apiRequestsUrl = 'https://api.v7.botpenguin.com/integrations/api-requests/get-requests';

    const apiRequestsResponse = await fetch(apiRequestsUrl, {
      method: 'POST', // Changed from GET to POST based on the body content
      body: JSON.stringify({ page: 1, limit: 100, createdAt: true, search: '' }),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authToken
      }
    });

    if (!apiRequestsResponse.ok) {
      throw new Error(`API error: ${apiRequestsResponse.status}`);
    }

    const apiRequestsResponseJson = await apiRequestsResponse.json();
    const apiRequests = apiRequestsResponseJson.data;

    console.log('API Requests:', apiRequests);

    /*
       devModeUrlHost: https://sapi.freestand.in/api/v1/
       prodModeUrlHost: https://api.freestand.in/api/v1/
       localDevModeUrlHost: http://api.localhost:8080/api/v1/
    */

    let devModeUrlHost = 'https://sapi.freestand.in/api/v1/'
    const prodModeUrlHost = 'https://api.freestand.in/api/v1/';
    const localDevModeUrlHost = 'http://api.localhost:8080/api/v1/';

    const devModeApiRequests = apiRequests.filter(request => request.url.includes(devModeUrlHost) || request.url.includes(localDevModeUrlHost));
    const prodModeApiRequests = apiRequests.filter(request => request.url.includes(prodModeUrlHost));

    console.log('Dev Mode API Requests:', devModeApiRequests);
    console.log('Prod Mode API Requests:', prodModeApiRequests);

    //update the api requests
    const updateApiRequestsUrl = 'https://api.v7.botpenguin.com/integrations/api-requests/update';
    
    let updatedCount = 0;

    if (mode === 'dev') {
      //update the prod mode api requests to dev mode
      for (const request of prodModeApiRequests) {
        //update the url
        const updatedRequest = { ...request };
        updatedRequest.url = updatedRequest.url.replace(prodModeUrlHost, devModeUrlHost);
        
        const updateApiRequestResponse = await fetch(updateApiRequestsUrl, {
          method: 'PUT',
          body: JSON.stringify(updatedRequest),
          headers: {
            'Content-Type': 'application/json',
            'Authorization': authToken
          }
        });
        
        if (updateApiRequestResponse.ok) {
          updatedCount++;
        }
      }
    } else {
      //update the dev mode api requests to prod mode
      for (const request of devModeApiRequests) {
        //update the url
        const updatedRequest = { ...request };
        updatedRequest.url = updatedRequest.url.replace(devModeUrlHost, prodModeUrlHost);
        updatedRequest.url = updatedRequest.url.replace(localDevModeUrlHost, prodModeUrlHost);
        
        
        const updateApiRequestResponse = await fetch(updateApiRequestsUrl, {
          method: 'PUT',
          body: JSON.stringify(updatedRequest),
          headers: {
            'Content-Type': 'application/json',
            'Authorization': authToken
          }
        });
        
        if (updateApiRequestResponse.ok) {
          updatedCount++;
        }
      }
    }

    // Store the mode in local storage
    await chrome.storage.local.set({ appMode: mode });

    return {
      success: true,
      message: `Successfully updated ${updatedCount} API requests to ${mode} mode.`,
      stats: {
        totalApiRequestsUpdated: updatedCount
      }
    };
  } catch (error) {
    console.error('Error toggling app mode:', error);
    return {
      success: false,
      message: `Error: ${error.message}`
    };
  }
}