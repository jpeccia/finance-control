import {
  Utensils,
  Car,
  HeartPulse,
  Gamepad2,
  ShoppingBag,
  Home,
  GraduationCap,
  Zap,
  MoreHorizontal
} from 'lucide-react-native';
import { Category } from './types';

export const CATEGORIES: Category[] = [
  { id: 'moradia', label: 'Moradia', icon: Home, color: '#6366f1' }, // indigo-500
  { id: 'alimentacao', label: 'Alimentação', icon: Utensils, color: '#f97316' }, // orange-500
  { id: 'transporte', label: 'Transporte', icon: Car, color: '#3b82f6' }, // blue-500
  { id: 'saude', label: 'Saúde', icon: HeartPulse, color: '#f43f5e' }, // rose-500
  { id: 'lazer', label: 'Lazer', icon: Gamepad2, color: '#8b5cf6' }, // violet-500
  { id: 'compras', label: 'Compras', icon: ShoppingBag, color: '#d946ef' }, // fuchsia-500
  { id: 'educacao', label: 'Educação', icon: GraduationCap, color: '#10b981' }, // emerald-500
  { id: 'contas', label: 'Assinaturas', icon: Zap, color: '#06b6d4' }, // cyan-500
  { id: 'outros', label: 'Outros', icon: MoreHorizontal, color: '#94a3b8' }, // slate-400
];

export const STORAGE_KEY = 'financely_data_v1';
