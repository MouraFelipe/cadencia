import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Tracker } from "./tracker";
import { Widget } from "./widget";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Elemento #root não encontrado");

function App() {
  const isWidget = window.location.hash === "#widget";
  return isWidget ? <Widget /> : <Tracker />;
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
