
const db = require('../config/db');

// GET MY NOTIFICATIONS
const getMyNotifications = async (req, res) => {
    try {
        const userId = req.user.user_id;

        const [notifications] = await db.query(
            `SELECT
                notification_id,
                ticket_id,
                notification_type,
                title,
                message,
                is_read,
                created_at
             FROM notifications
             WHERE user_id = ?
             ORDER BY created_at DESC`,
            [userId]
        );

        return res.status(200).json({
            message: 'Notifications fetched successfully',
            total_notifications: notifications.length,
            unread_notifications: notifications.filter(
                notification => !notification.is_read
            ).length,
            notifications
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch notifications'
        });
    }
};

// MARK NOTIFICATION AS READ
const markNotificationAsRead = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const notificationId = req.params.id;

        const [result] = await db.query(
            `UPDATE notifications
             SET is_read = TRUE
             WHERE notification_id = ?
             AND user_id = ?`,
            [notificationId, userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: 'Notification not found'
            });
        }

        return res.status(200).json({
            message: 'Notification marked as read',
            notification_id: Number(notificationId)
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to update notification'
        });
    }
};

// MARK ALL NOTIFICATIONS AS READ
const markAllNotificationsAsRead = async (req, res) => {
    try {
        const userId = req.user.user_id;

        const [result] = await db.query(
            `UPDATE notifications
             SET is_read = TRUE
             WHERE user_id = ?
             AND is_read = FALSE`,
            [userId]
        );

        return res.status(200).json({
            message: 'All notifications marked as read',
            updated_count: result.affectedRows
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to update notifications'
        });
    }
};

module.exports = {
    getMyNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead
};
