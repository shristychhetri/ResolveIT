USE resolveit_db;

CREATE TABLE ticket_handoffs (
    handoff_id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_id INT NOT NULL,
    conversation_id INT NULL,
    assigned_by INT NOT NULL,
    assigned_to INT NOT NULL,

    handoff_status ENUM(
        'PENDING',
        'ACCEPTED',
        'DECLINED',
        'COMPLETED',
        'CANCELLED'
    ) NOT NULL DEFAULT 'PENDING',

    accepted_at TIMESTAMP NULL,
    declined_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_th_ticket_05 FOREIGN KEY (ticket_id)
        REFERENCES tickets(ticket_id) ON DELETE CASCADE,

    CONSTRAINT fk_th_conversation_05 FOREIGN KEY (conversation_id)
        REFERENCES ai_conversations(conversation_id) ON DELETE SET NULL,

    CONSTRAINT fk_th_assigner_05 FOREIGN KEY (assigned_by)
        REFERENCES users(user_id),

    CONSTRAINT fk_th_agent_05 FOREIGN KEY (assigned_to)
        REFERENCES users(user_id),

    INDEX idx_th_ticket_05 (ticket_id),
    INDEX idx_th_agent_05 (assigned_to),
    INDEX idx_th_status_05 (handoff_status)
);