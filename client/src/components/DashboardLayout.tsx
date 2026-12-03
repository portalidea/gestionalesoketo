import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { useIsMobile } from "@/hooks/useMobile";
import { CompanySwitcher } from "@/components/CompanySwitcher";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Building2,
  ChevronDown,
  Euro,
  Factory,
  FileText,
  Gift,
  Handshake,
  LayoutDashboard,
  Mail,
  LogOut,
  Package,
  PanelLeft,
  Plug,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  Users,
  Warehouse,
  Download,
  Sparkles,
  CalendarClock,
} from "lucide-react";
import { CSSProperties, useEffect, useRef, useState } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useLocation, Redirect } from "wouter";
import { DashboardLayoutSkeleton } from "./DashboardLayoutSkeleton";

type MenuItem = {
  icon: any;
  label: string;
  path: string;
  children?: Array<{ icon: any; label: string; path: string }>;
};

const baseMenuItems: MenuItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/" },
  { icon: Factory, label: "Produttori", path: "/producers" },
  { icon: Package, label: "Prodotti", path: "/products" },
  { icon: Warehouse, label: "Magazzino Centrale", path: "/warehouse" },
  { icon: ArrowLeftRight, label: "Travasi inter-company", path: "/warehouse/travasi-intercompany" },
  { icon: ArrowLeftRight, label: "Movimenti", path: "/movements" },
  { icon: FileText, label: "DDT Import", path: "/ddt-imports" },
  { icon: Tag, label: "Etichette", path: "/labels" },
  { icon: Store, label: "Rivenditori", path: "/retailers" },
  { icon: ShoppingCart, label: "Ordini", path: "/orders" },
  { icon: Handshake, label: "Affiliati", path: "/affiliates" },
  { icon: Euro, label: "Commissioni", path: "/affiliates/commissions" },
  { icon: Gift, label: "Promo app partner", path: "/partner-program" },
  { icon: Plug, label: "Marketplace — Shopify", path: "/marketplace/shopify" },
  { icon: AlertTriangle, label: "Alert", path: "/alerts" },
  { icon: Download, label: "Export Magazzino", path: "/inventory/export" },
  {
    icon: BarChart3,
    label: "Reportistica",
    path: "/reports",
    children: [
      { icon: Warehouse, label: "Magazzino", path: "/reports/warehouse" },
      { icon: CalendarClock, label: "Rimanenze alla data", path: "/reports/rimanenze" },
      { icon: TrendingUp, label: "Vendite & Ordini", path: "/reports/sales" },
      { icon: ShoppingBag, label: "Marketplace", path: "/reports/marketplace" },
      { icon: Gift, label: "Promozioni", path: "/reports/promozioni" },
    ],
  },
];

const adminMenuItems: MenuItem[] = [
  { icon: Plug, label: "Marketplace — Amazon", path: "/marketplace/amazon" },
  { icon: Tag, label: "Pacchetti", path: "/settings/packages" },
  { icon: TrendingDown, label: "Motore Tier", path: "/settings/tier-rules" },
  { icon: Users, label: "Team", path: "/settings/team" },
  { icon: Building2, label: "Aziende", path: "/settings/companies" },
  { icon: Plug, label: "Integrazioni", path: "/settings/integrations" },
  { icon: Sparkles, label: "Promozioni", path: "/settings/promotions" },
  { icon: Sparkles, label: "Promo prospect", path: "/settings/prospect-promotions" },
  { icon: Mail, label: "Inviti prospect", path: "/settings/prospect-invitations" },
  { icon: Users, label: "Richieste prospect", path: "/settings/prospect-simulations" },
];

const SIDEBAR_WIDTH_KEY = "sidebar-width";
const DEFAULT_WIDTH = 280;
const MIN_WIDTH = 200;
const MAX_WIDTH = 480;

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const { loading, user } = useAuth({ redirectOnUnauthenticated: true });

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, sidebarWidth.toString());
  }, [sidebarWidth]);

  if (loading || !user) {
    return <DashboardLayoutSkeleton />;
  }

  // M6.1.1: Retailer users must not see admin dashboard
  if (user.role === "retailer_admin" || user.role === "retailer_user") {
    return <Redirect to="/partner-portal/dashboard" />;
  }

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": `${sidebarWidth}px`,
        } as CSSProperties
      }
    >
      <DashboardLayoutContent setSidebarWidth={setSidebarWidth}>
        {children}
      </DashboardLayoutContent>
    </SidebarProvider>
  );
}

