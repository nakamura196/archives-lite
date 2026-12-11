import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router";
import { Layout } from "./components/Layout.tsx";
import { Home } from "./pages/Home.tsx";
import { RecordPage } from "./pages/RecordPage.tsx";
import { SearchPage } from "./pages/SearchPage.tsx";
import { AgentsPage, AgentPage } from "./pages/Agents.tsx";
import { SubjectsPage, SubjectPage } from "./pages/Subjects.tsx";
import { RepositoriesPage } from "./pages/Repositories.tsx";
import "./vendor/ldas-static.css";
import "./style.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="records/:id" element={<RecordPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="agents" element={<AgentsPage />} />
          <Route path="agents/:id" element={<AgentPage />} />
          <Route path="subjects" element={<SubjectsPage />} />
          <Route path="subjects/:id" element={<SubjectPage />} />
          <Route path="repositories" element={<RepositoriesPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
