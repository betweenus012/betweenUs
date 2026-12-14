// Local runs use a fixed password; production runs pass a random one (never committed).
export const PASSWORD = process.env.E2E_PASSWORD || "e2e-Password-1";
export const FOUNDER = { email: "founder@e2e.test", name: "Noor" };
export const FRIEND = { email: "friend@e2e.test", name: "Sara" };
export const STRANGER = { email: "stranger@e2e.test", name: "Stranger" };
