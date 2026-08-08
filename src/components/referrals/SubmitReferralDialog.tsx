import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useReferralActions } from "@/features/referrals/hooks";
import { referralsApi } from "@/api/referrals";
import { toast } from "@/hooks/use-toast";

export function SubmitReferralDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { submit } = useReferralActions();
  const [form, setForm] = useState<any>({});
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const upd = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let resume_path: string | undefined;
    if (file) {
      try {
        setUploading(true);
        const { path, token } = await referralsApi.resumeSignedUpload(file.name);
        const { supabase } = await import("@/integrations/supabase/client");
        const { error } = await supabase.storage.from("referral-resumes").uploadToSignedUrl(path, token, file);
        if (error) throw error;
        resume_path = path;
      } catch (err: any) {
        toast({ title: "Resume upload failed", description: err.message, variant: "destructive" });
        setUploading(false);
        return;
      }
      setUploading(false);
    }
    const payload: any = { ...form, resume_path };
    if (form.expected_salary_rupees) payload.expected_salary_paise = Math.round(Number(form.expected_salary_rupees) * 100);
    if (form.skills_csv) payload.skills = String(form.skills_csv).split(",").map((s) => s.trim()).filter(Boolean);
    if (form.experience_years) payload.experience_years = Number(form.experience_years);
    if (form.notice_period_days) payload.notice_period_days = Number(form.notice_period_days);
    delete payload.expected_salary_rupees; delete payload.skills_csv;
    await submit.mutateAsync(payload);
    setForm({}); setFile(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Submit a referral</DialogTitle>
          <DialogDescription>Refer a candidate. Earn ₹1,000 once they complete probation and are confirmed.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="Candidate name *"><Input required value={form.candidate_name ?? ""} onChange={(e) => upd("candidate_name", e.target.value)} /></Field>
          <Field label="Mobile number"><Input value={form.candidate_phone ?? ""} onChange={(e) => upd("candidate_phone", e.target.value)} /></Field>
          <Field label="Email"><Input type="email" value={form.candidate_email ?? ""} onChange={(e) => upd("candidate_email", e.target.value)} /></Field>
          <Field label="Current company"><Input value={form.current_company ?? ""} onChange={(e) => upd("current_company", e.target.value)} /></Field>
          <Field label="Current designation"><Input value={form.current_designation ?? ""} onChange={(e) => upd("current_designation", e.target.value)} /></Field>
          <Field label="Experience (years)"><Input type="number" step="0.5" value={form.experience_years ?? ""} onChange={(e) => upd("experience_years", e.target.value)} /></Field>
          <Field label="Skills (comma separated)"><Input value={form.skills_csv ?? ""} onChange={(e) => upd("skills_csv", e.target.value)} /></Field>
          <Field label="Preferred position"><Input value={form.preferred_position ?? ""} onChange={(e) => upd("preferred_position", e.target.value)} /></Field>
          <Field label="Expected salary (₹)"><Input type="number" value={form.expected_salary_rupees ?? ""} onChange={(e) => upd("expected_salary_rupees", e.target.value)} /></Field>
          <Field label="Notice period (days)"><Input type="number" value={form.notice_period_days ?? ""} onChange={(e) => upd("notice_period_days", e.target.value)} /></Field>
          <Field label="Relationship with referrer"><Input value={form.relationship ?? ""} onChange={(e) => upd("relationship", e.target.value)} /></Field>
          <Field label="Resume"><Input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
          <div className="md:col-span-2">
            <Field label="Remarks"><Textarea rows={3} value={form.remarks ?? ""} onChange={(e) => upd("remarks", e.target.value)} /></Field>
          </div>
          <DialogFooter className="md:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submit.isPending || uploading}>
              {uploading ? "Uploading resume…" : submit.isPending ? "Submitting…" : "Submit referral"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>;
}
