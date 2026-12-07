import { Button } from "@ui-sdk/react/button";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
  return (
    <div className="flex flex-col gap-gutter p-gutter">
      <h1 className="zs-display">Listing drafts</h1>
      <Button data-variant="solid">New draft</Button>
      <div className="cut-md cut-edge bg-surface p-4 text-muted-foreground">Pending payout</div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
