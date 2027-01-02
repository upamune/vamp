import { fileURLToPath } from "node:url";
import path from "node:path";
import type { StorybookConfig } from "@storybook/react-vite";

/**
 * Isolated Vite config for Storybook so the app's `vite.config.ts` is never
 * loaded (it clears a different outDir, has custom input and a /admin/ base).
 */
const storybookViteConfigPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "vite.storybook.config.mjs",
);

const iconsDir = fileURLToPath(new URL("../icons", import.meta.url));
const brandDir = fileURLToPath(new URL("../../docs/brand/identity", import.meta.url));

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-docs"],
  framework: {
    name: "@storybook/react-vite",
    options: {
      builder: {
        viteConfigPath: storybookViteConfigPath,
      },
    },
  },
  staticDirs: [
    { from: iconsDir, to: "/admin/assets" },
    { from: brandDir, to: "/admin/assets" },
  ],
};

export default config;
