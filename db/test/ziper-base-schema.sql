-- Canonical Ziper-5th-Server base schema fixture (Flyway V3 ~ V13 parity)
-- Used by standalone dashboard CI contract tests to bootstrap PostgreSQL 17.6
-- before executing db/bootstrap-analytics-ro.sql verbatim.

CREATE SCHEMA IF NOT EXISTS ziper;

CREATE TABLE ziper.oauth_users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider VARCHAR(255) NOT NULL,
    provider_id VARCHAR(255) NOT NULL,
    CONSTRAINT uq_oauth_provider_id UNIQUE (provider, provider_id)
);

CREATE TABLE ziper.users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email VARCHAR(255) UNIQUE,
    password_hash VARCHAR(255),
    nickname VARCHAR(10) NOT NULL UNIQUE,
    status VARCHAR(64) NOT NULL DEFAULT 'ACTIVE',
    marketing_agreed BOOLEAN NOT NULL DEFAULT FALSE,
    marketing_agreed_at TIMESTAMP NOT NULL DEFAULT now(),
    terms_agreed_at TIMESTAMP WITH TIME ZONE,
    privacy_agreed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_logged_at TIMESTAMP WITH TIME ZONE,
    oauth_connect BIGINT,
    CONSTRAINT uq_users_oauth_connect UNIQUE (oauth_connect),
    CONSTRAINT fk_users_oauth_connect FOREIGN KEY (oauth_connect)
        REFERENCES ziper.oauth_users (id) ON DELETE SET NULL,
    CONSTRAINT ck_users_email_not_blank CHECK (email IS NULL OR btrim(email) <> ''),
    CONSTRAINT ck_users_login_identity CHECK (email IS NOT NULL OR oauth_connect IS NOT NULL)
);

CREATE TABLE ziper.sessions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL,
    user_agent VARCHAR(255),
    token_hash VARCHAR(255) NOT NULL,
    previous_token_hash VARCHAR(255),
    CONSTRAINT fk_sessions_user_id FOREIGN KEY (user_id)
        REFERENCES ziper.users (id) ON DELETE CASCADE
);

CREATE TABLE ziper.auth_codes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    flow_id UUID NOT NULL,
    email VARCHAR(255) NOT NULL,
    code_hash VARCHAR(255) NOT NULL,
    requester_key VARCHAR(64) NOT NULL,
    requested_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expired_at TIMESTAMP WITH TIME ZONE NOT NULL,
    verified_at TIMESTAMP WITH TIME ZONE,
    consumed_at TIMESTAMP WITH TIME ZONE,
    failed_attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE ziper.email_verification_failures (
    email VARCHAR(255) PRIMARY KEY,
    failed_attempts INTEGER NOT NULL,
    last_failed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    locked_until TIMESTAMP WITH TIME ZONE
);

