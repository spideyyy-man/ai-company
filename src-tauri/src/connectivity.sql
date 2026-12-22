CREATE TABLE provider_definitions(
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 auth_modes TEXT NOT NULL,
 base_url TEXT,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1))
);
INSERT INTO provider_definitions(id,name,auth_modes,base_url) VALUES
 ('openai','OpenAI','["api_key","cli"]','https://api.openai.com/v1'),
 ('anthropic','Anthropic','["api_key","cli"]','https://api.anthropic.com/v1'),
 ('google','Google Gemini','["api_key"]','https://generativelanguage.googleapis.com/v1beta'),
 ('openrouter','OpenRouter','["api_key"]','https://openrouter.ai/api/v1'),
 ('groq','Groq','["api_key"]','https://api.groq.com/openai/v1'),
 ('deepseek','DeepSeek','["api_key"]','https://api.deepseek.com/v1'),
 ('mistral','Mistral','["api_key"]','https://api.mistral.ai/v1'),
 ('xai','xAI','["api_key"]','https://api.x.ai/v1');
CREATE TABLE credential_vault_refs(
 id TEXT PRIMARY KEY,
 backend TEXT NOT NULL CHECK(backend='windows_dpapi'),
 locator TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE provider_accounts(
 id TEXT PRIMARY KEY,
 world_id TEXT NOT NULL REFERENCES palace_worlds(id) ON DELETE CASCADE,
 provider_id TEXT NOT NULL REFERENCES provider_definitions(id),
 label TEXT NOT NULL CHECK(length(label) BETWEEN 1 AND 80),
 auth_kind TEXT NOT NULL CHECK(auth_kind IN ('api_key','oauth','cli')),
 status TEXT NOT NULL DEFAULT 'connected' CHECK(status IN ('connected','needs_auth','pending_validation','error','disabled')),
 credential_ref TEXT REFERENCES credential_vault_refs(id) ON DELETE RESTRICT,
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
 UNIQUE(world_id,provider_id,label),
 CHECK((auth_kind='api_key' AND credential_ref IS NOT NULL) OR (auth_kind!='api_key' AND credential_ref IS NULL))
);
CREATE INDEX provider_accounts_world_idx ON provider_accounts(world_id,provider_id);
CREATE TABLE cli_environments(
 account_id TEXT PRIMARY KEY REFERENCES provider_accounts(id) ON DELETE CASCADE,
 runtime TEXT NOT NULL CHECK(runtime IN ('claude_code','codex')),
 profile_path TEXT NOT NULL UNIQUE,
 isolation_strategy TEXT NOT NULL CHECK(isolation_strategy IN ('claude_config_dir','codex_home')),
 created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE model_catalog(
 account_id TEXT NOT NULL REFERENCES provider_accounts(id) ON DELETE CASCADE,
 model_id TEXT NOT NULL,
 display_name TEXT,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 synced_at INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(account_id,model_id)
);
