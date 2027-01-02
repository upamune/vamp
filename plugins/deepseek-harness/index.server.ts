import type { PluginServerContext } from "@getpaseo/plugin/server";
import { runAcpProvider } from "@getpaseo/plugin/server/acp";

export default function contribute(server: PluginServerContext) {
  server.registerProvider(runAcpProvider({
    id: "deepseek-harness",
    label: "DeepSeek Harness",
    icon: "icon.svg",
    command: ["dsh", "--profile", "acp"],
  }));
  return () => {};
}
