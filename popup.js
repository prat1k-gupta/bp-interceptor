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

  // Check if we have any flow data
  updateUI();

  // Setup tab navigation
  document.getElementById('createFlowTab').addEventListener('click', function(evt) {
    openTab(evt, 'createFlow');
  });
  
  document.getElementById('tab2Button').addEventListener('click', function(evt) {
    openTab(evt, 'tab2');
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
  document.getElementById('createFSBtn').addEventListener('click', function() {
    chrome.storage.local.get(['flowData'], function(result) {
      if (result.flowData) {
        createFSInteraction(result.flowData);
        document.getElementById('status').textContent = 'FS Interaction creation initiated!';
        setTimeout(() => {
          document.getElementById('status').textContent = '';
        }, 3000);
      }
    });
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
    chrome.storage.local.get(['flowData', 'lastUpdated', 'authToken'], function(result) {
      // Update flow data info
      if (result.flowData) {
        document.getElementById('captureStatus').textContent = 'Flow data is ready to use!';
        document.getElementById('captureInfo').style.display = 'block';
        document.getElementById('lastUpdated').textContent = new Date(result.lastUpdated).toLocaleString();
        
        // Try to extract flow ID
        try {
          const flowId = result.flowData._id || 
                          result.flowData.id || 
                          'Unknown';
          document.getElementById('flowId').textContent = flowId;
        } catch (e) {
          document.getElementById('flowId').textContent = 'Unknown';
        }
        
        // Show preview section
        document.getElementById('jsonPreviewHeader').style.display = 'block';
        document.getElementById('dataPreview').style.display = 'block';
        
        // Ensure collapse icon is in correct state
        document.querySelector('.collapse-icon').classList.remove('collapsed');
        
        // Format and display the preview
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
        
        document.getElementById('copyJsonBtn').disabled = false;
        document.getElementById('createFSBtn').disabled = false;
        document.getElementById('status-badge').textContent = 'Active';
        document.getElementById('status-badge').style.backgroundColor = '#4CAF50';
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
        document.getElementById('status-badge').style.backgroundColor = '#F44336';
      }
      
      // Update token info
      if (result.authToken) {
        document.getElementById('tokenInfo').style.display = 'block';
        
        // Only show first and last 5 chars of the token for security
        const token = result.authToken;
        const maskedToken = token.substring(0, 8) + '...' + token.substring(token.length - 5);
        document.getElementById('authToken').textContent = maskedToken;
        document.getElementById('copyTokenBtn').disabled = false;
      } else {
        document.getElementById('tokenInfo').style.display = 'none';
        document.getElementById('copyTokenBtn').disabled = true;
      }
    });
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

/**
 * Dummy function for creating a Freestand Interaction
 * This function will be implemented by the user later
 * @param {Object} flowData - The flow data to use for creating the interaction
 */
function createFSInteraction(flowData) {
  console.log('Creating FS Interaction with flow data:', flowData);
  // This is a dummy function that will be implemented by the user
}
