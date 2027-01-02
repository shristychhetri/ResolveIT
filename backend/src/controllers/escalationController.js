const { createNotification } = require('../services/notificationService');
const db = require('../config/db');

// CREATE TICKET ESCALATION
const createEscalation = async (req, res) => {
    const connection = await db.getConnection();

    try {
        const userId = req.user.user_id;
        const role = req.user.role;

        const { ticket_id, reason } = req.body;

        // Only support agents can escalate tickets
        if (role !== 'SUPPORT_AGENT') {
            return res.status(403).json({
                message: 'Only support agents can escalate tickets'
            });
        }

        // Validate input
        if (!ticket_id || !reason || !reason.trim()) {
            return res.status(400).json({
                message: 'Ticket ID and escalation reason are required'
            });
        }

        await connection.beginTransaction();

        // Get assigned ticket and team details
        const [tickets] = await connection.query(
            `SELECT
                t.ticket_id,
                t.assigned_to,
                t.team_id,
                t.status,
                tm.team_lead_id
             FROM tickets t
             JOIN teams tm ON t.team_id = tm.team_id
             WHERE t.ticket_id = ?`,
            [ticket_id]
        );

        if (tickets.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: 'Ticket or assigned team not found'
            });
        }

        const ticket = tickets[0];

        // Verify ticket assignment
        if (Number(ticket.assigned_to) !== Number(userId)) {
            await connection.rollback();

            return res.status(403).json({
                message: 'You can only escalate tickets assigned to you'
            });
        }

        // Check whether team has a Team Lead
        if (!ticket.team_lead_id) {
            await connection.rollback();

            return res.status(400).json({
                message: 'No Team Lead assigned to this team'
            });
        }

        // Prevent escalation of closed tickets
        if (['RESOLVED', 'CLOSED'].includes(ticket.status)) {
            await connection.rollback();

            return res.status(400).json({
                message: 'Resolved or closed tickets cannot be escalated'
            });
        }

        // Check for existing pending escalation
        const [existing] = await connection.query(
            `SELECT escalation_id
             FROM ticket_escalations
             WHERE ticket_id = ?
             AND escalation_status = 'PENDING'`,
            [ticket_id]
        );

        if (existing.length > 0) {
            await connection.rollback();

            return res.status(409).json({
                message: 'A pending escalation already exists for this ticket'
            });
        }

        // Create escalation record
        const [result] = await connection.query(
            `INSERT INTO ticket_escalations
             (
                ticket_id,
                escalated_by,
                team_lead_id,
                reason
             )
             VALUES (?, ?, ?, ?)`,
            [
                ticket_id,
                userId,
                ticket.team_lead_id,
                reason.trim()
            ]
        );

        const escalationId = result.insertId;

        // Notify Team Lead
        await createNotification(
            ticket.team_lead_id,
            ticket_id,
            'ESCALATION',
            'New Ticket Escalation',
            `Ticket #${ticket_id} has been escalated by Support Agent #${userId}. Reason: ${reason.trim()}`,
            connection
        );

        await connection.commit();

        return res.status(201).json({
            message: 'Ticket escalated successfully',
            escalation_id: escalationId,
            ticket_id: Number(ticket_id),
            escalated_by: userId,
            team_lead_id: ticket.team_lead_id,
            escalation_status: 'PENDING',
            notification_created: true
        });

    } catch (error) {
        await connection.rollback();

        console.error(error);

        return res.status(500).json({
            message: 'Failed to escalate ticket'
        });

    } finally {
        connection.release();
    }
};

// GET ESCALATIONS FOR LOGGED-IN TEAM LEAD
const getMyEscalations = async (req, res) => {
    try {
        const userId = req.user.user_id;

        if (req.user.role !== 'TEAM_LEAD') {
            return res.status(403).json({
                message: 'Only Team Leads can view escalations'
            });
        }

        const [escalations] = await db.query(
            `SELECT
                e.escalation_id,
                e.ticket_id,
                t.subject,
                t.priority,
                t.status AS ticket_status,
                e.escalated_by,
                u.full_name AS escalated_by_name,
                e.reason,
                e.escalation_status,
                e.created_at
             FROM ticket_escalations e
             JOIN tickets t
                ON e.ticket_id = t.ticket_id
             JOIN users u
                ON e.escalated_by = u.user_id
             WHERE e.team_lead_id = ?
             ORDER BY e.created_at DESC`,
            [userId]
        );

        return res.status(200).json({
            escalation_count: escalations.length,
            escalations
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch escalations'
        });
    }
};

