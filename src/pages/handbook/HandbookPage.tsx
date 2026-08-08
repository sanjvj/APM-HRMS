import { useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";
import HandbookViewer from "./HandbookViewer";
import HandbookAdmin from "./HandbookAdmin";

export default function HandbookPage() {
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const isAdmin = roles.includes("MD") || roles.includes("HR");
  const [tab, setTab] = useState("viewer");

  if (!isAdmin) return <HandbookViewer />;

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex">
          <TabsTrigger value="viewer">Viewer</TabsTrigger>
          <TabsTrigger value="admin">Admin</TabsTrigger>
        </TabsList>
        <TabsContent value="viewer" className="mt-4">
          <HandbookViewer />
        </TabsContent>
        <TabsContent value="admin" className="mt-4">
          <HandbookAdmin />
        </TabsContent>
      </Tabs>
    </div>
  );
}
