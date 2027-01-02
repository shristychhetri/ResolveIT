const { createNotification } = require('../services/notificationService');
const db = require('../config/db');
// CHECK AND UPDATE SLA BREACHES
const checkSLABreaches = async (req, res) => {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // Find newly breached response SLAs
        const [responseBreaches] = await connection.query(
            `SELECT
                ts.ticket_id,
                t.assigned_to
             FROM ticket_sla ts
             JOIN tickets t ON ts.ticket_id = t.ticket_id
             WHERE ts.first_response_at IS NULL
             AND ts.response_due_at < NOW()
             AND t.status NOT IN ('RESOLVED', 'CLOSED')
             AND ts.response_breached = FALSE
             FOR UPDATE`
        );

        // Find newly breached resolution SLAs
        const [resolutionBreaches] = await connection.query(
            `SELECT
                ts.ticket_id,
                t.assigned_to
             FROM ticket_sla ts
             JOIN tickets t ON ts.ticket_id = t.ticket_id
             WHERE ts.resolved_at IS NULL
             AND ts.resolution_due_at < NOW()
             AND t.status NOT IN ('RESOLVED', 'CLOSED')
             AND ts.resolution_breached = FALSE
             FOR UPDATE`
        );

        // Update response SLA breaches
        const [responseResult] = await connection.query(
            `UPDATE ticket_sla ts
             JOIN tickets t ON ts.ticket_id = t.ticket_id
             SET ts.response_breached = TRUE
             WHERE ts.first_response_at IS NULL
             AND ts.response_due_at < NOW()
             AND t.status NOT IN ('RESOLVED', 'CLOSED')
             AND ts.response_breached = FALSE`
        );

        // Update resolution SLA breaches
        const [resolutionResult] = await connection.query(
            `UPDATE ticket_sla ts
             JOIN tickets t ON ts.ticket_id = t.ticket_id
             SET ts.resolution_breached = TRUE
             WHERE ts.resolved_at IS NULL
             AND ts.resolution_due_at < NOW()
             AND t.status NOT IN ('RESOLVED', 'CLOSED')
             AND ts.resolution_breached = FALSE`
        );

        let notificationsCreated = 0;

        // Notify agents about response SLA breaches
        for (const breach of responseBreaches) {
            if (breach.assigned_to) {
                await createNotification(
                    breach.assigned_to,
                    breach.ticket_id,
                    'SLA_BREACH',
                    'Response SLA Breached',
                    `The response SLA for Ticket #${breach.ticket_id} has been breached. Please respond as soon as possible.`,
                    connection
                );

                notificationsCreated++;
            }
        }

        // Notify agents about resolution SLA breaches
        for (const breach of resolutionBreaches) {
            if (breach.assigned_to) {
                await createNotification(
                    breach.assigned_to,
                    breach.ticket_id,
                    'SLA_BREACH',
                    'Resolution SLA Breached',
                    `The resolution SLA for Ticket #${breach.ticket_id} has been breached. Please resolve the ticket as soon as possible.`,
                    connection
                );

                notificationsCreated++;
            }
        }

        await connection.commit();

        return res.status(200).json({
            message: 'SLA breach check completed successfully',
            response_breaches_detected: responseResult.affectedRows,
            resolution_breaches_detected: resolutionResult.affectedRows,
            notifications_created: notificationsCreated
        });

    } catch (error) {
        await connection.rollback();

        console.error(error);

        return res.status(500).json({
            message: 'Failed to check SLA breaches'
        });

    } finally {
        connection.release();
    }
};
// GET SLA DASHBOARD
const getSLADashboard = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const role = req.user.role;

        let query = `
            SELECT
                COUNT(ts.sla_id) AS total_tickets,

                SUM(ts.response_breached = TRUE)
                    AS response_breaches,

                SUM(ts.resolution_breached = TRUE)
                    AS resolution_breaches,

                SUM(
                    ts.response_breached = FALSE
                    AND ts.resolution_breached = FALSE
                    AND t.status NOT IN ('RESOLVED', 'CLOSED')
                ) AS within_sla,

                SUM(
                    t.status NOT IN ('RESOLVED', 'CLOSED')
                    AND ts.response_due_at > NOW()
                    AND ts.response_due_at <= DATE_ADD(NOW(), INTERVAL 1 HOUR)
                    AND ts.first_response_at IS NULL
                ) AS approaching_response_deadline,

                SUM(
                    t.status NOT IN ('RESOLVED', 'CLOSED')
                    AND ts.resolution_due_at > NOW()
                    AND ts.resolution_due_at <= DATE_ADD(NOW(), INTERVAL 1 HOUR)
                    AND ts.resolved_at IS NULL
                ) AS approaching_resolution_deadline

            FROM ticket_sla ts
            JOIN tickets t
                ON ts.ticket_id = t.ticket_id
        `;

        const params = [];

        // Restrict Team Leads to their own team's tickets
        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (
                users.length === 0 ||
                users[0].team_id === null
            ) {
                return res.status(403).json({
                    message: 'No team assigned to this user'
                });
            }

            query += ' WHERE t.team_id = ?';
            params.push(users[0].team_id);
        }

        const [dashboard] = await db.query(query, params);

        return res.status(200).json({
            message: 'SLA dashboard fetched successfully',
            dashboard: Object.fromEntries(
            Object.entries(dashboard[0]).map(([key, value]) => [
              key,
              Number(value || 0)
    ])
)
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch SLA dashboard'
        });
    }
};

module.exports = {
    checkSLABreaches,
    getSLADashboard
};
