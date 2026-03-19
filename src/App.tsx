import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  FlatList,
  SafeAreaView,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Dimensions
} from 'react-native';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  TrendingUp,
  TrendingDown,
  Wallet,
  Calendar as CalendarIcon,
  X
} from 'lucide-react-native';
import { format, addMonths, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import tw from 'twrnc';

import { Expense, MonthData, ExpenseType } from './types';
import { CATEGORIES } from './constants';
import {
  getStorageData,
  saveStorageData,
  getMonthId,
  findPreviousMonthData,
  createNewMonthFromPrevious
} from './utils/storage';

const { width } = Dimensions.get('window');

// Simple UUID fallback for RN
const generateId = () => Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

export default function App() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [allMonthsData, setAllMonthsData] = useState<MonthData[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSalaryModalOpen, setIsSalaryModalOpen] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Form states for new expense
  const [newName, setNewName] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newType, setNewType] = useState<ExpenseType>('unique');
  const [newCategory, setNewCategory] = useState(CATEGORIES[0].id);
  const [newCurrentInstallment, setNewCurrentInstallment] = useState('1');
  const [newTotalInstallments, setNewTotalInstallments] = useState('2');

  // Form states for salary/extras
  const [tempSalary, setTempSalary] = useState('');
  const [tempExtras, setTempExtras] = useState('');

  // Load data on mount
  useEffect(() => {
    const load = async () => {
      const data = await getStorageData();
      setAllMonthsData(data);
      setIsLoaded(true);
    };
    load();
  }, []);

  // 1. Source of Truth: Current Month Data (strict lookup)
  const currentMonthData = useMemo(() => {
    if (!isLoaded) return null;
    const id = getMonthId(currentDate.getMonth(), currentDate.getFullYear());
    return allMonthsData.find(m => m.id === id) || null;
  }, [currentDate, allMonthsData, isLoaded]);

  // 2. Explicit Month Manager: Handles expansion when navigating
  useEffect(() => {
    if (!isLoaded) return;

    const month = currentDate.getMonth();
    const year = currentDate.getFullYear();
    const id = getMonthId(month, year);

    // Check if we need to initialize this month
    if (!allMonthsData.some(m => m.id === id)) {
      console.log(`[Lifecycle] Mês ${id} não encontrado. Iniciando criação...`);

      const previous = findPreviousMonthData(month, year, allMonthsData);
      const newMonth = createNewMonthFromPrevious(month, year, previous);

      console.log(`[Lifecycle] Novo mês ${id} preparado com ${newMonth.expenses.length} despesas.`);

      // Update state: this will trigger the persistence useEffect
      setAllMonthsData(prev => {
        if (prev.some(m => m.id === id)) return prev;
        return [...prev, newMonth];
      });
    }
  }, [currentDate, allMonthsData, isLoaded]);

  // 3. Persistence: Keep storage in sync with allMonthsData
  useEffect(() => {
    if (isLoaded) {
      console.log(`[Lifecycle] Sincronizando ${allMonthsData.length} meses com o Storage...`);
      saveStorageData(allMonthsData);
    }
  }, [allMonthsData, isLoaded]);

  const updateCurrentMonth = (updates: Partial<MonthData>) => {
    if (!currentMonthData) return;
    setAllMonthsData(prev => prev.map(m =>
      m.id === currentMonthData.id ? { ...m, ...updates } : m
    ));
  };

  const handleAddExpense = () => {
    if (!newName || !newValue || !currentMonthData) return;

    const expenseValue = parseFloat(newValue.replace(',', '.')) || 0;
    const newExpenseBase: Omit<Expense, 'id'> = {
      name: newName,
      value: expenseValue,
      type: newType,
      category: newCategory,
      paid: false,
      createdAt: Date.now(),
    };

    setAllMonthsData(prev => {
      let updatedMonths = [...prev];
      const currentMonthId = currentMonthData.id;

      // 1. Add to current month
      updatedMonths = updatedMonths.map(m => {
        if (m.id === currentMonthId) {
          const currentExpense: Expense = {
            ...newExpenseBase,
            id: generateId(),
            ...(newType === 'installment' && {
              currentInstallment: parseInt(newCurrentInstallment),
              totalInstallments: parseInt(newTotalInstallments)
            })
          } as Expense;

          return {
            ...m,
            expenses: [currentExpense, ...m.expenses]
          };
        }
        return m;
      });

      // 2. Proactive Propagation: If Fixed or Installment, add to FUTURE months
      if (newType === 'fixed' || newType === 'installment') {
        console.log(`[Propagation] Propagando despesa ${newType}: ${newName}`);

        let targetMonth = currentDate.getMonth();
        let targetYear = currentDate.getFullYear();

        // Propagate for the next 12 months (or until installments end)
        const monthsToPropagate = newType === 'fixed' ? 12 : (parseInt(newTotalInstallments) - parseInt(newCurrentInstallment));

        for (let i = 1; i <= monthsToPropagate; i++) {
          const nextDate = addMonths(new Date(targetYear, targetMonth), i);
          const nextMonth = nextDate.getMonth();
          const nextYear = nextDate.getFullYear();
          const nextId = getMonthId(nextMonth, nextYear);

          const existingIndex = updatedMonths.findIndex(m => m.id === nextId);

          const nextExpense: Expense = {
            ...newExpenseBase,
            id: generateId(),
            ...(newType === 'installment' && {
              currentInstallment: parseInt(newCurrentInstallment) + i,
              totalInstallments: parseInt(newTotalInstallments)
            })
          } as Expense;

          if (existingIndex >= 0) {
            // Add to existing month
            updatedMonths[existingIndex] = {
              ...updatedMonths[existingIndex],
              expenses: [nextExpense, ...updatedMonths[existingIndex].expenses]
            };
          } else {
            // Create new month if it didn't exist
            // This is safe because we use findPreviousMonthData which would find the month we just updated in the previous iteration
            const prevForNew = findPreviousMonthData(nextMonth, nextYear, updatedMonths);
            const newMonthObj = createNewMonthFromPrevious(nextMonth, nextYear, prevForNew);
            // newMonthObj already contains inherited expenses, but we specifically add THIS new one too if it wasn't already there
            if (!newMonthObj.expenses.some(e => e.name === nextExpense.name && e.type === nextExpense.type)) {
              newMonthObj.expenses.push(nextExpense);
            }
            updatedMonths.push(newMonthObj);
          }
        }
      }

      return updatedMonths;
    });

    setNewName('');
    setNewValue('');
    setNewType('unique');
    setIsAddModalOpen(false);
  };

  const handleDeleteExpense = (id: string) => {
    if (!currentMonthData) return;

    const expenseToDelete = currentMonthData.expenses.find(e => e.id === id);
    if (!expenseToDelete) return;

    setAllMonthsData(prev => {
      let updated = [...prev];

      // 1. Remove from current month
      updated = updated.map(m => {
        if (m.id === currentMonthData.id) {
          return {
            ...m,
            expenses: m.expenses.filter(e => e.id !== id)
          };
        }
        return m;
      });

      // 2. If it's recurring, remove future occurrences by NAME and TYPE
      if (expenseToDelete.type === 'fixed' || expenseToDelete.type === 'installment') {
        const currentMonthIdx = currentDate.getMonth();
        const currentYearIdx = currentDate.getFullYear();

        updated = updated.map(m => {
          if (m.year > currentYearIdx || (m.year === currentYearIdx && m.month > currentMonthIdx)) {
            return {
              ...m,
              expenses: m.expenses.filter(e => e.name !== expenseToDelete.name || e.type !== expenseToDelete.type)
            };
          }
          return m;
        });
      }

      return updated;
    });
  };

  const togglePaid = (id: string) => {
    if (!currentMonthData) return;
    updateCurrentMonth({
      expenses: currentMonthData.expenses.map(e =>
        e.id === id ? { ...e, paid: !e.paid } : e
      )
    });
  };

  const handleUpdateSalary = () => {
    if (!currentMonthData) return;
    const salary = parseFloat(tempSalary.replace(',', '.')) || 0;
    const extras = parseFloat(tempExtras.replace(',', '.')) || 0;

    setAllMonthsData(prev => {
      const currentMonthId = currentMonthData.id;
      const exists = prev.some(m => m.id === currentMonthId);

      let updated;
      if (!exists) {
        updated = [...prev, { ...currentMonthData, salary, extras }];
      } else {
        updated = prev.map(m => {
          if (m.id === currentMonthId) {
            return { ...m, salary, extras };
          }
          const mDate = new Date(m.year, m.month);
          const currDate = new Date(currentMonthData.year, currentMonthData.month);
          if (mDate > currDate) {
            return { ...m, salary };
          }
          return m;
        });
      }
      return updated;
    });

    setIsSalaryModalOpen(false);
  };

  if (!isLoaded || !currentMonthData) {
    return (
      <View style={tw`flex-1 items-center justify-center bg-slate-950`}>
        <Text style={tw`text-slate-500 font-bold`}>Carregando...</Text>
      </View>
    );
  }

  const totalIncome = currentMonthData.salary + currentMonthData.extras;
  const totalExpenses = currentMonthData.expenses.reduce((acc, curr) => acc + curr.value, 0);
  const paidExpenses = currentMonthData.expenses.filter(e => e.paid).reduce((acc, curr) => acc + curr.value, 0);
  const currentBalance = totalIncome - paidExpenses;
  const finalBalance = totalIncome - totalExpenses;

  const filteredExpenses = filterCategory
    ? currentMonthData.expenses.filter(e => e.category === filterCategory)
    : currentMonthData.expenses;

  const nextMonth = () => setCurrentDate(prev => addMonths(prev, 1));
  const prevMonth = () => setCurrentDate(prev => subMonths(prev, 1));

  return (
    <SafeAreaView style={tw`flex-1 bg-slate-950`}>
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <View style={tw`px-6 py-6 flex-row items-center justify-between`}>
        <TouchableOpacity onPress={prevMonth} style={tw`w-10 h-10 items-center justify-center rounded-xl bg-white/5 border border-white/10`}>
          <ChevronLeft size={20} color="#fff" />
        </TouchableOpacity>
        <View style={tw`items-center`}>
          <Text style={tw`text-lg font-black capitalize text-white tracking-tight`}>
            {format(currentDate, 'MMMM yyyy', { locale: ptBR })}
          </Text>
          <View style={tw`flex-row items-center gap-1.5 mt-0.5`}>
            <View style={tw`w-1.5 h-1.5 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.8)]`} />
            <Text style={tw`text-[10px] uppercase tracking-widest text-slate-500 font-black`}>Dashboard</Text>
          </View>
        </View>
        <TouchableOpacity onPress={nextMonth} style={tw`w-10 h-10 items-center justify-center rounded-xl bg-white/5 border border-white/10`}>
          <ChevronRight size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView style={tw`flex-1`} contentContainerStyle={tw`px-6 pt-2 pb-32`} showsVerticalScrollIndicator={false}>
        {/* Balance Card - Premium Design */}
        <View style={tw`rounded-[32px] p-8 mb-8 relative overflow-hidden bg-indigo-600 shadow-2xl`}>
          <View
            style={[
              tw`absolute top-[-50px] right-[-50px] w-64 h-64 rounded-full bg-purple-500/30`,
              { transform: [{ scale: 1.5 }] }
            ]}
          />

          <View style={tw`relative z-10`}>
            <View style={tw`flex-row items-center justify-between mt-1`}>
              <Text style={tw`text-4xl font-black text-white tracking-tighter`}>
                R$ {currentBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </Text>

              <TouchableOpacity
                onPress={() => {
                  setTempSalary((currentMonthData.salary || 0).toString());
                  setTempExtras((currentMonthData.extras || 0).toString());
                  setIsSalaryModalOpen(true);
                }}
                style={tw`w-12 h-12 bg-white/20 rounded-2xl items-center justify-center border border-white/10`}
              >
                <Wallet size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={tw`flex-row items-center gap-2 mt-4`}>
              <View style={tw`px-2.5 py-1 rounded-full bg-white/20 border border-white/10`}>
                <Text style={tw`text-[10px] text-white font-black uppercase`}>
                  Final: R$ {finalBalance.toLocaleString('pt-BR')}
                </Text>
              </View>
            </View>

            <View style={tw`flex-row gap-6 mt-8 pt-6 border-t border-white/10`}>
              <View>
                <Text style={tw`text-[10px] text-white/60 uppercase font-black mb-1`}>Renda</Text>
                <View style={tw`flex-row items-center gap-1.5`}>
                  <TrendingUp size={14} color="#34d399" />
                  <Text style={tw`text-lg font-black text-white`}>R$ {totalIncome.toLocaleString('pt-BR')}</Text>
                </View>
              </View>
              <View>
                <Text style={tw`text-[10px] text-white/60 uppercase font-black mb-1`}>Gastos</Text>
                <View style={tw`flex-row items-center gap-1.5`}>
                  <TrendingDown size={14} color="#f87171" />
                  <Text style={tw`text-lg font-black text-white`}>R$ {totalExpenses.toLocaleString('pt-BR')}</Text>
                </View>
              </View>
            </View>
          </View>

        </View>

        {/* Progress Bar Container */}
        <View style={tw`bg-white/5 border border-white/10 rounded-3xl p-5 mb-8`}>
          <View style={tw`flex-row justify-between mb-3`}>
            <Text style={tw`text-[10px] font-black uppercase text-slate-500 tracking-widest`}>Progresso de Pagamento</Text>
            <Text style={tw`text-[10px] font-black text-indigo-400`}>
              {totalExpenses > 0 ? Math.round((paidExpenses / totalExpenses) * 100) : 0}% COMPLETADO
            </Text>
          </View>
          <View style={tw`h-2 bg-white/5 rounded-full overflow-hidden`}>
            <View
              style={[
                tw`h-full bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]`,
                { width: `${totalExpenses > 0 ? (paidExpenses / totalExpenses) * 100 : 0}%` }
              ]}
            />
          </View>
        </View>

        {/* Categories Horizontal - Premium Scroll */}
        <View style={tw`mb-8`}>
          <Text style={tw`text-[10px] font-black uppercase text-slate-500 tracking-widest mb-4 px-1`}>Categorias</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tw`flex-row`}>
            <TouchableOpacity
              onPress={() => setFilterCategory(null)}
              style={tw`px-6 py-3 rounded-2xl mr-3 ${!filterCategory ? 'bg-indigo-500 shadow-[0_8px_16px_rgba(99,102,241,0.3)]' : 'bg-white/5 border border-white/10'}`}
            >
              <Text style={tw`text-xs font-black ${!filterCategory ? 'text-white' : 'text-slate-400'}`}>Tudo</Text>
            </TouchableOpacity>
            {CATEGORIES.map(cat => (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setFilterCategory(cat.id === filterCategory ? null : cat.id)}
                style={tw`px-5 py-3 rounded-2xl mr-3 flex-row items-center gap-2.5 ${filterCategory === cat.id ? 'bg-indigo-500 shadow-[0_8px_16px_rgba(99,102,241,0.3)]' : 'bg-white/5 border border-white/10'}`}
              >
                <cat.icon size={16} color={filterCategory === cat.id ? '#fff' : cat.color} />
                <Text style={tw`text-xs font-black ${filterCategory === cat.id ? 'text-white' : 'text-slate-400'}`}>{cat.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Expenses List */}
        <View style={tw`flex-row items-center justify-between mb-5 px-1`}>
          <Text style={tw`text-[10px] font-black text-slate-500 uppercase tracking-widest`}>Suas Despesas</Text>
          <View style={tw`px-2 py-0.5 rounded-md bg-white/5`}>
            <Text style={tw`text-[10px] font-bold text-slate-500`}>{filteredExpenses.length} ITENS</Text>
          </View>
        </View>

        {filteredExpenses.length === 0 ? (
          <View style={tw`py-16 items-center justify-center bg-white/2 rounded-[32px] border border-dashed border-white/10`}>
            <CalendarIcon size={48} color="#334155" style={tw`mb-3`} />
            <Text style={tw`text-sm font-bold text-slate-600`}>Nada por aqui ainda</Text>
          </View>
        ) : (
          filteredExpenses.map((expense) => {
            const category = CATEGORIES.find(c => c.id === expense.category) || CATEGORIES[CATEGORIES.length - 1];
            const canBePaid = expense.type === 'fixed' || expense.type === 'installment';

            return (
              <View
                key={expense.id}
                style={tw`bg-white/5 rounded-3xl p-5 flex-row items-center gap-4 border border-white/5 mb-4 ${expense.paid ? 'opacity-40' : ''}`}
              >
                <View style={[tw`w-14 h-14 rounded-2xl items-center justify-center`, { backgroundColor: `${category.color}20`, borderWith: 1, borderColor: `${category.color}40` }]}>
                  <category.icon size={24} color={category.color} />
                </View>

                <View style={tw`flex-1`}>
                  <Text style={tw`text-base font-black text-white tracking-tight`}>{expense.name}</Text>
                  <View style={tw`flex-row items-center gap-2 mt-1`}>
                    <View style={tw`px-1.5 py-0.5 rounded bg-white/5 border border-white/5`}>
                      <Text style={tw`text-[9px] font-black uppercase text-slate-500 tracking-tighter`}>
                        {expense.type === 'fixed' ? 'Fixo' :
                          expense.type === 'unique' ? 'Único' :
                            `${expense.currentInstallment}/${expense.totalInstallments}`}
                      </Text>
                    </View>
                    <Text style={tw`text-[10px] font-bold text-slate-600`}>• {category.label}</Text>
                  </View>
                </View>

                <View style={tw`items-end gap-3`}>
                  <Text style={tw`text-lg font-black text-white tabular-nums`}>
                    {expense.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </Text>
                  <View style={tw`flex-row items-center gap-2`}>
                    {canBePaid && (
                      <TouchableOpacity
                        onPress={() => togglePaid(expense.id)}
                        style={tw`w-9 h-9 items-center justify-center rounded-xl ${expense.paid ? 'bg-emerald-500/20' : 'bg-white/5'}`}
                      >
                        {expense.paid ? (
                          <CheckCircle2 size={20} color="#10b981" />
                        ) : (
                          <Circle size={20} color="#475569" />
                        )}
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => handleDeleteExpense(expense.id)}
                      style={tw`w-9 h-9 items-center justify-center rounded-xl bg-red-500/10`}
                    >
                      <Trash2 size={18} color="#f87171" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Floating Action Button - Glass Style */}
      <View style={tw`absolute bottom-10 left-0 right-0 items-center`}>
        <TouchableOpacity
          onPress={() => setIsAddModalOpen(true)}
          style={tw`w-16 h-16 bg-indigo-500 rounded-2xl shadow-[0_20px_40px_rgba(99,102,241,0.4)] items-center justify-center border border-indigo-400`}
        >
          <Plus size={32} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Salary Modal - New Dark Style */}
      <Modal visible={isSalaryModalOpen} transparent animationType="slide">
        <View style={tw`flex-1 justify-end bg-black/60`}>
          <TouchableOpacity style={tw`flex-1`} onPress={() => setIsSalaryModalOpen(false)} />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={tw`bg-slate-900 rounded-t-[40px] p-8 border-t border-white/10`}>
              <View style={tw`w-12 h-1.5 bg-slate-800 rounded-full mx-auto mb-8`} />
              <Text style={tw`text-2xl font-black mb-8 text-white tracking-tight`}>Configurar Renda</Text>

              <View style={tw`gap-6`}>
                <View>
                  <Text style={tw`text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 ml-1`}>Salário Líquido Mensal</Text>
                  <TextInput
                    keyboardType="numeric"
                    value={tempSalary}
                    onChangeText={setTempSalary}
                    placeholder="0,00"
                    placeholderTextColor="#475569"
                    style={tw`bg-white/5 border border-white/5 rounded-2xl p-5 font-black text-xl text-white`}
                  />
                </View>
                <View>
                  <Text style={tw`text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 ml-1`}>Extras (Apenas este mês)</Text>
                  <TextInput
                    keyboardType="numeric"
                    value={tempExtras}
                    onChangeText={setTempExtras}
                    placeholder="0,00"
                    placeholderTextColor="#475569"
                    style={tw`bg-white/5 border border-white/5 rounded-2xl p-5 font-black text-xl text-white`}
                  />
                </View>
                <TouchableOpacity
                  onPress={handleUpdateSalary}
                  style={tw`bg-indigo-500 py-5 rounded-2xl mt-4 items-center shadow-lg`}
                >
                  <Text style={tw`text-white font-black text-base uppercase tracking-widest`}>Confirmar Agora</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Add Expense Modal - New Dark Style */}
      <Modal visible={isAddModalOpen} transparent animationType="slide">
        <View style={tw`flex-1 justify-end bg-black/60`}>
          <TouchableOpacity style={tw`flex-1`} onPress={() => setIsAddModalOpen(false)} />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={tw`bg-slate-900 rounded-t-[40px] p-8 max-h-[90%] border-t border-white/10`}>
              <View style={tw`w-12 h-1.5 bg-slate-800 rounded-full mx-auto mb-8`} />
              <View style={tw`flex-row justify-between items-center mb-10`}>
                <Text style={tw`text-2xl font-black text-white tracking-tight`}>Nova Despesa</Text>
                <TouchableOpacity onPress={() => setIsAddModalOpen(false)} style={tw`p-2.5 bg-white/5 rounded-xl border border-white/5`}>
                  <X size={20} color="#94a3b8" />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={tw`gap-8 pb-10`}>
                  <View>
                    <Text style={tw`text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 ml-1`}>O que você comprou?</Text>
                    <TextInput
                      value={newName}
                      onChangeText={setNewName}
                      placeholder="Ex: Almoço, Netflix..."
                      placeholderTextColor="#475569"
                      style={tw`bg-white/5 border border-white/5 rounded-2xl p-5 font-bold text-white`}
                    />
                  </View>

                  <View>
                    <Text style={tw`text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 ml-1`}>Qual o valor?</Text>
                    <TextInput
                      keyboardType="numeric"
                      value={newValue}
                      onChangeText={setNewValue}
                      placeholder="0,00"
                      placeholderTextColor="#475569"
                      style={tw`bg-white/5 border border-white/5 rounded-2xl p-5 font-black text-3xl text-white`}
                    />
                  </View>

                  <View>
                    <Text style={tw`text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 ml-1`}>Tipo de Despesa</Text>
                    <View style={tw`flex-row gap-3`}>
                      {(['unique', 'fixed', 'installment'] as ExpenseType[]).map((type) => (
                        <TouchableOpacity
                          key={type}
                          onPress={() => setNewType(type)}
                          style={tw`flex-1 py-4 rounded-2xl items-center border ${newType === type ? 'bg-indigo-500 border-indigo-400' : 'bg-white/5 border-white/5'}`}
                        >
                          <Text style={tw`text-[9px] font-black uppercase tracking-widest ${newType === type ? 'text-white' : 'text-slate-500'}`}>
                            {type === 'unique' ? 'Único' : type === 'fixed' ? 'Fixo' : 'Parcelado'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {newType === 'installment' && (
                    <View style={tw`flex-row gap-4`}>
                      <View style={tw`flex-1`}>
                        <Text style={tw`text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 ml-1`}>Parcela Atual</Text>
                        <TextInput
                          keyboardType="numeric"
                          value={newCurrentInstallment}
                          onChangeText={setNewCurrentInstallment}
                          style={tw`bg-white/5 border border-white/5 rounded-2xl p-5 font-black text-white`}
                        />
                      </View>
                      <View style={tw`flex-1`}>
                        <Text style={tw`text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 ml-1`}>Total Parcelas</Text>
                        <TextInput
                          keyboardType="numeric"
                          value={newTotalInstallments}
                          onChangeText={setNewTotalInstallments}
                          style={tw`bg-white/5 border border-white/5 rounded-2xl p-5 font-black text-white`}
                        />
                      </View>
                    </View>
                  )}

                  <View>
                    <Text style={tw`text-[10px] font-black uppercase tracking-widest text-slate-500 mb-4 ml-1`}>Escolha uma Categoria</Text>
                    <View style={tw`flex-row flex-wrap gap-3`}>
                      {CATEGORIES.map((cat) => (
                        <TouchableOpacity
                          key={cat.id}
                          onPress={() => setNewCategory(cat.id)}
                          style={[
                            tw`p-4 rounded-2xl items-center gap-2 border`,
                            { width: (width - 64 - 24) / 3 },
                            newCategory === cat.id ? tw`bg-indigo-500 border-indigo-400` : tw`bg-white/5 border-white/5`
                          ]}
                        >
                          <cat.icon size={20} color={newCategory === cat.id ? '#fff' : cat.color} />
                          <Text style={tw`text-[9px] font-black uppercase text-center ${newCategory === cat.id ? 'text-white' : 'text-slate-500'}`}>{cat.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={handleAddExpense}
                    style={tw`bg-indigo-500 py-6 rounded-2xl mt-6 items-center shadow-2xl`}
                  >
                    <Text style={tw`text-white font-black text-base uppercase tracking-widest`}>Salvar Despesa</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
