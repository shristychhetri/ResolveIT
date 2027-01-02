
const express = require('express');

const router = express.Router();

const {
    createEscalation,
    getMyEscalations,
    reviewEscalation,
    assignEscalatedTicket,
     getEscalationHistory
} = require('../controllers/escalationController');

const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

router.post(
    '/',
    authenticateUser,
    authorizeRoles('SUPPORT_AGENT'),
    createEscalation
);
router.get(
    '/my-escalations',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    getMyEscalations
);
router.patch(
    '/:id/review',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    reviewEscalation
);
router.patch(
    '/:id/assign',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    assignEscalatedTicket
);
router.get(
    '/history',
    authenticateUser,
    authorizeRoles('TEAM_LEAD'),
    getEscalationHistory
);
module.exports = router;
