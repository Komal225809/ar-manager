/** Whole paise: ₹88,500.00 is 8850000. Every amount inside the app uses this. */
export type Paise = number;

/** A calendar date as 'YYYY-MM-DD'. Never converted to a JS Date. */
export type IsoDate = string;

export interface Customer {
  id: number;
  code: string;
  name: string;
  city: string;
  state: string;
  contactPerson: string;
  email: string;
  phone: string | null;
  gstin: string | null;
  creditDays: number;
  creditLimit: Paise;
  tdsRatePct: number;
  isActive: boolean;
}

export interface Invoice {
  id: number;
  invoiceNo: string;
  customerId: number;
  invoiceDate: IsoDate;
  dueDate: IsoDate;
  description: string;
  taxableValue: Paise;
  gstRatePct: number;
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
  total: Paise;
  isCancelled: boolean;
  isDisputed: boolean;
}

export interface CreditNote {
  id: number;
  creditNoteNo: string;
  invoiceId: number;
  creditNoteDate: IsoDate;
  taxableValue: Paise;
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
  total: Paise;
  reason: string;
}

export const RECEIPT_MODES = ['NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque'] as const;
export type ReceiptMode = (typeof RECEIPT_MODES)[number];

export interface Receipt {
  id: number;
  receiptNo: string;
  customerId: number;
  receiptDate: IsoDate;
  bankAmount: Paise;
  tdsAmount: Paise;
  mode: ReceiptMode;
  reference: string;
}

export interface Allocation {
  id: number;
  receiptId: number;
  invoiceId: number;
  allocationDate: IsoDate;
  amount: Paise;
}

export const NOTE_TYPES = ['Call', 'Email', 'Meeting', 'Note'] as const;
export type NoteType = (typeof NOTE_TYPES)[number];

export interface Note {
  id: number;
  customerId: number;
  invoiceId: number | null;
  noteDate: IsoDate;
  noteType: NoteType;
  body: string;
  followUpDate: IsoDate | null;
  followUpDone: boolean;
  promiseDate: IsoDate | null;
  promiseAmount: Paise | null;
}

export interface ArData {
  customers: Customer[];
  invoices: Invoice[];
  creditNotes: CreditNote[];
  receipts: Receipt[];
  allocations: Allocation[];
  notes: Note[];
}
