
  import { createRoot } from "react-dom/client";
  import App from "./App.tsx";
  import Room from "./Room";
  import "./index.css";
  import "./styles/racetrack-theme.css";

  createRoot(document.getElementById("root")!).render(/^\?(host|join)(=|&|$)/.test(location.search) ? <Room /> : <App />);
  