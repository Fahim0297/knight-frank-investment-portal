import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { TopBar } from "@/components/portal/top-bar";
import { requireUser } from "@/lib/auth/session";
import { shortlistCount } from "@/lib/portal/shortlist";

// Every page in this group requires a database-checked session
export default async function PortalLayout({ children }: LayoutProps<"/">) {
  const { user } = await requireUser();
  const saved = await shortlistCount(user.id);
  return (
    <>
      <TopBar user={{ name: user.name, email: user.email, role: user.role ?? "investor" }} shortlistCount={saved} />
      <div className="flex flex-1 flex-col">{children}</div>
      <footer className="border-t border-kf-line bg-white">
        {/* Bottom padding keeps the last line clear of the floating assistant button */}
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 pt-6 pb-24 text-xs text-kf-muted sm:flex-row sm:justify-between">
          <p>Knight Frank Global Investment Portal: prototype for a technical assessment.</p>
          <p>UK listings: Private Office tracker, October 2024. Other regions: fictional sample data.</p>
        </div>
      </footer>
      <AssistantPanel />
    </>
  );
}
