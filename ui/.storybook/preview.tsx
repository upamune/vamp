import type { Decorator, Preview } from "@storybook/react-vite";
import { useEffect } from "react";
import "../src/app.css";

type ThemeName = "light" | "dark";

const withThemeCleanup: Decorator = (StoryFn, context) => {
  const theme = (context.globals.theme as ThemeName | undefined) ?? "light";

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.setAttribute("data-theme", theme);
    return () => {
      if (previous === null) {
        root.removeAttribute("data-theme");
      } else {
        root.setAttribute("data-theme", previous);
      }
    };
  }, [theme]);

  return <StoryFn />;
};

const preview: Preview = {
  initialGlobals: {
    theme: "light",
  },
  globalTypes: {
    theme: {
      description: "Theme",
      toolbar: {
        title: "Theme",
        icon: "circlehollow",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  decorators: [withThemeCleanup],
  parameters: {
    a11y: {
      config: {},
      options: {},
    },
    viewport: {
      options: {
        phone: {
          name: "Phone",
          styles: {
            width: "320px",
            height: "568px",
          },
          type: "mobile",
        },
      },
    },
  },
};

export default preview;
