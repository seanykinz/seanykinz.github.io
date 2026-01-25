import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertTriangle,
  File as FileIcon,
  FileImage,
  FileSpreadsheet,
  FileText,
  Download,
  ExternalLink,
  X,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { asString, postToFlow, fetchAttachmentsForItem } from "@/services/api";
import type { Consultation } from "@/types";
import { toast } from "sonner";

type ConsultationFormData = {
  suitableSetting: string;
  suitableReasoning: string;
  attendanceIncompatible: string;
  attendanceReasoning: string;
  proposedStartDate: string;
  bandingOrFunding: string;
  additionalInfo: string;
  responderName: string;
  responderRole: string;
};

type ConsultationFormProps = {
  consultation: Consultation;
  onBack: () => void;
  onSuccess: (id: string) => void;
  tokenMode: boolean;
  authKey: string;
};

type ConsultationAttachment = {
  fileName: string;
  fileId?: string | null; 
  contentBytes?: string | null;
  contentType?: string | null;
  url?: string | null;
};

function getExt(name: string) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

function guessMimeFromName(name: string): string {
  const ext = getExt(name);
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  return "application/octet-stream";
}

function iconForFile(name: string) {
  const ext = getExt(name);
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) return <FileImage className="h-4 w-4" />;
  if (["xls", "xlsx", "csv"].includes(ext)) return <FileSpreadsheet className="h-4 w-4" />;
  if (["pdf", "doc", "docx", "ppt", "pptx", "txt"].includes(ext)) return <FileText className="h-4 w-4" />;
  return <FileIcon className="h-4 w-4" />;
}

function toDisplayUrl(att: ConsultationAttachment) {
  const directUrl = att.url?.trim();
  if (directUrl) return directUrl;

  const raw = (att.contentBytes ?? "").replace(/\s/g, "");
  if (!raw) return null;

  // Avoid extremely large inline payloads (roughly >5MB base64)
  if (raw.length > 5_000_000) return null;

  if (raw.startsWith("data:")) return raw;

  const mime = (att.contentType || guessMimeFromName(att.fileName)).trim();
  return `data:${mime};base64,${raw}`;
}

function AttachmentModal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <div className="absolute left-1/2 top-1/2 w-[95vw] max-w-5xl -translate-x-1/2 -translate-y-1/2 rounded-xl bg-background shadow-xl border">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0 font-semibold truncate">{title}</div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

function AttachmentPreview({ att }: { att: ConsultationAttachment }) {
  const url = toDisplayUrl(att);
  const mime = att.contentType || guessMimeFromName(att.fileName);
  const ext = getExt(att.fileName);

  if (!url) return <div className="text-sm text-muted-foreground">No preview available.</div>;

  if (mime.startsWith("image/")) {
    return <img src={url} alt={att.fileName} className="max-h-[70vh] w-full object-contain rounded-lg border" />;
  }

  if (mime === "application/pdf" || ext === "pdf") {
    return <iframe title={att.fileName} src={url} className="h-[70vh] w-full rounded-lg border" />;
  }

  return (
    <div className="space-y-3">
      <div className="text-sm text-muted-foreground">
        Preview isn’t available for this file type here. (If you need in-page previews for Word/Excel, convert to PDF in the flow.)
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary" className="gap-2">
          <a href={url} download={att.fileName}>
            <Download className="h-4 w-4" />
            Download
          </a>
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" />
            Open in new tab
          </a>
        </Button>
      </div>
    </div>
  );
}

