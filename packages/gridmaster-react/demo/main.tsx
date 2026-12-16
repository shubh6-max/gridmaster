import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app";
import "../src/styles/theme.css";
import "../src/styles/grid.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
