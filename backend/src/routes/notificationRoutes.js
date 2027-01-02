
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/authMiddleware');

const {
    getMyNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead
} = require('../controllers/notificationController');

// GET MY NOTIFICATIONS
router.get(
    '/',
    authenticateUser,
    getMyNotifications
);

// MARK ALL AS READ
router.patch(
    '/read-all',
    authenticateUser,
    markAllNotificationsAsRead
);

// MARK ONE AS READ
router.patch(
    '/:id/read',
    authenticateUser,
    markNotificationAsRead
);

module.exports = router;