// REVIEW TICKET ESCALATION
const reviewEscalation = async (req, res) => {
    try {
        const escalationId = req.params.id;
        const userId = req.user.user_id;

        const { decision, review_note } = req.body;

        if (req.user.role !== 'TEAM_LEAD') {
            return res.status(403).json({
                message: 'Only Team Leads can review escalations'
            });
        }

        if (!['APPROVED', 'REJECTED'].includes(decision)) {
            return res.status(400).json({
                message: 'Decision must be APPROVED or REJECTED'
            });
        }

        if (
            review_note !== undefined &&
            typeof review_note !== 'string'
        ) {
            return res.status(400).json({
                message: 'Review note must be a string'
            });
        }

        // Check escalation belongs to this Team Lead
        const [escalations] = await db.query(
            `SELECT escalation_id, escalation_status
             FROM ticket_escalations
             WHERE escalation_id = ?
             AND team_lead_id = ?`,
            [escalationId, userId]
        );

        if (escalations.length === 0) {
            return res.status(404).json({
                message: 'Escalation not found'
            });
        }

        if (escalations[0].escalation_status !== 'PENDING') {
            return res.status(400).json({
                message: 'Escalation has already been reviewed'
            });
        }

        await db.query(
            `UPDATE ticket_escalations
             SET escalation_status = ?,
                 reviewed_by = ?,
                 review_note = ?,
                 reviewed_at = CURRENT_TIMESTAMP
             WHERE escalation_id = ?`,
            [
                decision,
                userId,
                review_note?.trim() || null,
                escalationId
            ]
        );

        return res.status(200).json({
            message: `Escalation ${decision.toLowerCase()} successfully`,
            escalation_id: Number(escalationId),
            reviewed_by: userId,
            escalation_status: decision
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to review escalation'
        });
    }
};

// ASSIGN APPROVED ESCALATION TO SUPPORT AGENT
const assignEscalatedTicket = async (req, res) => {
    let connection;

    try {
        const escalationId = req.params.id;
        const userId = req.user.user_id;
        const { assigned_to } = req.body;

        if (req.user.role !== 'TEAM_LEAD') {
            return res.status(403).json({
                message: 'Only Team Leads can assign escalated tickets'
            });
        }

        if (!assigned_to) {
            return res.status(400).json({
                message: 'Support agent ID is required'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Get escalation and lock its record
        const [escalations] = await connection.query(
            `SELECT
                e.escalation_id,
                e.ticket_id,
                e.escalation_status,
                t.team_id,
                t.status AS ticket_status
             FROM ticket_escalations e
             JOIN tickets t ON t.ticket_id = e.ticket_id
             WHERE e.escalation_id = ?
             AND e.team_lead_id = ?
             FOR UPDATE`,
            [escalationId, userId]
        );

        if (escalations.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: 'Escalation not found'
            });
        }

        const escalation = escalations[0];

        if (escalation.escalation_status !== 'APPROVED') {
            await connection.rollback();

            return res.status(400).json({
                message: 'Only approved escalations can be assigned'
            });
        }

        if (['RESOLVED', 'CLOSED'].includes(escalation.ticket_status)) {
            await connection.rollback();

            return res.status(400).json({
                message: 'Cannot assign a resolved or closed ticket'
            });
        }

        // Verify support agent belongs to the same team
        const [agents] = await connection.query(
            `SELECT user_id
             FROM users
             WHERE user_id = ?
             AND team_id = ?
             AND role = 'SUPPORT_AGENT'
             AND status = 'ACTIVE'`,
            [assigned_to, escalation.team_id]
        );

        if (agents.length === 0) {
            await connection.rollback();

            return res.status(400).json({
                message: 'Invalid or inactive support agent for this team'
            });
        }

        // Update ticket assignment
        await connection.query(
            `UPDATE tickets
             SET assigned_to = ?,
                 status = 'IN_PROGRESS'
             WHERE ticket_id = ?`,
            [assigned_to, escalation.ticket_id]
        );

        await connection.commit();

        return res.status(200).json({
            message: 'Escalated ticket assigned successfully',
            escalation_id: Number(escalationId),
            ticket_id: escalation.ticket_id,
            assigned_to: Number(assigned_to),
            ticket_status: 'IN_PROGRESS'
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error);

        return res.status(500).json({
            message: 'Failed to assign escalated ticket'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};

// GET ESCALATION HISTORY FOR TEAM LEAD
const getEscalationHistory = async (req, res) => {
    try {
        const userId = req.user.user_id;

        if (req.user.role !== 'TEAM_LEAD') {
            return res.status(403).json({
                message: 'Only Team Leads can view escalation history'
            });
        }

        const [escalations] = await db.query(
            `SELECT
                e.escalation_id,
                e.ticket_id,
                t.subject,
                e.escalated_by,
                agent.full_name AS escalated_by_name,
                e.reason,
                e.escalation_status,
                e.reviewed_by,
                reviewer.full_name AS reviewed_by_name,
                e.review_note,
                e.created_at,
                e.reviewed_at
             FROM ticket_escalations e
             JOIN tickets t
                ON e.ticket_id = t.ticket_id
             JOIN users agent
                ON e.escalated_by = agent.user_id
             LEFT JOIN users reviewer
                ON e.reviewed_by = reviewer.user_id
             WHERE e.team_lead_id = ?
             ORDER BY e.created_at DESC`,
            [userId]
        );

        return res.status(200).json({
            escalation_count: escalations.length,
            escalations
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch escalation history'
        });
    }
};

module.exports = {
    createEscalation,
    getMyEscalations,
    reviewEscalation,
    assignEscalatedTicket,
    getEscalationHistory,
};
