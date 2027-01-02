import { KeyHint, shortcuts } from "@/components/shortcuts";
import { SelectField } from "@/components/ui/select";
import { ConnectionStatus, ProviderIcon } from "@/components/connection";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/components/ui/button";

const meta: Meta = {
  title: "Design System/Gallery",
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj;

export const Foundations: Story = {
  render: () => (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs font-medium text-muted-foreground tracking-wide mb-2">
          Semantic colors
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="h-14 rounded-md bg-background border text-xs flex items-end p-1">
            background
          </div>
          <div className="h-14 rounded-md bg-card border text-xs flex items-end p-1">card</div>
          <div className="h-14 rounded-md bg-muted text-xs flex items-end p-1">muted</div>
          <div className="h-14 rounded-md bg-primary text-primary-foreground text-xs flex items-end p-1">
            primary
          </div>
          <div className="h-14 rounded-md bg-secondary text-secondary-foreground text-xs flex items-end p-1">
            secondary
          </div>
          <div className="h-14 rounded-md bg-accent text-accent-foreground text-xs flex items-end p-1">
            accent
          </div>
          <div className="h-14 rounded-md bg-destructive text-white dark:text-black text-xs flex items-end p-1">
            destructive
          </div>
          <div className="h-14 rounded-md bg-border text-xs flex items-end p-1">border</div>
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground tracking-wide mb-2">
          Type hierarchy
        </p>
        <div className="space-y-1">
          <p className="text-2xl font-semibold tracking-tight">Display 2xl</p>
          <p className="text-lg font-medium">Heading lg</p>
          <p className="text-sm">Body sm — the quick brown fox jumps over the lazy dog.</p>
          <p className="text-xs text-muted-foreground">Caption xs — muted secondary copy.</p>
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground tracking-wide mb-2">
          Tabular numbers
        </p>
        <p className="font-mono tabular-nums text-sm">1,024.50 · 3.14159 · 99,999</p>
      </div>
      <div className="flex flex-wrap gap-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground tracking-wide">Radius</p>
          <div className="flex gap-2">
            <div className="size-10 rounded-sm bg-muted" />
            <div className="size-10 rounded-md bg-muted" />
            <div className="size-10 rounded-lg bg-muted" />
            <div className="size-10 rounded-full bg-muted" />
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground tracking-wide">Spacing</p>
          <div className="flex items-end gap-2">
            <div className="h-2 w-2 bg-primary rounded-sm" />
            <div className="h-2 w-4 bg-primary rounded-sm" />
            <div className="h-2 w-6 bg-primary rounded-sm" />
            <div className="h-2 w-8 bg-primary rounded-sm" />
          </div>
        </div>
      </div>
    </div>
  ),
};

export const Actions: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button>Default</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Destructive</Button>
      <Button disabled>Disabled</Button>
    </div>
  ),
};

export const Choices: Story = {
  render: () => (
    <div className="stack max-w-sm">
      <label>
        <Checkbox defaultChecked />
        Keep provider prefix
      </label>
      <label>
        <Checkbox />
        <span className="mono min-w-0 wrap-anywhere">
          demo/very-long-model-name-{"a".repeat(64)}
        </span>
      </label>
      <label>
        <Checkbox defaultChecked="indeterminate" />
        Select all models
      </label>
      <label>
        <Checkbox disabled />
        Allow paid fallback
      </label>
      <RadioGroup className="row" name="credential" aria-label="Credential" defaultValue="none">
        <label>
          <RadioGroupItem value="saved" disabled /> Saved key
        </label>
        <label>
          <RadioGroupItem value="new" /> New key
        </label>
        <label>
          <RadioGroupItem value="none" /> No key (local)
        </label>
      </RadioGroup>
      <RadioGroup
        className="grid grid-cols-3 gap-1"
        name="expiry"
        aria-label="Expiration"
        defaultValue="0"
      >
        <RadioGroupItem value="0">Never</RadioGroupItem>
        <RadioGroupItem value="7">7 days</RadioGroupItem>
        <RadioGroupItem value="30">30 days</RadioGroupItem>
      </RadioGroup>
      <label>
        Priority
        <Input type="number" defaultValue="0" />
      </label>
    </div>
  ),
};

export const Fields: Story = {
  render: () => (
    <div className="space-y-4 max-w-sm">
      <div className="space-y-1.5">
        <label htmlFor="name" className="text-sm font-medium">
          Name
        </label>
        <Input id="name" placeholder="Enter your name" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <Input id="email" defaultValue="invalid@" aria-invalid="true" />
        <p className="text-xs text-destructive">Enter a valid email address.</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="example-effort">Reasoning effort</label>
        <SelectField
          id="example-effort"
          label="Reasoning effort"
          options={["auto", "low", "medium", "high"]}
          defaultValue="auto"
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="notes" className="text-sm font-medium">
          Notes
        </label>
        <Textarea id="notes" rows={3} placeholder="Write something…" />
      </div>
    </div>
  ),
};

export const Status: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      {["active", "paused", "disabled", "auth_error"].map((state) => (
        <ConnectionStatus key={state} state={state} />
      ))}
      <Badge variant="secondary">Secondary</Badge>
      <Badge variant="destructive">Destructive</Badge>
    </div>
  ),
};

export const Providers: Story = {
  render: () => (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {[
        "anthropic",
        "claude",
        "codex",
        "deepseek",
        "fireworks",
        "gemini",
        "kimi",
        "ollama",
        "openai",
        "qwen",
        "routerplus",
        "zai",
        "custom",
      ].map((provider) => (
        <span className="flex gap-2 items-center" key={provider}>
          <ProviderIcon provider={provider} />
          {provider}
        </span>
      ))}
    </div>
  ),
};

export const KeyboardShortcuts: Story = {
  render: () => (
    <div className="grid max-w-xs gap-3 text-sm">
      {(["palette", "connections", "help", "search", "newKey"] as const).map((id) => (
        <div className="flex items-center justify-between" key={id}>
          {shortcuts[id].label}
          <KeyHint name={id} always className="text-muted-foreground" />
        </div>
      ))}
    </div>
  ),
};
