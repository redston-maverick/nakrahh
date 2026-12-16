import type { Metadata, Viewport } from "next";
import styles from "./recipe.module.css";

export const metadata: Metadata = {
  title: "Khana",
  description: "One tap for today's lunch or dinner.",
  // Own home-screen manifest, so "Add to Home screen" opens this page, not the salon login.
  manifest: "/recipe.webmanifest",
  appleWebApp: { capable: true, title: "Khana", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

/** A small home-food page. Nothing to do with the salon: no sign-in, no tabs. */
export default function RecipeLayout({ children }: { children: React.ReactNode }) {
  return <div className={styles.root}>{children}</div>;
}
