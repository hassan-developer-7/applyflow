import "@fontsource-variable/manrope";
import "./style.css";
import Shell from "@/features/shell";
export const metadata = {
  title: "ApplyFlow | Job application tracker",
  description: "Track applications and compare your skills with each role.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
