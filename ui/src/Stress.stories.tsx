import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Overview as Summary, Graph } from "./api";
import { healthy, empty } from "./fixtures";
import { worst, one, huge, graphFor } from "./stress";
import OverviewPage from "./pages/Overview";
import ModelsPage from "./pages/Models";
import RoutingPage from "./pages/Routing";
import UsagePage from "./pages/Usage";
import DevicesPage from "./pages/Devices";
import KeysPage from "./pages/Keys";
import ConnectionsPage from "./pages/Connections";
import SubscriptionsPage from "./pages/Subscriptions";

type DatasetKey = "demo" | "worst" | "empty" | "one" | "huge";

const DATASETS: Record<DatasetKey, Summary> = {
  demo: healthy,
  worst,
  empty,
  one,
  huge,
};

const LABELS: Record<DatasetKey, string> = {
  demo: "Demo data",
  worst: "Worst case",
  empty: "Empty",
  one: "One",
  huge: "1,000 rows",
};

const ORDER: DatasetKey[] = ["demo", "worst", "empty", "one", "huge"];

function isDatasetKey(value: string | null): value is DatasetKey {
  return value !== null && (ORDER as string[]).includes(value);
}

function readInitialDataset(): DatasetKey {
  try {
    const raw = new URLSearchParams(window.location.search).get("data");
    return isDatasetKey(raw) ? raw : "demo";
  } catch {
    return "demo";
  }
}

interface MockResponseJson {
  status: number;
  body: unknown;
}

function mockResponse(action: string, data: Summary): MockResponseJson {
  if (action === "get_routing_graph") {
    const graph: Graph = graphFor(data);
    return { status: 200, body: graph };
  }
  if (action === "get_usage") {
    return {
      status: 200,
      body: {
        from_ms: data.at_ms - 86400000,
        to_ms: data.at_ms,
        total: data.month,
        groups: data.connections.map((c) => ({ key: c.id, usage: c.month })),
      },
    };
  }
  return { status: 403, body: { error: "read-only" } };
}

function parseAction(url: string): string | null {
  try {
    const u = new URL(url, window.location.origin);
    if (!u.pathname.startsWith("/admin/api")) return null;
    return u.pathname.split("/").pop() ?? null;
  } catch {
    return null;
  }
}

function installFetchMock(data: Summary): () => void {
  const original = window.fetch;
  const mock: typeof window.fetch = (input, _init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const action = parseAction(url);
    if (action === null) {
      return Promise.resolve(
        new Response(JSON.stringify({ error: "blocked" }), {
          status: 404,
          headers: { "content-type": "application/json" },
        }),
      );
    }
    const { status, body } = mockResponse(action, data);
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  };
  window.fetch = mock;
  return () => {
    window.fetch = original;
  };
}

const Data = createContext<ReactNode>(null);

function useDataSet(): [DatasetKey, (next: DatasetKey) => void] {
  const [dataset, setDatasetState] = useState<DatasetKey>(readInitialDataset);
  const setDataset = (next: DatasetKey) => {
    setDatasetState(next);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("data", next);
      window.history.replaceState(null, "", u.toString());
    } catch {
      // ignore
    }
  };
  return [dataset, setDataset];
}

function Toggle({ value, onChange }: { value: DatasetKey; onChange: (next: DatasetKey) => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-50 flex justify-center px-2">
      <div className="pointer-events-auto inline-flex max-w-full flex-wrap justify-center gap-0.5 rounded-sm border border-neutral-300 bg-neutral-100/95 p-0.5 text-[11px] font-medium text-neutral-700 shadow-sm backdrop-blur sm:text-xs">
        {ORDER.map((key) => {
          const active = key === value;
          return (
            <button
              key={key}
              aria-pressed={active}
              type="button"
              onClick={() => onChange(key)}
              className={
                "rounded-sm px-2 py-1 whitespace-nowrap " +
                (active
                  ? "bg-white text-neutral-900 shadow"
                  : "text-neutral-600 hover:text-neutral-900")
              }
            >
              {LABELS[key]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PageSwitch() {
  return <main className="mx-auto w-full max-w-[1152px] px-4 pt-6 pb-28">{useContext(Data)}</main>;
}

interface HarnessProps {
  page:
    | "Overview"
    | "Models"
    | "Routing"
    | "Usage"
    | "Devices"
    | "Keys"
    | "Connections"
    | "Subscriptions";
}

function renderPage(page: HarnessProps["page"], data: Summary): ReactNode {
  switch (page) {
    case "Overview":
      return <OverviewPage data={data} />;
    case "Models":
      return <ModelsPage data={data} />;
    case "Routing":
      return <RoutingPage data={data} />;
    case "Usage":
      return <UsagePage />;
    case "Devices":
      return <DevicesPage data={data} />;
    case "Keys":
      return <KeysPage data={data} />;
    case "Connections":
      return <ConnectionsPage data={data} />;
    case "Subscriptions":
      return <SubscriptionsPage />;
    default:
      return <OverviewPage data={data} />;
  }
}

function Harness({ page }: HarnessProps) {
  const [dataset, setDataset] = useDataSet();
  const data = DATASETS[dataset];

  useLayoutEffect(() => {
    const restore = installFetchMock(data);
    return restore;
  }, [data]);

  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            meta: { dataset },
            refetchOnWindowFocus: false,
            staleTime: Infinity,
          },
        },
      }),
    [dataset],
  );

  const router = useMemo(
    () =>
      createRouter({
        routeTree: createRootRoute({
          component: PageSwitch,
        }),
        history: createMemoryHistory({ initialEntries: ["/"] }),
      }),
    [],
  );

  return (
    <Data.Provider value={renderPage(page, data)}>
      <QueryClientProvider key={dataset} client={queryClient}>
        <RouterProvider router={router} />

        <Toggle value={dataset} onChange={setDataset} />
      </QueryClientProvider>
    </Data.Provider>
  );
}

const meta = {
  title: "Pages/Stress",
  component: Harness,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Overview: Story = {
  args: { page: "Overview" },
};

export const Models: Story = {
  args: { page: "Models" },
};

export const Routing: Story = {
  args: { page: "Routing" },
};

export const Usage: Story = {
  args: { page: "Usage" },
};

export const Devices: Story = {
  args: { page: "Devices" },
};

export const Keys: Story = {
  args: { page: "Keys" },
};

export const Connections: Story = {
  args: { page: "Connections" },
};

export const Subscriptions: Story = {
  args: { page: "Subscriptions" },
};
