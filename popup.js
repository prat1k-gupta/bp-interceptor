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

  // Add event listener for update interaction tab
  document.getElementById('updateInteractionTab').addEventListener('click', function(evt) {
    openTab(evt, 'updateInteraction');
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
        await createFSInteraction(result.flowData, samplingExpId);
        statusElement.textContent = 'FS Interaction created successfully!';
        statusElement.style.color = '#4CAF50'; // Green color for success
        // Clear the input after successful creation
        samplingExpIdInput.value = '';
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
    chrome.storage.local.get(['flowData', 'lastUpdated', 'authToken'], function(result) {
      // Update flow data info
      if (result.flowData) {
        document.getElementById('captureStatus').textContent = 'Flow data is ready to use!';
        document.getElementById('captureInfo').style.display = 'block';
        document.getElementById('lastUpdated').textContent = new Date(result.lastUpdated).toLocaleString();
        
        try {
          const flowId = result.flowData.data._id || 
                          result.flowData.data.id || 
                          'Unknown';
          document.getElementById('flowId').textContent = flowId;
        } catch (e) {
          document.getElementById('flowId').textContent = 'Unknown';
        }

        //flow name 
        document.getElementById('flowName').textContent = result.flowData.data.name || 'Unknown';
        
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

  // Create sampling experience ID input container
  const inputContainer = document.createElement('div');
  inputContainer.style.marginBottom = '10px';
  inputContainer.style.marginTop = '10px';
  
  // Create label
  const label = document.createElement('label');
  label.textContent = 'Sampling Experience ID:';
  label.style.display = 'block';
  label.style.marginBottom = '5px';
  label.style.fontWeight = 'bold';
  
  // Create input
  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'samplingExpId';
  input.placeholder = 'Enter Sampling Experience ID';
  input.style.width = '100%';
  input.style.padding = '8px';
  input.style.border = '1px solid #D1D5DB';
  input.style.borderRadius = '4px';
  input.style.marginBottom = '10px';
  
  // Add input event listener to control button state
  input.addEventListener('input', function() {
    const createFSBtn = document.getElementById('createFSBtn');
    createFSBtn.disabled = !this.value.trim();
  });
  
  // Add elements to container
  inputContainer.appendChild(label);
  inputContainer.appendChild(input);
  
  // Insert before the create FS button
  const createFSBtn = document.getElementById('createFSBtn');
  createFSBtn.parentNode.insertBefore(inputContainer, createFSBtn);
  
  // Initially disable the create FS button
  createFSBtn.disabled = true;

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
 * Truncates a string to a maximum length while preserving start and end parts
 * @param {string} str - The string to truncate
 * @param {number} maxLength - Maximum length of the resulting string
 * @param {number} startChars - Number of characters to keep from start
 * @param {number} endChars - Number of characters to keep from end
 * @returns {string} Truncated string
 */
function truncateString(str, maxLength = 100, startChars = 40, endChars = 40) {
  if (!str) return "";
  if (str.length <= maxLength) return str;
  
  const separator = "...";
  const separatorLength = separator.length;
  
  // Adjust start and end chars if they're too large
  const totalPreservedChars = startChars + endChars + separatorLength;
  if (totalPreservedChars > maxLength) {
    const availableChars = maxLength - separatorLength;
    startChars = Math.floor(availableChars / 2);
    endChars = availableChars - startChars;
  }
  
  const startStr = str.slice(0, startChars);
  const endStr = str.slice(-endChars);
  
  return `${startStr}${separator}${endStr}`;
}

function parseToFsFormInput(flowData, samplingExpId) {
  // Extract the main flow data
  const flow = flowData.data;
  
  // Create the base structure
  const formInput = {
    "0": {
      "json": {
        "name": flow.name,
        "digitalExperienceId": samplingExpId, // Use the provided sampling experience ID
        "pages": [],
        "termsAndConditions": [
          {
            "title": "Privacy Policy",
            "text": flow.description || "By proceeding, you agree to our terms and conditions."
          }
        ],
        "colors": {
          "btn": {
            "text": "#FFFFFF",
            "background": "#052762"
          },
          "input": {
            "text": "#000000",
            "border": "#D1D5DB"
          },
          "text_primary": "#111827",
          "text_secondary": "#6B7280"
        },
        "validTill": flow.updatedAt
      }
    }
  };

  // Group questions by type for better organization
  const textQuestions = [];
  const selectQuestions = [];

  flow.questions.forEach((question, idx) => {
    const truncatedLabel = truncateString(question.label || question.message?.error || question.description || "");
    
    if (question.type === "question") {
      // Handle text input questions
      textQuestions.push({
        type: "text",
        subType: "short",
        title: `${truncatedLabel}`,
        placeholder: question.example || `Enter ${question.name}`,
        description: question.label || question.message.error || question.description || ""
      });
    } else if (question.type === "button" && question.options && question.options.length > 0) {
      // Handle selection questions
      selectQuestions.push({
        type: "select",
        subType: "single",
        title: `${truncatedLabel}`,
        description: question.label || question.message.error || question.description || "",
        options: question.options.map(opt => opt.value)
      });
    }
  });

  // Create pages structure
  formInput[0].json.pages = [
    {
      title: "Text Questions",
      description: "Please fill in the following questions",
      questions: textQuestions
    },
    {
      title: "Select Questions",
      description: "Please select the following questions",
      questions: selectQuestions,
      nextBtnText: "Submit"
    }
  ];

  console.log('Form input:', formInput);

  return formInput;
}

async function createFSInteraction(flowData, samplingExpId) {
  try {
    console.log('Creating FS Interaction...');
    console.log('Flow data:', flowData);
    console.log('Sampling Experience ID:', samplingExpId);
    // Parse the flow data into the required format
    const formInput = parseToFsFormInput(flowData, samplingExpId);
    
    const url = 'http://localhost:3000/api/trpc/form.createInteractionFromBP?batch=createInteractionFromBP';
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(formInput),
    });

    if (!response.ok) {
      throw new Error(`API request failed with status ${response.status}`);
    }

    const data = await response.json();
    console.log('Data:', data);
    return data;
  } catch (error) {
    console.error('Error creating FS interaction:', error);
    throw error;
  }
}

/**
 * Creates CQR APIs for a given interaction ID
 * @param {string} interactionId - The ID of the interaction
 * @returns {Promise} A promise that resolves when the APIs are created
 */
async function createCQRAPIs(interactionId) {
  const url = `http://localhost:3000/api/trpc/form.createBotPenguinApis?batch=1createBotPenguinApis`;

  try {
    const authToken = await chrome.storage.local.get(['authToken']);
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        "0": {
          "json": {
            "interactionId": interactionId,
            "authToken": authToken.authToken.replace("Bearer ", "")
          }
        }
      })
    });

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
 * Updates an existing interaction with new flow data
 * @param {string} interactionId - The ID of the interaction to update
 * @param {Object} flowData - The flow data to update with
 * @returns {Promise} A promise that resolves when the interaction is updated
 */
async function updateInteraction(interactionId, flowData) {
  try {
    console.log('Updating interaction...');
    console.log('Interaction ID:', interactionId);
    console.log('Flow data:', flowData);
    
    // Parse the flow data into the required format
    const formInput = parseToFsFormInput(flowData, ''); // Empty sampling ID as it's an update

    console.log('Form input:', formInput[0].json.pages);
    
    const url = 'http://localhost:3000/api/trpc/form.updateInteractionFromBP?batch=1updateInteractionFromBP';
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        "0": {
          "json": {
            pages: formInput[0].json.pages,
            interactionId: interactionId
          }
        }
      }),
    });

    if (!response.ok) {
      throw new Error(`API request failed with status ${response.status}`);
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


