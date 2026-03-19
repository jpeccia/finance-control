import AsyncStorage from '@react-native-async-storage/async-storage';
import { MonthData, Expense } from '../types';
import { STORAGE_KEY } from '../constants';

export const getStorageData = async (): Promise<MonthData[]> => {
  try {
    const data = await AsyncStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error('Error loading data', e);
    return [];
  }
};

export const saveStorageData = async (data: MonthData[]) => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Error saving data', e);
  }
};

export const getMonthId = (month: number, year: number) => `${month + 1}-${year}`;

export const findPreviousMonthData = (month: number, year: number, allData: MonthData[]): MonthData | null => {
  if (allData.length === 0) return null;

  // Target date for comparison
  const targetDate = new Date(year, month);

  // Filter only months BEFORE the target date and sort by date descending
  const historical = allData
    .filter(d => {
      const dDate = new Date(d.year, d.month);
      return dDate < targetDate;
    })
    .sort((a, b) => {
      const dateA = new Date(a.year, a.month).getTime();
      const dateB = new Date(b.year, b.month).getTime();
      return dateB - dateA; // Most recent first
    });

  console.log(`[Storage] Buscando mês anterior para ${month + 1}/${year}. Candidatos: ${historical.length}`);

  return historical[0] || null;
};

const generateId = () => Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

export const createNewMonthFromPrevious = (month: number, year: number, previous: MonthData | null): MonthData => {
  console.log(`[Storage] Criando mês ${month + 1}/${year}. Base: ${previous ? previous.id : 'Nenhuma'}`);

  const newMonth: MonthData = {
    id: getMonthId(month, year),
    month,
    year,
    salary: previous ? previous.salary : 0,
    extras: 0,
    expenses: []
  };

  if (previous) {
    previous.expenses.forEach(exp => {
      if (exp.type === 'fixed') {
        console.log(`[Storage] Herdando Fixa: ${exp.name}`);
        newMonth.expenses.push({
          ...exp,
          id: generateId(),
          paid: false,
          createdAt: Date.now()
        });
      } else if (exp.type === 'installment') {
        const current = (exp.currentInstallment || 0) + 1;
        const total = exp.totalInstallments || 0;

        if (current <= total) {
          console.log(`[Storage] Herdando Parcela: ${exp.name} (${current}/${total})`);
          newMonth.expenses.push({
            ...exp,
            id: generateId(),
            currentInstallment: current,
            paid: false,
            createdAt: Date.now()
          });
        }
      }
    });
  }

  return newMonth;
};
