import config from "./playwright.config";
import { resolve } from "node:path";

export default {
  ...config,
  globalSetup: resolve("../.github/park-workbench-served.cjs"),
};
