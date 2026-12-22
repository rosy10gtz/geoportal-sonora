import "./globals.css";

export const metadata = {
  title: "Geoportal Sonora | Indicadores municipales",
  description: "Dashboard interactivo de indicadores municipales de Sonora (Censo 2020).",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
