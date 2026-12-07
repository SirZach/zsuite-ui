import { Button } from "@ui-sdk/react/button";
import { AppShell, Badge, Money, StatTile } from "@zsuite/ui/react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
  return (
    <AppShell
      app="zbay"
      nav={
        <a data-slot="zs-nav-item" href="/" aria-current="page">
          Dashboard
        </a>
      }
    >
      <div className="flex flex-col gap-gutter p-gutter">
        <h1 className="font-display text-4xl uppercase">Listing drafts</h1>
        <Button data-variant="solid">New draft</Button>
        <StatTile label="Drafts" value="14" accent />
        <Badge tone="warning">needs photos</Badge>
        <Money value={-62.48} state="overspent" />
        <div data-cut="md" data-hatch="pending" className="bg-surface p-4 text-muted-foreground">
          Pending payout
        </div>
      </div>
    </AppShell>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
