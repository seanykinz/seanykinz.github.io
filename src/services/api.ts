import type { Consultation } from "@/types";

const FLOW_URL = import.meta.env.VITE_FLOW_URL;
const PREFILL_URL = import.meta.env.VITE_PREFILL_URL;
const LIST_BY_SCHOOL_URL = import.meta.env.VITE_LIST_BY_SCHOOL_URL;

const ATTACHMENT_URL = import.meta.env.VITE_ATTACHMENT_URL;

type LocationLike = { search: string };

export function asString(v: unknown) {
  if (v === null || v === undefined) return "";
  return typeof v === "string" ? v : String(v);
}

function mapLoginError(message: string) {
  const msg = message.toLowerCase();
  if (
    msg.includes("unauthorized") ||
    msg.includes("forbidden") ||
    msg.includes("401")
  ) {
    return "Incorrect DfE number or login code.";
  }
  if (msg.includes("dfe") || msg.includes("school")) {
    return "Incorrect DfE number.";
  }
  if (
    msg.includes("code") ||
    msg.includes("login") ||
    msg.includes("password")
  ) {
    return "Incorrect login code.";
  }
  return message || "Unable to sign in.";
}

export const fileToBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = reject;
  });

export async function postToFlow(payload: Record<string, unknown>) {
  if (!FLOW_URL) throw new Error("Missing VITE_FLOW_URL");
  const resp = await fetch(FLOW_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}: ${text || "No response"}`);
  }

  try {
    return await resp.json();
  } catch {
    return { ok: true };
  }
}

async function readArrayResponse(resp: Response): Promise<any[]> {
  const text = await resp.text();

  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Login API returned non-JSON: ${text.slice(0, 200)}`);
  }

  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      // ignore
    }
  }

  if (Array.isArray(data)) return data;

  if (Array.isArray(data?.consultations)) return data.consultations;
  if (Array.isArray(data?.body)) return data.body;
  if (Array.isArray(data?.value)) return data.value;
  if (Array.isArray(data?.items)) return data.items;

  throw new Error(
    "Login API returned JSON, but not an array of consultations.",
  );
}

export async function fetchConsultationsForSchool(
  dfeValue: string,
  codeValue: string,
  location: LocationLike,
): Promise<Consultation[]> {
  const qs = new URLSearchParams(location.search);
  const token = qs.get("token");
  const idConsultParam =
    qs.get("idConsult") ||
    qs.get("consultId") ||
    qs.get("ConsultID") ||
    qs.get("idConsultation");

  // Mode 1: Token/prefill
  if (token) {
    if (!PREFILL_URL) throw new Error("Missing VITE_PREFILL_URL");

    let url = `${PREFILL_URL}${PREFILL_URL.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`;
    if (idConsultParam)
      url += `&idConsult=${encodeURIComponent(idConsultParam)}`;

    const resp = await fetch(url);
    if (!resp.ok) throw new Error("Prefill API failed");
    const data = await resp.json();

    const spId = asString((data as any).id ?? (data as any).ID ?? "");

    return [
      {
        id:
          spId ||
          asString(
            data.idConsult ?? data.idConsultation ?? idConsultParam ?? token,
          ),
        impulseId: asString(data.impulseId ?? ""),
        forename: asString(data.forename ?? ""),
        surname: asString(data.surname ?? ""),
        settingName: asString(data.settingName ?? ""),
        idConsult: asString(
          data.idConsult ?? data.idConsultation ?? idConsultParam ?? "",
        ),
        phaseId: asString(data.phaseId ?? ""),
        dueDate: asString(data.dueDate ?? ""),
        attachments: [],
      } as Consultation,
    ];
  }

  // Mode 2: Portal login
  if (!dfeValue || !codeValue) {
    throw new Error("Please enter both DfE number and login code.");
  }
  if (!LIST_BY_SCHOOL_URL) throw new Error("Missing VITE_LIST_BY_SCHOOL_URL");

  const key = `${dfeValue}/${codeValue}`;
  const url = `${LIST_BY_SCHOOL_URL}${LIST_BY_SCHOOL_URL.includes("?") ? "&" : "?"}key=${encodeURIComponent(key)}`;

  const resp = await fetch(url);

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    let message = "Incorrect DfE number or login code.";
    try {
      const j = JSON.parse(text);
      message = asString(j?.error || j?.message || message);
    } catch {
      if (text) message = text;
    }
    throw new Error(mapLoginError(message));
  }

  const list = await readArrayResponse(resp);

  return list.map((c: any) => ({
    id: asString(c.id ?? c.ID ?? c.Id ?? ""),
    idConsult: asString(c.idConsult ?? c.idConsultation ?? ""),
    impulseId: asString(c.impulseId ?? ""),
    forename: asString(c.forename ?? ""),
    surname: asString(c.surname ?? ""),
    settingName: asString(c.settingName ?? ""),
    phaseId: asString(c.phaseId ?? ""),
    dueDate: asString(c.dueDate ?? ""),
    attachments: [],
  })) as Consultation[];
}

export type ConsultationAttachmentBytes = {
  fileName: string;
  fileId: string;
  contentBytes: string;
  contentType: string;
};

export async function fetchAttachmentsForItem(payload: {
  key: string;
  itemId: string;
}): Promise<{ attachments: ConsultationAttachmentBytes[] }> {
  if (!ATTACHMENT_URL) throw new Error("Missing VITE_ATTACHMENT_URL");

  const parsedId = parseInt(payload.itemId, 10);
  if (!Number.isFinite(parsedId)) {
    throw new Error(`Invalid SharePoint itemId: ${payload.itemId}`);
  }

  const resp = await fetch(ATTACHMENT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key: payload.key,
      itemId: parsedId,
    }),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(
      `Attachment fetch failed (${resp.status}): ${text || "No response"}`,
    );
  }

  const data = (await resp.json()) as {
    attachments: ConsultationAttachmentBytes[];
  };
  return data;
}
