import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "styled-components";

import { bootstrapBackend } from "@/backend/bootstrap";
import App from "@/App.tsx";
import { appTheme, GlobalStyle } from "@/theme";

bootstrapBackend();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider theme={appTheme}>
      <GlobalStyle />
      <App />
    </ThemeProvider>
  </StrictMode>,
);
