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
  