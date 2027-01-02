
const express = require('express');
const router = express.Router();

const { checkSLABreaches,
   getSLADashboard
 } = require('../controllers/slaController');
const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

// Only Admin can check SLA breaches
router.post(
    '/check-breaches',
    authenticateUser,
    authorizeRoles('ADMIN'),
    checkSLABreaches
);
// GET SLA DASHBOARD
router.get(
    '/dashboard',
    authenticateUser,
    authorizeRoles('ADMIN', 'TEAM_LEAD'),
    getSLADashboard
);

module.exports = router;
