export interface Account {
  id: string;
  name: string;
  broker: string | null;
  account_number: string | null;
  currency: string;
  source_timezone: string;
  initial_balance: number | null;
  plan?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AccountCreate {
  name: string;
  broker?: string | null;
  account_number?: string | null;
  currency?: string;
  source_timezone?: string;
  initial_balance?: number | null;
}

export interface AccountUpdate {
  name?: string;
  broker?: string | null;
  account_number?: string | null;
  currency?: string;
  source_timezone?: string;
  initial_balance?: number | null;
  plan?: string | null;
  is_active?: boolean;
}
