import { LucideIcon } from 'lucide-react-native';

export type ExpenseType = 'fixed' | 'unique' | 'installment';

export interface Expense {
  id: string;
  name: string;
  value: number;
  type: ExpenseType;
  category: string;
  currentInstallment?: number;
  totalInstallments?: number;
  paid: boolean;
  createdAt: number;
}

export interface MonthData {
  id: string; // "MM-YYYY"
  month: number; // 0-11
  year: number;
  salary: number;
  extras: number;
  expenses: Expense[];
}

export interface Category {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
}
