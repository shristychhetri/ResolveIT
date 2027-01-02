
USE resolveit_db;

-- ==========================================
-- MODULE 06: HUMAN ESCALATION
-- ==========================================

CREATE TABLE ticket_escalations (
    escalation_id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_id INT NOT NULL,
    escalated_by INT NOT NULL,
    team_lead_id INT NOT NULL,
    reason TEXT NOT NULL,

    escalation_status ENUM(
        'PENDING',
        'APPROVED',
        'REJECTED',
        'CLOSED'
    ) DEFAULT 'PENDING',

    reviewed_by INT NULL,
    review_note TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP NULL,

    FOREIGN KEY (ticket_id) REFERENCES tickets(ticket_id),
    FOREIGN KEY (escalated_by) REFERENCES users(user_id),
    FOREIGN KEY (team_lead_id) REFERENCES users(user_id),
    FOREIGN KEY (reviewed_by) REFERENCES users(user_id),

    INDEX idx_escalation_ticket (ticket_id),
    INDEX idx_escalation_lead (team_lead_id),
    INDEX idx_escalation_status (escalation_status)
);


-- ==========================================
-- SLA POLICIES
-- ==========================================

CREATE TABLE sla_policies (
    policy_id INT AUTO_INCREMENT PRIMARY KEY,
    priority ENUM(
        'LOW',
        'NORMAL',
        'HIGH',
        'URGENT'
    ) NOT NULL UNIQUE,
    response_time_hours INT NOT NULL,
    resolution_time_hours INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO sla_policies
(priority, response_time_hours, resolution_time_hours)
VALUES
('LOW', 8, 48),
('NORMAL', 4, 24),
('HIGH', 1, 8),
('URGENT', 1, 4);


-- ==========================================
-- TICKET SLA TRACKING
-- ==========================================

CREATE TABLE ticket_sla (
    sla_id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_id INT NOT NULL UNIQUE,
    response_due_at DATETIME NOT NULL,
    resolution_due_at DATETIME NOT NULL,
    first_response_at DATETIME NULL,
    resolved_at DATETIME NULL,
    response_breached BOOLEAN DEFAULT FALSE,
    resolution_breached BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (ticket_id)
        REFERENCES tickets(ticket_id)
        ON DELETE CASCADE
);


-- ==========================================
-- NOTIFICATION SYSTEM
-- ==========================================

CREATE TABLE notifications (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    ticket_id INT NULL,

    notification_type ENUM(
        'TICKET_ASSIGNED',
        'AI_HANDOFF',
        'ESCALATION',
        'SLA_BREACH',
        'TICKET_RESOLVED'
    ) NOT NULL,

    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,

    FOREIGN KEY (ticket_id)
        REFERENCES tickets(ticket_id)
        ON DELETE SET NULL,

    INDEX idx_notifications_user (user_id),
    INDEX idx_notifications_read (user_id, is_read)
);