export function ConsultationForm({
  consultation,
  onBack,
  onSuccess,
  tokenMode,
  authKey
}: ConsultationFormProps) {
  const initialForm: ConsultationFormData = {
    suitableSetting: "",
    suitableReasoning: "",
    attendanceIncompatible: "",
    attendanceReasoning: "",
    proposedStartDate: "",
    bandingOrFunding: "",
    additionalInfo: "",
    responderName: "",
    responderRole: "",
  };

  const [formData, setFormData] =
    React.useState<ConsultationFormData>(initialForm);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState("");

  // Attachments
// Attachments
const [attachments, setAttachments] = React.useState<ConsultationAttachment[]>([]);
const [attachmentsLoading, setAttachmentsLoading] = React.useState(false);
const [attachmentsError, setAttachmentsError] = React.useState<string>("");

const [openAtt, setOpenAtt] = React.useState<ConsultationAttachment | null>(null);

React.useEffect(() => {
  setAttachments([]);
  setAttachmentsError("");

  if (!authKey) return;

  const itemIdStr = String(consultation?.id ?? "");
  if (!/^\d+$/.test(itemIdStr)) {
    setAttachmentsError("Invalid consultation ID.");
    return;
  }

  let cancelled = false;

  (async () => {
    try {
      setAttachmentsLoading(true);
      const res = await fetchAttachmentsForItem({ key: authKey, itemId: itemIdStr });
      if (cancelled) return;

      setAttachments(
        (res.attachments ?? []).map((a) => ({
          fileName: a.fileName,
          fileId: a.fileId,
          contentBytes: a.contentBytes,
          contentType: a.contentType,
        }))
      );
    } catch (e: any) {
      if (!cancelled) setAttachmentsError(e?.message ?? "Failed to load attachments.");
    } finally {
      if (!cancelled) setAttachmentsLoading(false);
    }
  })();

  return () => {
    cancelled = true;
  };
}, [consultation?.id, authKey]);

  const updateForm = (field: keyof ConsultationFormData, value: string) =>
    setFormData((prev) => ({ ...prev, [field]: value }));

  const isValid =
    (formData.suitableSetting === "Yes" || formData.suitableSetting === "No") &&
    (formData.attendanceIncompatible === "Yes" ||
      formData.attendanceIncompatible === "No") &&
    formData.responderName.trim().length > 0 &&
    formData.responderRole.trim().length > 0 &&
    (formData.suitableSetting !== "No" ||
      formData.suitableReasoning.trim().length > 0) &&
    (formData.attendanceIncompatible !== "Yes" ||
      formData.attendanceReasoning.trim().length > 0) &&
    !(
      formData.suitableSetting === "Yes" &&
      formData.attendanceIncompatible === "No" &&
      (formData.proposedStartDate.trim().length === 0 ||
        formData.bandingOrFunding.trim().length === 0 ||
        formData.additionalInfo.trim().length === 0)
    );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isValid) return toast.error("Please complete all required fields.");

    setSubmitting(true);
    setSubmitMessage("");
    try {
      const payload = {
        type: "CONSULTATION_RESPONSE",
        suitableSetting: asString(formData.suitableSetting) || null,
        suitableReasoning:
          formData.suitableSetting === "No"
            ? asString(formData.suitableReasoning) || null
            : null,
        attendanceIncompatible: asString(formData.attendanceIncompatible) || null,
        attendanceReasoning:
          formData.attendanceIncompatible === "Yes"
            ? asString(formData.attendanceReasoning) || null
            : null,
        proposedStartDate:
          formData.suitableSetting === "Yes" &&
          formData.attendanceIncompatible === "No"
            ? asString(formData.proposedStartDate) || null
            : null,
        bandingOrFunding:
          formData.suitableSetting === "Yes" &&
          formData.attendanceIncompatible === "No"
            ? asString(formData.bandingOrFunding) || null
            : null,
        additionalInfo:
          formData.suitableSetting === "Yes" &&
          formData.attendanceIncompatible === "No"
            ? asString(formData.additionalInfo) || null
            : null,
        responderName: asString(formData.responderName) || null,
        responderRole: asString(formData.responderRole) || null,
        consultation: consultation ? { ...consultation } : null,
      };

      await postToFlow(payload);
      toast.success("Consultation response submitted.");
      onSuccess(String(consultation.id));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to submit the consultation response.";
      setErrorMessage(message);
      toast.error("Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <CardTitle>
              Responding for {consultation?.forename} {consultation?.surname}
            </CardTitle>
            <CardDescription className="space-y-2">
                <div>
                  Impulse ID: {consultation?.impulseId}
                  {consultation?.phaseId && <> • Phase: {consultation.phaseId}</>}
                </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">Attachments:</span>

                    {attachmentsLoading ? (
                      <span className="text-xs text-muted-foreground">Loading…</span>
                    ) : attachmentsError ? (
                      <span className="text-xs text-red-500">{attachmentsError}</span>
                    ) : attachments.length === 0 ? (
                      <span className="text-xs text-muted-foreground">None</span>
                    ) : (
                      attachments.map((att, idx) => (
                        <Button
                          key={att.fileId ?? att.fileName}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => setOpenAtt(att)}
                          title="Open attachment"
                        >
                          {iconForFile(att.fileName)}
                          <span className="max-w-56 truncate">{att.fileName}</span>
                        </Button>
                      ))
                    )}
                  </div>
              </CardDescription>
          </div>

          {!tokenMode && (
            <Button variant="secondary" onClick={onBack}>
              ← Back to list
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-7 max-w-3xl">
          <section className="space-y-3">
            <div className="font-semibold">
              Is your setting suitable for the child or young person's age,
              ability, aptitude or SEN?
            </div>
            <RadioGroup
              value={formData.suitableSetting}
              onValueChange={(v) => updateForm("suitableSetting", v)}
              className="flex gap-6"
            >
              <label className="flex items-center gap-2">
                <RadioGroupItem value="Yes" /> Yes
              </label>
              <label className="flex items-center gap-2">
                <RadioGroupItem value="No" /> No
              </label>
            </RadioGroup>
            {formData.suitableSetting === "No" && (
              <div className="space-y-2">
                <Label>Reasoning (required)</Label>
                <Textarea
                  rows={4}
                  value={formData.suitableReasoning}
                  onChange={(e) =>
                    updateForm("suitableReasoning", e.target.value)
                  }
                  required
                />
              </div>
            )}
          </section>

          <Separator />

          <section className="space-y-3">
            <div className="font-semibold">
              Would the pupil's attendance be incompatible with the efficient
              education of other pupils with whom they would be educated?
            </div>
            <RadioGroup
              value={formData.attendanceIncompatible}
              onValueChange={(v) => updateForm("attendanceIncompatible", v)}
              className="flex gap-6"
            >
              <label className="flex items-center gap-2">
                <RadioGroupItem value="Yes" /> Yes
              </label>
              <label className="flex items-center gap-2">
                <RadioGroupItem value="No" /> No
              </label>
            </RadioGroup>
            {formData.attendanceIncompatible === "Yes" && (
              <div className="space-y-2">
                <Label>Reasoning (required)</Label>
                <Textarea
                  rows={4}
                  value={formData.attendanceReasoning}
                  onChange={(e) =>
                    updateForm("attendanceReasoning", e.target.value)
                  }
                  required
                />
              </div>
            )}
          </section>

          {formData.suitableSetting === "Yes" &&
            formData.attendanceIncompatible === "No" && (
              <>
                <Separator />
                <section className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Proposed Start Date</Label>
                    <Input
                      type="date"
                      value={formData.proposedStartDate}
                      onChange={(e) =>
                        updateForm("proposedStartDate", e.target.value)
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Banding / Funding Requested</Label>
                    <Input
                      value={formData.bandingOrFunding}
                      onChange={(e) =>
                        updateForm("bandingOrFunding", e.target.value)
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Additional Info</Label>
                    <Input
                      value={formData.additionalInfo}
                      onChange={(e) =>
                        updateForm("additionalInfo", e.target.value)
                      }
                      placeholder="e.g. Course title"
                      required
                    />
                  </div>
                </section>
              </>
            )}

          <Separator />

          <section className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Your Name</Label>
              <Input
                value={formData.responderName}
                onChange={(e) => updateForm("responderName", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Your Role</Label>
              <Input
                value={formData.responderRole}
                onChange={(e) => updateForm("responderRole", e.target.value)}
                required
              />
            </div>
          </section>

          {errorMessage && (
            <Alert variant="destructive">
              <AlertTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> Error
              </AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <div className="flex gap-3">
            <Button
              type="submit"
              disabled={submitting || !isValid}
              className="min-w-44"
            >
              {submitting ? "Submitting…" : "Submit Response"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setFormData(initialForm)}
              disabled={submitting}
            >
              Clear form
            </Button>
          </div>
        </form>
      </CardContent>

      <AttachmentModal
        open={!!openAtt}
        title={openAtt?.fileName ?? "Attachment"}
        onClose={() => setOpenAtt(null)}
      >
        {openAtt ? <AttachmentPreview att={openAtt} /> : null}
      </AttachmentModal>
    </Card>
  );
}
