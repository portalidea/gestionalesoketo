import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, Redirect } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { CartProvider } from "./contexts/CartContext";
import RequireRole from "./components/auth/RequireRole";
import { useAuth } from "./_core/hooks/useAuth";
import Alerts from "./pages/Alerts";
import AuthCallback from "./pages/AuthCallback";
import AuthVerify from "./pages/AuthVerify";
import Home from "./pages/Home";
import Integrations from "./pages/Integrations";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import SetPassword from "./pages/SetPassword";
import Movements from "./pages/Movements";
import Packages from "./pages/Packages";
import ProducerDetail from "./pages/ProducerDetail";
import Producers from "./pages/Producers";
import ProductDetail from "./pages/ProductDetail";
import Products from "./pages/Products";
import RetailerDetail from "./pages/RetailerDetail";
import Retailers from "./pages/Retailers";
import Team from "./pages/Team";
import Warehouse from "./pages/Warehouse";
import ManualIntercompanyTransfer from "./pages/ManualIntercompanyTransfer";
import DdtImports from "./pages/DdtImports";
import DdtImportDetail from "./pages/DdtImportDetail";
import Orders from "./pages/Orders";
import OrderNew from "./pages/OrderNew";
import EventOrderNew from "./pages/EventOrderNew";
import OrderDetail from "./pages/OrderDetail";
import PartnerDashboard from "./pages/PartnerDashboard";
import PartnerCatalog from "./pages/PartnerCatalog";
import PartnerCart from "./pages/PartnerCart";
import PartnerCheckout from "./pages/PartnerCheckout";
import PartnerOrders from "./pages/PartnerOrders";
import PartnerOrderDetail from "./pages/PartnerOrderDetail";
import PartnerOrderEdit from "./pages/PartnerOrderEdit";
import PartnerPromo from "./pages/PartnerPromo";
import PartnerProgramAdmin from "./pages/PartnerProgramAdmin";
import PartnerProductDetail from "./pages/PartnerProductDetail";
import AffiliatesList from "./pages/AffiliatesList";
import AffiliateForm from "./pages/AffiliateForm";
import AffiliateDetail from "./pages/AffiliateDetail";
import CommissionsList from "./pages/CommissionsList";
import MonthlyCommissionReport from "./pages/MonthlyCommissionReport";
import AffiliateDashboard from "./pages/AffiliateDashboard";
import AffiliateCommissions from "./pages/AffiliateCommissions";
import AffiliateProfile from "./pages/AffiliateProfile";
import MarketplaceShopify from "./pages/MarketplaceShopify";
import MarketplaceAmazon from "./pages/MarketplaceAmazon";
import MarketplaceShopifyVariants from "./pages/MarketplaceShopifyVariants";
import MarketplaceShopifyOrders from "./pages/MarketplaceShopifyOrders";
import MarketplaceShopifyOrderDetail from "./pages/MarketplaceShopifyOrderDetail";
import ProspectSimulator from "./pages/ProspectSimulator";
import InvitedRetailerOrder from "./pages/InvitedRetailerOrder";
import ProspectSimulations from "./pages/ProspectSimulations";
import ProspectInvitations from "./pages/ProspectInvitations";
import ProspectPromotions from "./pages/ProspectPromotions";
import ReportsHub from "./pages/reports/ReportsHub";
import WarehouseReport from "./pages/reports/WarehouseReport";
import StockAsOfReport from "./pages/reports/StockAsOfReport";
import SalesReport from "./pages/reports/SalesReport";
import MarketplaceReport from "./pages/reports/MarketplaceReport";
import PromozioniReport from "./pages/reports/PromozioniReport";
import FulfillmentExceptionsReport from "./pages/reports/FulfillmentExceptionsReport";
import InventoryExport from "./pages/InventoryExport";
import Companies from "./pages/Companies";
import TierRules from "./pages/TierRules";
import Labels from "./pages/Labels";
import Promotions from "./pages/Promotions";
import ExpiryAlerts from "./pages/ExpiryAlerts";
import ExpiryResponse from "./pages/ExpiryResponse";

const ADMIN_ROLES = ["admin", "operator", "viewer"];
const RETAILER_ROLES = ["retailer_admin", "retailer_user"];
const AFFILIATE_ROLES = ["affiliate_admin", "affiliate_user"];

/**
 * M6.1.1: Redirect root "/" basato sul ruolo utente.
 * retailer_admin / retailer_user → /partner-portal/dashboard
 * admin / operator / viewer → Home (dashboard admin)
 */
