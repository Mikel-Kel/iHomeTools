import { startMarketSummaryWatch } from "@/features/portfolio/services/marketSummary";
import { startPortfolioWatch } from "@/features/portfolio/services/portfolioData";

/* =========================
   Module Portfolio : démarrage

   Lecture seule du portefeuille, des marchés et des
   changes (aucun événement).
   Appelé une fois par main.ts, avant les gardes du cœur.
========================= */

export function startPortfolio() {
  startPortfolioWatch();
  startMarketSummaryWatch();
}
