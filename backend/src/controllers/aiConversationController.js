
const db = require('../config/db');
require('dotenv').config();

const {
    getOrCreateConversation,
    saveMessage,
    getConversationHistory
} = require('../services/conversationService');

// START AI CONVERSATION
const startConversation = async (req, res) => {
    try {
        const ticketId = Number(req.params.ticketId);
        const { user_id, role } = req.user;

        if (!Number.isInteger(ticketId) || ticketId <= 0) {
            return res.status(400).json({ message: 'Invalid ticket ID' });
        }

        const [tickets] = await db.query(
            `SELECT ticket_id, requester_id, assigned_to, team_id
             FROM tickets WHERE ticket_id = ?`,
            [ticketId]
        );

        if (tickets.length === 0) {
            return res.status(404).json({ message: 'Ticket not found' });
        }

        const ticket = tickets[0];

        if (role === 'CUSTOMER' && ticket.requester_id !== user_id) {
            return res.status(403).json({ message: 'Access denied' });
        }

        if (role === 'SUPPORT_AGENT' && ticket.assigned_to !== user_id) {
            return res.status(403).json({ message: 'Access denied' });
        }

        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [user_id]
            );

            if (!users.length || users[0].team_id !== ticket.team_id) {
                return res.status(403).json({ message: 'Access denied' });
            }
        }

        const conversation = await getOrCreateConversation(ticketId);

        return res.status(200).json({
            message: 'AI conversation ready',
            conversation
        });

    } catch (error) {
        console.error('Start conversation error:', error.message);
        return res.status(500).json({
            message: 'Failed to start AI conversation'
        });
    }
};


