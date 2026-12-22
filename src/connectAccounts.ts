import { connectivity as ipc } from "./connectIpc";

export const providers = {
  openai: "OpenAI", anthropic: "Anthropic", google: "Google Gemini", openrouter: "OpenRouter",
  groq: "Groq", deepseek: "DeepSeek", mistral: "Mistral", xai: "xAI",
} as const;
export type ProviderId = keyof typeof providers;
import type { Runtime } from "./connectivityTypes";
export type { Runtime, ConnectedAccount, CatalogModel } from "./connectivityTypes";
export const accountsApi = {
  list: (worldId: string) => ipc("connectivity_accounts", {worldId}),
  add: (worldId: string, providerId: ProviderId, label: string, apiKey: string) =>
    ipc("connectivity_add_api_account", {worldId, providerId, label, apiKey}),
  validate: (accountId: string) => ipc("connectivity_validate_api_account", {accountId}),
  models: (accountId: string) => ipc("connectivity_models", {accountId}),
  enable: (accountId: string, modelId: string, enabled: boolean) =>
    ipc("connectivity_set_model_enabled", {accountId, modelId, enabled}),
  remove: (accountId: string) => ipc("connectivity_remove_account", {accountId}),
  createCli: (worldId: string, runtime: Runtime, label: string) =>
    ipc("connectivity_create_cli_account", {worldId, runtime, label}),
  login: (accountId: string) => ipc("connectivity_cli_login", {accountId}),
  check: (accountId: string) => ipc("connectivity_cli_status", {accountId}),
  generate: (worldId: string, accountId: string, modelId: string, prompt: string) =>
    ipc("connectivity_generate", {worldId, accountId, modelId, prompt, system: "", employeeId: null, workId: null}),
};
