export interface PaymentItem {
  id: string; // React-specific key
  client: string;
  value: number;
  observation: string;
}

export interface ProcessingResult {
  transcription?: string;
  payments: PaymentItem[];
}