// ROUTE ESCALATED TICKET TO A SUPPORT TEAM
const handoffToHuman = async (conversationId, ticketId, aiResult) => {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // LOCK CONVERSATION AND TICKET
        const [conversations] = await connection.query(
            `SELECT c.status, t.ticket_id, t.subject, t.description
             FROM ai_conversations c
             JOIN tickets t ON c.ticket_id = t.ticket_id
             WHERE c.conversation_id = ? AND t.ticket_id = ?
             FOR UPDATE`,
            [conversationId, ticketId]
        );

        if (!conversations.length) {
            throw new Error('Conversation or ticket not found');
        }

        const conversation = conversations[0];

        if (conversation.status !== 'ACTIVE') {
            throw new Error('Conversation is no longer active');
        }

        // IDENTIFY SUPPORT TEAM
        const issueText = (
            conversation.subject + ' ' + conversation.description
        ).toLowerCase();

        const isNetworkIssue =
            /\b(wi[\s-]?fi|wireless|network|internet|router|connectivity|ethernet|dns)\b/i
                .test(issueText);

        const preferredTeam = isNetworkIssue
            ? 'Network Support'
            : 'Technical Support';

        // FIND SUPPORT TEAM
        let [teams] = await connection.query(
            `SELECT team_id, team_name, team_lead_id
             FROM teams
             WHERE team_name = ?
             LIMIT 1`,
            [preferredTeam]
        );

        // FALL BACK TO TECHNICAL SUPPORT
        if (!teams.length && preferredTeam !== 'Technical Support') {
            [teams] = await connection.query(
                `SELECT team_id, team_name, team_lead_id
                 FROM teams
                 WHERE team_name = 'Technical Support'
                 LIMIT 1`
            );
        }

        if (!teams.length) {
            throw new Error('No suitable support team is configured');
        }

        const team = teams[0];

        // UPDATE TICKET ROUTING
        await connection.query(
            `UPDATE tickets
             SET team_id = ?,
                 assigned_to = NULL,
                 status = 'OPEN'
             WHERE ticket_id = ?`,
            [team.team_id, ticketId]
        );

        // UPDATE CONVERSATION STATUS
        await connection.query(
            `UPDATE ai_conversations
             SET status = 'ESCALATED'
             WHERE conversation_id = ?`,
            [conversationId]
        );

        // SAVE AI HANDOFF MESSAGE
        const [messageResult] = await connection.query(
            `INSERT INTO ai_conversation_messages
             (conversation_id, sender_type, message)
             VALUES (?, 'AI', ?)`,
            [conversationId, aiResult.response]
        );

        await connection.commit();

        return {
            escalated: true,
            conversation_status: 'ESCALATED',
            ticket_status: 'OPEN',
            team_id: team.team_id,
            team_name: team.team_name,
            team_lead_id: team.team_lead_id,
            assigned_to: null,
            ai_message: {
                message_id: messageResult.insertId,
                conversation_id: conversationId,
                sender_type: 'AI',
                message: aiResult.response
            },
            escalation_reason: aiResult.reason
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};


// GENERATE STRUCTURED CONVERSATION RESPONSE
const generateConversationResponse = async (
    subject,
    description,
    conversationText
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
                You are ResolveIT, an IT customer support assistant.

                Ticket subject: ${subject}
                Ticket description: ${description}

                Complete conversation history:
                ${conversationText}

                Return valid JSON with exactly these fields:

                {
                    "response": "Message to the customer",
                    "needs_human": false,
                    "reason": null
                }

                TROUBLESHOOTING RULES:

                1. Give one clear troubleshooting step at a time.
                2. Consider the complete conversation history.
                3. Never repeat a failed troubleshooting step.
                4. Ask one clear question at a time.
                5. Give safe and simple instructions.
                6. Never claim the issue is resolved without confirmation.

                HUMAN HANDOFF RULES:

                Set needs_human to true if:
                - The customer requests human support.
                - Multiple troubleshooting attempts have failed.
                - Advanced technical investigation is required.
                - You cannot safely or confidently help the customer.

                If needs_human is false, reason must be null.

                If needs_human is true, reason must contain
                a short explanation.

                When requesting human handoff, tell the customer
                that their issue will be routed to the appropriate
                support team. Do not claim an engineer is already
                assigned or connected.

                SECURITY RULES:

                Never request passwords, OTPs or API keys.
                Never claim to have performed actions you cannot perform.

                Keep the response friendly and professional.
            `
        });

        const result = JSON.parse(response.text);

        if (
            !result ||
            typeof result.response !== 'string' ||
            !result.response.trim() ||
            typeof result.needs_human !== 'boolean' ||
            (
                result.reason !== null &&
                typeof result.reason !== 'string'
            ) ||
            (
                result.needs_human === false &&
                result.reason !== null
            ) ||
            (
                result.needs_human === true &&
                (
                    typeof result.reason !== 'string' ||
                    !result.reason.trim()
                )
            )
        ) {
            throw new Error('Invalid AI response structure');
        }

        return {
            response: result.response.trim(),
            needs_human: result.needs_human,
            reason: result.reason
        };

    } catch (error) {
        console.error('Gemini conversation error:', error.message);
        return null;
    }
};


// SEND CUSTOMER MESSAGE AND GET AI RESPONSE
const sendConversationMessage = async (req, res) => {
    try {
        const conversationId = Number(req.params.conversationId);
        const { user_id, role } = req.user;
        const { message } = req.body;

        if (!Number.isInteger(conversationId) || conversationId <= 0) {
            return res.status(400).json({ message: 'Invalid conversation ID' });
        }

        if (role !== 'CUSTOMER') {
            return res.status(403).json({
                message: 'Only customers can send AI conversation messages'
            });
        }

        if (typeof message !== 'string' || !message.trim()) {
            return res.status(400).json({ message: 'Message is required' });
        }

        // FETCH CONVERSATION AND TICKET
        const [conversations] = await db.query(
            `SELECT c.conversation_id, c.status, t.ticket_id,
                    t.requester_id, t.subject, t.description
             FROM ai_conversations c
             JOIN tickets t ON c.ticket_id = t.ticket_id
             WHERE c.conversation_id = ?`,
            [conversationId]
        );

        if (
            !conversations.length ||
            conversations[0].requester_id !== user_id
        ) {
            return res.status(404).json({ message: 'Conversation not found' });
        }

        const conversation = conversations[0];

        if (conversation.status !== 'ACTIVE') {
            return res.status(409).json({
                message: 'This conversation is no longer active'
            });
        }

        // SAVE CUSTOMER MESSAGE
        const customerMessage = await saveMessage(
            conversationId,
            'CUSTOMER',
            message.trim()
        );

        // FETCH CONVERSATION HISTORY
        const history = await getConversationHistory(conversationId);

        const conversationText = history.map(item =>
            `${item.sender_type}: ${item.message}`
        ).join('\n');

        // GENERATE AI RESPONSE
        const aiResult = await generateConversationResponse(
            conversation.subject,
            conversation.description,
            conversationText
        );

        if (!aiResult) {
            return res.status(503).json({
                message: 'AI is temporarily unavailable. Your message has been saved.',
                customer_message: customerMessage
            });
        }

        // HANDLE HUMAN HANDOFF
        if (aiResult.needs_human) {
            const handoff = await handoffToHuman(
                conversationId,
                conversation.ticket_id,
                aiResult
            );

            return res.status(200).json({
                message: 'Ticket successfully escalated to human support',
                customer_message: customerMessage,
                ...handoff
            });
        }

        // SAVE NORMAL AI RESPONSE
        const savedAIMessage = await saveMessage(
            conversationId,
            'AI',
            aiResult.response
        );

        return res.status(200).json({
            message: 'AI response generated successfully',
            customer_message: customerMessage,
            ai_response: savedAIMessage,
            needs_human: false,
            escalation_reason: null
        });

    } catch (error) {
        console.error('Conversation message error:', error.message);

        return res.status(500).json({
            message: 'Failed to process conversation message'
        });
    }
};


// GET CONVERSATION HISTORY
const getConversationMessages = async (req, res) => {
    try {
        const conversationId = Number(req.params.conversationId);
        const { user_id, role } = req.user;

        if (!Number.isInteger(conversationId) || conversationId <= 0) {
            return res.status(400).json({ message: 'Invalid conversation ID' });
        }

        // CHECK CONVERSATION ACCESS
        const [conversations] = await db.query(
            `SELECT c.conversation_id, c.status,
                    t.requester_id, t.assigned_to, t.team_id
             FROM ai_conversations c
             JOIN tickets t ON c.ticket_id = t.ticket_id
             WHERE c.conversation_id = ?`,
            [conversationId]
        );

        if (!conversations.length) {
            return res.status(404).json({ message: 'Conversation not found' });
        }

        const conversation = conversations[0];

        if (role === 'CUSTOMER' && conversation.requester_id !== user_id) {
            return res.status(403).json({ message: 'Access denied' });
        }

        if (role === 'SUPPORT_AGENT' && conversation.assigned_to !== user_id) {
            return res.status(403).json({ message: 'Access denied' });
        }

        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [user_id]
            );

            if (!users.length || users[0].team_id !== conversation.team_id) {
                return res.status(403).json({ message: 'Access denied' });
            }
        }

        // FETCH MESSAGES
        const history = await getConversationHistory(conversationId);

        return res.status(200).json({
            message: 'Conversation history fetched successfully',
            conversation_id: conversationId,
            status: conversation.status,
            total_messages: history.length,
            messages: history
        });

    } catch (error) {
        console.error('Conversation history error:', error.message);
        return res.status(500).json({
            message: 'Failed to fetch conversation history'
        });
    }
};


// CONFIRM TICKET RESOLUTION
const confirmResolution = async (req, res) => {
    let connection;

    try {
        const conversationId = Number(req.params.conversationId);
        const { user_id, role } = req.user;
        const { resolved } = req.body;

        if (!Number.isInteger(conversationId) || conversationId <= 0) {
            return res.status(400).json({ message: 'Invalid conversation ID' });
        }

        if (role !== 'CUSTOMER') {
            return res.status(403).json({
                message: 'Only customers can confirm resolution'
            });
        }

        if (typeof resolved !== 'boolean') {
            return res.status(400).json({
                message: 'Resolved must be true or false'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // FETCH CONVERSATION
        const [conversations] = await connection.query(
            `SELECT c.conversation_id, c.status, t.ticket_id,
                    t.requester_id, t.subject, t.description
             FROM ai_conversations c
             JOIN tickets t ON c.ticket_id = t.ticket_id
             WHERE c.conversation_id = ?
             FOR UPDATE`,
            [conversationId]
        );

        if (
            !conversations.length ||
            conversations[0].requester_id !== user_id
        ) {
            await connection.rollback();
            return res.status(404).json({ message: 'Conversation not found' });
        }

        const conversation = conversations[0];

        if (conversation.status !== 'ACTIVE') {
            await connection.rollback();
            return res.status(409).json({
                message: 'Conversation is no longer active'
            });
        }

        // HANDLE UNRESOLVED ISSUE
        if (!resolved) {
            await connection.commit();
            connection.release();
            connection = null;

            const customerMessage = await saveMessage(
                conversationId,
                'CUSTOMER',
                'The issue is not resolved yet. I still need help.'
            );

            const history = await getConversationHistory(conversationId);

            const conversationText = history.map(item =>
                `${item.sender_type}: ${item.message}`
            ).join('\n');

            const aiResult = await generateConversationResponse(
                conversation.subject,
                conversation.description,
                conversationText
            );

            if (!aiResult) {
                return res.status(503).json({
                    message: 'AI is temporarily unavailable. Your response has been saved.',
                    customer_message: customerMessage
                });
            }

            // HANDLE HUMAN HANDOFF
            if (aiResult.needs_human) {
                const handoff = await handoffToHuman(
                    conversationId,
                    conversation.ticket_id,
                    aiResult
                );

                return res.status(200).json({
                    message: 'Ticket successfully escalated to human support',
                    customer_message: customerMessage,
                    ...handoff
                });
            }

            const savedAIMessage = await saveMessage(
                conversationId,
                'AI',
                aiResult.response
            );

            return res.status(200).json({
                message: 'Issue remains unresolved. AI has suggested the next troubleshooting step.',
                conversation_status: 'ACTIVE',
                ticket_status: 'OPEN',
                customer_message: customerMessage,
                ai_response: savedAIMessage,
                needs_human: false,
                escalation_reason: null
            });
        }

        // UPDATE CONVERSATION
        await connection.query(
            `UPDATE ai_conversations
             SET status = 'RESOLVED'
             WHERE conversation_id = ?`,
            [conversationId]
        );

        // UPDATE TICKET
        await connection.query(
            `UPDATE tickets
             SET status = 'RESOLVED'
             WHERE ticket_id = ?`,
            [conversation.ticket_id]
        );

        // SAVE CUSTOMER CONFIRMATION
        await connection.query(
            `INSERT INTO ai_conversation_messages
             (conversation_id, sender_type, message)
             VALUES (?, 'CUSTOMER', ?)`,
            [
                conversationId,
                'Customer confirmed that the issue is resolved.'
            ]
        );

        await connection.commit();

        return res.status(200).json({
            message: 'Issue resolved successfully',
            conversation_id: conversationId,
            ticket_id: conversation.ticket_id,
            conversation_status: 'RESOLVED',
            ticket_status: 'RESOLVED'
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error('Resolution confirmation error:', error.message);

        return res.status(500).json({
            message: 'Failed to confirm resolution'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// EXPORT CONTROLLER FUNCTIONS
module.exports = {
    startConversation,
    sendConversationMessage,
    getConversationMessages,
    confirmResolution
};