type DashboardLayoutContentProps = {
  children: React.ReactNode;
  setSidebarWidth: (width: number) => void;
};

function DashboardLayoutContent({
  children,
  setSidebarWidth,
}: DashboardLayoutContentProps) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === "collapsed";
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const menuItems = [
    ...baseMenuItems,
    ...(user?.role === "admin" ? adminMenuItems : []),
  ];
  const activeMenuItem = menuItems.find((item) => item.path === location);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (isCollapsed) {
      setIsResizing(false);
    }
  }, [isCollapsed]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;

      const sidebarLeft = sidebarRef.current?.getBoundingClientRect().left ?? 0;
      const newWidth = e.clientX - sidebarLeft;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, setSidebarWidth]);

  return (
    <>
      <div className="relative" ref={sidebarRef}>
        <Sidebar
          collapsible="icon"
          className="border-r-0"
          disableTransition={isResizing}
        >
          <SidebarHeader className="h-16 justify-center">
            <div className="flex items-center gap-3 px-2 transition-all w-full">
              <button
                onClick={toggleSidebar}
                className="h-8 w-8 flex items-center justify-center hover:bg-accent rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
                aria-label="Toggle navigation"
              >
                <PanelLeft className="h-4 w-4 text-muted-foreground" />
              </button>
              {!isCollapsed ? (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold tracking-tight truncate">
                    SoKeto Gestionale
                  </span>
                </div>
              ) : null}
            </div>
          </SidebarHeader>

          <SidebarContent className="gap-0">
            <SidebarMenu className="px-2 py-1">
              {menuItems.map(item => {
                if (item.children) {
                  const isGroupActive = location.startsWith(item.path);
                  return (
                    <Collapsible key={item.path} defaultOpen={isGroupActive} className="group/collapsible">
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <SidebarMenuButton
                            isActive={isGroupActive}
                            tooltip={item.label}
                            className="h-10 transition-all font-normal"
                          >
                            <item.icon className={`h-4 w-4 ${isGroupActive ? "text-primary" : ""}`} />
                            <span>{item.label}</span>
                            <ChevronDown className="ml-auto h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-180" />
                          </SidebarMenuButton>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {item.children.map(sub => {
                              const isSubActive = location === sub.path;
                              return (
                                <SidebarMenuSubItem key={sub.path}>
                                  <SidebarMenuSubButton
                                    isActive={isSubActive}
                                    onClick={() => setLocation(sub.path)}
                                    className="h-9"
                                  >
                                    <sub.icon className={`h-3.5 w-3.5 ${isSubActive ? "text-primary" : ""}`} />
                                    <span>{sub.label}</span>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              );
                            })}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                }
                const isActive = location === item.path;
                return (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      isActive={isActive}
                      onClick={() => setLocation(item.path)}
                      tooltip={item.label}
                      className={`h-10 transition-all font-normal`}
                    >
                      <item.icon
                        className={`h-4 w-4 ${isActive ? "text-primary" : ""}`}
                      />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarContent>

          <SidebarFooter className="p-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-3 rounded-lg px-1 py-1 hover:bg-accent/50 transition-colors w-full text-left group-data-[collapsible=icon]:justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Avatar className="h-9 w-9 border shrink-0">
                    <AvatarFallback className="text-xs font-medium">
                      {user?.name?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                    <p className="text-sm font-medium truncate leading-none">
                      {user?.name || "-"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate mt-1.5">
                      {user?.email || "-"}
                    </p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onClick={logout}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </Sidebar>
        <div
          className={`absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/20 transition-colors ${isCollapsed ? "hidden" : ""}`}
          onMouseDown={() => {
            if (isCollapsed) return;
            setIsResizing(true);
          }}
          style={{ zIndex: 50 }}
        />
      </div>

      <SidebarInset>
        {isMobile ? (
          <div className="flex border-b h-12 items-center justify-between bg-background/95 px-2 backdrop-blur supports-[backdrop-filter]:backdrop-blur sticky top-0 z-40">
            <div className="flex items-center gap-2">
              <SidebarTrigger className="h-9 w-9 rounded-lg bg-background" />
              <span className="tracking-tight text-foreground text-sm">
                {activeMenuItem?.label ?? "Menu"}
              </span>
            </div>
            <CompanySwitcher />
          </div>
        ) : (
          <div className="flex border-b h-11 items-center justify-end bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:backdrop-blur sticky top-0 z-40">
            <CompanySwitcher />
          </div>
        )}
        <main className="flex-1 p-4 min-w-0 overflow-x-hidden">{children}</main>
      </SidebarInset>
    </>
  );
}
