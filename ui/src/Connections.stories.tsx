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

    window.fetch = fetchMock as unknown as typeof window.fetch;

    return () => {
      window.fetch = originalFetch;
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
    const fetchMock = window.fetch as unknown as ReturnType<typeof fn>;
    const probeCalls = () =>
      fetchMock.mock.calls.filter(
        ([path]) => typeof path === "string" && path.endsWith("/check_access"),
      );
    const openConfirmation = async () => {
      await userEvent.click(sendButton);
      const dialog = within(await popup.findByRole("alertdialog", { name: /real probe request/i }));
      await expect(dialog.getByText(/may incur charges/i)).toBeInTheDocument();
      const cancel = dialog.getByRole("button", { name: "Cancel" });
      await waitFor(() => expect(cancel).toHaveFocus());
      await expect(probeCalls()).toHaveLength(0);
      return dialog;
    };

    await openConfirmation();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(sendButton).toHaveFocus());

    const cancelled = await openConfirmation();
    await userEvent.click(cancelled.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(sendButton).toHaveFocus());

    const confirmed = await openConfirmation();
    await userEvent.click(confirmed.getByRole("button", { name: "Send probe" }));
    await canvas.findByText("mock-model");
    await expect(probeCalls()).toHaveLength(1);
    await expect(probeCalls()[0][1]).toMatchObject({ method: "POST" });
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
