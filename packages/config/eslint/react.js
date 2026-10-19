import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
import base from "./base.js";

export default defineConfig(base, reactHooks.configs.flat.recommended);
