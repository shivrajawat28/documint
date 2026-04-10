import { useCallback, useEffect, useRef, useState } from "react";
import CursorGlow from "./components/CursorGlow";
import Navbar from "./components/Navbar";
import PageTransition from "./components/PageTransition";
import ScrollProgressBar from "./components/ScrollProgressBar";
import {
  addSectorTemplate,
  getLandingPageForUser,
  initializeLocalDb,
  signOutUser,
  updateDocumentStatus,
} from "./lib/localDb";
import AuthPage from "./pages/AuthPage";
import HomePage from "./pages/HomePage";
import ProfilePage from "./pages/ProfilePage";
import TemplatesPage from "./pages/TemplatesPage";
import UploadPage from "./pages/UploadPage";
import { applyThemeToDocument } from "./theme";
import "./styles/global.css";

export default function DocuMint() {
  const initialSnapshotRef = useRef(null);

  if (!initialSnapshotRef.current) {
    initialSnapshotRef.current = initializeLocalDb();
  }

  const [appSnapshot, setAppSnapshot] = useState(initialSnapshotRef.current);
  const [page, setPage] = useState(getLandingPageForUser(initialSnapshotRef.current.currentUser));
  const [mode, setMode] = useState("dark");

  const user = appSnapshot.currentUser;
  const documents = appSnapshot.documents;
  const templates = appSnapshot.templates;

  useEffect(() => {
    applyThemeToDocument(mode);
  }, [mode]);

  const updateSnapshot = useCallback((nextSnapshot) => {
    setAppSnapshot(nextSnapshot);
    return nextSnapshot;
  }, []);

  const navigateTo = useCallback(
    (nextPage) => {
      const guardedPage = !user && (nextPage === "upload" || nextPage === "profile") ? "auth" : nextPage;
      window.scrollTo({ top: 0, behavior: "smooth" });
      setPage(guardedPage);
    },
    [user],
  );

  const handleAuthSuccess = useCallback(
    (nextSnapshot, nextPage) => {
      updateSnapshot(nextSnapshot);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setPage(nextPage);
    },
    [updateSnapshot],
  );

  const handleLogout = useCallback(() => {
    const nextSnapshot = signOutUser();
    updateSnapshot(nextSnapshot);
    window.scrollTo({ top: 0, behavior: "smooth" });
    setPage("home");
  }, [updateSnapshot]);

  const handleDocumentCreated = useCallback(
    (nextSnapshot) => {
      updateSnapshot(nextSnapshot);
    },
    [updateSnapshot],
  );

  const handleDocumentStatusChange = useCallback(
    (documentId, status) => {
      const result = updateDocumentStatus({ documentId, status, reviewer: user });

      if (result.ok) {
        updateSnapshot(result.snapshot);
      }
    },
    [updateSnapshot, user],
  );

  const handleSectorTemplateCreate = useCallback(
    (payload) => {
      const result = addSectorTemplate({ ...payload, user });

      if (result.ok) {
        updateSnapshot(result.snapshot);
      }

      return result;
    },
    [updateSnapshot, user],
  );

  return (
    <div className="documint-app">
      <CursorGlow mode={mode} />
      <ScrollProgressBar mode={mode} />
      <Navbar
        mode={mode}
        page={page}
        setMode={setMode}
        setPage={navigateTo}
        user={user}
        onLogout={handleLogout}
      />

      <PageTransition pageKey={`${page}-${user?.id ?? "guest"}`}>
        {page === "home" && <HomePage mode={mode} setPage={navigateTo} user={user} />}
        {page === "upload" && (
          <UploadPage
            mode={mode}
            user={user}
            sectorTemplates={templates}
            setPage={navigateTo}
            onDocumentCreated={handleDocumentCreated}
          />
        )}
        {page === "templates" && <TemplatesPage mode={mode} setPage={navigateTo} />}
        {page === "auth" && <AuthPage mode={mode} onAuthSuccess={handleAuthSuccess} />}
        {page === "profile" && user && (
          <ProfilePage
            mode={mode}
            user={user}
            documents={documents}
            templates={templates}
            setPage={navigateTo}
            onLogout={handleLogout}
            onStatusChange={handleDocumentStatusChange}
            onTemplateCreate={handleSectorTemplateCreate}
          />
        )}
      </PageTransition>
    </div>
  );
}
