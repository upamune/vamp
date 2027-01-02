import { randomUUID } from "node:crypto";
import { writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { runAcpProvider } from "@getpaseo/plugin/server/acp";
import { gatewayURL, inferenceKey, listModels, profile } from "./server/gateway.ts";

export default function contribute(server: PluginServerContext) {
  const acp = runAcpProvider({
    id: "vamp",
    label: "vamp",
    icon: "icon.svg",
    command: ["dsh", "--profile", "acp"],
  });

  server.registerProvider({
    ...acp,
    async status({ launch }) {
      try {
        gatewayURL(launch?.env.VAMP_BASE_URL);
        await inferenceKey(launch?.env ?? {});
        return { available: true };
      } catch (error) {
        return { available: false, diagnostic: (error as Error).message };
      }
    },
    async connect(request) {
      const { launch } = request;
      if (!launch) throw new Error("Paseo did not supply a launch command.");
      const baseURL = gatewayURL(launch.env.VAMP_BASE_URL);
      const key = await inferenceKey(launch.env);
      const ids = await listModels(baseURL, key);
      const patch = join(server.dataDir, randomUUID() + ".patch.yml");
      await writeFile(patch, JSON.stringify(profile(baseURL, ids)), { flag: "wx", mode: 0o600 });
      const remove = () => rm(patch, { force: true });
      try {
        const connection = await acp.connect({
          ...request,
          launch: {
            command: launch.command,
            args: [...launch.args, "--patch", patch],
            env: { ...launch.env, DSH_HOME: join(server.dataDir, "harness"), VAMP_API_KEY: key },
          },
        });
        return {
          ...connection,
          async close() {
            try { await connection.close(); } finally { await remove(); }
          },
        };
      } catch (error) {
        await remove();
        throw error;
      }
    },
  });
  return () => {};
}
