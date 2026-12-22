import { invoke } from "@tauri-apps/api/core";
import type { ConnectivityCommands } from "./connectivityTypes";

export function ipc<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  return invoke<T>(command, args);
}

export function connectivity<K extends keyof ConnectivityCommands>(
  command: K, args: ConnectivityCommands[K]["args"],
): Promise<ConnectivityCommands[K]["result"]> {
  return ipc<ConnectivityCommands[K]["result"]>(command, args);
}

export function loadRunPage(worldId:string,query:import("./connectivityTypes").RunQuery){
  return connectivity("connectivity_execution_page",{worldId,query});
}
