
const db = require('../config/db');

// CREATE TEAM
const createTeam = async (req, res) => {
    try {
        const { team_name, description, team_lead_id } = req.body;

        if (!team_name || !team_name.trim()) {
            return res.status(400).json({
                message: 'Team name is required'
            });
        }

        // Check whether team already exists
        const [existingTeam] = await db.query(
            `SELECT team_id
             FROM teams
             WHERE team_name = ?`,
            [team_name.trim()]
        );

        if (existingTeam.length > 0) {
            return res.status(409).json({
                message: 'Team already exists'
            });
        }

        // Validate Team Lead if provided
        if (team_lead_id) {
            const [leaders] = await db.query(
                `SELECT user_id
                 FROM users
                 WHERE user_id = ?
                 AND role = 'TEAM_LEAD'
                 AND status = 'ACTIVE'`,
                [team_lead_id]
            );

            if (leaders.length === 0) {
                return res.status(400).json({
                    message: 'Invalid or inactive Team Lead'
                });
            }
        }

        const [result] = await db.query(
            `INSERT INTO teams
             (team_name, description, team_lead_id)
             VALUES (?, ?, ?)`,
            [
                team_name.trim(),
                description || null,
                team_lead_id || null
            ]
        );

        return res.status(201).json({
            message: 'Team created successfully',
            team_id: result.insertId,
            team_name: team_name.trim()
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to create team'
        });
    }
};

// GET ALL TEAMS
const getAllTeams = async (req, res) => {
    try {
        const [teams] = await db.query(
            `SELECT
                t.team_id,
                t.team_name,
                t.description,
                t.team_lead_id,
                u.full_name AS team_lead_name,
                t.created_at
             FROM teams t
             LEFT JOIN users u
             ON t.team_lead_id = u.user_id
             ORDER BY t.team_id`
        );

        return res.status(200).json({
            count: teams.length,
            teams
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch teams'
        });
    }
};


 // GET TEAM BY ID
const getTeamById = async (req, res) => {
    try {
        const teamId = req.params.id;

        const [teams] = await db.query(
            `SELECT
                t.team_id,
                t.team_name,
                t.description,
                t.team_lead_id,
                u.full_name AS team_lead_name,
                t.created_at
             FROM teams t
             LEFT JOIN users u
             ON t.team_lead_id = u.user_id
             WHERE t.team_id = ?`,
            [teamId]
        );

        if (teams.length === 0) {
            return res.status(404).json({
                message: 'Team not found'
            });
        }

        return res.status(200).json({
            team: teams[0]
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch team'
        });
    }
};

// UPDATE TEAM
const updateTeam = async (req, res) => {
    try {
        const teamId = req.params.id;
        const { team_name, description, team_lead_id } = req.body;

        if (!team_name || !team_name.trim()) {
            return res.status(400).json({
                message: 'Team name is required'
            });
        }

        // Check whether team exists
        const [existing] = await db.query(
            `SELECT team_id FROM teams WHERE team_id = ?`,
            [teamId]
        );

        if (existing.length === 0) {
            return res.status(404).json({
                message: 'Team not found'
            });
        }

        // Check duplicate team name
        const [duplicate] = await db.query(
            `SELECT team_id
             FROM teams
             WHERE team_name = ?
             AND team_id != ?`,
            [team_name.trim(), teamId]
        );

        if (duplicate.length > 0) {
            return res.status(409).json({
                message: 'Team name already exists'
            });
        }

        // Validate Team Lead
        if (team_lead_id) {
            const [leaders] = await db.query(
                `SELECT user_id
                 FROM users
                 WHERE user_id = ?
                 AND role = 'TEAM_LEAD'
                 AND status = 'ACTIVE'`,
                [team_lead_id]
            );

            if (leaders.length === 0) {
                return res.status(400).json({
                    message: 'Invalid or inactive Team Lead'
                });
            }
        }

        await db.query(
            `UPDATE teams
             SET team_name = ?,
                 description = ?,
                 team_lead_id = ?
             WHERE team_id = ?`,
            [
                team_name.trim(),
                description || null,
                team_lead_id || null,
                teamId
            ]
        );

        return res.status(200).json({
            message: 'Team updated successfully',
            team_id: Number(teamId),
            team_name: team_name.trim()
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to update team'
        });
    }
};

 // DELETE TEAM