function RootRedirect() {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (
    user &&
    (user.role === "retailer_admin" || user.role === "retailer_user")
  ) {
    return <Redirect to="/partner-portal/dashboard" />;
  }

  if (
    user &&
    (user.role === "affiliate_admin" || user.role === "affiliate_user")
  ) {
    return <Redirect to="/affiliate-portal/dashboard" />;
  }

  return <Home />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/set-password" component={SetPassword} />
      <Route path="/auth/callback" component={AuthCallback} />
      <Route path="/auth/verify" component={AuthVerify} />
      <Route path="/scadenze/:token" component={ExpiryResponse} />
      <Route path="/ordine-rivenditore/:token" component={InvitedRetailerOrder} />
      <Route path="/simulatore-rivenditori" component={ProspectSimulator} />

      {/* ═══════════════════════════════════════════════════════════
          Partner Portal routes — only retailer_admin / retailer_user
         ═══════════════════════════════════════════════════════════ */}
      <Route path="/partner-portal/dashboard">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerDashboard />
        </RequireRole>
      </Route>
      <Route path="/partner-portal/catalog">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerCatalog />
        </RequireRole>
      </Route>
      <Route path="/partner-portal/catalog/:id">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerProductDetail />
        </RequireRole>
      </Route>
      <Route path="/partner-portal/cart">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerCart />
        </RequireRole>
      </Route>
      <Route path="/partner-portal/checkout">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerCheckout />
        </RequireRole>
      </Route>
      <Route path="/partner-portal/orders">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerOrders />
        </RequireRole>
      </Route>
      <Route path="/partner-portal/orders/:id/edit">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerOrderEdit />
        </RequireRole>
      </Route>
      <Route path="/partner-portal/orders/:id">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerOrderDetail />
        </RequireRole>
      </Route>
      <Route path="/partner-portal/promo">
        <RequireRole allowedRoles={RETAILER_ROLES}>
          <PartnerPromo />
        </RequireRole>
      </Route>

      {/* ═══════════════════════════════════════════════════════════
          Admin/Operator routes — only admin / operator / viewer
         ═══════════════════════════════════════════════════════════ */}
      <Route path="/" component={RootRedirect} />
      <Route path="/producers">
        <RequireRole allowedRoles={ADMIN_ROLES}><Producers /></RequireRole>
      </Route>
      <Route path="/producers/:id">
        <RequireRole allowedRoles={ADMIN_ROLES}><ProducerDetail /></RequireRole>
      </Route>
      <Route path="/products">
        <RequireRole allowedRoles={ADMIN_ROLES}><Products /></RequireRole>
      </Route>
      <Route path="/products/:id">
        <RequireRole allowedRoles={ADMIN_ROLES}><ProductDetail /></RequireRole>
      </Route>
      <Route path="/warehouse">
        <RequireRole allowedRoles={ADMIN_ROLES}><Warehouse /></RequireRole>
      </Route>
      <Route path="/warehouse/travasi-intercompany">
        <RequireRole allowedRoles={ADMIN_ROLES}><ManualIntercompanyTransfer /></RequireRole>
      </Route>
      <Route path="/movements">
        <RequireRole allowedRoles={ADMIN_ROLES}><Movements /></RequireRole>
      </Route>
      <Route path="/labels">
        <RequireRole allowedRoles={ADMIN_ROLES}><Labels /></RequireRole>
      </Route>
      <Route path="/ddt-imports">
        <RequireRole allowedRoles={ADMIN_ROLES}><DdtImports /></RequireRole>
      </Route>
      <Route path="/ddt-imports/:id">
        <RequireRole allowedRoles={ADMIN_ROLES}><DdtImportDetail /></RequireRole>
      </Route>
      <Route path="/retailers">
        <RequireRole allowedRoles={ADMIN_ROLES}><Retailers /></RequireRole>
      </Route>
      <Route path="/retailers/:id">
        <RequireRole allowedRoles={ADMIN_ROLES}><RetailerDetail /></RequireRole>
      </Route>
      <Route path="/orders">
        <RequireRole allowedRoles={ADMIN_ROLES}><Orders /></RequireRole>
      </Route>
      <Route path="/orders/new">
        <RequireRole allowedRoles={ADMIN_ROLES}><OrderNew /></RequireRole>
      </Route>
      <Route path="/orders/new-event">
        <RequireRole allowedRoles={ADMIN_ROLES}><EventOrderNew /></RequireRole>
      </Route>
      <Route path="/orders/:id">
        <RequireRole allowedRoles={ADMIN_ROLES}><OrderDetail /></RequireRole>
      </Route>
      <Route path="/affiliates">
        <RequireRole allowedRoles={ADMIN_ROLES}><AffiliatesList /></RequireRole>
      </Route>
      <Route path="/affiliates/commissions">
        <RequireRole allowedRoles={ADMIN_ROLES}><CommissionsList /></RequireRole>
      </Route>
      <Route path="/affiliates/report">
        <RequireRole allowedRoles={ADMIN_ROLES}><MonthlyCommissionReport /></RequireRole>
      </Route>
      <Route path="/affiliates/new">
        <RequireRole allowedRoles={ADMIN_ROLES}><AffiliateForm /></RequireRole>
      </Route>
      <Route path="/affiliates/:id/edit">
        <RequireRole allowedRoles={ADMIN_ROLES}><AffiliateForm /></RequireRole>
      </Route>
      <Route path="/affiliates/:id">
        <RequireRole allowedRoles={ADMIN_ROLES}><AffiliateDetail /></RequireRole>
      </Route>
      <Route path="/alerts">
        <RequireRole allowedRoles={ADMIN_ROLES}><Alerts /></RequireRole>
      </Route>
      <Route path="/inventory/export">
        <RequireRole allowedRoles={ADMIN_ROLES}><InventoryExport /></RequireRole>
      </Route>
      <Route path="/reports/warehouse">
        <RequireRole allowedRoles={ADMIN_ROLES}><WarehouseReport /></RequireRole>
      </Route>
      <Route path="/reports/rimanenze">
        <RequireRole allowedRoles={ADMIN_ROLES}><StockAsOfReport /></RequireRole>
      </Route>
      <Route path="/reports/sales">
        <RequireRole allowedRoles={ADMIN_ROLES}><SalesReport /></RequireRole>
      </Route>
      <Route path="/reports/marketplace">
        <RequireRole allowedRoles={ADMIN_ROLES}><MarketplaceReport /></RequireRole>
      </Route>
      <Route path="/partner-program">
        <RequireRole allowedRoles={ADMIN_ROLES}><PartnerProgramAdmin /></RequireRole>
      </Route>
      <Route path="/reports/promozioni">
        <RequireRole allowedRoles={["admin"]}><PromozioniReport /></RequireRole>
      </Route>
      <Route path="/reports/fulfillment-exceptions">
        <RequireRole allowedRoles={["admin"]}><FulfillmentExceptionsReport /></RequireRole>
      </Route>
      <Route path="/reports/scadenze">
        <RequireRole allowedRoles={["admin"]}><ExpiryAlerts /></RequireRole>
      </Route>
      <Route path="/reports">
        <RequireRole allowedRoles={ADMIN_ROLES}><ReportsHub /></RequireRole>
      </Route>
      <Route path="/settings/team">
        <RequireRole allowedRoles={["admin"]}><Team /></RequireRole>
      </Route>
      <Route path="/settings/packages">
        <RequireRole allowedRoles={["admin"]}><Packages /></RequireRole>
      </Route>
      <Route path="/settings/tier-rules">
        <RequireRole allowedRoles={["admin"]}><TierRules /></RequireRole>
      </Route>
      <Route path="/settings/integrations">
        <RequireRole allowedRoles={["admin"]}><Integrations /></RequireRole>
      </Route>
      <Route path="/settings/companies">
        <RequireRole allowedRoles={["admin"]}><Companies /></RequireRole>
      </Route>
      <Route path="/settings/promotions">
        <RequireRole allowedRoles={["admin"]}><Promotions /></RequireRole>
      </Route>
      <Route path="/settings/prospect-simulations">
        <RequireRole allowedRoles={["admin"]}><ProspectSimulations /></RequireRole>
      </Route>
      <Route path="/settings/prospect-invitations">
        <RequireRole allowedRoles={["admin"]}><ProspectInvitations /></RequireRole>
      </Route>
      <Route path="/settings/prospect-promotions">
        <RequireRole allowedRoles={["admin"]}><ProspectPromotions /></RequireRole>
      </Route>
      {/* ═══════════════════════════════════════════════════════════
          Marketplace Shopify routes (M8.1)
         ═══════════════════════════════════════════════════════════ */}
      <Route path="/marketplace/shopify/orders/:id">
        <RequireRole allowedRoles={ADMIN_ROLES}><MarketplaceShopifyOrderDetail /></RequireRole>
      </Route>
      <Route path="/marketplace/shopify/orders">
        <RequireRole allowedRoles={ADMIN_ROLES}><MarketplaceShopifyOrders /></RequireRole>
      </Route>
      <Route path="/marketplace/shopify/variants">
        <RequireRole allowedRoles={ADMIN_ROLES}><MarketplaceShopifyVariants /></RequireRole>
      </Route>
      <Route path="/marketplace/shopify">
        <RequireRole allowedRoles={ADMIN_ROLES}><MarketplaceShopify /></RequireRole>
      </Route>
      <Route path="/marketplace/amazon">
        <RequireRole allowedRoles={["admin"]}><MarketplaceAmazon /></RequireRole>
      </Route>
      {/* ═══════════════════════════════════════════════════════════
          Affiliate Portal routes — only affiliate_admin / affiliate_user
         ═══════════════════════════════════════════════════════════ */}
      <Route path="/affiliate-portal/dashboard">
        <RequireRole allowedRoles={AFFILIATE_ROLES}><AffiliateDashboard /></RequireRole>
      </Route>
      <Route path="/affiliate-portal/commissions">
        <RequireRole allowedRoles={AFFILIATE_ROLES}><AffiliateCommissions /></RequireRole>
      </Route>
      <Route path="/affiliate-portal/profile">
        <RequireRole allowedRoles={AFFILIATE_ROLES}><AffiliateProfile /></RequireRole>
      </Route>

      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <CartProvider>
          <TooltipProvider>
            <Toaster />
            <Router />
          </TooltipProvider>
        </CartProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
