import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Loader2, Beaker, Trash2, PlayCircle, RefreshCw } from "lucide-react";

type ActionKey = "inject" | "simulatePayroll" | "clear" | "status";

export default function QATestDashboard() {
  const [busy, setBusy] = useState<ActionKey | null>(null);
  const [statusData, setStatusData] = useState<unknown>(null);
  const [lastPayload, setLastPayload] = useState<unknown>(null);
  const [lastAction, setLastAction] = useState<ActionKey | null>(null);

  async function run(action: ActionKey) {
    if (action === "clear" && !confirm("Delete QA001, QA002, QA003 and all their data?")) return;
    setBusy(action);
    try {
      const { data, error } = await supabase.functions.invoke("qa-harness", { body: { action } });
      if (error) throw error;
      setLastAction(action);
      setLastPayload(data);
      if (action === "status") setStatusData(data);
      toast.success(`${action} complete`);
    } catch (e) {
      const msg = (e as { message?: string })?.message ?? "Failed";
      toast.error(msg);
      setLastPayload({ error: msg });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Beaker className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-semibold">QA Data Mapping & Formula Audit</h1>
          <p className="text-sm text-muted-foreground">
            Admin-only sandbox. Injects <b>QA001</b>, <b>QA002</b>, <b>QA003</b> and their attendance / advance / exit
            data, runs the real payroll engine, and lets you clean up. Never touches non-QA rows.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Controls</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button onClick={() => run("inject")} disabled={!!busy}>
            {busy === "inject" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Beaker className="mr-2 h-4 w-4" />}
            Inject Test Profiles
          </Button>
          <Button onClick={() => run("simulatePayroll")} disabled={!!busy} variant="secondary">
            {busy === "simulatePayroll" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
            Simulate Month-End Payroll
          </Button>
          <Button onClick={() => run("status")} disabled={!!busy} variant="outline">
            {busy === "status" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh Status
          </Button>
          <Button onClick={() => run("clear")} disabled={!!busy} variant="destructive">
            {busy === "clear" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
            Clear QA Data
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Expected values (baseline)</CardTitle></CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li><b>QA001 (Perfect)</b>: 30/30 present · no advance → net ≈ ₹30,000</li>
            <li><b>QA002 (Problem)</b>: 25/30 present, 5 absent · advance ₹40,000 ÷ 4 mo = ₹10,000/mo → net ≈ 30,000 − (5×1,000) − 10,000 = <b>₹15,000</b></li>
            <li><b>QA003 (Flight Risk NR)</b>: 26/30 present, 4 consecutive absent · pending resignation · L2 memo ₹500 → net ≈ 28,000 − (4×933) − 500 fine</li>
          </ul>
        </CardContent>
      </Card>

      {statusData ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Current QA Profiles</CardTitle></CardHeader>
          <CardContent><pre className="overflow-auto rounded-sm bg-muted p-3 text-xs">{JSON.stringify(statusData, null, 2)}</pre></CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle className="text-base">Last response {lastAction ? `— ${lastAction}` : ""}</CardTitle></CardHeader>
        <CardContent>
          <pre className="max-h-[600px] overflow-auto rounded-sm bg-muted p-3 text-xs">
{lastPayload ? JSON.stringify(lastPayload, null, 2) : "Run an action to see raw output."}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
