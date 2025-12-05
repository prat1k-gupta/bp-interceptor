/**
 * BotPenguin API Interceptor - Popup Script
 * This script controls the popup UI that appears when clicking the extension icon.
 * It displays captured data and provides user interface functionality.
 */

/**
 * Initialize popup when the DOM content is loaded
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Document/DOMContentLoaded_event
 */
document.addEventListener('DOMContentLoaded', function() {
  // Add CSS styling for disabled buttons
  const style = document.createElement('style');
  style.textContent = `
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      background-color: #cccccc;
    }
    
    button:not(:disabled) {
      opacity: 1;
      cursor: pointer;
    }
  `;
  document.head.appendChild(style);

  //current url
  let lastParam = '';
  chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
    if (tabs.length > 0) {
      const url = tabs[0].url;
      console.log("Current URL:", url);
      lastParam = url.split('/').pop();
      console.log("Last Param:", lastParam);
    }
  });

  // Check if we have any flow data
  updateUI();

  // Setup tab navigation
  document.getElementById('createFlowTab').addEventListener('click', function(evt) {
    openTab(evt, 'createFlow');
  });
  
  document.getElementById('tab2Button').addEventListener('click', function(evt) {
    openTab(evt, 'tab2');
  });

  // Add event listener for update interaction tab
  document.getElementById('updateInteractionTab').addEventListener('click', function(evt) {
    openTab(evt, 'updateInteraction');
  });

  // Transfer Flow tab
  document.getElementById('transferFlowTab').addEventListener('click', function(evt) {
    openTab(evt, 'transferFlow');
  });

  // Setup collapsible functionality for data preview
  document.getElementById('jsonPreviewHeader').addEventListener('click', function() {
    const dataPreview = document.getElementById('dataPreview');
    const collapseIcon = this.querySelector('.collapse-icon');
    
    // Toggle display of the data preview
    if (dataPreview.style.display === 'none' || dataPreview.style.display === '') {
      dataPreview.style.display = 'block';
      collapseIcon.classList.remove('collapsed');
    } else {
      dataPreview.style.display = 'none';
      collapseIcon.classList.add('collapsed');
    }
  });

  /**
   * Handle clicks on the Copy JSON button
   * Copies the stored flow data to the clipboard
   * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/clipboard
   */
  document.getElementById('copyJsonBtn').addEventListener('click', function() {
    chrome.storage.local.get(['flowData'], function(result) {
      if (result.flowData) {
        try {
          // Convert data to JSON string and copy to clipboard
          const jsonString = JSON.stringify(result.flowData, null, 2);
          navigator.clipboard.writeText(jsonString).then(function() {
            document.getElementById('status').textContent = 'JSON data copied to clipboard!';
            setTimeout(() => {
              document.getElementById('status').textContent = '';
            }, 3000);
          }, function(err) {
            document.getElementById('status').textContent = 'Failed to copy JSON: ' + err;
          });
        } catch (e) {
          document.getElementById('status').textContent = 'Error formatting JSON data: ' + e.message;
        }
      }
    });
  });
  
  /**
   * Handle clicks on the Copy Token button
   * Copies the stored authorization token to the clipboard
   */
  document.getElementById('copyTokenBtn').addEventListener('click', function() {
    chrome.storage.local.get(['authToken'], function(result) {
      if (result.authToken) {
        navigator.clipboard.writeText(result.authToken).then(function() {
          document.getElementById('status').textContent = 'Token copied to clipboard!';
          setTimeout(() => {
            document.getElementById('status').textContent = '';
          }, 3000);
        }, function() {
          document.getElementById('status').textContent = 'Failed to copy token';
        });
      }
    });
  });
  
  /**
   * Handle clicks on the Create FS Interaction button
   * Passes the flow data to a dummy function
   */
  document.getElementById('createFSBtn').addEventListener('click', async function() {
    const button = this;
    const originalText = button.textContent;
    const statusElement = document.getElementById('status');
    const samplingExpIdInput = document.getElementById('samplingExpId');
    const samplingExpId = samplingExpIdInput.value.trim();

    // Validate sampling experience ID
    if (!samplingExpId) {
      statusElement.textContent = 'Please enter a Sampling Experience ID';
      statusElement.style.color = '#F44336';
      setTimeout(() => {
        statusElement.textContent = '';
        statusElement.style.color = '';
      }, 5000);
      return;
    }

    try {
      // Show loading state
      button.disabled = true;
      button.textContent = 'Creating... Please wait';
      statusElement.textContent = 'Creating FS Interaction...';

      const result = await chrome.storage.local.get(['flowData']);
      if (result.flowData) {
        await createInteraction(result.flowData, samplingExpId);
        statusElement.textContent = 'FS Interaction created successfully!';
        statusElement.style.color = '#4CAF50'; // Green color for success
        // Clear the input after successful creation
        samplingExpIdInput.value = '';
      }else {
        statusElement.textContent = 'No flow data available to create FS Interaction';
        statusElement.style.color = '#F44336'; // Red color for error
      }
    } catch (error) {
      console.error('Error:', error);
      statusElement.textContent = `Error: ${error.message || 'Failed to create FS Interaction'}`;
      statusElement.style.color = '#F44336'; // Red color for error
    } finally {
      // Reset button state
      button.disabled = false;
      button.textContent = originalText;
      // Clear success/error message after 5 seconds
      setTimeout(() => {
        statusElement.textContent = '';
        statusElement.style.color = ''; // Reset color
      }, 5000);
    }
  });
  
  // add event list interaction id 
  document.getElementById('interactionId').addEventListener('input', function() {
    const createCQRBtn = document.getElementById('createCQRBtn');
    createCQRBtn.disabled = !this.value.trim();
  });

  /**
   * Handle clicks on the Create CQR APIs button
   * Passes the interaction ID to the dummy function
   */
  document.getElementById('createCQRBtn').addEventListener('click', async function() {
    const button = this;
    const originalText = button.textContent;
    const statusElement = document.getElementById('cqrStatus');
    const interactionId = document.getElementById('interactionId').value.trim();

    // Validate interaction ID
    if (!interactionId) {
      statusElement.textContent = 'Please enter an Interaction ID';
      statusElement.style.color = '#F44336';
      setTimeout(() => {
        statusElement.textContent = '';
        statusElement.style.color = '';
      }, 5000);
      return;
    }

    try {
      // Show loading state
      button.disabled = true;
      button.textContent = 'Creating... Please wait';
      statusElement.textContent = 'Creating CQR APIs...';

      const result = await createCQRAPIs(interactionId);
      
      // Create a detailed status message
      const statusMessage = document.createElement('div');
      statusMessage.innerHTML = `
        <div style="margin-bottom: 8px;">${result.message}</div>
        <div style="font-size: 0.9em; color: #666;">
          Created: ${result.stats.totalApisCreated} APIs<br>
          Failed: ${result.stats.totalApisFailed} APIs<br>
          Updated: ${result.stats.totalApisUpdated} APIs
        </div>
      `;
      
      statusElement.innerHTML = '';
      statusElement.appendChild(statusMessage);
      statusElement.style.color = result.stats.totalApisFailed > 0 ? '#FFA500' : '#4CAF50';

      // Clear the input after successful creation
      document.getElementById('interactionId').value = '';
    } catch (error) {
      console.error('Error:', error);
      statusElement.textContent = `Error: ${error.message}`;
      statusElement.style.color = '#F44336'; // Red color for error
    } finally {
      // Reset button state
      button.disabled = false;
      button.textContent = originalText;
      // Clear success/error message after 8 seconds
      setTimeout(() => {
        statusElement.textContent = '';
        statusElement.style.color = ''; // Reset color
      }, 8000);
    }
  });
  
  /**
   * Listen for storage changes to update the UI automatically
   * This ensures the popup always displays up-to-date information
   * @see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/onChanged
   */
  chrome.storage.onChanged.addListener(function(changes, namespace) {
    if (namespace === 'local' && (changes.flowData || changes.lastUpdated || changes.authToken)) {
      updateUI();
    }
  });
  
  /**
   * Update the popup UI with current data from storage
   * Displays flow data, token information, and updates button states
   */
  function updateUI() {
    chrome.storage.local.get(['flowData', 'lastUpdated', 'authToken', 'previousAuthToken'], function(result) {
      // Update flow data info
      if (result.flowData) {
        document.getElementById('captureStatus').textContent = 'Flow data is ready to use!';
        document.getElementById('captureInfo').style.display = 'block';
        document.getElementById('lastUpdated').textContent = new Date(result.lastUpdated).toLocaleString();
        
        try {
          const flowId = result.flowData.data._id || 
                          result.flowData.data.id || 
                          'Unknown';

          const botId = result.flowData.data._bot || 'Unknown';
          console.log('Bot ID:', botId);

          document.getElementById('flowId').textContent = flowId;
          document.getElementById('botId').textContent = botId;
        } catch (e) {
          document.getElementById('flowId').textContent = 'Unknown';
        }

        //flow name 
        document.getElementById('flowName').textContent = result.flowData.data.name || 'Unknown';
        document.getElementById('updateFlowName').textContent = result.flowData.data.name || 'Unknown';
        
        // Show preview section but keep it collapsed by default
        document.getElementById('jsonPreviewHeader').style.display = 'block';
        document.getElementById('dataPreview').style.display = 'none';
        
        // Ensure collapse icon is in collapsed state
        const collapseIcon = document.querySelector('.collapse-icon');
        if (collapseIcon) {
          collapseIcon.classList.add('collapsed');
        }
        
        // Format and display the preview (but keep it hidden)
        try {
          const preview = JSON.stringify(result.flowData, null, 2);
          // Limit preview to first 2000 chars to avoid performance issues
          if (preview.length > 2000) {
            document.getElementById('dataPreview').textContent = 
              preview.substring(0, 2000) + 
              '...\n\n(Preview truncated. Use "Copy JSON Data" to copy the complete data)';
          } else {
            document.getElementById('dataPreview').textContent = preview;
          }
        } catch (e) {
          document.getElementById('dataPreview').textContent = 'Error formatting JSON data: ' + e.message;
        }
        
        // Check sampling ID before enabling button
        const samplingExpId = document.getElementById('samplingExpId');
        document.getElementById('createFSBtn').disabled = !samplingExpId || !samplingExpId.value.trim();
        document.getElementById('copyJsonBtn').disabled = false;
        document.getElementById('status-badge').textContent = 'Active';
        // Update badge to active state
        const statusBadge = document.getElementById('status-badge');
        statusBadge.classList.add('active');
        statusBadge.classList.remove('inactive');
      } else {
        document.getElementById('captureStatus').textContent = 'No flow data captured yet.';
        document.getElementById('captureInfo').style.display = 'none';
        document.getElementById('jsonPreviewHeader').style.display = 'none';
        document.getElementById('dataPreview').style.display = 'none';
        
        // Reset collapse icon state
        const collapseIcon = document.querySelector('.collapse-icon');
        if (collapseIcon) {
          collapseIcon.classList.remove('collapsed');
        }
        
        document.getElementById('copyJsonBtn').disabled = true;
        document.getElementById('createFSBtn').disabled = true;
        document.getElementById('status-badge').textContent = 'Inactive';
        // Update badge to inactive state
        const statusBadge = document.getElementById('status-badge');
        statusBadge.classList.add('inactive');
        statusBadge.classList.remove('active');
      }
      
      // Update token info
      if (result.authToken) {
        document.getElementById('tokenInfo').style.display = 'block';
        
        // Only show first and last 5 chars of the token for security
        const token = result.authToken;
        const maskedToken = token.substring(0, 8) + '...' + token.substring(token.length - 5);
        document.getElementById('authToken').textContent = maskedToken;
        document.getElementById('copyTokenBtn').disabled = false;
        //show status badge as active
        const statusBadge = document.getElementById('status-badge');
        statusBadge.textContent = 'Active';
        statusBadge.classList.add('active');
        statusBadge.classList.remove('inactive');
        // previous token masked display
        const prevMasked = result.previousAuthToken ? (result.previousAuthToken.substring(0, 8) + '...' + result.previousAuthToken.substring(result.previousAuthToken.length - 5)) : '-';
        const prevMaskedEl = document.getElementById('previousAuthTokenMasked');
        if (prevMaskedEl) prevMaskedEl.textContent = prevMasked;
      } else {
        document.getElementById('tokenInfo').style.display = 'none';
        document.getElementById('copyTokenBtn').disabled = true;

        //show status badge as inactive
        const statusBadge = document.getElementById('status-badge');
        statusBadge.textContent = 'Inactive';
        statusBadge.classList.add('inactive');
        statusBadge.classList.remove('active');
      }
    });
  }

  // Wire Previous Auth Token controls
  const saveCurrentAsPreviousBtn = document.getElementById('saveCurrentAsPreviousBtn');
  const clearPrevBtn = document.getElementById('clearPreviousAuthTokenBtn');
  if (saveCurrentAsPreviousBtn) {
    saveCurrentAsPreviousBtn.addEventListener('click', async function() {
      const statusElement = document.getElementById('status');
      const { authToken } = await chrome.storage.local.get(['authToken']);
      if (!authToken) {
        statusElement.textContent = 'No current token found to save';
        statusElement.style.color = '#F44336';
        setTimeout(() => { statusElement.textContent=''; statusElement.style.color=''; }, 3000);
        return;
      }
      await chrome.storage.local.set({ previousAuthToken: authToken });
      updateUI();
      statusElement.textContent = 'Saved current token as previous';
      statusElement.style.color = '#4CAF50';
      setTimeout(() => { statusElement.textContent=''; statusElement.style.color=''; }, 2000);
    });
  }
  if (clearPrevBtn) {
    clearPrevBtn.addEventListener('click', async function() {
      await chrome.storage.local.remove(['previousAuthToken']);
      updateUI();
      const statusElement = document.getElementById('status');
      statusElement.textContent = 'Previous token cleared';
      statusElement.style.color = '#4CAF50';
      setTimeout(() => { statusElement.textContent=''; statusElement.style.color=''; }, 2000);
    });
  }

  // Add input event listener to control button state
  document.getElementById('samplingExpId').addEventListener('input', function() {
    const createFSBtn = document.getElementById('createFSBtn');
    createFSBtn.disabled = !this.value.trim();
  });

  // Wire Transfer Flow interactions
  const transferJsonEl = document.getElementById('transferFlowJson');
  const duplicateBtn = document.getElementById('duplicateFlowBtn');
  const useCapturedBtn = document.getElementById('useCapturedFlowBtn');
  const transferStatus = document.getElementById('transferStatus');
  const transferBotIdInput = document.getElementById('transferBotId');

  // Enable/disable Duplicate button based on textarea
  function updateDuplicateEnabled() {
    const hasJson = !!transferJsonEl.value.trim();
    const hasBot = !!transferBotIdInput.value.trim();
    duplicateBtn.disabled = !(hasJson && hasBot);
  }

  transferJsonEl.addEventListener('input', updateDuplicateEnabled);
  transferBotIdInput.addEventListener('input', updateDuplicateEnabled);

  // Prefill textarea with captured flow JSON
  useCapturedBtn.addEventListener('click', async function() {
    try {
      const { flowData } = await chrome.storage.local.get(['flowData']);
      if (!flowData) {
        transferStatus.textContent = 'No captured flow found.';
        transferStatus.style.color = '#F44336';
        setTimeout(() => { transferStatus.textContent = ''; transferStatus.style.color = ''; }, 4000);
        return;
      }
      transferJsonEl.value = JSON.stringify(flowData, null, 2);
      updateDuplicateEnabled();
      transferStatus.textContent = 'Loaded captured flow JSON.';
      transferStatus.style.color = '#4CAF50';
      setTimeout(() => { transferStatus.textContent = ''; transferStatus.style.color = ''; }, 2000);
    } catch (e) {
      transferStatus.textContent = 'Failed to load captured flow.';
      transferStatus.style.color = '#F44336';
      setTimeout(() => { transferStatus.textContent = ''; transferStatus.style.color = ''; }, 4000);
    }
  });

  // Duplicate flow button handler
  duplicateBtn.addEventListener('click', async function() {
    const btn = this;
    const originalText = btn.textContent;
    transferStatus.textContent = 'Duplicating flow...';
    transferStatus.style.color = '#666';
    btn.disabled = true;
    try {
      const text = transferJsonEl.value.trim();
      const toBotId = transferBotIdInput.value.trim();
      if (!toBotId) {
        transferStatus.textContent = 'Please enter Target Bot ID';
        transferStatus.style.color = '#F44336';
        return;
      }
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        transferStatus.textContent = 'Invalid JSON. Please fix and try again.';
        transferStatus.style.color = '#F44336';
        return;
      }

      const response = await duplicateFlow(parsed, toBotId);
      if (response && response.success) {
        transferStatus.textContent = response.message || 'Flow duplicated successfully!';
        transferStatus.style.color = '#4CAF50';
      } else if (response && response.error) {
        transferStatus.textContent = response.error;
        transferStatus.style.color = '#F44336';
      } else {
        transferStatus.textContent = 'Unknown response from background.';
        transferStatus.style.color = '#F44336';
      }
    } catch (err) {
      transferStatus.textContent = `Error: ${err.message || 'Failed to duplicate flow'}`;
      transferStatus.style.color = '#F44336';
    } finally {
      updateDuplicateEnabled();
      btn.textContent = originalText;
      setTimeout(() => { transferStatus.textContent = ''; transferStatus.style.color = ''; }, 5000);
    }
  });
  // Add event listener for update interaction button
  document.getElementById('updateInteractionBtn').addEventListener('click', async function() {
    const button = this;
    const originalText = button.textContent;
    const statusElement = document.getElementById('updateStatus');
    const interactionIdInput = document.getElementById('updateInteractionId');
    const interactionId = interactionIdInput.value.trim();

    // Validate interaction ID
    if (!interactionId) {
      statusElement.textContent = 'Please enter an Interaction ID';
      statusElement.style.color = '#F44336';
      setTimeout(() => {
        statusElement.textContent = '';
        statusElement.style.color = '';
      }, 5000);
      return;
    }

    try {
      // Show loading state
      button.disabled = true;
      button.textContent = 'Updating... Please wait';
      statusElement.textContent = 'Updating interaction...';

      const result = await chrome.storage.local.get(['flowData']);
      if (result.flowData) {
        const updateResult = await updateInteraction(interactionId, result.flowData);
        statusElement.textContent = updateResult.message;
        statusElement.style.color = updateResult.success ? '#4CAF50' : '#F44336';
        // Clear the input after successful update
        interactionIdInput.value = '';
      } else {
        throw new Error('No flow data available to update with');
      }
    } catch (error) {
      console.error('Error:', error);
      statusElement.textContent = `Error: ${error.message || 'Failed to update interaction'}`;
      statusElement.style.color = '#F44336';
    } finally {
      // Reset button state
      button.disabled = false;
      button.textContent = originalText;
      // Clear success/error message after 5 seconds
      setTimeout(() => {
        statusElement.textContent = '';
        statusElement.style.color = '';
      }, 5000);
    }
  });
  
  // Add input event listener to control update button state
  const updateInput = document.getElementById('updateInteractionId');
  updateInput.addEventListener('input', function() {
    const updateBtn = document.getElementById('updateInteractionBtn');
    updateBtn.disabled = !this.value.trim();
  });
  
  // Initially disable the update button
  document.getElementById('updateInteractionBtn').disabled = true;

  // Mode toggle event listener
  const modeToggle = document.getElementById('modeToggle');
  
  // Initialize toggle state from storage
  chrome.storage.local.get(['appMode'], function(result) {
    const isProdMode = result.appMode === 'prod';
    modeToggle.checked = isProdMode;
    updateModeLabels(isProdMode);
  });
  
  // Listen for toggle changes
  modeToggle.addEventListener('change', async function() {
    const newMode = this.checked ? 'prod' : 'dev';
    
    // Get current URL param if not already set
    let currentLastParam = lastParam;
    if (!currentLastParam) {
      try {
        const tabs = await chrome.tabs.query({active: true, currentWindow: true});
        if (tabs.length > 0 && tabs[0].url) {
          currentLastParam = tabs[0].url.split('/').pop();
        }
      } catch (e) {
        console.warn('Could not get current URL:', e);
      }
    }
    
    // Add a status indicator
    const statusElement = document.getElementById('status');
    statusElement.textContent = `Switching to ${newMode.toUpperCase()} mode...`;
    
    try {
      const result = await updateAppMode(newMode, currentLastParam);
      console.log("Mode update result:", result);
      
      // Update the mode labels
      updateModeLabels(this.checked);
      
      statusElement.textContent = result.message || `Successfully switched to ${newMode.toUpperCase()} mode`;
      statusElement.style.color = '#4CAF50';
    } catch (error) {
      console.error("Failed to update mode:", error);
      
      // Revert the toggle to previous state
      this.checked = !this.checked;
      
      // Show error message
      const errorMsg = error.message || 'Unknown error occurred';
      statusElement.textContent = `Error: ${errorMsg}`;
      statusElement.style.color = '#F44336';
    }
    
    // Clear the status message after 5 seconds
    setTimeout(() => {
      statusElement.textContent = '';
      statusElement.style.color = '';
    }, 5000);
  });
  
  function updateModeLabels(isProdMode) {
    const modeLabels = document.querySelectorAll('.mode-label');
    modeLabels[0].style.fontWeight = isProdMode ? 'normal' : 'bold';
    modeLabels[1].style.fontWeight = isProdMode ? 'bold' : 'normal';
  }


});

