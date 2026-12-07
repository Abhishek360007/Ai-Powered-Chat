CREATE TABLE IF NOT EXISTS accounts (
    username VARCHAR(32) PRIMARY KEY,
    password_hash VARCHAR(255) NOT NULL,
    history_version BIGINT NOT NULL DEFAULT 0,
    history CLOB NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS shared_chats (
    token VARCHAR(64) PRIMARY KEY,
    manage_token_hash VARCHAR(128) NOT NULL,
    owner_username VARCHAR(32) NULL,
    conversation_id VARCHAR(64) NOT NULL,
    title VARCHAR(400) NOT NULL,
    payload CLOB NOT NULL,
    redacted BOOLEAN NOT NULL DEFAULT FALSE,
    hidden_count INT NOT NULL DEFAULT 0,
    documents_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP NULL
);
