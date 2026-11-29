import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export interface McpConfig {
  apiUrl: string;
  token: string;
}

interface CliConfigFile {
  apiUrl?: string;
  token?: string | null;
}

function readCliConfig(): CliConfigFile | null {
  const configFile = join(homedir(), ".maille", "config.json");
  if (!existsSync(configFile)) {
    return null;
  }
  try {
    return JSON.parse(readFileSync(configFile, "utf-8")) as CliConfigFile;
  } catch {
    return null;
  }
}

export function loadConfig(): McpConfig {
  const cliConfig = readCliConfig();
  const apiUrl = process.env.MAILLE_API_URL ?? cliConfig?.apiUrl;
  const token = process.env.MAILLE_API_TOKEN ?? cliConfig?.token ?? null;

  if (!apiUrl || !token) {
    throw new Error(
      "Maille credentials not found. Either run `maille login` (stores the token in ~/.maille/config.json) " +
        "or set the MAILLE_API_URL and MAILLE_API_TOKEN environment variables.",
    );
  }

  return { apiUrl: apiUrl.replace(/\/+$/, ""), token };
}
