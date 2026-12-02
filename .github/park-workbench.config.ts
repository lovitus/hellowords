import config from "./playwright.config";
import { resolve } from "node:path";

export default {
  ...config,
  use: { ...config.use, screenshot: "on" as const },
  globalSetup: resolve("../.github/park-workbench-served.cjs"),
};
