
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const {
    analyzeTicketById,
    getAIAnalysisHistory,
    reviewAIRecommendation
} = require('../controllers/aiController');

const {
    startConversation,
    sendConversationMessage,
    getConversationMessages,
    confirmResolution
} = require('../controllers/aiConversationController');

const {
    getHandoffSummary
} = require('../controllers/handoffSummaryController');

// ANALYZE TICKET
router.post(
    '/:id/analyze',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD', 'SUPPORT_AGENT'),
    analyzeTicketById
);

// GET AI ANALYSIS HISTORY
router.get(
    '/:id/history',
    authenticateUser,
    getAIAnalysisHistory
);

// REVIEW AI RECOMMENDATION
router.patch(
    '/analysis/:analysisId/review',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD', 'SUPPORT_AGENT'),
    reviewAIRecommendation
);

// START AI CONVERSATION
router.post(
    '/tickets/:ticketId/conversation',
    authenticateUser,
    startConversation
);

// SEND CONVERSATION MESSAGE
router.post(
    '/conversations/:conversationId/messages',
    authenticateUser,
    sendConversationMessage
);

// GET CONVERSATION HISTORY
router.get(
    '/conversations/:conversationId/messages',
    authenticateUser,
    getConversationMessages
);

// CONFIRM TICKET RESOLUTION
router.patch(
    '/conversations/:conversationId/resolve',
    authenticateUser,
    confirmResolution
);

// GET OR GENERATE AI HANDOFF SUMMARY
router.get(
    '/conversations/:conversationId/summary',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD', 'SUPPORT_AGENT'),
    getHandoffSummary
);

module.exports = router;
