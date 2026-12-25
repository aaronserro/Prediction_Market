-- Server-side revocable authentication sessions, addressed by the JWT sid.
CREATE TABLE auth_sessions (
    id uuid PRIMARY KEY,
    user_id bigint NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    expires_at timestamp with time zone NOT NULL,

    CONSTRAINT auth_sessions_user_fk
        FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT auth_sessions_expiry_ck CHECK (expires_at > created_at)
);

CREATE INDEX auth_sessions_user_idx ON auth_sessions (user_id);
CREATE INDEX auth_sessions_expires_at_idx ON auth_sessions (expires_at);

-- Keep the least-privileged runtime role's access explicit and auditable.
DO $$
BEGIN
    EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE auth_sessions TO %I',
        '${runtimeRole}');
END
$$;