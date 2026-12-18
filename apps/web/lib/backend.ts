export const backend = (process.env.BYOO_API_URL ?? process.env.API_URL
  ?? (process.env.VERCEL_ENV ? "https://byoo-rest.onrender.com" : "http://localhost:4000")).replace(/\/+$/, "");
