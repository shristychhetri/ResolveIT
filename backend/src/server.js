
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const db = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const accountRoutes = require('./routes/accountRoutes');
const ticketRoutes = require('./routes/ticketRoutes');
const aiRoutes = require('./routes/aiRoutes');
const teamRoutes = require('./routes/teamRoutes');
const escalationRoutes = require('./routes/escalationRoutes');
const slaRoutes = require('./routes/slaRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/escalations', escalationRoutes);
app.use('/api/sla', slaRoutes);
app.use('/api/notifications', notificationRoutes);
// Test route
app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to ResolveIT API'
    });
});

// Test database connection
app.get('/db-check', async (req, res) => {
    try {
        const [result] = await db.query(
            'SELECT DATABASE() AS database_name'
        );

        res.json({
            message: 'Database connected successfully',
            database: result[0].database_name
        });
    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: 'Database connection failed'
        });
    }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`ResolveIT server running on port ${PORT}`);
});
