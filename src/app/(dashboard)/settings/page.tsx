import { getServerSessionContext } from "@/lib/household";
import { SettingsClient } from "@/components/settings/SettingsClient";
import { SetupNotice } from "@/components/ui/SetupNotice";

export default async function SettingsPage() {
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;
  if (!session.activeHousehold) return null;

  return <SettingsClient />;
}
