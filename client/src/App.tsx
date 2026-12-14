import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Admin from "./pages/Admin";
import History from "./pages/History";
import Home from "./pages/Home";
import Ranking from "./pages/Ranking";
import RankingRetail from "./pages/RankingRetail";
import RankingRepresentatives from "./pages/RankingRepresentatives";
import HistoryShare from "./pages/HistoryShare";
import { CommercialDataProvider } from "./components/CommercialDataProvider";

function Router() { return <Switch><Route path="/" component={Home} /><Route path="/ranking/representantes/:page" component={RankingRepresentatives} /><Route path="/ranking/representantes" component={RankingRepresentatives} /><Route path="/ranking/varejo/:page" component={RankingRetail} /><Route path="/ranking/varejo" component={RankingRetail} /><Route path="/ranking/:page" component={Ranking} /><Route path="/ranking" component={Ranking} /><Route path="/historico/share/:page" component={HistoryShare} /><Route path="/historico/share" component={HistoryShare} /><Route path="/historico" component={History} /><Route path="/admin" component={Admin} /><Route path="/404" component={NotFound} /><Route component={NotFound} /></Switch>; }
export default function App() { return <ErrorBoundary><ThemeProvider defaultTheme="dark"><CommercialDataProvider><TooltipProvider><Toaster /><Router /></TooltipProvider></CommercialDataProvider></ThemeProvider></ErrorBoundary>; }
