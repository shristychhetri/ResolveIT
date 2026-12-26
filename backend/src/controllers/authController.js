
const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

// REGISTER USER
const registerUser = async (req, res) => {
    try {
        const { full_name, email, password } = req.body;

        if (!full_name || !email || !password) {
            return res.status(400).json({
                message: 'All required fields must be provided'
            });
        }

        const [existingUser] = await db.query(
            'SELECT user_id FROM users WHERE email = ?',
            [email]
        );

        if (existingUser.length > 0) {
            return res.status(409).json({
                message: 'Email already registered'
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const [result] = await db.query(
            `INSERT INTO users
            (full_name, email, password_hash, role)
            VALUES (?, ?, ?, 'CUSTOMER')`,
            [full_name, email, passwordHash]
        );

        return res.status(201).json({
            message: 'User registered successfully',
            user_id: result.insertId
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Registration failed'
        });
    }
};


// LOGIN USER
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: 'Email and password are required'
            });
        }

        const [users] = await db.query(
            `SELECT user_id, full_name, email, password_hash,
                    role, account_id, team_id, status
             FROM users
             WHERE email = ?`,
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        const user = users[0];

        if (user.status !== 'ACTIVE') {
            return res.status(403).json({
                message: 'Your account is inactive'
            });
        }

        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!isPasswordCorrect) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is not configured');
        }

        const token = jwt.sign(
            {
                user_id: user.user_id,
                role: user.role
            },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        return res.status(200).json({
            message: 'Login successful',
            token,
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                role: user.role,
                account_id: user.account_id,
                team_id: user.team_id
            }
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Login failed'
        });
    }
};

//userprofile

const getUserProfile = async (req, res) => {
    try {
        const userId = req.user.user_id;

        const [users] = await db.query(
            `SELECT user_id, full_name, email, role,
                    account_id, team_id, status, created_at
             FROM users
             WHERE user_id = ?`,
            [userId]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: 'User not found'
            });
        }

        return res.status(200).json({
            message: 'User profile fetched successfully',
            user: users[0]
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch user profile'
        });
    }
};


module.exports = {
    registerUser,
    loginUser,
    getUserProfile

};
