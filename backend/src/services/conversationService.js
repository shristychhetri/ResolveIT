
const db = require('../config/db');

// CREATE OR RETRIEVE ACTIVE CONVERSATION
const getOrCreateConversation = async (ticketId) => {
    const [existing] = await db.query(
        `SELECT conversation_id, ticket_id, status
         FROM ai_conversations
         WHERE ticket_id = ? AND status = 'ACTIVE'
         ORDER BY conversation_id DESC
         LIMIT 1`,
        [ticketId]
    );

    if (existing.length > 0) {
        return existing[0];
    }

    const [result] = await db.query(
        `INSERT INTO ai_conversations (ticket_id)
         VALUES (?)`,
        [ticketId]
    );

    return {
        conversation_id: result.insertId,
        ticket_id: ticketId,
        status: 'ACTIVE'
    };
};

// SAVE CONVERSATION MESSAGE
const saveMessage = async (conversationId, senderType, message) => {
    const [result] = await db.query(
        `INSERT INTO ai_conversation_messages
         (conversation_id, sender_type, message)
         VALUES (?, ?, ?)`,
        [conversationId, senderType, message]
    );

    return {
        message_id: result.insertId,
        conversation_id: conversationId,
        sender_type: senderType,
        message
    };
};

// GET CONVERSATION HISTORY
const getConversationHistory = async (conversationId) => {
    const [messages] = await db.query(
        `SELECT message_id, conversation_id, sender_type,
                message, created_at
         FROM ai_conversation_messages
         WHERE conversation_id = ?
         ORDER BY created_at ASC, message_id ASC`,
        [conversationId]
    );

    return messages;
};

// UPDATE CONVERSATION STATUS
const updateConversationStatus = async (conversationId, status) => {
    const [result] = await db.query(
        `UPDATE ai_conversations
         SET status = ?
         WHERE conversation_id = ?`,
        [status, conversationId]
    );

    return result.affectedRows > 0;
};

module.exports = {
    getOrCreateConversation,
    saveMessage,
    getConversationHistory,
    updateConversationStatus
};
