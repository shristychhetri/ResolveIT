
const db = require('../config/db');

// CREATE TICKET
const createTicket = async (req, res) => {
    try {
        const {
            subject,
            description,
            category_id,
            priority
        } = req.body;

        // Validate required fields
        if (!subject || !description || !category_id) {
            return res.status(400).json({
                message: 'Subject, description and category are required'
            });
        }

        // Get logged-in user's ID
        const requesterId = req.user.user_id;

        // Get user's account ID
        const [users] = await db.query(
            'SELECT account_id FROM users WHERE user_id = ?',
            [requesterId]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: 'User not found'
            });
        }

        const accountId = users[0].account_id;

        // Check whether category exists
        const [categories] = await db.query(
            'SELECT category_id FROM ticket_categories WHERE category_id = ?',
            [category_id]
        );

        if (categories.length === 0) {
            return res.status(400).json({
                message: 'Invalid ticket category'
            });
        }

        // Validate priority
        const allowedPriorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

        const ticketPriority = priority || 'NORMAL';

        if (!allowedPriorities.includes(ticketPriority)) {
            return res.status(400).json({
                message: 'Invalid ticket priority'
            });
        }

        // Insert ticket into database
        const [result] = await db.query(
            `INSERT INTO tickets
            (account_id, requester_id, category_id, subject, description, priority)
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                accountId,
                requesterId,
                category_id,
                subject,
                description,
                ticketPriority
            ]
        );

        return res.status(201).json({
            message: 'Ticket created successfully',
            ticket_id: result.insertId,
            status: 'OPEN'
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to create ticket'
        });
    }
};


// GET MY TICKETS
const getMyTickets = async (req, res) => {
    try {
        const requesterId = req.user.user_id;

        const [tickets] = await db.query(
            `SELECT
                t.ticket_id,
                t.subject,
                t.description,
                t.priority,
                t.status,
                t.created_at,
                t.updated_at,
                tc.category_name
             FROM tickets t
             LEFT JOIN ticket_categories tc
                ON t.category_id = tc.category_id
             WHERE t.requester_id = ?
             ORDER BY t.created_at DESC`,
            [requesterId]
        );

        return res.status(200).json({
            message: 'Your tickets fetched successfully',
            total_tickets: tickets.length,
            tickets
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch your tickets'
        });
    }
};


// GET TICKET BY ID
const getTicketById = async (req, res) => {
    try {
        const ticketId = req.params.id;
        const userId = req.user.user_id;
        const role = req.user.role;

        let query = `
            SELECT
                t.ticket_id,
                t.account_id,
                t.requester_id,
                t.assigned_to,
                t.team_id,
                t.subject,
                t.description,
                t.priority,
                t.status,
                t.created_at,
                t.updated_at,
                tc.category_name
            FROM tickets t
            LEFT JOIN ticket_categories tc
                ON t.category_id = tc.category_id
            WHERE t.ticket_id = ?
        `;

        const params = [ticketId];

        // Customers can only view their own tickets
        if (role === 'CUSTOMER') {
            query += ' AND t.requester_id = ?';
            params.push(userId);
        }

        // Support agents can only view assigned tickets
        else if (role === 'SUPPORT_AGENT') {
            query += ' AND t.assigned_to = ?';
            params.push(userId);
        }

        const [tickets] = await db.query(query, params);

        if (tickets.length === 0) {
            return res.status(404).json({
                message: 'Ticket not found or access denied'
            });
        }

        return res.status(200).json({
            message: 'Ticket fetched successfully',
            ticket: tickets[0]
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch ticket'
        });
    }
};
//update ticket status

const updateTicketStatus = async (req, res) => {
    try {
        const ticketId = req.params.id;
        const { status } = req.body;

        const allowedStatuses = [
            'OPEN',
            'IN_PROGRESS',
            'WAITING_FOR_CUSTOMER',
            'RESOLVED',
            'CLOSED'
        ];

        if (!status || !allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: 'Invalid ticket status'
            });
        }

        const [tickets] = await db.query(
            'SELECT ticket_id FROM tickets WHERE ticket_id = ?',
            [ticketId]
        );

        if (tickets.length === 0) {
            return res.status(404).json({
                message: 'Ticket not found'
            });
        }

        await db.query(
            'UPDATE tickets SET status = ? WHERE ticket_id = ?',
            [status, ticketId]
        );

        return res.status(200).json({
            message: 'Ticket status updated successfully',
            ticket_id: ticketId,
            status: status
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to update ticket status'
        });
    }
};

// ASSIGN TICKET TO SUPPORT AGENT

const assignTicket = async (req, res) => {
    try {
        const ticketId = req.params.id;
        const { assigned_to } = req.body;

        if (!assigned_to) {
            return res.status(400).json({
                message: 'Support agent ID is required'
            });
        }

        // Check whether the ticket exists
        const [tickets] = await db.query(
            'SELECT ticket_id FROM tickets WHERE ticket_id = ?',
            [ticketId]
        );

        if (tickets.length === 0) {
            return res.status(404).json({
                message: 'Ticket not found'
            });
        }

        // Check whether the user exists and is a support agent
        const [agents] = await db.query(
            `SELECT user_id FROM users
             WHERE user_id = ?
             AND role = 'SUPPORT_AGENT'
             AND status = 'ACTIVE'`,
            [assigned_to]
        );

        if (agents.length === 0) {
            return res.status(400).json({
                message: 'Invalid or inactive support agent'
            });
        }

        // Assign the ticket
        await db.query(
            'UPDATE tickets SET assigned_to = ? WHERE ticket_id = ?',
            [assigned_to, ticketId]
        );

        return res.status(200).json({
            message: 'Ticket assigned successfully',
            ticket_id: ticketId,
            assigned_to: assigned_to
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to assign ticket'
        });
    }
};


// ADD TICKET MESSAGE
const addTicketMessage = async (req, res) => {
    try {
        const ticketId = req.params.id;
        const senderId = req.user.user_id;
        const role = req.user.role;

        const { message, visibility } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({
                message: 'Message is required'
            });
        }

        const messageVisibility = visibility || 'PUBLIC';

        if (!['PUBLIC', 'INTERNAL'].includes(messageVisibility)) {
            return res.status(400).json({
                message: 'Invalid message visibility'
            });
        }

        if (role === 'CUSTOMER' && messageVisibility === 'INTERNAL') {
            return res.status(403).json({
                message: 'Customers cannot send internal messages'
            });
        }

        // Check ticket access
        const [tickets] = await db.query(
            `SELECT ticket_id, requester_id, assigned_to
             FROM tickets
             WHERE ticket_id = ?`,
            [ticketId]
        );

        if (tickets.length === 0) {
            return res.status(404).json({
                message: 'Ticket not found'
            });
        }

        const ticket = tickets[0];

        if (
            role === 'CUSTOMER' &&
            ticket.requester_id !== senderId
        ) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        if (
            role === 'SUPPORT_AGENT' &&
            ticket.assigned_to !== senderId
        ) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        // Insert ticket message
        const [result] = await db.query(
            `INSERT INTO ticket_messages
             (ticket_id, sender_id, message, visibility)
             VALUES (?, ?, ?, ?)`,
            [ticketId, senderId, message.trim(), messageVisibility]
        );

        return res.status(201).json({
            message: 'Ticket message added successfully',
            message_id: result.insertId,
            ticket_id: Number(ticketId),
            sender_id: senderId,
            visibility: messageVisibility
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to add ticket message'
        });
    }
};


// GET TICKET MESSAGES
const getTicketMessages = async (req, res) => {
    try {
        const ticketId = req.params.id;
        const userId = req.user.user_id;
        const role = req.user.role;

        // Check whether ticket exists
        const [tickets] = await db.query(
            `SELECT ticket_id, requester_id, assigned_to
             FROM tickets
             WHERE ticket_id = ?`,
            [ticketId]
        );

        if (tickets.length === 0) {
            return res.status(404).json({
                message: 'Ticket not found'
            });
        }

        const ticket = tickets[0];

        // Check access permissions
        if (
            role === 'CUSTOMER' &&
            ticket.requester_id !== userId
        ) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        if (
            role === 'SUPPORT_AGENT' &&
            ticket.assigned_to !== userId
        ) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        // Fetch messages
        let query = `
            SELECT
                tm.message_id,
                tm.ticket_id,
                tm.sender_id,
                u.full_name AS sender_name,
                tm.message,
                tm.visibility,
                tm.created_at
            FROM ticket_messages tm
            JOIN users u
                ON tm.sender_id = u.user_id
            WHERE tm.ticket_id = ?
        `;

        const params = [ticketId];

        // Customers can only see public messages
        if (role === 'CUSTOMER') {
            query += " AND tm.visibility = 'PUBLIC'";
        }

        query += ' ORDER BY tm.created_at ASC';

        const [messages] = await db.query(query, params);

        return res.status(200).json({
            message: 'Ticket messages fetched successfully',
            total_messages: messages.length,
            messages
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch ticket messages'
        });
    }
};


module.exports = {
    createTicket,
    getMyTickets,
    getTicketById,
    updateTicketStatus,
    assignTicket,
    addTicketMessage,
    getTicketMessages
};
