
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

        if (role === 'CUSTOMER') {
            query += ' AND t.requester_id = ?';
            params.push(userId);
        }
        else if (role === 'SUPPORT_AGENT') {
            query += ' AND t.assigned_to = ?';
            params.push(userId);
        }
        else if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (users.length === 0 || users[0].team_id === null) {
                return res.status(403).json({
                    message: 'No team assigned to this user'
                });
            }

            query += ' AND t.team_id = ?';
            params.push(users[0].team_id);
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

// UPDATE TICKET STATUS
const updateTicketStatus = async (req, res) => {
    try {
        const ticketId = req.params.id;
        const { status } = req.body;
        const userId = req.user.user_id;
        const role = req.user.role;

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

        // Check whether ticket exists
        const [tickets] = await db.query(
            `SELECT ticket_id, team_id, assigned_to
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

        // Check support agent access
        if (
            role === 'SUPPORT_AGENT' &&
            Number(ticket.assigned_to) !== Number(userId)
        ) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        // Check team lead access
        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (
                users.length === 0 ||
                users[0].team_id === null ||
                Number(users[0].team_id) !== Number(ticket.team_id)
            ) {
                return res.status(403).json({
                    message: 'Access denied'
                });
            }
        }

        // Update ticket status
        await db.query(
            'UPDATE tickets SET status = ? WHERE ticket_id = ?',
            [status, ticketId]
        );

        return res.status(200).json({
            message: 'Ticket status updated successfully',
            ticket_id: Number(ticketId),
            status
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
        const userId = req.user.user_id;
        const role = req.user.role;

        if (
            !assigned_to ||
            !Number.isInteger(Number(assigned_to)) ||
            Number(assigned_to) <= 0
        ) {
            return res.status(400).json({
                message: 'Valid support agent ID is required'
            });
        }

        // Check whether ticket exists
        const [tickets] = await db.query(
            'SELECT ticket_id, team_id FROM tickets WHERE ticket_id = ?',
            [ticketId]
        );

        if (tickets.length === 0) {
            return res.status(404).json({
                message: 'Ticket not found'
            });
        }

        const ticket = tickets[0];

        // Restrict team leads to their own team's tickets
        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (
                users.length === 0 ||
                Number(users[0].team_id) !== Number(ticket.team_id)
            ) {
                return res.status(403).json({
                    message: 'Team Leads can only assign tickets within their own team'
                });
            }
        }

        // Check whether support agent exists and is active
        const [agents] = await db.query(
            `SELECT user_id, team_id
             FROM users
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

        // Check whether agent belongs to the ticket's team
        if (
            ticket.team_id === null ||
            Number(agents[0].team_id) !== Number(ticket.team_id)
        ) {
            return res.status(400).json({
                message: 'Support agent does not belong to the assigned team'
            });
        }

        // Assign ticket to support agent
        await db.query(
            'UPDATE tickets SET assigned_to = ? WHERE ticket_id = ?',
            [assigned_to, ticketId]
        );

        return res.status(200).json({
            message: 'Ticket assigned successfully',
            ticket_id: Number(ticketId),
            assigned_to: Number(assigned_to)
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
            `SELECT ticket_id, requester_id, assigned_to, team_id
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

        // Check customer access
        if (
            role === 'CUSTOMER' &&
            Number(ticket.requester_id) !== Number(userId)
        ) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        // Check support agent access
        if (
            role === 'SUPPORT_AGENT' &&
            Number(ticket.assigned_to) !== Number(userId)
        ) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        // Check team lead access
        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (
                users.length === 0 ||
                users[0].team_id === null ||
                Number(users[0].team_id) !== Number(ticket.team_id)
            ) {
                return res.status(403).json({
                    message: 'Access denied'
                });
            }
        }

        // Fetch ticket messages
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


// GET SHARED INBOX WITH FILTERS
const getSharedInbox = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const role = req.user.role;

        const {
            status,
            priority,
            category_id,
            assigned_to,
            team_id
        } = req.query;

        let query = `
            SELECT
                t.ticket_id,
                t.subject,
                t.description,
                requester.full_name AS requester_name,
                tc.category_name,
                teams.team_name,
                agent.full_name AS assigned_agent,
                t.priority,
                t.status,
                t.created_at
            FROM tickets t

            JOIN users requester
                ON t.requester_id = requester.user_id

            LEFT JOIN ticket_categories tc
                ON t.category_id = tc.category_id

            LEFT JOIN teams
                ON t.team_id = teams.team_id

            LEFT JOIN users agent
                ON t.assigned_to = agent.user_id
        `;

        const conditions = [];
        const params = [];

        // ROLE-BASED ACCESS
        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (users.length === 0 || users[0].team_id === null) {
                return res.status(200).json({
                    message: 'No team assigned',
                    total_tickets: 0,
                    tickets: []
                });
            }

            conditions.push('t.team_id = ?');
            params.push(users[0].team_id);
        }

        else if (role === 'SUPPORT_AGENT') {
            conditions.push('t.assigned_to = ?');
            params.push(userId);
        }

        else if (role !== 'ADMIN') {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        // FILTER BY STATUS
        if (status) {
            const allowedStatuses = [
                'OPEN',
                'IN_PROGRESS',
                'WAITING_FOR_CUSTOMER',
                'RESOLVED',
                'CLOSED'
            ];

            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    message: 'Invalid ticket status'
                });
            }

            conditions.push('t.status = ?');
            params.push(status);
        }

        // FILTER BY PRIORITY
        if (priority) {
            const allowedPriorities = [
                'LOW',
                'NORMAL',
                'HIGH',
                'URGENT'
            ];

            if (!allowedPriorities.includes(priority)) {
                return res.status(400).json({
                    message: 'Invalid ticket priority'
                });
            }

            conditions.push('t.priority = ?');
            params.push(priority);
        }

        // FILTER BY CATEGORY
        if (category_id !== undefined) {
            if (!/^[1-9]\d*$/.test(category_id)) {
                return res.status(400).json({
                    message: 'Invalid category ID'
                });
            }

            conditions.push('t.category_id = ?');
            params.push(category_id);
        }

        // FILTER BY ASSIGNED AGENT
        if (assigned_to !== undefined) {
            if (!/^[1-9]\d*$/.test(assigned_to)) {
                return res.status(400).json({
                    message: 'Invalid assigned agent ID'
                });
            }

            conditions.push('t.assigned_to = ?');
            params.push(assigned_to);
        }

        // FILTER BY TEAM
        if (team_id !== undefined) {
            if (!/^[1-9]\d*$/.test(team_id)) {
                return res.status(400).json({
                    message: 'Invalid team ID'
                });
            }

            conditions.push('t.team_id = ?');
            params.push(team_id);
        }

        // BUILD FILTER QUERY
        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }

        query += ' ORDER BY t.created_at DESC';

        const [tickets] = await db.query(query, params);

        return res.status(200).json({
            message: 'Shared inbox fetched successfully',
            total_tickets: tickets.length,
            tickets
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch shared inbox'
        });
    }
};


// ASSIGN TICKET TO TEAM
const assignTicketToTeam = async (req, res) => {
    try {
        const ticketId = req.params.id;
        const { team_id } = req.body;
        const userId = req.user.user_id;
        const role = req.user.role;

        if (!team_id || !Number.isInteger(Number(team_id)) || Number(team_id) <= 0) {
            return res.status(400).json({
                message: 'Valid team ID is required'
            });
        }

        // Check whether ticket exists
        const [tickets] = await db.query(
            'SELECT ticket_id FROM tickets WHERE ticket_id = ?',
            [ticketId]
        );

        if (tickets.length === 0) {
            return res.status(404).json({
                message: 'Ticket not found'
            });
        }

        // Check whether team exists
        const [teams] = await db.query(
            'SELECT team_id FROM teams WHERE team_id = ?',
            [team_id]
        );

        if (teams.length === 0) {
            return res.status(404).json({
                message: 'Team not found'
            });
        }

        // Restrict team leads to their own team
        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (
                users.length === 0 ||
                Number(users[0].team_id) !== Number(team_id)
            ) {
                return res.status(403).json({
                    message: 'Team Leads can only assign tickets to their own team'
                });
            }
        }

        // Assign ticket to team
        await db.query(
            'UPDATE tickets SET team_id = ?, assigned_to = NULL WHERE ticket_id = ?',
            [team_id, ticketId]
        );

        return res.status(200).json({
            message: 'Ticket assigned to team successfully',
            ticket_id: Number(ticketId),
            team_id: Number(team_id)
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to assign ticket to team'
        });
    }
};


// GET TEAM TICKETS
const getTeamTickets = async (req, res) => {
    try {
        const userId = req.user.user_id;

        // Get logged-in team lead's team
        const [users] = await db.query(
            `SELECT team_id
             FROM users
             WHERE user_id = ?`,
            [userId]
        );

        if (users.length === 0 || users[0].team_id === null) {
            return res.status(404).json({
                message: 'No team assigned to this user'
            });
        }

        const teamId = users[0].team_id;

        // Fetch all tickets belonging to the team
        const [tickets] = await db.query(
            `SELECT
                t.ticket_id,
                t.subject,
                t.description,
                requester.full_name AS requester_name,
                tc.category_name,
                teams.team_name,
                agent.full_name AS assigned_agent,
                t.priority,
                t.status,
                t.created_at
             FROM tickets t

             JOIN users requester
                ON t.requester_id = requester.user_id

             LEFT JOIN ticket_categories tc
                ON t.category_id = tc.category_id

             LEFT JOIN teams
                ON t.team_id = teams.team_id

             LEFT JOIN users agent
                ON t.assigned_to = agent.user_id

             WHERE t.team_id = ?
             ORDER BY t.created_at DESC`,
            [teamId]
        );

        return res.status(200).json({
            message: 'Team tickets fetched successfully',
            team_id: teamId,
            total_tickets: tickets.length,
            tickets
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch team tickets'
        });
    }
};

// GET AGENT WORKLOAD
const getAgentWorkload = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const role = req.user.role;

        let query = `
            SELECT
                u.user_id,
                u.full_name AS agent_name,
                COUNT(t.ticket_id) AS total_tickets,
                COUNT(CASE WHEN t.status = 'OPEN' THEN 1 END) AS open_tickets,
                COUNT(CASE WHEN t.status = 'IN_PROGRESS' THEN 1 END) AS in_progress_tickets,
                COUNT(CASE WHEN t.status = 'WAITING_FOR_CUSTOMER' THEN 1 END) AS waiting_tickets,
                COUNT(CASE WHEN t.status = 'RESOLVED' THEN 1 END) AS resolved_tickets,
                COUNT(CASE WHEN t.status = 'CLOSED' THEN 1 END) AS closed_tickets
            FROM users u
            LEFT JOIN tickets t ON u.user_id = t.assigned_to
            WHERE u.role = 'SUPPORT_AGENT'
        `;

        const params = [];

        // Restrict team leads to their own team's agents
        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (users.length === 0 || users[0].team_id === null) {
                return res.status(403).json({
                    message: 'No team assigned to this user'
                });
            }

            query += ' AND u.team_id = ?';
            params.push(users[0].team_id);
        }

        query += `
            GROUP BY u.user_id, u.full_name
            ORDER BY total_tickets DESC
        `;

        const [agents] = await db.query(query, params);

        return res.status(200).json({
            message: 'Agent workload fetched successfully',
            total_agents: agents.length,
            agents
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch agent workload'
        });
    }
};


// GET UNASSIGNED TICKETS
const getUnassignedTickets = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const role = req.user.role;

        let query = `
            SELECT
                t.ticket_id,
                t.subject,
                t.description,
                requester.full_name AS requester_name,
                tc.category_name,
                teams.team_name,
                t.priority,
                t.status,
                t.created_at
            FROM tickets t
            JOIN users requester ON t.requester_id = requester.user_id
            LEFT JOIN ticket_categories tc ON t.category_id = tc.category_id
            LEFT JOIN teams ON t.team_id = teams.team_id
            WHERE t.assigned_to IS NULL
        `;

        const params = [];

        // Restrict team leads to their own team
        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [userId]
            );

            if (users.length === 0 || users[0].team_id === null) {
                return res.status(403).json({
                    message: 'No team assigned to this user'
                });
            }

            query += ' AND t.team_id = ?';
            params.push(users[0].team_id);
        }

        query += ' ORDER BY t.created_at DESC';

        const [tickets] = await db.query(query, params);

        return res.status(200).json({
            message: 'Unassigned tickets fetched successfully',
            total_tickets: tickets.length,
            tickets
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch unassigned tickets'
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
    getTicketMessages,
    getSharedInbox,
    assignTicketToTeam,
    getTeamTickets,
    getAgentWorkload,
    getUnassignedTickets
};
