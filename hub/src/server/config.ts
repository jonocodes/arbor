import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";

export interface Config {
  shell: string;
  startDir: string;
  initCommand: string;
  theme: "system" | "dark" | "light";
}

const CONFIG_PATH = join(process.env.HOME || "/tmp", ".arbor/config.json");

const defaults: Config = {
  shell: "",          // empty = use login shell
  startDir: "",       // empty = use $HOME
  initCommand: "",    // empty = none
  theme: "system",
};

export function readConfig(): Config {
  try {
    const data = JSON.parse(readFileSync(CONFIG_PATH, "utf-8"));
    return { ...defaults, ...data };
  } catch {
    return { ...defaults };
  }
}

export function writeConfig(partial: Partial<Config>): Config {
  const current = readConfig();
  const updated = { ...current, ...partial };
  mkdirSync(dirname(CONFIG_PATH), { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(updated, null, 2) + "\n");
  return updated;
}
