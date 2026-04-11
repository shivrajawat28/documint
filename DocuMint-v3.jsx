import { useCallback, useEffect, useState } from "react";
import CursorGlow from "./components/CursorGlow";
import Navbar from "./components/Navbar";
import PageTransition from "./components/PageTransition";
import ScrollProgressBar from "./components/ScrollProgressBar";
import {
  addSectorTemplate,
  assignFounderMentor,
  addWorkflowComment,
  deleteSectorTemplate,
  downloadGeneratedDocument,
  getDocumentDetail,
  getAppSnapshot,
  getLandingPageForUser,
  initializeLocalDb,
  rollbackDocumentVersion,
  signOutUser,
  addMentorReview,
  uploadAdminSignature,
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
  const [appSnapshot, setAppSnapshot] = useState({
    currentUser: null,
    documents: [],
    templates: [],
    adminTemplates: [],
    adminUsers: { founders: [], mentors: [], admins: [], administratives: [] },
    dashboard: null,
  });
  const [page, setPage] = useState("home");
  const [mode, setMode] = useState("dark");
  const [isLoading, setIsLoading] = useState(true);
  const [resumeDocument, setResumeDocument] = useState(null);

  const user = appSnapshot.currentUser;
  const documents = appSnapshot.documents;
  const templates = appSnapshot.templates;
  const adminTemplates = appSnapshot.adminTemplates || [];
  const adminUsers = appSnapshot.adminUsers || { founders: [], mentors: [], admins: [], administratives: [] };
  const dashboard = appSnapshot.dashboard;

  useEffect(() => {
    applyThemeToDocument(mode);
  }, [mode]);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      setIsLoading(true);
      const snapshot = await initializeLocalDb();
      if (!active) {
        return;
      }
      setAppSnapshot(snapshot);
      setResumeDocument(null);
      setPage(getLandingPageForUser(snapshot.currentUser));
      setIsLoading(false);
    }

    bootstrap();

    return () => {
      active = false;
    };
  }, []);

  const updateSnapshot = useCallback((nextSnapshot) => {
    setAppSnapshot(nextSnapshot);
    return nextSnapshot;
  }, []);

  const navigateTo = useCallback(
    (nextPage) => {
      const guardedPage = !user && (nextPage === "upload" || nextPage === "profile") ? "auth" : nextPage;
      if (guardedPage !== "upload") {
        setResumeDocument(null);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      setPage(guardedPage);
    },
    [user],
  );

  const handleAuthSuccess = useCallback(
    (nextSnapshot, nextPage) => {
      updateSnapshot(nextSnapshot);
      setResumeDocument(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setPage(nextPage);
    },
    [updateSnapshot],
  );

  const handleLogout = useCallback(() => {
    signOutUser().then((nextSnapshot) => {
      updateSnapshot(nextSnapshot);
      setResumeDocument(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setPage("home");
    });
  }, [updateSnapshot]);

  const handleDocumentCreated = useCallback(
    async (nextSnapshot) => {
      setResumeDocument(null);
      if (nextSnapshot) {
        updateSnapshot(nextSnapshot);
        return;
      }
      updateSnapshot(await getAppSnapshot());
    },
    [updateSnapshot],
  );

  const handleDocumentStatusChange = useCallback(
    (documentId, status, notes = "") => {
      updateDocumentStatus({ documentId, status, reviewer: user, notes }).then((result) => {
        if (result.ok) {
          updateSnapshot(result.snapshot);
        }
      });
    },
    [updateSnapshot, user],
  );

  const handleMentorReview = useCallback(
    (documentId, notes) => {
      addMentorReview({ documentId, notes }).then((result) => {
        if (result.ok) {
          updateSnapshot(result.snapshot);
        }
      });
    },
    [updateSnapshot],
  );

  const handleSectorTemplateCreate = useCallback(
    (payload) => {
      return addSectorTemplate({ ...payload, user }).then((result) => {
        if (result.ok) {
          updateSnapshot(result.snapshot);
        }
        return result;
      });
    },
    [updateSnapshot, user],
  );

  const handleSectorTemplateDelete = useCallback(
    (templateId) => {
      return deleteSectorTemplate({ user, templateId }).then((result) => {
        if (result.ok) {
          updateSnapshot(result.snapshot);
        }
        return result;
      });
    },
    [updateSnapshot, user],
  );

  const handleDocumentDetailRequest = useCallback((documentId) => getDocumentDetail(documentId), []);

  const handleResubmitDocument = useCallback(
    async (documentId) => {
      const detail = await getDocumentDetail(documentId);
      setResumeDocument(detail);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setPage("upload");
    },
    [],
  );

  const handleWorkflowComment = useCallback(
    (documentId, notes) => {
      return addWorkflowComment({ documentId, notes }).then((result) => {
        if (result.ok) {
          updateSnapshot(result.snapshot);
        }
        return result;
      });
    },
    [updateSnapshot],
  );

  const handleVersionRollback = useCallback(
    (documentId, versionNumber, notes) => {
      return rollbackDocumentVersion({ documentId, versionNumber, notes }).then((result) => {
        if (result.ok) {
          updateSnapshot(result.snapshot);
        }
        return result;
      });
    },
    [updateSnapshot],
  );

  const handleMentorAssignment = useCallback(
    ({ founderId, mentorId }) => {
      return assignFounderMentor({ founderId, mentorId }).then((result) => {
        if (result.ok) {
          updateSnapshot(result.snapshot);
        }
        return result;
      });
    },
    [updateSnapshot],
  );

  const handleAdminSignatureUpload = useCallback(
    (file) => {
      return uploadAdminSignature(file).then((result) => {
        if (result.ok) {
          updateSnapshot(result.snapshot);
        }
        return result;
      });
    },
    [updateSnapshot],
  );

  const handleCurrentDownload = useCallback((documentId, fallbackName) => {
    return downloadGeneratedDocument(documentId, fallbackName);
  }, []);

  if (isLoading) {
    return <div style={{ minHeight: "100vh", background: "var(--app-bg)" }} />;
  }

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
            resumeDocument={resumeDocument}
            onResumeConsumed={() => setResumeDocument(null)}
          />
        )}
        {page === "templates" && <TemplatesPage mode={mode} setPage={navigateTo} templates={templates} />}
        {page === "auth" && <AuthPage mode={mode} onAuthSuccess={handleAuthSuccess} />}
        {page === "profile" && user && (
          <ProfilePage
            mode={mode}
            user={user}
            documents={documents}
            templates={templates}
            adminTemplates={adminTemplates}
            adminUsers={adminUsers}
            dashboard={dashboard}
            setPage={navigateTo}
            onLogout={handleLogout}
            onStatusChange={handleDocumentStatusChange}
            onMentorReview={handleMentorReview}
            onTemplateCreate={handleSectorTemplateCreate}
            onTemplateDelete={handleSectorTemplateDelete}
            onDocumentInspect={handleDocumentDetailRequest}
            onWorkflowComment={handleWorkflowComment}
            onRollbackVersion={handleVersionRollback}
            onDownloadCurrent={handleCurrentDownload}
            onAssignMentor={handleMentorAssignment}
            onUploadSignature={handleAdminSignatureUpload}
            onResubmitDocument={handleResubmitDocument}
            onAdminUsersUpdated={handleDocumentCreated}
          />
        )}
      </PageTransition>
    </div>
  );
}
