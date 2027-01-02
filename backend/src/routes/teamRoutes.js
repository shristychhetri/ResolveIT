
const express = require('express');

const router = express.Router();

const { createTeam,
       getAllTeams,
       getTeamById,
       updateTeam,
       deleteTeam,
       getMyTeamTickets,
       getMyTeamAgents,
       getAgentWorkload,
       getTeamTicketSummary,
       getTeamInternalMessages
 } = require('../controllers/teamController');

const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

router.post(
    '/',
    authenticateUser,
    authorizeRoles('ADMIN'),
    createTeam
);
router.get(
    '/',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD'),
    getAllTeams
);
router.get(
    '/:id',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD'),
    getTeamById
);
router.put(
    '/:id',
    authenticateUser,
    authorizeRoles('ADMIN'),
    updateTeam
);
router.delete(
    '/:id',
    authenticateUser,
    authorizeRoles('ADMIN'),
    deleteTeam
);
router.get(
    '/my-team/tickets',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    getMyTeamTickets
);
router.get(
    '/my-team/agents',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    getMyTeamAgents
);
router.get(
    '/my-team/agent-workload',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    getAgentWorkload
);
router.get(
    '/my-team/ticket-summary',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    getTeamTicketSummary
);
router.get(
    '/my-team/internal-messages',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    getTeamInternalMessages
);
module.exports = router;
