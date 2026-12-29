
const { GoogleGenAI } = require('@google/genai');
require('dotenv').config();

// INITIALIZE GEMINI
const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

// ANALYZE TICKET
const analyzeTicket = async (ticket) => {
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: `
                Analyze this support ticket.

                Subject: ${ticket.subject}
                Description: ${ticket.description}

                Return only valid JSON with these fields:
                {
                    "suggested_category_id": number,
                    "suggested_priority": "LOW | NORMAL | HIGH | URGENT",
                    "issue_summary": "string",
                    "confidence_score": number
                }

                Category IDs:
                1 = Technical Issue
                2 = Account Access
                3 = Software Bug
                4 = Feature Request
                5 = General Inquiry

                Confidence score must be between 0 and 100.
            `
        });

        return JSON.parse(response.text);

    } catch (error) {
        console.error('AI ticket analysis failed:', error.message);
        return null;
    }
};

module.exports = { analyzeTicket };
