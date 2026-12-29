
const db = require('../config/db');
require('dotenv').config();

// GENERATE HANDOFF SUMMARY
const generateHandoffSummary = async (
    subject,
    description,
    conversationText,
    escalationReason
) => {
    try {
        const { GoogleGenAI } = require('@google/genai');

        const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });

        const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            config: {
                responseMimeType: 'application/json'
            },
            contents: `
                You are an IT support handoff assistant for ResolveIT.

                Original ticket:
                Subject: ${subject}
                Description: ${description}

                Conversation history:
                ${conversationText}

                Escalation reason:
                ${escalationReason || 'AI recommended human support.'}

                Generate a concise and useful handoff summary.

                Return valid JSON with exactly these fields:

                {
                    "issue_summary": "Brief description of the issue",
                    "troubleshooting_attempts": "Steps already attempted",
                    "troubleshooting_results": "Results of those attempts",
                    "escalation_reason": "Why human support is required",
                    "recommended_next_steps": "What the support engineer should investigate next"
                }

                Do not invent troubleshooting steps or results.
                Use only information from the ticket and conversation.
                If information is unavailable, clearly say so.
            `
        });

        const result = JSON.parse(response.text);

        const fields = [
            'issue_summary',
            'troubleshooting_attempts',
            'troubleshooting_results',
            'escalation_reason',
            'recommended_next_steps'
        ];

        for (const field of fields) {
            if (
                typeof result[field] !== 'string' ||
                !result[field].trim()
            ) {
                throw new Error(`Invalid summary field: ${field}`);
            }
        }

        return result;

    } catch (error) {
        console.error('Handoff summary generation error:', error.message);
        return null;
    }
};


// GET OR GENERATE HANDOFF SUMMARY
const getHandoffSummary = async (req, res) => {
    try {
        const conversationId = Number(req.params.conversationId);
        const { user_id, role } = req.user;

        if (!Number.isInteger(conversationId) || conversationId <= 0) {
            return res.status(400).json({
                message: 'Invalid conversation ID'
            });
        }

        if (!['ADMIN', 'TEAM_LEAD', 'SUPPORT_AGENT'].includes(role)) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        // CHECK CONVERSATION AND TICKET ACCESS
        const [conversations] = await db.query(
            `SELECT
                c.conversation_id,
                c.status AS conversation_status,
                t.ticket_id,
                t.subject,
                t.description,
                t.requester_id,
                t.assigned_to,
                t.team_id
             FROM ai_conversations c
             JOIN tickets t ON c.ticket_id = t.ticket_id
             WHERE c.conversation_id = ?`,
            [conversationId]
        );

        if (!conversations.length) {
            return res.status(404).json({
                message: 'Conversation not found'
            });
        }

        const conversation = conversations[0];

        if (conversation.conversation_status !== 'ESCALATED') {
            return res.status(409).json({
                message: 'Handoff summary is available only for escalated conversations'
            });
        }

        if (
            role === 'SUPPORT_AGENT' &&
            conversation.assigned_to !== user_id
        ) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [user_id]
            );

            if (
                !users.length ||
                users[0].team_id !== conversation.team_id
            ) {
                return res.status(403).json({
                    message: 'Access denied'
                });
            }
        }

        // CHECK EXISTING SUMMARY
        const [existingSummaries] = await db.query(
            `SELECT *
             FROM ai_handoff_summaries
             WHERE conversation_id = ?`,
            [conversationId]
        );

        if (existingSummaries.length > 0) {
            return res.status(200).json({
                message: 'Handoff summary fetched successfully',
                summary: existingSummaries[0]
            });
        }

        // FETCH CONVERSATION HISTORY
        const [history] = await db.query(
            `SELECT sender_type, message
             FROM ai_conversation_messages
             WHERE conversation_id = ?
             ORDER BY message_id ASC`,
            [conversationId]
        );

        const conversationText = history.map(item =>
            `${item.sender_type}: ${item.message}`
        ).join('\n');

        // FIND ESCALATION REASON
        const escalationMessage = [...history]
            .reverse()
            .find(item =>
                item.sender_type === 'AI' &&
                /escalat|human support/i.test(item.message)
            );

        const escalationReason = escalationMessage
            ? escalationMessage.message
            : 'Customer issue requires human support.';

        // GENERATE SUMMARY
        const summary = await generateHandoffSummary(
            conversation.subject,
            conversation.description,
            conversationText,
            escalationReason
        );

        if (!summary) {
            return res.status(503).json({
                message: 'Unable to generate handoff summary. Please try again.'
            });
        }

        // SAVE SUMMARY
        const [result] = await db.query(
            `INSERT INTO ai_handoff_summaries
             (
                conversation_id,
                ticket_id,
                issue_summary,
                troubleshooting_attempts,
                troubleshooting_results,
                escalation_reason,
                recommended_next_steps,
                model_name
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                conversationId,
                conversation.ticket_id,
                summary.issue_summary,
                summary.troubleshooting_attempts,
                summary.troubleshooting_results,
                summary.escalation_reason,
                summary.recommended_next_steps,
                'gemini-3.5-flash-lite'
            ]
        );

        // FETCH SAVED SUMMARY
        const [savedSummary] = await db.query(
            `SELECT *
             FROM ai_handoff_summaries
             WHERE summary_id = ?`,
            [result.insertId]
        );

        return res.status(201).json({
            message: 'Handoff summary generated and saved successfully',
            summary: savedSummary[0]
        });

    } catch (error) {
        console.error('Get handoff summary error:', error.message);

        return res.status(500).json({
            message: 'Failed to retrieve handoff summary'
        });
    }
};

module.exports = {
    getHandoffSummary
};
