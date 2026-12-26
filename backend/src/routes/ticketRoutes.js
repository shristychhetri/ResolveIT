
const express = require('express');

const {
    createTicket,
    getMyTickets,
    getTicketById,
    updateTicketStatus,
    assignTicket,
    addTicketMessage,
    getTicketMessages
} = require('../controllers/ticketController');

const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

// Create ticket
router.post(
    '/',
    authenticateUser,
    createTicket
);

// Get logged-in user's tickets
router.get(
    '/my',
    authenticateUser,
    getMyTickets
);
//get ticket  by  id
router.get(
    '/:id',
    authenticateUser,
    getTicketById
);
//update
router.patch(
    '/:id/status',
    authenticateUser,
    authorizeRoles('SUPPORT_AGENT', 'TEAM_LEAD', 'ADMIN'),
    updateTicketStatus
);

router.patch(
    '/:id/assign',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD'),
    assignTicket
);
// ADD TICKET MESSAGE
router.post(
    '/:id/messages',
    authenticateUser,
    addTicketMessage
);
// GET TICKET MESSAGES
router.get(
    '/:id/messages',
    authenticateUser,
    getTicketMessages
);
module.exports = router;
