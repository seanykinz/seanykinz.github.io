import * as React from "react";
import { useLocation } from "react-router-dom";
import {
  Home,
  ClipboardList,
  RefreshCcw,
  FileText,
  LogOut,
  Menu,
  Calendar,
  Search,
  Filter,
  X
} from "lucide-react";

import { cn } from "@/lib/utils.ts";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Toaster } from "@/components/ui/sonner.tsx";
import { toast } from "sonner";
import bccLogo from "@/assets/bcclogo.png";

// ===== Custom Imports =====
import { useAuth } from "@/hooks/useAuth";
import { fetchConsultationsForSchool, asString } from "@/services/api";
import { Consultation } from "@/types";

import {
  StatsSection,
  ConsultationItem,
  dueBadge,
} from "@/components/DashboardComponents";

import { ConsultationForm } from "@/components/ConsultationForm";
import { AnnualReviewForm } from "@/components/AnnualReviewForm";

// ===== Helpers =====
function startOfDay(d: string) {
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return null;
  x.setHours(0, 0, 0, 0);
  return x;
}

function getStats(list: Consultation[]) {
  const total = list.length;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const next7 = new Date(+today + 7 * 24 * 60 * 60 * 1000);

  const overdue = list.filter((c) => {
    const due = startOfDay(c.dueDate);
    return due && due < today;
  }).length;

  const dueSoon = list.filter((c) => {
    const due = startOfDay(c.dueDate);
    return due && due >= today && due <= next7;
  }).length;

  return { total, overdue, dueSoon };
}

