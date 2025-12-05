/**
 * Helper functions for the BotPenguin API Interceptor
 */

/**
 * Truncates a string to a maximum length while preserving start and end parts
 * @param {string} str - The string to truncate
 * @param {number} maxLength - Maximum length of the resulting string
 * @param {number} startChars - Number of characters to keep from start
 * @param {number} endChars - Number of characters to keep from end
 * @returns {string} Truncated string
 */
export function truncateString(str, maxLength = 100, startChars = 40, endChars = 40) {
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

/**
 * Parses flow data into the format required for FS form inputs
 * @param {Object} flowData - The flow data to parse
 * @param {string} samplingExpId - The sampling experience ID
 * @returns {Object} Formatted data for form submission
 */
export function parseToFsFormInput(flowData, samplingExpId) {
    // Extract the main flow data
    const flow = flowData.data;

    // Create the base structure
    const formInput = {
        "0": {
            "json": {
                "name": flow.name,
                "vocId": samplingExpId, // Use the provided sampling experience ID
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

/**
 * Converts a snake_case string to Title Case
 * @param {string} str - The string to convert
 * @returns {string} Title case string
 */
export function snakeToTitleCase(input) {
    return input
      .replace(/_/g, ' ') // replace all underscores with space
      .split(' ')
      .map(word => {
        // Leave emojis or already formatted symbols as-is
        if (!/[a-zA-Z]/.test(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      })
      .join(' ').trim();
  }
  
/**
 * Get saved BotPenguin auth token from storage
 * @returns {Promise<string>} Bearer token
 */
export async function getAuthToken() {
    const tokenResult = await chrome.storage.local.get(['authToken']);
    const authToken = tokenResult.authToken;
    if (!authToken) {
        throw new Error('No authorization token found. Please login to BotPenguin first.');
    }
    return authToken;
}

/**
 * Fetch API requests from BotPenguin
 * @param {number} page
 * @param {number} limit
 * @param {string} search
 * @returns {Promise<Array>} Array of API requests
 */
export async function getApiRequests(page = 1, limit = 100, search = '', tokenOverride) {
    const authToken = tokenOverride || await getAuthToken();
    const url = 'https://api.v7.botpenguin.com/integrations/api-requests/get-requests';
    const response = await fetch(url, {
        method: 'POST',
        body: JSON.stringify({ page, limit, createdAt: true, search }),
        headers: {
            'Content-Type': 'application/json',
            'Authorization': authToken
        }
    });
    if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unable to read error response');
        throw new Error(`API error: ${response.status} - ${response.statusText}. URL: ${url}. Response: ${errorText}`);
    }
    const json = await response.json();
    return json.data || [];
}

/**
 * Create an API request on BotPenguin
 * @param {Object} requestBody
 * @returns {Promise<Object>} API response JSON
 */
export async function createApiRequest(requestBody, tokenOverride) {
    const authToken = tokenOverride || await getAuthToken();
    console.log("tokenOverride", tokenOverride)
    console.log("createAPIRequest authToken", authToken)
    const url = 'https://api.v7.botpenguin.com/integrations/api-requests/create';
    const response = await fetch(url, {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: {
            'Content-Type': 'application/json',
            'Authorization': authToken
        }
    });

    const jsonResponse = await response.json();
    console.log("CreateApiRequest response:", jsonResponse)
    return await jsonResponse;
}

/**
 * Fetch attributes from BotPenguin
 * @returns {Promise<Array>} Array of attributes
 */
export async function getAttributes(tokenOverride) {
    const authToken = tokenOverride || await getAuthToken();
    const url = 'https://api.v7.botpenguin.com/inbox/attributes';
    const response = await fetch(url, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': authToken
        }
    });
    if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unable to read error response');
        throw new Error(`API error: ${response.status} - ${response.statusText}. URL: ${url}. Response: ${errorText}`);
    }
    const json = await response.json();

    console.log("Attributes", json.data)
    return json.data || [];
}

/**
 * Create an attribute on BotPenguin
 * @param {Object} attribute
 * @returns {Promise<Object>} API response JSON
 */
export async function createAttribute(attribute, tokenOverride) {
    const authToken = tokenOverride || await getAuthToken();
    console.log("authToken", authToken)
    const url = 'https://api.v7.botpenguin.com/inbox/attributes';

    const requestBody = {
        method: 'POST',
        body: JSON.stringify(attribute),
        headers: {
            'Content-Type': 'application/json',
            'Authorization': authToken
        }
    }

    console.log("request body", requestBody)
    const response = await fetch(url, requestBody);

    if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unable to read error response');
        throw new Error(`API error: ${response.status} - ${response.statusText}. URL: ${url}. Response: ${errorText}`);
    }
    const jsonResponse = await response.json();
    return jsonResponse;
}

/**
 * Fetch API requests by a set of IDs
 * Note: BP API doesn't expose a direct get-by-id list endpoint; we fetch and filter
 * @param {string[]} apiIds
 * @returns {Promise<Array>} Filtered API request objects
 */
export async function fetchApiRequestsByIds(apiIds, tokenOverride) {
    if (!Array.isArray(apiIds) || apiIds.length === 0) return [];
    const all = await getApiRequests(1, 100, '', tokenOverride);
    const idSet = new Set(apiIds.map(String));
    return all.filter(item => idSet.has(String(item._id)) || idSet.has(String(item.id)));
}

/**
 * Fetch attributes by a set of IDs
 * @param {string[]} attributeIds
 * @returns {Promise<Array>} Filtered attribute objects
 */
export async function fetchAttributesByIds(attributeIds, tokenOverride) {
    if (!Array.isArray(attributeIds) || attributeIds.length === 0) return [];
    const all = await getAttributes(tokenOverride);
    const idSet = new Set(attributeIds.map(String));
    return all.filter(item => idSet.has(String(item._id)) || idSet.has(String(item.id)));
}

/**
 * Prepare an attribute object for creation by removing server-managed fields
 * and adjusting unique fields
 * @param {Object} attribute
 * @returns {Object}
 */
export function prepareAttributeForCreate(attribute) {
    const clone = { ...attribute };
    delete clone._id;
    delete clone.id;
    delete clone.createdAt;
    delete clone.updatedAt;
    delete clone.__v;
    delete clone._user;
    delete clone.hide;
    return clone;
}

/**
 * Prepare an API request object for creation by removing server-managed fields
 * and adjusting unique fields
 * @param {Object} request
 * @returns {Object}
 */
export function prepareApiRequestForCreate(request) {
    const clone = { ...request };
    delete clone._id;
    delete clone.id;
    delete clone.createdAt;
    delete clone.updatedAt;
    delete clone.__v;
    delete clone._customer;
    return clone;
}
  