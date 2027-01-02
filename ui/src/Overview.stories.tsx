import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { createContext, useContext, useMemo } from "react";
import OverviewPage from "./pages/Overview";
import type { Overview } from "./api";
import { healthy, empty, longNames, authError } from "./fixtures";
const Data = createContext(healthy);
function OverviewStory() {
  return (
    <div className="p-4">
      <OverviewPage data={useContext(Data)} />
    </div>
  );
}
function Harness({ data }: { data: Overview }) {
  const router = useMemo(
    () =>
      createRouter({
        routeTree: createRootRoute({ component: OverviewStory }),
        history: createMemoryHistory({ initialEntries: ["/"] }),
      }),
    [],
  );
  return (
    <Data.Provider value={data}>
      <RouterProvider router={router} />
    </Data.Provider>
  );
}

const meta = {
  title: "Pages/Overview",
  component: Harness,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Healthy: Story = { args: { data: healthy } };
export const Empty: Story = { args: { data: empty } };
export const LongNames: Story = { args: { data: longNames } };
export const AuthError: Story = {
  args: { data: authError },
};
