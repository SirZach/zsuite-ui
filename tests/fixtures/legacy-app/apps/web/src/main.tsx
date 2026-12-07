import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { Budget } from "./routes/budget";
import "./styles/globals.css";

createRoot(document.getElementById("root")!).render(
  <>
    <Budget />
    <Toaster />
  </>,
);