const deleteTeam = async (req, res) => {
    try {
        const teamId = req.params.id;

        // Check whether team exists
        const [teams] = await db.query(
            `SELECT team_id, team_lead_id
             FROM teams
             WHERE team_id = ?`,
            [teamId]
        );

        if (teams.length === 0) {
            return res.status(404).json({
                message: 'Team not found'
            });
        }

        // Check whether a Team Lead is assigned
        if (teams[0].team_lead_id !== null) {
            return res.status(409).json({
                message: 'Cannot delete team because a Team Lead is assigned'
            });
        }

        // Check whether users belong to this team
        const [users] = await db.query(
            `SELECT user_id
             FROM users
             WHERE team_id = ?
             LIMIT 1`,
            [teamId]
        );

        if (users.length > 0) {
            return res.status(409).json({
                message: 'Cannot delete team because users are assigned to it'
            });
        }

        // Check whether tickets belong to this team
        const [tickets] = await db.query(
            `SELECT ticket_id
             FROM tickets
             WHERE team_id = ?
             LIMIT 1`,
            [teamId]
        );

        if (tickets.length > 0) {
            return res.status(409).json({
                message: 'Cannot delete team because tickets are assigned to it'
            });
        }

        await db.query(
            `DELETE FROM teams
             WHERE team_id = ?`,
            [teamId]
        );

        return res.status(200).json({
            message: 'Team deleted successfully',
            team_id: Number(teamId)
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to delete team'
        });
    }
};


// GET TICKETS BELONGING TO TEAM LEAD'S TEAM
const getMyTeamTickets = async (req, res) => {
    try {
        const userId = req.user.user_id;

        // Find Team Lead's team
        const [teams] = await db.query(
            `SELECT team_id, team_name
             FROM teams
             WHERE team_lead_id = ?`,
            [userId]
        );

        if (teams.length === 0) {
            return res.status(404).json({
                message: 'No team assigned to this Team Lead'
            });
        }

        const team = teams[0];

        // Fetch tickets belonging to the team
        const [tickets] = await db.query(
            `SELECT
                t.ticket_id,
                t.subject,
                t.description,
                t.priority,
                t.status,
                t.created_at,
                t.assigned_to,
                u.full_name AS assigned_agent
             FROM tickets t
             LEFT JOIN users u
             ON t.assigned_to = u.user_id
             WHERE t.team_id = ?
             ORDER BY t.created_at DESC`,
            [team.team_id]
        );

        return res.status(200).json({
            team_id: team.team_id,
            team_name: team.team_name,
            ticket_count: tickets.length,
            tickets
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch team tickets'
        });
    }
};

// GET AGENTS BELONGING TO TEAM LEAD'S TEAM
const getMyTeamAgents = async (req, res) => {
    try {
        const userId = req.user.user_id;

        // Find Team Lead's team
        const [teams] = await db.query(
            `SELECT team_id, team_name
             FROM teams
             WHERE team_lead_id = ?`,
            [userId]
        );

        if (teams.length === 0) {
            return res.status(404).json({
                message: 'No team assigned to this Team Lead'
            });
        }

        const team = teams[0];

        // Fetch support agents
        const [agents] = await db.query(
            `SELECT
                user_id,
                full_name,
                email,
                status,
                created_at
             FROM users
             WHERE team_id = ?
             AND role = 'SUPPORT_AGENT'
             ORDER BY full_name`,
            [team.team_id]
        );

        return res.status(200).json({
            team_id: team.team_id,
            team_name: team.team_name,
            agent_count: agents.length,
            agents
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch team agents'
        });
    }
};

