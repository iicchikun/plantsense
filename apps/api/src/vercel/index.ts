import { Hono } from "hono";
import { env } from "../env.js";
import { createApi } from "../wiring.js";

// Vercel's Hono preset serves the file that imports "hono" and default-exports an app
export default new Hono().mount("/", createApi(env).fetch);
