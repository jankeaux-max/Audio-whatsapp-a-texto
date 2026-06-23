import React, { useState } from "react";
import { Plus, Trash2, Edit2, Check, X, FileSpreadsheet, DollarSign, ListPlus } from "lucide-react";
import { PaymentItem } from "../types";
import { motion, AnimatePresence } from "motion/react";

interface EditablePaymentTableProps {
  payments: PaymentItem[];
  onChange: (updatedPayments: PaymentItem[]) => void;
}

export default function EditablePaymentTable({ payments, onChange }: EditablePaymentTableProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<PaymentItem>>({});

  // Calculations
  const grandTotal = payments.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

  const startEdit = (item: PaymentItem) => {
    setEditingId(item.id);
    setEditForm({ ...item });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm({});
  };

  const saveEdit = () => {
    if (!editingId) return;
    
    const updated = payments.map((item) => {
      if (item.id === editingId) {
        return {
          ...item,
          client: editForm.client || "Cliente",
          value: Number(editForm.value) || 0,
          observation: editForm.observation || "Sin observación",
        };
      }
      return item;
    });

    onChange(updated);
    setEditingId(null);
    setEditForm({});
  };

  const deleteItem = (id: string) => {
    const updated = payments.filter((item) => item.id !== id);
    onChange(updated);
    if (editingId === id) {
      cancelEdit();
    }
  };

  const addItem = () => {
    const newItem: PaymentItem = {
      id: Math.random().toString(36).substring(2, 9),
      client: `Cliente ${payments.length + 1}`,
      value: 0,
      observation: "No especificada"
    };
    
    const updated = [...payments, newItem];
    onChange(updated);
    
    // Automatically trigger edit on the newly added item
    startEdit(newItem);
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(val);
  };

  return (
    <div className="bg-white border border-slate-100 rounded-2xl p-5 md:p-6 shadow-sm flex flex-col gap-5 w-full" id="payment-table-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            Tabla de Pagos Extraída
          </h2>
          <p className="text-xs text-slate-400 mt-1">Revisa, edita o complementa la información antes de exportarla</p>
        </div>
        <button
          type="button"
          onClick={addItem}
          id="btn-add-row"
          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors text-xs font-semibold rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Agregar Fila
        </button>
      </div>

      <div className="overflow-x-auto border border-slate-100 rounded-xl" id="table-wrapper">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Observación / Medio de Pago</th>
              <th className="px-4 py-3 text-center w-24">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm text-slate-600">
            {payments.length === 0 ? (
              <tr id="empty-table-row">
                <td colSpan={4} className="px-4 py-12 text-center text-slate-400 text-xs">
                  <div className="flex flex-col items-center gap-2">
                    <ListPlus className="w-8 h-8 text-slate-300" />
                    <span>No hay datos cargados todavía. Sube un audio, graba voz o pega texto para generar el listado.</span>
                  </div>
                </td>
              </tr>
            ) : (
              <AnimatePresence initial={false}>
                {payments.map((item) => {
                  const isEditing = editingId === item.id;
                  return (
                    <motion.tr 
                      key={item.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="hover:bg-slate-50/50 transition-colors align-middle"
                    >
                      {/* Client cell */}
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editForm.client || ""}
                            onChange={(e) => setEditForm({ ...editForm, client: e.target.value })}
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1 text-xs focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                            placeholder="Nombre / ID del Cliente"
                          />
                        ) : (
                          item.client
                        )}
                      </td>

                      {/* Value cell */}
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-700">
                        {isEditing ? (
                          <div className="relative inline-block w-32">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                            <input
                              type="number"
                              value={editForm.value === 0 ? "" : editForm.value}
                              onChange={(e) => setEditForm({ ...editForm, value: Number(e.target.value) })}
                              className="w-full text-right border border-slate-300 rounded-lg pr-2.5 pl-5 py-1 text-xs focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                              placeholder="0"
                            />
                          </div>
                        ) : (
                          formatCurrency(item.value)
                        )}
                      </td>

                      {/* Observation cell */}
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editForm.observation || ""}
                            onChange={(e) => setEditForm({ ...editForm, observation: e.target.value })}
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1 text-xs focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                            placeholder="Ej: Transferencia Bancolombia"
                          />
                        ) : (
                          item.observation
                        )}
                      </td>

                      {/* Actions cell */}
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={saveEdit}
                                title="Guardar"
                                className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                title="Cancelar"
                                className="p-1 text-slate-400 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                title="Editar"
                                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteItem(item.id)}
                                title="Eliminar"
                                className="p-1 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            )}
          </tbody>
        </table>
      </div>

      {payments.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50 border border-slate-100 rounded-xl p-4 mt-1" id="table-summary-bar">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Resumen de Listado</span>
          <div className="flex items-center gap-6">
            <div className="text-right">
              <span className="text-[10px] text-slate-400 block font-medium">REGISTROS</span>
              <span className="text-sm font-bold text-slate-700">{payments.length}</span>
            </div>
            <div className="w-px h-8 bg-slate-200" />
            <div className="text-right flex items-center gap-2">
              <div>
                <span className="text-[10px] text-slate-400 block font-medium">VALOR TOTAL RECAUDADO</span>
                <span className="text-lg font-bold text-emerald-600 font-mono">{formatCurrency(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