CREATE TABLE ziper.oauth_signup_tickets (
    token_hash VARCHAR(64) PRIMARY KEY,
    provider VARCHAR(255) NOT NULL,
    provider_id VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE ziper.product_boards (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL,
    name VARCHAR(255) NOT NULL,
    modifiable BOOLEAN NOT NULL DEFAULT TRUE,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_product_boards_user_id FOREIGN KEY (user_id)
        REFERENCES ziper.users (id) ON DELETE CASCADE
);

CREATE TABLE ziper.files (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    storage_key VARCHAR(512) NOT NULL UNIQUE,
    original_filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(128) NOT NULL,
    file_size BIGINT NOT NULL,
    owner_user_id BIGINT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_files_owner_user_id FOREIGN KEY (owner_user_id)
        REFERENCES ziper.users (id) ON DELETE SET NULL
);

CREATE TABLE ziper.tags (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title VARCHAR(64) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    user_id BIGINT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tags_user_id FOREIGN KEY (user_id)
        REFERENCES ziper.users (id) ON DELETE CASCADE,
    CONSTRAINT ck_tags_title_not_blank CHECK (btrim(title) <> ''),
    CONSTRAINT ck_tags_default_owner CHECK (
        (is_default = TRUE AND user_id IS NULL)
        OR (is_default = FALSE AND user_id IS NOT NULL)
    )
);

INSERT INTO ziper.tags (title, is_default)
VALUES ('봄', TRUE), ('여름', TRUE), ('가을', TRUE), ('겨울', TRUE);

CREATE TABLE ziper.product_links (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    canonical_url VARCHAR(2048) NOT NULL UNIQUE,
    shop VARCHAR(100),
    status VARCHAR(32) NOT NULL DEFAULT 'UNKNOWN',
    checked_at TIMESTAMP WITH TIME ZONE,
    check_source VARCHAR(32),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE ziper.product_cards (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL,
    product_url VARCHAR(2048) NOT NULL,
    product_title VARCHAR(255) NOT NULL,
    price BIGINT NOT NULL DEFAULT 0,
    memo TEXT,
    image_url TEXT,
    image_file_id BIGINT,
    fallback_icon VARCHAR(64),
    status VARCHAR(64) NOT NULL DEFAULT 'PLANNED',
    link_id BIGINT,
    link_status VARCHAR(32) NOT NULL DEFAULT 'UNKNOWN',
    link_checked_at TIMESTAMP WITH TIME ZONE,
    link_check_source VARCHAR(32),
    shop VARCHAR(100),
    shared_url VARCHAR(2048),
    metadata_source VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
    image_status VARCHAR(32) NOT NULL DEFAULT 'NONE',
    rediscovery_stage INTEGER NOT NULL DEFAULT 0,
    last_interacted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    next_rediscovery_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '14 days'),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_product_cards_user_url UNIQUE (user_id, product_url),
    CONSTRAINT fk_product_cards_user_id FOREIGN KEY (user_id)
        REFERENCES ziper.users (id) ON DELETE CASCADE,
    CONSTRAINT fk_product_cards_image_file_id FOREIGN KEY (image_file_id)
        REFERENCES ziper.files (id) ON DELETE RESTRICT,
    CONSTRAINT fk_product_cards_link_id FOREIGN KEY (link_id)
        REFERENCES ziper.product_links (id) ON DELETE SET NULL,
    CONSTRAINT ck_product_cards_image_present CHECK (
        image_url IS NOT NULL OR image_file_id IS NOT NULL OR fallback_icon IS NOT NULL
    ),
    CONSTRAINT ck_product_cards_metadata_source CHECK (metadata_source IN ('CLIENT', 'MANUAL')),
    CONSTRAINT ck_product_cards_status CHECK (status IN ('PLANNED', 'PURCHASED')),
    CONSTRAINT ck_product_cards_deleted_consistency CHECK (
        (is_deleted = FALSE AND deleted_at IS NULL) OR (is_deleted = TRUE AND deleted_at IS NOT NULL)
    )
);

CREATE TABLE ziper.product_board_card (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    board_id BIGINT NOT NULL,
    card_id BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_product_board_card UNIQUE (board_id, card_id),
    CONSTRAINT fk_product_board_card_board_id FOREIGN KEY (board_id)
        REFERENCES ziper.product_boards (id) ON DELETE CASCADE,
    CONSTRAINT fk_product_board_card_card_id FOREIGN KEY (card_id)
        REFERENCES ziper.product_cards (id) ON DELETE CASCADE,
    CONSTRAINT ck_product_board_card_deleted_consistency CHECK (
        (is_deleted = TRUE AND deleted_at IS NOT NULL)
        OR (is_deleted = FALSE AND deleted_at IS NULL)
    )
);

CREATE TABLE ziper.product_card_tags (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    card_id BIGINT NOT NULL,
    tag_id BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_product_card_tags UNIQUE (card_id, tag_id),
    CONSTRAINT fk_product_card_tags_card_id FOREIGN KEY (card_id)
        REFERENCES ziper.product_cards (id) ON DELETE CASCADE,
    CONSTRAINT fk_product_card_tags_tag_id FOREIGN KEY (tag_id)
        REFERENCES ziper.tags (id) ON DELETE CASCADE
);

CREATE TABLE ziper.user_card_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL,
    card_id BIGINT NOT NULL,
    event_type VARCHAR(64) NOT NULL DEFAULT 'VIEW_DETAIL',
    viewed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_card_events_user_id FOREIGN KEY (user_id)
        REFERENCES ziper.users (id) ON DELETE CASCADE,
    CONSTRAINT fk_user_card_events_card_id FOREIGN KEY (card_id)
        REFERENCES ziper.product_cards (id) ON DELETE CASCADE,
    CONSTRAINT ck_user_card_events_type CHECK (
        event_type IN (
            'VIEW_DETAIL',
            'OPEN_ORIGINAL_URL',
            'REDISCOVERY_KEEP',
            'REDISCOVERY_PURCHASE',
            'REDISCOVERY_DELETE',
            'REDISCOVERY_UNDO'
        )
    )
);