// ===== Sidebar Component =====
function AppSidebar({
  currentView,
  setCurrentView,
  canSeePortalViews,
  onLogout,
  hideMenu = false,
}: {
  currentView: string;
  setCurrentView: (v: string) => void;
  canSeePortalViews: boolean;
  onLogout: () => void;
  hideMenu?: boolean;
}) {
  const items = [
    { key: "home", label: "home", icon: Home, show: true },
    {
      key: "consultations",
      label: "consultations",
      icon: ClipboardList,
      show: canSeePortalViews,
    },
    {
      key: "phase-transfer",
      label: "phase transfer",
      icon: RefreshCcw,
      show: canSeePortalViews,
    },
    {
      key: "annual-reviews",
      label: "annual reviews",
      icon: FileText,
      show: canSeePortalViews,
    },
  ].filter((x) => x.show);

  return (
    <div className="flex h-full flex-col text-white">
      <div className="px-5 pt-6 pb-4">
        <img
          src={bccLogo}
          alt="Birmingham City Council"
          className="w-full h-[180px] object-contain"
        />
        <div className="mt-3 text-center text-2xl font-semibold tracking-wide text-white/95">
          SENAR Portal
        </div>
      </div>
      {!hideMenu && (
        <div className="mt-5 px-3">
          <div className="mb-2 px-2 text-xs font-medium text-white/70">
            Portal Menu
          </div>
          <div className="space-y-2">
            {items.map((it) => (
              <button
                key={it.key}
                type="button"
                onClick={() => {
                  setCurrentView(it.key);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={cn(
                  "glass-btn w-full flex items-center gap-2 px-3 py-2.5 text-left",
                  "text-white/90 hover:text-white",
                  currentView === it.key && "glass-btn--active"
                )}
              >
                <it.icon className="h-4 w-4 opacity-90" />
                <span className="font-medium capitalize">{it.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mt-auto p-4">
        {canSeePortalViews && !hideMenu && (
          <button
            type="button"
            onClick={onLogout}
            className="glass-btn w-full flex items-center justify-center gap-2 px-3 py-2.5 text-white/95 hover:text-white"
          >
            <LogOut className="h-4 w-4 opacity-90" />
            <span className="font-medium">Log out</span>
          </button>
        )}
        <div className="mt-3 text-center text-[11px] text-white/60">
          Birmingham City Council • SENAR
        </div>
      </div>
    </div>
  );
}

// ===== MAIN DASHBOARD =====
export default function Dashboard() {
  const location = useLocation();
  const { user, login, logout, loading: authLoading } = useAuth();

  // URL Params
  const qs = new URLSearchParams(location.search);
  const token = qs.get("token");
  const tokenMode = Boolean(token);
  const requestedIdConsult =
    qs.get("idConsult") ||
    qs.get("consultId") ||
    qs.get("ConsultID") ||
    qs.get("idConsultation");

  // View State
  const [currentView, setCurrentView] = React.useState(
    tokenMode ? "consultations" : "home"
  );
  const [consultations, setConsultations] = React.useState<Consultation[]>([]);
  const [selectedConsultationId, setSelectedConsultationId] = React.useState<
    string | null
  >(null);
  const [dataLoading, setDataLoading] = React.useState(false);

  // UX State (Search & Filter)
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "overdue" | "due-soon"
  >("all");

  // Login Form State
  const [dfeInput, setDfeInput] = React.useState("");
  const [codeInput, setCodeInput] = React.useState("");
  const [portalError, setPortalError] = React.useState("");
  const authKey = tokenMode ? "" : `${user?.dfe}/${user?.schoolCode}`;
  const canSeePortalViews = !!user || tokenMode;

  // --- Data Loading Effect ---
  React.useEffect(() => {
    async function load() {
      // 1. Token Mode
      if (tokenMode) {
        setDataLoading(true);
        try {
          const data = await fetchConsultationsForSchool("", "", location);
          const req = asString(requestedIdConsult).trim();
          const chosen = req
            ? data.find((c: Consultation) => asString(c.idConsult).trim() === req)
            : data[0];
          const single = chosen ? [chosen] : data;
          setConsultations(single);
          setCurrentView("consultations");
          setSelectedConsultationId(single?.[0]?.id ?? null);
        } catch (e) {
          toast.error("Failed to load consultation from token.");
        } finally {
          setDataLoading(false);
        }
        return;
      }

      // 2. Login Mode
      if (!user) return;

      setDataLoading(true);
      try {
        const data = await fetchConsultationsForSchool(
          user.dfe,
          user.schoolCode,
          location
        );
        setConsultations(data);
        setPortalError("");
      } catch (e: any) {
        setPortalError(e.message || "Failed to load data.");
        logout(); // Logout if credentials are fundamentally wrong
      } finally {
        setDataLoading(false);
      }
    }
    load();
  }, [user, tokenMode, requestedIdConsult, location, logout]);

  // --- Handlers ---
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dfeInput.trim() || !codeInput.trim()) {
      toast.error("Please enter both DfE number and Login Code.");
      return;
    }
    login(dfeInput.trim(), codeInput.trim());
  };

  const handleLogout = () => {
    logout();
    setDfeInput("");
    setCodeInput("");
    setSelectedConsultationId(null);
    setCurrentView("home");
    toast.success("Logged out.");
  };

  // --- Derived Data (Filtering) ---
  const filteredConsultations = React.useMemo(() => {
    return consultations.filter((c) => {
      // 1. Search Filter
      const term = searchQuery.toLowerCase();
      const matchesSearch =
        !term ||
        c.impulseId.toLowerCase().includes(term) ||
        c.surname.toLowerCase().includes(term) ||
        c.forename.toLowerCase().includes(term);

      if (!matchesSearch) return false;

      // 2. Status Filter
      if (statusFilter === "all") return true;
      const badge = dueBadge(c.dueDate);
      if (statusFilter === "overdue") return badge.label === "Overdue";
      if (statusFilter === "due-soon")
        return badge.label === "Due soon" || badge.label === "Due today";

      return true;
    });
  }, [consultations, searchQuery, statusFilter]);

  // --- Grouping ---
  const selectedConsultation = consultations.find(
    (c) => c.id === selectedConsultationId
  );

  // Split Standard vs Phase
  const standardConsultations = filteredConsultations.filter(
    (c) => !c.phaseId || c.phaseId.trim().length === 0
  );
  
  const phaseConsultations = filteredConsultations.filter(
    (c) => c.phaseId && c.phaseId.trim().length > 0
  );

  // Group Phase Transfer
  const PHASE_ORDER = [
    "Reception",
    "Juniors",
    "Secondary",
    "Key Stage 5",
    "Post-19",
  ];
  
  const groupedPhases = React.useMemo(() => {
    const groups: Record<string, Consultation[]> = {};
    PHASE_ORDER.forEach((p) => (groups[p] = []));
    phaseConsultations.forEach((c) => {
      const p = c.phaseId.trim();
      if (!groups[p]) groups[p] = [];
      groups[p].push(c);
    });
    return groups;
  }, [phaseConsultations]);

  // Stats (Using FULL list, not filtered, for accurate Dashboard overview)
  const stdStats = getStats(
    consultations.filter((c) => !c.phaseId || c.phaseId.trim().length === 0)
  );
  const phaseStats = getStats(
    consultations.filter((c) => c.phaseId && c.phaseId.trim().length > 0)
  );

  const todayLabel = new Date().toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });

  // --- Render Helpers ---
  const renderSidebar = () => (
    <AppSidebar
      currentView={currentView}
      setCurrentView={(v) => {
        setCurrentView(v);
        setSelectedConsultationId(null);
      }}
      canSeePortalViews={canSeePortalViews}
      onLogout={handleLogout}
    />
  );

  // --- Loading State ---
  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-muted/30">
        <div className="flex flex-col items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-full" />
          <p className="text-muted-foreground animate-pulse">
            Loading portal...
          </p>
        </div>
      </div>
    );
  }

  // --- Login Screen ---
  if (!user && !tokenMode) {
    return (
      <div className="min-h-screen bg-muted/30">
        <Toaster richColors />
        <div className="flex min-h-screen">
          <aside className="hidden lg:flex lg:w-[320px] lg:flex-col lg:py-6 lg:pl-6">
            <div className="h-full w-full overflow-hidden rounded-[28px] bg-[#8B419E] shadow-2x1 ring-1 ring-white/10">
              <AppSidebar
                currentView="home"
                setCurrentView={() => {}}
                canSeePortalViews={false}
                onLogout={() => {}}
                hideMenu
              />
            </div>
          </aside>

          <div className="flex flex-1 items-center justify-center p-4">
            <Card className="w-full max-w-md shadow-lg">
              <CardHeader className="space-y-1">
                <CardTitle className="text-2xl font-bold text-center">
                  School Login
                </CardTitle>
                <CardDescription className="text-center">
                  Enter your DfE number and login code to continue.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">DfE Number</label>
                    <Input
                      value={dfeInput}
                      onChange={(e) => setDfeInput(e.target.value)}
                      placeholder="e.g. 3301000"
                      inputMode="numeric"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Login Code</label>
                    <Input
                      type="password"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value)}
                    />
                  </div>
                  {portalError && (
                    <div className="text-sm text-red-500 font-medium bg-red-50 p-3 rounded-md border border-red-200">
                      {portalError}
                    </div>
                  )}
                  <Button type="submit" className="w-full mt-2">
                    Log In
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // --- Main Application ---
  return (
    <div className="min-h-svh bg-linear-to-b from-background to-muted/30">
      <Toaster richColors />

      {/* Desktop Sidebar */}
      {!tokenMode && (
        <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-[320px] lg:flex-col lg:py-6 lg:pl-6">
          <div className="h-full w-full overflow-hidden rounded-[28px] bg-[#8B419E] shadow-2x1 ring-1 ring-white/10">
            {renderSidebar()}
          </div>
        </aside>
      )}

      <div className={cn("lg:pl-[344px]", tokenMode && "lg:pl-0")}>
        <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
          <div className="mx-auto relative flex max-w-6xl items-center gap-3 px-4 py-3">
            {/* Mobile Sidebar */}
            {!tokenMode && (
              <div className="lg:hidden">
                <Sheet>
                  <SheetTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="Open menu">
                      <Menu className="h-5 w-5" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="p-0 w-80 bg-transparent">
                    <div className="h-full w-full overflow-hidden rounded-[28px] bg-[#8B419E] shadow-xl ring-1 ring-black/10">
                      {renderSidebar()}
                    </div>
                  </SheetContent>
                </Sheet>
              </div>
            )}
            
            <div className="flex-1">
              <div className="text-sm text-muted-foreground">Today</div>
              <div className="text-base font-semibold leading-tight">
                {todayLabel}
              </div>
            </div>

            {/* Global Stats Badge (Mobile/Desktop) */}
            {canSeePortalViews && !tokenMode && (
              <div className="hidden sm:flex items-center gap-2">
                <Badge variant="secondary" className="gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {stdStats.total} active
                </Badge>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8">
          {/* Header Area with Search & Filter */}
          <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold tracking-tight capitalize">
                {currentView.replace("-", " ")}
              </h1>
              {currentView === "home" && (
                <p className="text-muted-foreground">
                  Overview of your outstanding tasks.
                </p>
              )}
            </div>

            {/* Show Filters only on List Views */}
            {currentView !== "home" &&
              currentView !== "annual-reviews" &&
              !selectedConsultationId && (
                <div className="flex gap-2 w-full md:w-auto">
                  <div className="relative flex-1 md:w-64">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search pupil or ID..."
                      className="pl-8 bg-background"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2 top-2.5 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Filter className="absolute left-2.5 top-3 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    <select
                      className="h-10 rounded-md border border-input bg-background pl-8 pr-3 text-sm focus:ring-2 focus:ring-ring"
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(
                          e.target.value as "all" | "overdue" | "due-soon"
                        )
                      }
                    >
                      <option value="all">All Status</option>
                      <option value="overdue">Overdue</option>
                      <option value="due-soon">Due Soon</option>
                    </select>
                  </div>
                </div>
              )}
          </div>

          {/* Data Loading State */}
          {dataLoading ? (
            <Card>
              <CardHeader>
                <Skeleton className="h-6 w-56" />
                <Skeleton className="h-4 w-80" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              
              {/* === VIEW: HOME === */}
              {currentView === "home" && (
                <Card>
                  <CardHeader>
                    <CardTitle>Welcome to the SENAR Portal</CardTitle>
                    <CardDescription>
                      Review outstanding consultations and submit annual reviews.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <StatsSection title="Consultations" stats={stdStats} />
                    <StatsSection
                      title="Phase Transfer Consultations"
                      stats={phaseStats}
                    />
                  </CardContent>
                </Card>
              )}

              {/* === VIEW: CONSULTATIONS (List) === */}
              {currentView === "consultations" && !selectedConsultationId && (
                <Card>
                  <CardHeader>
                    <CardTitle>Outstanding Consultations</CardTitle>
                    <CardDescription>
                      Select a consultation to respond.
                      {statusFilter !== "all" && ` (Filtered: ${statusFilter})`}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {standardConsultations.length === 0 ? (
                      <div className="text-center py-10 text-muted-foreground">
                        No consultations found matching your filters.
                      </div>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {standardConsultations.map((c) => (
                          <ConsultationItem
                            key={c.id}
                            item={c}
                            onClick={() => setSelectedConsultationId(c.id)}
                          />
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* === VIEW: PHASE TRANSFER (List) === */}
              {currentView === "phase-transfer" && !selectedConsultationId && (
                <Card>
                  <CardHeader>
                    <CardTitle>Phase Transfer Consultations</CardTitle>
                    <CardDescription>
                      Review outstanding consultations categorised by phase.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-8">
                    {phaseConsultations.length === 0 ? (
                      <div className="text-center py-10 text-muted-foreground">
                        No phase transfer consultations found matching your
                        filters.
                      </div>
                    ) : (
                      Object.entries(groupedPhases).map(([phase, items]) => {
                        if (items.length === 0) return null;
                        return (
                          <div key={phase} className="space-y-3">
                            <h3 className="font-semibold text-lg border-b pb-2 text-foreground/80">
                              {phase}
                            </h3>
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                              {items.map((c) => (
                                <ConsultationItem
                                  key={c.id}
                                  item={c}
                                  onClick={() => setSelectedConsultationId(c.id)}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>
              )}

              {/* === VIEW: RESPONSE FORM (Shared) === */}
              {(currentView === "consultations" ||
                currentView === "phase-transfer") &&
                selectedConsultationId &&
                selectedConsultation && (
                <ConsultationForm
                  consultation={selectedConsultation}
                  tokenMode={tokenMode}
                  authKey={authKey}
                  onBack={() => setSelectedConsultationId(null)}
                  onSuccess={(id) => {
                    setConsultations((prev) => prev.filter((c) => c.id !== id));
                    setSelectedConsultationId(null);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
                )}

              {/* === VIEW: ANNUAL REVIEWS === */}
              {currentView === "annual-reviews" && (
                <AnnualReviewForm
                  onSuccess={() => {
                    setCurrentView("home");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
