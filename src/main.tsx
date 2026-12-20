import { esNativo } from "./nativo";
import { createRoot } from "react-dom/client"; import App from "./App"; import "./style.css";
createRoot(document.getElementById("root")!).render(<App />);

if ("serviceWorker" in navigator && location.protocol !== "file:" && !esNativo()) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
