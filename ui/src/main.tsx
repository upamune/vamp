import { createRoot } from "react-dom/client";
import { createContext, useContext, useState, Suspense, useEffect, lazy } from "react";
import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Link,
  Outlet,
  lazyRouteComponent,
  useRouterState,
  useNavigate,
} from "@tanstack/react-router";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useDisclosure } from "@mantine/hooks";
import {
  LayoutDashboard,
  Search,
  Keyboard,
  Route as RouteIcon,
  Plug,
  KeyRound,
  BarChart3,
  Smartphone,
  Menu,
  X,
  RefreshCw,
  Fingerprint,
  LogOut,
} from "lucide-react";
import type { Overview } from "./api";
import { getOverview } from "./api";
import OverviewPage from "./pages/Overview";
import { Button } from "@/components/ui/button";
import { useHotkeys, useHotkey, getHotkeyManager } from "@tanstack/react-hotkeys";
import {
  KeyHint,
  JumpHints,
  shortcuts,
  commonOptions,
  canNavigate,
  restoreShortcuts,
  useShortcut,
  type Destination,
} from "./components/shortcuts";
import "./production.css";

const loadShortcuts = () => import("./components/shortcut-dialog");
const ShortcutDialog = lazy(loadShortcuts);
const Aliases = lazyRouteComponent(() => import("./pages/Aliases"));
const Connections = lazyRouteComponent(() => import("./pages/Connections"));
const Keys = lazyRouteComponent(() => import("./pages/Keys"));
const Usage = lazyRouteComponent(() => import("./pages/Usage"));
const Devices = lazyRouteComponent(() => import("./pages/Devices"));

type IconType = typeof LayoutDashboard;

interface RouteDef {
  path: string;
  name: Destination;
  Icon: IconType;
  Component: React.ComponentType<{ data: Overview }> & {
    preload?: () => Promise<void> | undefined;
  };
}

const groups: { label: string; items: RouteDef[] }[] = [
  {
    label: "Monitor",
    items: [
      { path: "/", name: "overview", Icon: LayoutDashboard, Component: OverviewPage },
      { path: "/usage", name: "usage", Icon: BarChart3, Component: Usage },
    ],
  },
  {
    label: "Configure",
    items: [
      { path: "/aliases", name: "aliases", Icon: RouteIcon, Component: Aliases },
      { path: "/connections", name: "connections", Icon: Plug, Component: Connections },
    ],
  },
  {
    label: "Access",
    items: [
      { path: "/keys", name: "keys", Icon: KeyRound, Component: Keys },
      { path: "/devices", name: "devices", Icon: Smartphone, Component: Devices },
    ],
  },
];

const routes: RouteDef[] = groups.flatMap((g) => g.items);

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

const OverviewContext = createContext<Overview | null>(null);

function useOverview(): Overview {
  const ctx = useContext(OverviewContext);
  if (!ctx) throw new Error("Overview context missing");
  return ctx;
}

function Brand() {
  return (
    <picture>
      <source srcSet="/admin/assets/vamp-dark.svg" media="(prefers-color-scheme: dark)" />
      <img src="/admin/assets/vamp-light.svg" width={90} height={21} alt="vamp" />
    </picture>
  );
}

