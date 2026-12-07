// Registers a happy-dom window for the React tests only; the build and audit tests need Node globals.
import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();

export function unregisterDom() {
  if (GlobalRegistrator.isRegistered) GlobalRegistrator.unregister();
}
