import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import Connections from "./pages/Connections";
import { healthy } from "./fixtures";

const ok = (json: unknown) =>
  new Response(JSON.stringify(json), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

const makeQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
      mutations: { retry: false },
    },
  });

const meta = {
  title: "Pages/Connections",
  component: Connections,
  args: { data: healthy },
  parameters: {
    layout: "fullscreen",
    controls: { disable: true },
    actions: { disable: true },
  },
  decorators: [
    (Story) => {
      const qc = makeQueryClient();
      return (
        <QueryClientProvider client={qc}>
          <Story />
        </QueryClientProvider>
      );
    },
  ],
  beforeEach: () => {
    const originalFetch = window.fetch;
    const originalConfirm = window.confirm;

    const fetchMock = fn(
      async (input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        const action = url.split("/").filter(Boolean).pop() ?? "";
        if (action === "check_access") {
          return ok({
            attempts: [
              {
                upstream_model: "mock-model",
                connection_id: "mock-conn",
                status: 200,
                error: null,
                latency_ms: 42,
              },
            ],
            excluded: [],
          });
        }
        return ok({ ok: true });
      },
    );

    const confirmMock = fn(() => true);
    window.fetch = fetchMock as unknown as typeof window.fetch;
    window.confirm = confirmMock;

    return () => {
      window.fetch = originalFetch;
      window.confirm = originalConfirm;
    };
  },
} satisfies Meta<typeof Connections>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Main: Story = {
  name: "Main",

  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Search connections")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: /custom url/i })).toBeInTheDocument();
  },
};

export const ProbeSendsOneCheckAccess: Story = {
  name: "Probe sends one check_access",

  play: async ({ canvas }) => {
    const actions = canvas.getAllByRole("button", { name: /^Actions for / });
    await userEvent.click(actions[0]);
    const popup = within(document.body);
    await userEvent.click(await popup.findByRole("menuitem", { name: "Test" }));
    const sendButton = await canvas.findByRole("button", { name: /send probe/i });
    await userEvent.click(sendButton);

    await canvas.findByText("mock-model");
    await waitFor(() => {
      const fetchMock = window.fetch as unknown as ReturnType<typeof fn>;
      const checkCalls = fetchMock.mock.calls.filter(([input]) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : (input as Request).url;
        return url.endsWith("/check_access");
      });
      expect(checkCalls).toHaveLength(1);
    });

    await expect(canvas.getByText("mock-model")).toBeInTheDocument();
    await expect(canvas.getByText("200")).toBeInTheDocument();
  },
};

export const NoMatches: Story = {
  name: "No matches",

  play: async ({ canvas }) => {
    const search = canvas.getByLabelText("Search connections");
    await userEvent.type(search, "zzz-no-such-connection");
    await expect(canvas.getByText(/no connections matched/i)).toBeInTheDocument();
  },
};
