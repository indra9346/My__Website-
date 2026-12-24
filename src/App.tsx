
import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import Auth from "./pages/Auth";
import Admin from "./pages/Admin";
import AdminProjects from "./pages/AdminProjects";
import AdminSettings from "./pages/AdminSettings";
import AdminPromotions from "./pages/AdminPromotions";
import AdminClientAccess from "./pages/AdminClientAccess";
import AdminLayout from "./components/AdminLayout";
import CustomCursor from "./components/CustomCursor";
import AdminVisibility from "./pages/AdminVisibility";
import AdminThemes from "./pages/AdminThemes";
import AdminFlag from "./pages/AdminFlag";
import AdminBot from "./pages/AdminBot";
import AdminAboutBox from "./pages/AdminAboutBox";
import SiteBot from "./components/bot/SiteBot";
import AdminAvatar from "./pages/AdminAvatar";
import AdminAiContent from "./pages/AdminAiContent";
import { SiteSettingsProvider } from "./context/SiteSettingsContext";
import { AIContextProvider } from "./context/AIContext";
import AIModeLayer from "./components/ai/AIModeLayer";

const AIContent = lazy(() => import("./pages/AIContent"));

const queryClient = new QueryClient();

const AppContent = () => {
  return (
    <TooltipProvider>
      <CustomCursor />
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/ai-content" element={<Suspense fallback={null}><AIContent /></Suspense>} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Admin />} />
            <Route path="projects" element={<AdminProjects />} />
            <Route path="promotions" element={<AdminPromotions />} />
            <Route path="kbk-ownership" element={<AdminClientAccess />} />
            <Route path="client-access" element={<AdminClientAccess />} />
            <Route path="visibility" element={<AdminVisibility />} />
            <Route path="themes" element={<AdminThemes />} />
            <Route path="avatar" element={<AdminAvatar />} />
            <Route path="ai-content" element={<AdminAiContent />} />
            <Route path="flag" element={<AdminFlag />} />
            <Route path="assistant" element={<AdminBot />} />
            <Route path="about-box" element={<AdminAboutBox />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
        <SiteBot />
      </BrowserRouter>

      {/* GO INTO AI MODE: boot screen, eye intro, warp and the 3D world */}
      <AIModeLayer />
    </TooltipProvider>
  );
};

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AIContextProvider>
        <SiteSettingsProvider>
          <AppContent />
        </SiteSettingsProvider>
      </AIContextProvider>
    </QueryClientProvider>
  );
};

export default App;

