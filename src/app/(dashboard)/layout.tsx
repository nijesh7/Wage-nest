import { redirect } from "next/navigation";
import { getServerSessionContext } from "@/lib/household";
import { HouseholdProvider } from "@/components/providers/HouseholdProvider";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { SetupNotice } from "@/components/ui/SetupNotice";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSessionContext();

  if (!session.configured) {
    return (
      <DashboardShell>
        <div className="py-8">
          <SetupNotice />
        </div>
      </DashboardShell>
    );
  }

  if (!session.user) {
    redirect("/login");
  }

  if (session.households.length === 0) {
    redirect("/onboarding");
  }

  return (
    <HouseholdProvider
      initialUser={session.user}
      initialProfile={session.profile}
      initialHouseholds={session.households}
      initialActiveHousehold={session.activeHousehold}
    >
      <DashboardShell>{children}</DashboardShell>
    </HouseholdProvider>
  );
}
