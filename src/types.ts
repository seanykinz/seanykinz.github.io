export interface Consultation {
  id: string;
  impulseId: string;
  forename: string;
  surname: string;
  settingName: string;
  idConsult: string;
  phaseId: string;
  dueDate: string;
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