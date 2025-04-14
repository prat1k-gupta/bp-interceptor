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
  // Check if we have any flow data
  updateUI();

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
        document.getElementById('status-badge').textContent = 'Active';
        document.getElementById('status-badge').style.backgroundColor = '#4CAF50';
      } else {
        document.getElementById('captureStatus').textContent = 'No flow data captured yet.';
        document.getElementById('captureInfo').style.display = 'none';
        document.getElementById('jsonPreviewHeader').style.display = 'none';
        document.getElementById('dataPreview').style.display = 'none';
        document.getElementById('copyJsonBtn').disabled = true;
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
