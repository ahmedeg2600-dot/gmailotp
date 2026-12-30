import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { toNodeHandler } from "better-auth/node";
import { getAuth } from "../auth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { loadCatalog } from "../catalog";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";

export async function createApp(options: { serveStaticFiles?: boolean } = {}) {
  const app = express();
  // Configure body parser with larger size limit for file uploads
  app.all("/api/auth/*", async (req, res, next) => {
    try {
      const auth = await getAuth();
      await toNodeHandler(auth)(req, res);
    } catch (error) {
      next(error);
    }
  });
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  const catalogHandler = async (req: express.Request, res: express.Response) => {
    try {
      const provider = typeof req.query.provider === "string" ? req.query.provider : undefined;
      if (provider && provider !== "server1" && provider !== "server2") {
        res.status(400).json({ error: "invalid_provider", message: "provider must be server1 or server2" });
        return;
      }
      const catalog = await loadCatalog();
      const services = provider ? catalog.services.filter(service => service.provider === provider) : catalog.services;
      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300").json({ ...catalog, services });
    } catch {
      res.status(502).json({ error: "catalog_unavailable" });
    }
  };
  // The unversioned route remains for the existing website client.
  app.get("/api/catalog", catalogHandler);
  // Stable public API route for scripts and integrations.
  app.get("/api/v1/services", catalogHandler);
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  if (options.serveStaticFiles) {
    const server = createServer(app);
    if (process.env.NODE_ENV === "development") {
      await setupVite(app, server);
    } else {
      serveStatic(app);
    }
  }

  return app;
}

async function startServer() {
  const app = await createApp({ serveStaticFiles: true });
  const server = createServer(app);

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

if (process.env.VERCEL !== "1") {
  startServer().catch(error => { console.error(error); process.exit(1); });
}
