
const db = require('../config/db');

// CREATE ACCOUNT
const createAccount = async (req, res) => {
    try {
        const {
            account_name,
            primary_contact,
            email_domain
        } = req.body;

        if (!account_name) {
            return res.status(400).json({
                message: 'Account name is required'
            });
        }

        // Check if account already exists
        const [existingAccount] = await db.query(
            'SELECT account_id FROM accounts WHERE account_name = ?',
            [account_name]
        );

        if (existingAccount.length > 0) {
            return res.status(409).json({
                message: 'Account already exists'
            });
        }

        // Insert new account
        const [result] = await db.query(
            `INSERT INTO accounts
            (account_name, primary_contact, email_domain)
            VALUES (?, ?, ?)`,
            [
                account_name,
                primary_contact || null,
                email_domain || null
            ]
        );

        return res.status(201).json({
            message: 'Account created successfully',
            account_id: result.insertId
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to create account'
        });
    }
};

// GET ALL ACCOUNTS
const getAllAccounts = async (req, res) => {
    try {
        const [accounts] = await db.query(
            `SELECT account_id, account_name, primary_contact,
                    email_domain, status, created_at
             FROM accounts
             ORDER BY created_at DESC`
        );

        return res.status(200).json({
            message: 'Accounts fetched successfully',
            total_accounts: accounts.length,
            accounts
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch accounts'
        });
    }
};


// GET ACCOUNT BY ID
const getAccountById = async (req, res) => {
    try {
        const accountId = req.params.id;

        const [accounts] = await db.query(
            `SELECT account_id, account_name, primary_contact,
                    email_domain, status, created_at
             FROM accounts
             WHERE account_id = ?`,
            [accountId]
        );

        if (accounts.length === 0) {
            return res.status(404).json({
                message: 'Account not found'
            });
        }

        return res.status(200).json({
            message: 'Account fetched successfully',
            account: accounts[0]
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to fetch account'
        });
    }
};


// UPDATE ACCOUNT
const updateAccount = async (req, res) => {
    try {
        const accountId = req.params.id;

        const {
            account_name,
            primary_contact,
            email_domain
        } = req.body;

        if (!account_name && !primary_contact && !email_domain) {
            return res.status(400).json({
                message: 'At least one field is required to update'
            });
        }

        // Check whether account exists
        const [existingAccount] = await db.query(
            'SELECT account_id FROM accounts WHERE account_id = ?',
            [accountId]
        );

        if (existingAccount.length === 0) {
            return res.status(404).json({
                message: 'Account not found'
            });
        }

        // Update account details
        const [result] = await db.query(
            `UPDATE accounts
             SET account_name = COALESCE(?, account_name),
                 primary_contact = COALESCE(?, primary_contact),
                 email_domain = COALESCE(?, email_domain)
             WHERE account_id = ?`,
            [
                account_name ?? null,
                primary_contact ?? null,
                email_domain ?? null,
                accountId
            ]
        );

        return res.status(200).json({
            message: 'Account updated successfully'
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to update account'
        });
    }
};


// ACTIVATE / DEACTIVATE ACCOUNT
const updateAccountStatus = async (req, res) => {
    try {
        const accountId = req.params.id;
        const { status } = req.body;

        if (!status || !['ACTIVE', 'INACTIVE'].includes(status)) {
            return res.status(400).json({
                message: 'Status must be ACTIVE or INACTIVE'
            });
        }

        const [existingAccount] = await db.query(
            'SELECT account_id FROM accounts WHERE account_id = ?',
            [accountId]
        );

        if (existingAccount.length === 0) {
            return res.status(404).json({
                message: 'Account not found'
            });
        }

        await db.query(
            'UPDATE accounts SET status = ? WHERE account_id = ?',
            [status, accountId]
        );

        return res.status(200).json({
            message: `Account ${status.toLowerCase()} successfully`
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Failed to update account status'
        });
    }
};



module.exports = {
    createAccount,
     getAllAccounts,
     getAccountById,
     updateAccount,
     updateAccountStatus
};
