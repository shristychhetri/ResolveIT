
const express = require('express');

const {
    registerUser,
    loginUser,
    getUserProfile
} = require('../controllers/authController');

const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

// User registration
router.post('/register', registerUser);

// User login
router.post('/login', loginUser);

// Get logged-in user's profile
router.get(
    '/profile',
    authenticateUser,
    getUserProfile
);

// Admin-only dashboard
router.get(
    '/admin-dashboard',
    authenticateUser,
    authorizeRoles('ADMIN'),
    (req, res) => {
        res.status(200).json({
            message: 'Welcome to the Admin Dashboard!'
        });
    }
);

module.exports = router;
