import type { Metadata } from "next";
import Dashboard from "./dashboard";

export const metadata: Metadata = {
  title: { absolute: "Atrio — Salud que orienta" },
  description:
    "Convierte tus datos de Apple Watch en decisiones diarias con contexto.",
};

export default function Home() {
  return <Dashboard />;
}
