export type ConsultationAttachment = {
  fileName: string;
  contentBytes?: string;
  contentType?: string;
}

export interface Consultation {
  id: string;
  impulseId: string;
  forename: string;
  surname: string;
  settingName: string;
  idConsult: string;
  phaseId: string;
  dueDate: string;
  attachments?: ConsultationAttachment[];
}
export interface User {
  dfe: string;
  schoolCode: string;
}

export interface Stats {
  total: number;
  overdue: number;
  dueSoon: number;
}