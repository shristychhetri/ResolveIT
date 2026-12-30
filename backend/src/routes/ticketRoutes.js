
const express = require('express');

const {
    createTicket,
    getMyTickets,
    getTicketById,
    updateTicketStatus,
    assignTicket,
    acceptHandoff,
    addTicketMessage,
    getTicketMessages,
    getSharedInbox,
    assignTicketToTeam,
    getTeamTickets,
    getAgentWorkload,
    getUnassignedTickets,
    resolveTicket,
    confirmTicketResolution
    
} = require('../controllers/ticketController');

const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

// CREATE TICKET
router.post(
    '/',
    authenticateUser,
    createTicket
);

// GET MY TICKETS
router.get(
    '/my',
    authenticateUser,
    getMyTickets
);

// GET SHARED INBOX
router.get(
    '/inbox',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD', 'SUPPORT_AGENT'),
    getSharedInbox
);

// GET TEAM TICKETS
router.get(
    '/team',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    getTeamTickets
);

// GET AGENT WORKLOAD
router.get(
    '/agent-workload',
    authenticateUser,
    authorizeRoles('TEAM_LEAD', 'ADMIN'),
    getAgentWorkload
);

// GET UNASSIGNED TICKETS
router.get(
    '/unassigned',
    authenticateUser,
    authorizeRoles('TEAM_LEAD', 'ADMIN'),
    getUnassignedTickets
);
// GET TICKET BY ID
router.get(
    '/:id',
    authenticateUser,
    getTicketById
);

// UPDATE TICKET STATUS
router.patch(
    '/:id/status',
    authenticateUser,
    authorizeRoles('SUPPORT_AGENT', 'TEAM_LEAD', 'ADMIN'),
    updateTicketStatus
);

// ASSIGN TICKET TO SUPPORT AGENT
router.patch(
    '/:id/assign',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD'),
    assignTicket
);

// ASSIGN TICKET TO TEAM
router.patch(
    '/:id/assign-team',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD'),
    assignTicketToTeam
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

// ACCEPT AI HANDOFF
router.patch(
    '/:id/handoff/accept',
    authenticateUser,
    authorizeRoles('SUPPORT_AGENT'),
    acceptHandoff
);

// RESOLVE TICKET
router.patch(
    '/:id/resolve',
    authenticateUser,
    authorizeRoles('SUPPORT_AGENT'),
    resolveTicket
);


 // CUSTOMER CONFIRMS TICKET RESOLUTION
router.patch(
    '/:id/confirm-resolution',
    authenticateUser,
    authorizeRoles('CUSTOMER'),
    confirmTicketResolution
);


module.exports = router;

