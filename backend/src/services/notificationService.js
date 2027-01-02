
const db = require('../config/db');

// CREATE NOTIFICATION
const createNotification = async (
    userId,
    ticketId,
    notificationType,
    title,
    message,
    connection = db
) => {
    const [result] = await connection.query(
        `INSERT INTO notifications
         (user_id, ticket_id, notification_type, title, message)
         VALUES (?, ?, ?, ?, ?)`,
        [
            userId,
            ticketId,
            notificationType,
            title,
            message
        ]
    );

    return result.insertId;
};

module.exports = {
    createNotification
};
