CREATE DATABASE resolveit_db;

USE resolveit_db;


CREATE TABLE accounts (
    account_id INT PRIMARY KEY AUTO_INCREMENT,
    account_name VARCHAR(150) NOT NULL,
    primary_contact VARCHAR(100),
    email_domain VARCHAR(150),
    status ENUM('ACTIVE', 'INACTIVE') DEFAULT 'ACTIVE',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

DESCRIBE accounts;


CREATE TABLE users (
    user_id INT PRIMARY KEY AUTO_INCREMENT,
    account_id INT NULL,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM(
        'CUSTOMER',
        'SUPPORT_AGENT',
        'TEAM_LEAD',
        'ADMIN'
    ) NOT NULL,
    status ENUM('ACTIVE', 'INACTIVE') DEFAULT 'ACTIVE',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (account_id)
        REFERENCES accounts(account_id)
);

DESCRIBE users;


CREATE TABLE teams (
    team_id INT PRIMARY KEY AUTO_INCREMENT,
    team_name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    team_lead_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (team_lead_id)
        REFERENCES users(user_id)
);

ALTER TABLE users
ADD COLUMN team_id INT NULL,
ADD CONSTRAINT fk_users_team
FOREIGN KEY (team_id) REFERENCES teams(team_id);


/*Ticket Categories*/
CREATE TABLE ticket_categories (
    category_id INT PRIMARY KEY AUTO_INCREMENT,
    category_name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

/*tickets*/
CREATE TABLE tickets (
    ticket_id INT PRIMARY KEY AUTO_INCREMENT,
    account_id INT NULL,
    requester_id INT NOT NULL,
    assigned_to INT NULL,
    team_id INT NULL,
    category_id INT,
    subject VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,

    priority ENUM(
        'LOW',
        'NORMAL',
        'HIGH',
        'URGENT'
    ) DEFAULT 'NORMAL',

    status ENUM(
        'OPEN',
        'IN_PROGRESS',
        'WAITING_FOR_CUSTOMER',
        'RESOLVED',
        'CLOSED'
    ) DEFAULT 'OPEN',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (account_id) REFERENCES accounts(account_id),
    FOREIGN KEY (requester_id) REFERENCES users(user_id),
    FOREIGN KEY (assigned_to) REFERENCES users(user_id),
    FOREIGN KEY (team_id) REFERENCES teams(team_id),
    FOREIGN KEY (category_id) REFERENCES ticket_categories(category_id)
);


/*ticket messages*/
CREATE TABLE ticket_messages (
    message_id INT PRIMARY KEY AUTO_INCREMENT,
    ticket_id INT NOT NULL,
    sender_id INT NOT NULL,
    message TEXT NOT NULL,

    visibility ENUM(
        'PUBLIC',
        'INTERNAL'
    ) DEFAULT 'PUBLIC',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (ticket_id) REFERENCES tickets(ticket_id),
    FOREIGN KEY (sender_id) REFERENCES users(user_id)
);


INSERT INTO ticket_categories (category_name, description)
VALUES
('Technical Issue', 'Technical problems and errors'),
('Account Access', 'Login and account-related issues'),
('Software Bug', 'Application bugs and unexpected behaviour'),
('Feature Request', 'Requests for new features'),
('General Inquiry', 'General questions and assistance');