/**
 * Switch tabs in the popup
 * @param {Event} evt - The event that triggered the tab switch
 * @param {string} tabName - The ID of the tab to display
 */
function openTab(evt, tabName) {
  // Hide all tab content
  var tabContents = document.getElementsByClassName('tab-content');
  for (var i = 0; i < tabContents.length; i++) {
    tabContents[i].classList.remove('active');
  }

  // Remove 'active' class from all tab buttons
  var tabButtons = document.getElementsByClassName('tab-button');
  for (var i = 0; i < tabButtons.length; i++) {
    tabButtons[i].classList.remove('active');
  }

  // Show the selected tab content and mark the button as active
  document.getElementById(tabName).classList.add('active');
  evt.currentTarget.classList.add('active');
}

async function createInteraction(flowData, samplingExpId) {
  // Send request to background script instead of making API call directly
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({
      action: "createInteraction",
      flowData: flowData,
      samplingExpId: samplingExpId
    }, response => {
      if (response.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Creates CQR APIs for a given interaction ID
 * @param {string} interactionId - The ID of the interaction
 * @returns {Promise} A promise that resolves when the APIs are created
 */
async function createCQRAPIs(interactionId) {
  // Send request to background script instead of making API call directly
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({
      action: "createCQRAPIs",
      interactionId: interactionId
    }, response => {
      if (response.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Updates an existing interaction with new flow data
 * @param {string} interactionId - The ID of the interaction to update
 * @param {Object} flowData - The flow data to update with
 * @returns {Promise} A promise that resolves when the interaction is updated
 */
async function updateInteraction(interactionId, flowData) {
  // Send request to background script instead of making API call directly
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({
      action: "updateInteraction",
      interactionId: interactionId,
      flowData: flowData
    }, response => {
      if (response.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}


/*
 * Updates the app mode
 * @param {string} newMode - The new app mode
 * @returns {Promise} A promise that resolves when the app mode is updated
 */
async function updateAppMode(newMode, lastParam) {
  // Send request to background script instead of making API call directly
  return new Promise((resolve, reject) => {
    // Add a timeout to handle cases where the background script takes too long
    const timeout = setTimeout(() => {
      reject(new Error('Request timed out. The operation may still be processing. Please wait a moment and check the results.'));
    }, 60000); // 60 second timeout
    
    try {
      chrome.runtime.sendMessage({
        action: "toggleAppMode",
        mode: newMode,
        lastParam: lastParam
      }, response => {
        clearTimeout(timeout);
        
        // Check for runtime.lastError first
        if (chrome.runtime.lastError) {
          console.error("Runtime error:", chrome.runtime.lastError);
          const errorMsg = chrome.runtime.lastError.message;
          // Handle the specific "message port closed" error
          if (errorMsg.includes('message port closed') || errorMsg.includes('port closed')) {
            reject(new Error('Connection to background script was lost. The operation may still be processing. Please wait a moment and try again.'));
          } else {
            reject(new Error(errorMsg));
          }
          return;
        }
        
        // Handle case when response is undefined
        if (!response) {
          console.warn("No response received from background script");
          reject(new Error('No response received from background script. The operation may still be processing.'));
          return;
        }

        if (response.error) {
          reject(new Error(response.error));
        } else if (response.success === false) {
          reject(new Error(response.message || response.error || 'Operation failed'));
        } else {
          resolve(response);
        }
      });
    } catch (err) {
      clearTimeout(timeout);
      console.error("Error sending message:", err);
      reject(err);
    }
  });
}

/**
 * Ask background to duplicate a flow on the current BotPenguin bot
 * @param {Object} flowJson - The source flow JSON
 * @returns {Promise}
 */
async function duplicateFlow(flowJson, toBotId) {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({
        action: 'duplicateFlow',
        flowJson,
        toBotId
      }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!response) {
          resolve({ success: true, message: 'Requested duplication (no confirmation).' });
          return;
        }
        if (response.error) {
          reject(new Error(response.error));
        } else {
          resolve(response);
        }
      });
    } catch (err) {
      reject(err);
    }
  });
}
