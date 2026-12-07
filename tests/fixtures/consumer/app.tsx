import { AppShell, Badge, Money, StatTile, Wordmark } from "@zsuite/ui/react";

export function App() {
  return (
    <AppShell app="znab" nav={<Wordmark name="znab" size="sm" />}>
      <StatTile label="Assigned" value={<Money value={1204.18} currency="USD" />} />
      <Badge tone="warning">Needs 150.00 more</Badge>
      <Money value={-62.48} state="overspent" />
    </AppShell>
  );
}