function NavGroups({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      {groups.map((g) => (
        <div key={g.label} className="mb-6">
          <div className="mb-2 px-3 text-xs font-medium tracking-wide text-muted-foreground">
            {g.label}
          </div>
          <ul className="space-y-0.5">
            {g.items.map(({ path, name, Icon }) => (
              <li key={path}>
                <Link
                  to={path}
                  activeOptions={{ exact: path === "/" }}
                  className="flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  activeProps={{
                    className:
                      "flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm font-medium bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    "aria-current": "page",
                  }}
                  onClick={onNavigate}
                >
                  <Icon size={16} aria-hidden="true" className="shrink-0" />
                  <span>{shortcuts[name].label}</span>
                  <KeyHint name={name} className="ml-auto text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

function NavFooter({ onNavigate, onHelp }: { onNavigate?: () => void; onHelp: () => void }) {
  const [logout, setLogout] = useState<"ready" | "pending" | "failed">("ready");
  async function signOut() {
    setLogout("pending");
    try {
      // A form navigation under no-referrer sends a null Origin. A same-origin
      // fetch keeps the server's Origin check without sending the pairing URL.
      const response = await fetch("/admin/logout", {
        method: "POST",
        mode: "same-origin",
        redirect: "manual",
        headers: { "X-Vamp-UI": "1" },
      });
      if (response.type !== "opaqueredirect") throw new Error();
      location.replace("/admin/");
    } catch {
      setLogout("failed");
    }
  }
  return (
    <div className="border-t border-border pt-3">
      <Button
        variant="plain"
        size="content"
        type="button"
        className="flex w-full justify-start gap-2.5 rounded-md border-0 px-3 py-1.5 font-normal text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onHelp}
        aria-keyshortcuts="Shift+/"
      >
        <Keyboard aria-hidden size={16} />
        <span>Shortcuts</span>
        <KeyHint name="help" className="ml-auto" />
      </Button>
      <a
        href="/admin/passkeys"
        onClick={onNavigate}
        className="flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Fingerprint size={16} aria-hidden="true" />
        <span>Passkeys</span>
      </a>
      <Button
        variant="plain"
        size="content"
        type="button"
        disabled={logout === "pending"}
        onClick={signOut}
        className="flex w-full justify-start gap-2.5 rounded-md border-0 px-3 py-1.5 font-normal text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LogOut size={16} aria-hidden="true" />
        <span>Sign out</span>
      </Button>
      {logout === "failed" && (
        <p role="alert" className="px-3 text-xs text-destructive">
          Sign out failed. Try again.
        </p>
      )}
    </div>
  );
}

function SkeletonContent() {
  return (
    <div aria-busy="true" className="space-y-3">
      <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
      <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
      <div className="h-40 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

function CommandButton({ onOpen }: { onOpen: () => void }) {
  return (
    <Button
      variant="plain"
      size="content"
      type="button"
      onFocus={loadShortcuts}
      onPointerEnter={loadShortcuts}
      onClick={onOpen}
      className="mb-5 flex w-full justify-start gap-2 rounded-md border-border bg-background px-3 py-2 font-normal text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Search size={15} aria-hidden /> Commands <KeyHint name="palette" className="ml-auto" />
    </Button>
  );
}

const refresh = () => queryClient.invalidateQueries();

function Shell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mobileOpened, { toggle: toggleMobile, close: closeMobile }] = useDisclosure(false);

  const navigate = useNavigate();
  const [mode, setMode] = useState<"help" | "palette" | null>(null);
  const openDialog = (next: "help" | "palette") => {
    getHotkeyManager().resetSequenceProgress();
    closeMobile();
    setMode(next);
  };
  useHotkey("Escape", closeMobile, {
    enabled: mobileOpened && !mode,
    ignoreDefaultPrevented: true,
  });
  useHotkeys(
    routes.map(({ name, path }) => ({
      hotkey: shortcuts[name].hotkey,
      callback: () => {
        closeMobile();
        void navigate({ to: path });
      },
      options: { meta: { name }, timeout: 1400 },
    })),
    { ...commonOptions, enabled: () => commonOptions.enabled() && canNavigate() },
  );
  useShortcut("help", () => openDialog("help"));
  useShortcut("palette", () => openDialog("palette"));
  const { data, isLoading, isError, dataUpdatedAt, isFetching } = useQuery<Overview>({
    queryKey: ["overview"],
    queryFn: ({ signal }) => getOverview(signal),
    staleTime: 15000,
    refetchInterval: pathname === "/" ? 15000 : false,
  });

  useShortcut("refresh", refresh, !isFetching);
  const active = routes.find((r) => r.path === pathname) ?? routes[0];
  const title = shortcuts[active.name].label;
  useEffect(() => {
    document.title = title + " · vamp";
    window.scrollTo(0, 0);
    closeMobile();
  }, [title, closeMobile]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {mode && (
        <Suspense fallback={null}>
          <ShortcutDialog key={mode} mode={mode} onClose={() => setMode(null)} />
        </Suspense>
      )}
      <JumpHints />
      <div className="flex min-h-screen w-full">
        <aside className="hidden sticky top-0 h-dvh w-56 shrink-0 overflow-y-auto bg-sidebar border-r border-border px-3 py-6 md:flex md:flex-col">
          <div className="mb-5 px-3">
            <Brand />
          </div>
          <CommandButton onOpen={() => openDialog("palette")} />
          <nav aria-label="Main" className="flex-1">
            <NavGroups />
          </nav>
          <div className="mt-auto">
            <NavFooter onHelp={() => openDialog("help")} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur md:px-8">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={toggleMobile}
              aria-label={mobileOpened ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileOpened}
            >
              {mobileOpened ? <X size={18} /> : <Menu size={18} />}
            </Button>
            <h1 className="text-[15px] font-medium tracking-tight">{title}</h1>
            <div className="ml-auto flex items-center gap-3">
              <span className="hidden w-36 text-left text-xs tabular-nums text-muted-foreground sm:inline-block">
                {isLoading || !dataUpdatedAt
                  ? isLoading
                    ? "Loading…"
                    : "Offline"
                  : `Updated ${new Date(dataUpdatedAt).toLocaleTimeString(undefined, { hourCycle: "h23" })}`}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={refresh}
                disabled={isFetching}
                aria-label="Refresh data"
              >
                <RefreshCw
                  size={14}
                  aria-hidden="true"
                  className={isFetching ? "animate-spin" : ""}
                />
                <span className="hidden sm:inline">Refresh</span>
                <KeyHint name="refresh" className="hidden sm:inline-flex text-muted-foreground" />
              </Button>
            </div>
          </header>

          {mobileOpened && (
            <nav
              aria-label="Main"
              className="border-b border-border bg-background px-4 py-4 md:hidden"
            >
              <CommandButton onOpen={() => openDialog("palette")} />
              <NavGroups onNavigate={closeMobile} />
              <NavFooter onNavigate={closeMobile} onHelp={() => openDialog("help")} />
            </nav>
          )}

          <main className="w-full max-w-[1480px] flex-1 px-4 py-6 md:px-8 md:py-8">
            {isError && data && (
              <div
                role="alert"
                className="mb-4 flex items-center justify-between rounded-md border border-rose-200 bg-primary/10 px-3 py-2 text-sm text-destructive"
              >
                <span>Refresh failed. Showing the last available data.</span>
                <Button variant="ghost" size="sm" onClick={refresh} disabled={isFetching}>
                  Retry
                </Button>
              </div>
            )}
            {isLoading || !data ? (
              isLoading ? (
                <SkeletonContent />
              ) : (
                <div
                  role="alert"
                  className="flex items-center justify-between rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground"
                >
                  <span>Failed to load overview data.</span>
                  <Button variant="outline" size="sm" onClick={refresh} disabled={isFetching}>
                    <RefreshCw size={14} aria-hidden="true" />
                    Retry
                  </Button>
                </div>
              )
            ) : (
              <OverviewContext.Provider value={data}>
                <Suspense fallback={<SkeletonContent />}>
                  <Outlet />
                </Suspense>
              </OverviewContext.Provider>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

const rootRoute = createRootRoute({ component: Shell });

const routeTree = routes.map((r) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path: r.path,
    component: Object.assign(
      function Page() {
        return <r.Component data={useOverview()} />;
      },
      { preload: r.Component.preload },
    ),
  }),
);

const routeChildren = rootRoute.addChildren(routeTree);

if (window.location.pathname === "/admin/device") {
  history.replaceState(history.state, "", "/admin/device" + location.search + "#/devices");
}

restoreShortcuts();

const router = createRouter({
  routeTree: routeChildren,
  history: createHashHistory(),
  defaultPreload: "intent",
});

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);