// GET AGENT WORKLOAD
const getAgentWorkload = async (req, res) => {
    try {
        const userId = req.user.user_id;

        const [teams] = await db.query(
            `SELECT team_id, team_name
             FROM teams
             WHERE team_lead_id = ?`,
            [userId]
        );

        if (teams.length === 0) {
            return res.status(404).json({
                message: 'No team assigned to this Team Lead'
            });
        }

        const team = teams[0];

        const [agents] = await db.query(
            `SELECT
                u.user_id,
                u.full_name,
                u.status,
                COUNT(
                    CASE
                        WHEN t.status IN ('OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER')
                        THEN t.ticket_id
                    END
                ) AS active_tickets,
                COUNT(
                    CASE
                        WHEN t.status = 'RESOLVED'
                        THEN t.ticket_id
                    END
                ) AS resolved_tickets,
                COUNT(
                    CASE
                        WHEN t.status = 'CLOSED'
                        THEN t.ticket_id
                    END
                ) AS closed_tickets
             FROM users u
             LEFT JOIN tickets t
                ON t.assigned_to = u.user_id
                AND t.team_id = ?
             WHERE u.team_id = ?
             AND u.role = 'SUPPORT_AGENT'
             GROUP BY u.user_id, u.full_name, u.status
             ORDER BY active_tickets DESC`,
            [team.team_id, team.team_id]
        );

        return res.status(200).json({
            team_id: team.team_id,
            team_name: team.team_name,
            agent_count: agents.length,
            agents
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch agent workload'
        });
    }
};

// GET TEAM TICKET SUMMARY
const getTeamTicketSummary = async (req, res) => {
    try {
        const userId = req.user.user_id;

        const [teams] = await db.query(
            `SELECT team_id, team_name
             FROM teams
             WHERE team_lead_id = ?`,
            [userId]
        );

        if (teams.length === 0) {
            return res.status(404).json({
                message: 'No team assigned to this Team Lead'
            });
        }

        const team = teams[0];

        const [summary] = await db.query(
            `SELECT
                COUNT(*) AS total_tickets,
                SUM(status = 'OPEN') AS open_tickets,
                SUM(status = 'IN_PROGRESS') AS in_progress_tickets,
                SUM(status = 'WAITING_FOR_CUSTOMER') AS waiting_for_customer,
                SUM(status = 'RESOLVED') AS resolved_tickets,
                SUM(status = 'CLOSED') AS closed_tickets
             FROM tickets
             WHERE team_id = ?`,
            [team.team_id]
        );

        return res.status(200).json({
            team_id: team.team_id,
            team_name: team.team_name,
            summary: summary[0]
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch team ticket summary'
        });
    }
};


// GET INTERNAL MESSAGES FOR TEAM LEAD
const getTeamInternalMessages = async (req, res) => {
    try {
        const userId = req.user.user_id;

        if (req.user.role !== 'TEAM_LEAD') {
            return res.status(403).json({
                message: 'Only Team Leads can view team internal messages'
            });
        }

        // Find Team Lead's team
        const [teams] = await db.query(
            `SELECT team_id, team_name
             FROM teams
             WHERE team_lead_id = ?`,
            [userId]
        );

        if (teams.length === 0) {
            return res.status(404).json({
                message: 'No team assigned to this Team Lead'
            });
        }

        const team = teams[0];

        // Fetch internal messages from team's tickets
        const [messages] = await db.query(
            `SELECT
                m.message_id,
                m.ticket_id,
                t.subject,
                m.sender_id,
                u.full_name AS sender_name,
                u.role AS sender_role,
                m.message,
                m.created_at
             FROM ticket_messages m
             JOIN tickets t
                ON m.ticket_id = t.ticket_id
             JOIN users u
                ON m.sender_id = u.user_id
             WHERE t.team_id = ?
             AND m.visibility = 'INTERNAL'
             ORDER BY m.created_at DESC`,
            [team.team_id]
        );

        return res.status(200).json({
            team_id: team.team_id,
            team_name: team.team_name,
            message_count: messages.length,
            messages
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch internal team messages'
        });
    }
};

module.exports = {
    createTeam,
    getAllTeams,
    getTeamById,
    updateTeam,
    deleteTeam,
    getMyTeamTickets,
    getMyTeamAgents,
    getAgentWorkload,
    getTeamTicketSummary,
    getTeamInternalMessages
};
