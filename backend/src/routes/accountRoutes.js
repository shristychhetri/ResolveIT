
const express = require('express');

const {
    createAccount,
    getAllAccounts,
    getAccountById,
      updateAccount,
      updateAccountStatus
} = require('../controllers/accountController');

const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

// Create account
router.post(
    '/',
    authenticateUser,
    authorizeRoles('ADMIN'),
    createAccount
);

// Get all accounts
router.get(
    '/',
    authenticateUser,
    authorizeRoles('ADMIN'),
    getAllAccounts
);

// Get account by ID
router.get(
    '/:id',
    authenticateUser,
    authorizeRoles('ADMIN'),
    getAccountById
);
router.put(
    '/:id',
    authenticateUser,
    authorizeRoles('ADMIN'),
    updateAccount
);

router.patch(
    '/:id/status',
    authenticateUser,
    authorizeRoles('ADMIN'),
    updateAccountStatus
);
module.exports = router;
