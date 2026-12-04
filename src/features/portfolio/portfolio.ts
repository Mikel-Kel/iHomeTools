import { startPortfolioWatch } from "@/features/portfolio/services/portfolioData";

/* =========================
   Module Portfolio : démarrage

   Lecture seule du portefeuille (aucun événement).
   Appelé une fois par main.ts, avant les gardes du cœur.
========================= */

export function startPortfolio() {
  startPortfolioWatch();
}
