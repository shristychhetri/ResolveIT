
const db = require('../config/db');
const { analyzeTicket } = require('../services/aiService');

// ANALYZE TICKET AND SAVE AI RESULTS
const analyzeTicketById = async (req, res) => {
    try {
        const ticketId = Number(req.params.id);
        const { user_id, role } = req.user;

        if (!Number.isInteger(ticketId) || ticketId <= 0) {
            return res.status(400).json({
                message: 'Invalid ticket ID'
            });
        }

        // FETCH TICKET
        const [tickets] = await db.query(
            `SELECT ticket_id, subject, description,
                    requester_id, assigned_to, team_id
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

        // CHECK TICKET ACCESS
        if (role === 'SUPPORT_AGENT' && ticket.assigned_to !== user_id) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [user_id]
            );

            if (
                users.length === 0 ||
                users[0].team_id !== ticket.team_id
            ) {
                return res.status(403).json({
                    message: 'Access denied'
                });
            }
        }

        // GET AI ANALYSIS
        const analysis = await analyzeTicket(ticket);

        if (!analysis) {
            return res.status(503).json({
                message: 'AI analysis is currently unavailable'
            });
        }

        // VALIDATE AI RESPONSE
        const validCategories = [1, 2, 3, 4, 5];
        const validPriorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

        if (
            !validCategories.includes(Number(analysis.suggested_category_id)) ||
            !validPriorities.includes(analysis.suggested_priority) ||
            typeof analysis.issue_summary !== 'string' ||
            typeof analysis.confidence_score !== 'number' ||
            analysis.confidence_score < 0 ||
            analysis.confidence_score > 100
        ) {
            return res.status(502).json({
                message: 'AI returned an invalid analysis'
            });
        }

        // SAVE AI ANALYSIS
        const [result] = await db.query(
            `INSERT INTO ai_ticket_analysis
            (ticket_id, suggested_category_id, suggested_priority,
             issue_summary, confidence_score, model_name)
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                ticketId,
                Number(analysis.suggested_category_id),
                analysis.suggested_priority,
                analysis.issue_summary,
                analysis.confidence_score,
                'gemini-3.5-flash-lite'
            ]
        );

        return res.status(201).json({
            message: 'AI ticket analysis completed successfully',
            analysis_id: result.insertId,
            ticket_id: ticketId,
            analysis
        });

    } catch (error) {
        console.error('AI controller error:', error.message);

        return res.status(500).json({
            message: 'Failed to analyze ticket'
        });
    }
};



// GET AI ANALYSIS HISTORY
const getAIAnalysisHistory = async (req, res) => {
    try {
        const ticketId = Number(req.params.id);
        const { user_id, role } = req.user;

        if (!Number.isInteger(ticketId) || ticketId <= 0) {
            return res.status(400).json({
                message: 'Invalid ticket ID'
            });
        }

        // CHECK TICKET ACCESS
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

        if (role === 'CUSTOMER' && ticket.requester_id !== user_id) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        if (role === 'SUPPORT_AGENT' && ticket.assigned_to !== user_id) {
            return res.status(403).json({
                message: 'Access denied'
            });
        }

        if (role === 'TEAM_LEAD') {
            const [users] = await db.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [user_id]
            );

            if (
                users.length === 0 ||
                users[0].team_id !== ticket.team_id
            ) {
                return res.status(403).json({
                    message: 'Access denied'
                });
            }
        }

        // FETCH ANALYSIS HISTORY
        const [history] = await db.query(
            `SELECT analysis_id, ticket_id, suggested_category_id,
                    suggested_priority, issue_summary,
                    confidence_score, model_name, created_at
             FROM ai_ticket_analysis
             WHERE ticket_id = ?
             ORDER BY created_at DESC, analysis_id DESC`,
            [ticketId]
        );

        return res.status(200).json({
            message: 'AI analysis history fetched successfully',
            total_analyses: history.length,
            history
        });

    } catch (error) {
        console.error('AI history error:', error.message);

        return res.status(500).json({
            message: 'Failed to fetch AI analysis history'
        });
    }
};


// REVIEW AI RECOMMENDATION
const reviewAIRecommendation = async (req, res) => {
    let connection;

    try {
        const analysisId = Number(req.params.analysisId);
        const { user_id, role } = req.user;
        const { review_status } = req.body;

        if (!Number.isInteger(analysisId) || analysisId <= 0) {
            return res.status(400).json({
                message: 'Invalid analysis ID'
            });
        }

        if (!['ACCEPTED', 'REJECTED'].includes(review_status)) {
            return res.status(400).json({
                message: 'Review status must be ACCEPTED or REJECTED'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // FETCH ANALYSIS AND TICKET
        const [analyses] = await connection.query(
            `SELECT a.analysis_id, a.ticket_id, a.suggested_category_id,
                    a.suggested_priority, a.review_status,
                    t.assigned_to, t.team_id
             FROM ai_ticket_analysis a
             JOIN tickets t ON a.ticket_id = t.ticket_id
             WHERE a.analysis_id = ?
             FOR UPDATE`,
            [analysisId]
        );

        if (analyses.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: 'AI analysis not found'
            });
        }

        const analysis = analyses[0];

        // CHECK REVIEW ACCESS
        if (role === 'SUPPORT_AGENT' && analysis.assigned_to !== user_id) {
            await connection.rollback();

            return res.status(403).json({
                message: 'Access denied'
            });
        }

        if (role === 'TEAM_LEAD') {
            const [users] = await connection.query(
                'SELECT team_id FROM users WHERE user_id = ?',
                [user_id]
            );

            if (
                users.length === 0 ||
                users[0].team_id !== analysis.team_id
            ) {
                await connection.rollback();

                return res.status(403).json({
                    message: 'Access denied'
                });
            }
        }

        // CHECK CURRENT REVIEW STATUS
        if (analysis.review_status !== 'PENDING') {
            await connection.rollback();

            return res.status(409).json({
                message: 'This AI recommendation has already been reviewed'
            });
        }

        // UPDATE REVIEW STATUS
        await connection.query(
            `UPDATE ai_ticket_analysis
             SET review_status = ?
             WHERE analysis_id = ?`,
            [review_status, analysisId]
        );

        // APPLY ACCEPTED RECOMMENDATION TO TICKET
        if (review_status === 'ACCEPTED') {
            await connection.query(
                `UPDATE tickets
                 SET category_id = ?, priority = ?
                 WHERE ticket_id = ?`,
                [
                    analysis.suggested_category_id,
                    analysis.suggested_priority,
                    analysis.ticket_id
                ]
            );
        }

        await connection.commit();

        return res.status(200).json({
            message: `AI recommendation ${review_status.toLowerCase()} successfully`,
            analysis_id: analysisId,
            ticket_id: analysis.ticket_id,
            review_status,
            ticket_updated: review_status === 'ACCEPTED'
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error('AI review error:', error.message);

        return res.status(500).json({
            message: 'Failed to review AI recommendation'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};


module.exports = {
   analyzeTicketById,
   getAIAnalysisHistory,
   reviewAIRecommendation
   };
