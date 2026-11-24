import { useEffect } from "react";
import { useNavigate } from "react-router";
import { routeConfig } from "./config/routeConfig.ts";
import { RouterPath } from "./config/routerPath.ts";
import { RouterAppProvider } from "./providers/RouterAppProvider";
import { ThemeAppProvider } from "./providers/ThemeAppProvider";

// Alt+N opens the popup on Quick Note (design task 3.7) — Chrome's
// `_execute_action` always opens the same default_popup URL, so the
// background command listener leaves this flag for us to pick up once.
function useQuickNoteShortcut() {
  const navigate = useNavigate();

  useEffect(() => {
    chrome.storage.session.get("openQuickNote").then(({ openQuickNote }) => {
      if (!openQuickNote) return;
      chrome.storage.session.remove("openQuickNote");
      navigate(RouterPath.quickNote);
    });
  }, [navigate]);
}

function AppRoutes() {
  useQuickNoteShortcut();
  return <RouterAppProvider routes={routeConfig}/>;
}

function App() {
  return (
    <ThemeAppProvider>
      <AppRoutes/>
    </ThemeAppProvider>
  );
}

export default App;
