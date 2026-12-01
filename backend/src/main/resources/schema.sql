CREATE TABLE IF NOT EXISTS accounts (
    username VARCHAR(32) PRIMARY KEY,
    password_hash VARCHAR(255) NOT NULL,
    history_version BIGINT NOT NULL DEFAULT 0,
    history CLOB NOT NULL DEFAULT '[]'
);
