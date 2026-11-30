/**
 * useEscalas Hook
 *
 * Main data hook for escalas management.
 * Handles data fetching, CRUD operations, and state management.
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import { startOfWeek, format, parseISO } from 'date-fns';
import { useAuth } from '../../../contexts/AuthContext';
import { usePersistentState, usePersistentArray } from '../../../hooks/usePersistentState';
import { recalcularStatusEscalas } from '../../../services/statusAnalysisService';
import * as escalasService from '../services/escalasService';
import { applyFilters, useEscalaFilters, UseEscalaFiltersProps } from './useEscalaFilters';
import { calculateScorecardMetrics } from '../utils/escalasHoursUtils';
import { checkConflictingSchedules, checkTimeOverlap } from '../services/conflictDetectionService';
import type {
  EscalaMedica,
  Contrato,
  Usuario,
  UnidadeHospitalar,
  ItemContrato,
  ContratoItem,
  StatusEscala,
  ScorecardMetrics,
  ViewMode,
  AuxiliaryData,
  CsvPreviewRow,
  CsvValidationResult,
  CsvValidatedRow,
} from '../types/escalas.types';

// ============================================
// Hook Return Type
// ============================================

export interface UseEscalasReturn {
  // Data
  escalas: EscalaMedica[];
  escalasFiltradas: EscalaMedica[];
  auxiliaryData: AuxiliaryData;
  metrics: ScorecardMetrics;

  // View state
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  currentWeekStart: Date;
  setCurrentWeekStart: (date: Date | ((prev: Date) => Date)) => void;

  // Loading states
  loading: boolean;
  loadingUsuarios: boolean;
  recalculando: boolean;

  // Messages
  error: string;
  success: string;
  warning: string;
  setError: (error: string) => void;
  setSuccess: (success: string) => void;
  setWarning: (warning: string) => void;

  // Filter hook return
  filters: ReturnType<typeof useEscalaFilters>;

  // Data actions
  buscarEscalas: () => Promise<void>;
  loadUsuariosByContrato: (contratoId: string) => Promise<void>;
  loadItensContrato: (contratoId: string) => Promise<void>;

  // CRUD actions
  deleteEscala: (escala: EscalaMedica) => Promise<void>;
  updateEscalaStatus: (
    escalaId: number | string,
    status: StatusEscala,
    justificativa: string
  ) => Promise<void>;
  bulkUpdateStatus: (status: StatusEscala, justificativa: string) => Promise<number>;
  bulkUpdateStatusPagamento: (status_pagamento: 'Sim' | 'Não') => Promise<number>;
  recalcularStatus: () => Promise<void>;

  // Details dialog
  loadEscalaDetails: (escala: EscalaMedica) => Promise<{
    usuarioAlterouStatus: Usuario | null;
    acessosMedico: any[];
    produtividadeMedico: any | null;
    codigosMV: Record<string, string | null>;
  }>;

  // CSV Import
  validateCsvFile: (file: File, contratoId: string) => Promise<CsvValidationResult>;
  importCsvData: (
    previewData: CsvPreviewRow[],
    contratoId: string,
    itemContratoId: string
  ) => Promise<{ imported: number; skipped: number; errors: string[] }>;

  // Bulk selection
  selectedEscalas: Set<string>;
  setSelectedEscalas: React.Dispatch<React.SetStateAction<Set<string>>>;
  selectAll: () => void;
  deselectAll: () => void;
  toggleSelection: (escalaId: string) => void;
}

// ============================================
// Hook Implementation
// ============================================

export function useEscalas(): UseEscalasReturn {
  const { isAdminTerceiro, isAssistenteTerceiro, isTerceiro, userProfile, userContratoIds, isAdminAgirCorporativo, isAdminAgirPlanta } = useAuth();
  // Treat assistente-terceiro the same as admin-terceiro for data-access filtering (contract scope)
  const isAdminTerceiroEfetivo = isAdminTerceiro || isAssistenteTerceiro;

  // ============================================
  // Data State
  // ============================================

  const [escalas, setEscalas] = useState<EscalaMedica[]>([]);
  const [escalasFiltradas, setEscalasFiltradas] = useState<EscalaMedica[]>([]);

  // Auxiliary data (persisted)
  const [contratos, setContratos] = usePersistentArray<Contrato>('escalas_contratos');
  const [usuarios, setUsuarios] = usePersistentArray<Usuario>('escalas_usuarios');
  const [unidades, setUnidades] = usePersistentArray<UnidadeHospitalar>('escalas_unidades');
  const [itensContrato, setItensContrato] = usePersistentArray<ItemContrato>(
    'escalas_itensContrato'
  );
  const [todosItensContrato, setTodosItensContrato] = usePersistentArray<ItemContrato>(
    'escalas_todosItensContrato'
  );
  const [contratoItens, setContratoItens] = usePersistentArray<ContratoItem>(
    'escalas_contratoItens'
  );

  // ============================================
  // Loading & Message State
  // ============================================

  const [loading, setLoading] = useState(false);
  const [loadingUsuarios, setLoadingUsuarios] = useState(false);
  const [recalculando, setRecalculando] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [warning, setWarning] = useState('');

  // ============================================
  // View State
  // ============================================

  const [viewMode, setViewMode] = usePersistentState<ViewMode>('escalas_viewMode', 'calendar');
  const [currentWeekStart, setCurrentWeekStart] = usePersistentState<Date>(
    'escalas_currentWeekStartData',
    startOfWeek(new Date(), { weekStartsOn: 0 })
  );

  // ============================================
  // Bulk Selection State
  // ============================================

  const [selectedEscalas, setSelectedEscalas] = useState<Set<string>>(new Set());

  // ============================================
  // Filters Hook
  // ============================================

  const filterProps: UseEscalaFiltersProps = {
    escalas,
    contratos,
    unidades,
    todosItensContrato,
    contratoItens,
  };

  const filters = useEscalaFilters(filterProps);

  // ============================================
  // Apply Filters Effect
  // ============================================

  useEffect(() => {
    const filtered = applyFilters({
      escalas,
      filtroContrato: filters.filtroContrato,
      filtroItemContrato: filters.filtroItemContrato,
      filtroUnidade: filters.filtroUnidade,
      filtroNome: filters.filtroNome,
      filtroCpf: filters.filtroCpf,
      filtroStatus: filters.filtroStatus,
      filtroStatusPagamento: filters.filtroStatusPagamento,
      contratos,
      unidades,
    });
    setEscalasFiltradas(filtered);

    // Sync selection with filtered results - remove any selected items no longer visible
    const filteredIds = new Set(filtered.map((e) => e.id));
    setSelectedEscalas((prevSelected) => {
      const newSelected = new Set<string>();
      for (const id of prevSelected) {
        if (filteredIds.has(id)) {
          newSelected.add(id);
        }
      }
      // Only update if there's a change to avoid unnecessary re-renders
      if (newSelected.size !== prevSelected.size) {
        return newSelected;
      }
      return prevSelected;
    });
  }, [
    escalas,
    filters.filtroContrato,
    filters.filtroItemContrato,
    filters.filtroUnidade,
    filters.filtroNome,
    filters.filtroCpf,
    filters.filtroStatus,
    filters.filtroStatusPagamento,
    contratos,
    unidades,
  ]);

  // ============================================
  // Metrics Calculation
  // ============================================

  const metrics = useMemo<ScorecardMetrics>(() => {
    return calculateScorecardMetrics(escalasFiltradas, contratoItens);
  }, [escalasFiltradas, contratoItens]);

  // ============================================
  // Load Auxiliary Data
  // ============================================

  const loadAuxiliaryData = useCallback(async () => {
    try {
      const data = await escalasService.loadAuxiliaryData(userContratoIds, isAdminTerceiroEfetivo);
      setContratos(data.contratos);
      setUnidades(data.unidades);
      setTodosItensContrato(data.todosItensContrato);
      setContratoItens(data.contratoItens);
    } catch (err: any) {
      console.error('Erro ao carregar dados auxiliares:', err);
    }
  }, [
    userContratoIds,
    isAdminTerceiroEfetivo,
    setContratos,
    setUnidades,
    setTodosItensContrato,
    setContratoItens,
  ]);

  // Load on mount
  useEffect(() => {
    loadAuxiliaryData();
  }, [loadAuxiliaryData]);

  // Auto-reload escalas if filters are saved and search was previously performed
  useEffect(() => {
    if (
      filters.buscaRealizada &&
      filters.filtroDataInicio &&
      filters.filtroDataFim &&
      escalas.length === 0
    ) {
      console.log('🔄 Auto-reloading escalas data from saved filters...');
      buscarEscalas();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============================================
  // Fetch Escalas
  // ============================================

  const buscarEscalas = useCallback(async () => {
    if (!filters.filtroDataInicio || !filters.filtroDataFim) {
      setError(
        'Por favor, selecione uma data de início e uma data de fim para buscar as escalas.'
      );
      return;
    }

    if (filters.filtroDataInicio > filters.filtroDataFim) {
      setError('A data de início não pode ser maior que a data de fim.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setWarning('');

      // Resolve filtroUnidade (unit codes) → contrato IDs for server-side filtering
      let contratoIdsByUnidade: string[] | undefined;
      if (filters.filtroUnidade.length > 0) {
        const unidadeIds = unidades
          .filter((u) => filters.filtroUnidade.includes(u.codigo))
          .map((u) => u.id);
        contratoIdsByUnidade = contratos
          .filter((c) => c.unidade_hospitalar_id && unidadeIds.includes(c.unidade_hospitalar_id))
          .map((c) => c.id);
      }

      // Merge filtroContrato and contratoIdsByUnidade (intersection when both are set)
      let effectiveContratoIds: string[] | undefined;
      if (filters.filtroContrato.length > 0 && contratoIdsByUnidade) {
        effectiveContratoIds = filters.filtroContrato.filter((id) =>
          contratoIdsByUnidade!.includes(id)
        );
      } else if (filters.filtroContrato.length > 0) {
        effectiveContratoIds = filters.filtroContrato;
      } else {
        effectiveContratoIds = contratoIdsByUnidade;
      }

      const result = await escalasService.fetchEscalas({
        dataInicio: filters.filtroDataInicio,
        dataFim: filters.filtroDataFim,
        userContratoIds,
        userCpf: userProfile?.cpf,
        isAdminTerceiro: isAdminTerceiroEfetivo,
        isTerceiro,
        isAdminAgirCorporativo,
        isAdminAgirPlanta,
        filtroContratoIds: effectiveContratoIds,
        filtroItemContratoIds:
          filters.filtroItemContrato.length > 0 ? filters.filtroItemContrato : undefined,
        filtroStatus: filters.filtroStatus.length > 0 ? filters.filtroStatus : undefined,
        filtroStatusPagamento:
          filters.filtroStatusPagamento !== 'Todos' ? filters.filtroStatusPagamento : undefined,
      });

      setEscalas(result.escalas);

      // Show warning if limit was reached
      if (result.limitReached) {
        setWarning(
          'O período selecionado possui mais de 10.000 escalas. Por favor, utilize um intervalo de datas menor para visualizar todas as escalas.'
        );
      }

      // Only sync calendar view to start of search period on INITIAL search
      // (not on refreshes after delete/update operations)
      if (!filters.buscaRealizada && filters.filtroDataInicio) {
        setCurrentWeekStart(startOfWeek(filters.filtroDataInicio, { weekStartsOn: 0 }));
      }

      filters.setBuscaRealizada(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [
    filters.filtroDataInicio,
    filters.filtroDataFim,
    filters.filtroContrato,
    filters.filtroItemContrato,
    filters.filtroUnidade,
    filters.filtroStatus,
    filters.filtroStatusPagamento,
    filters.buscaRealizada,
    filters.setBuscaRealizada,
    contratos,
    unidades,
    userContratoIds,
    userProfile?.cpf,
    isAdminTerceiroEfetivo,
    isTerceiro,
    isAdminAgirCorporativo,
    isAdminAgirPlanta,
  ]);

  // ============================================
  // Load Users by Contract
  // ============================================

  const loadUsuariosByContrato = useCallback(
    async (contratoId: string) => {
      setLoadingUsuarios(true);
      try {
        const data = await escalasService.loadUsuariosByContrato(contratoId);
        setUsuarios(data);
      } catch (err: any) {
        console.error('Erro ao carregar usuários:', err);
        setError('Erro ao carregar médicos');
        setUsuarios([]);
      } finally {
        setLoadingUsuarios(false);
      }
    },
    [setUsuarios]
  );

  // ============================================
  // Load Items by Contract
  // ============================================

  const loadItensContrato = useCallback(
    async (contratoId: string) => {
      try {
        const data = await escalasService.loadItensContrato(contratoId);
        setItensContrato(data);
      } catch (err: any) {
        console.error('Erro ao carregar itens:', err);
        setItensContrato([]);
      }
    },
    [setItensContrato]
  );

  // ============================================
  // Delete Escala
  // ============================================

  const deleteEscala = useCallback(
    async (escala: EscalaMedica) => {
      try {
        await escalasService.deleteEscala(escala.id);
        setSuccess('Escala excluída com sucesso!');
        await buscarEscalas();
      } catch (err: any) {
        setError(err.message);
      }
    },
    [buscarEscalas]
  );

  // ============================================
  // Update Status
  // ============================================

  const updateEscalaStatus = useCallback(
    async (escalaId: number | string, status: StatusEscala, justificativa: string) => {
      try {
        await escalasService.updateEscalaStatus({
          id: String(escalaId),
          status,
          justificativa: justificativa.trim() || null,
          userId: userProfile?.id || null,
        });
      } catch (err: any) {
        throw err;
      }
    },
    [userProfile?.id]
  );

  // ============================================
  // Bulk Update Status
  // ============================================

  const bulkUpdateStatus = useCallback(
    async (status: StatusEscala, justificativa: string) => {
      try {
        setLoading(true);
        const ids = Array.from(selectedEscalas);
        const count = await escalasService.bulkUpdateStatus(
          ids,
          status,
          justificativa.trim() || null,
          userProfile?.id || null
        );
        setSelectedEscalas(new Set());
        return count;
      } catch (err: any) {
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [userProfile?.id, selectedEscalas]
  );

  // ============================================
  // Recalculate Status
  // ============================================

  const recalcularStatus = useCallback(async () => {
    try {
      setRecalculando(true);
      setError('');
      setSuccess('');

      const resultado = await recalcularStatusEscalas();

      if (resultado.success) {
        setSuccess(resultado.mensagem);
        await buscarEscalas();
      } else {
        setError(resultado.mensagem);
      }
    } catch (err: any) {
      setError(`Erro ao recalcular status: ${err.message}`);
    } finally {
      setRecalculando(false);
    }
  }, [buscarEscalas]);

  // ============================================
  // Bulk Update Status Pagamento
  // ============================================

  const bulkUpdateStatusPagamento = useCallback(
    async (status_pagamento: 'Sim' | 'Não') => {
      try {
        setLoading(true);
        let ids = Array.from(selectedEscalas);

        // When marking as paid, only allow "Aprovado" and "Aprovado com Glosa" escalas
        if (status_pagamento === 'Sim') {
          const qualifyingStatuses = new Set(['Aprovado', 'Aprovado com Glosa']);
          ids = ids.filter((id) => {
            const escala = escalas.find((e) => e.id === id);
            return escala && qualifyingStatuses.has(escala.status);
          });
        }

        if (ids.length === 0) return 0;

        const count = await escalasService.bulkUpdateStatusPagamento(
          ids,
          status_pagamento,
          userProfile?.id || null
        );
        setSelectedEscalas(new Set());
        return count;
      } catch (err: any) {
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [userProfile?.id, selectedEscalas, escalas]
  );

  // ============================================
  // Bulk Selection
  // ============================================

  const selectAll = useCallback(() => {
    // Only select escalas that can have status/payment changed (not paid or Excluída)
    // Reprovado can be selected only by admin-agir users
    const isAdminAgir = isAdminAgirCorporativo || isAdminAgirPlanta;
    const selectableEscalas = escalasFiltradas.filter((e) => {
      if (e.status_pagamento === 'Sim' || e.status === 'Excluída') return false;
      if (e.status === 'Reprovado' && !isAdminAgir) return false;
      return true;
    });
    setSelectedEscalas(new Set(selectableEscalas.map((e) => e.id)));
  }, [escalasFiltradas, isAdminAgirCorporativo, isAdminAgirPlanta]);

  const deselectAll = useCallback(() => {
    setSelectedEscalas(new Set());
  }, []);

  const toggleSelection = useCallback((escalaId: string) => {
    setSelectedEscalas((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(escalaId)) {
        newSet.delete(escalaId);
      } else {
        newSet.add(escalaId);
      }
      return newSet;
    });
  }, []);

  // ============================================
  // Load Escala Details
  // ============================================

  const loadEscalaDetails = useCallback(
    async (escala: EscalaMedica) => {
      let usuarioAlterouStatus: Usuario | null = null;
      let acessosMedico: any[] = [];
      let produtividadeMedico: any | null = null;
      let codigosMV: Record<string, string | null> = {};

      try {
        // Load user who changed status
        if (escala.status_alterado_por) {
          usuarioAlterouStatus = await escalasService.loadUsuarioById(escala.status_alterado_por);
        }

        if (escala.medicos.length > 0) {
          // Check if shift crosses midnight
          const isOvernight = escala.horario_saida < escala.horario_entrada;

          // Access logs use the first doctor's CPF
          acessosMedico = await escalasService.loadAcessosMedico(
            escala.medicos[0].cpf,
            escala.data_inicio,
            isOvernight
          );

          // Productivity aggregated for ALL doctors, with correct date & codigo_mv matching
          const result = await escalasService.loadProdutividadeMedico(
            escala.data_inicio,
            escala.medicos,
            isOvernight,
          );
          produtividadeMedico = result.produtividade;
          codigosMV = result.codigosMV;
        }
      } catch (err) {
        console.error('Error loading escala details:', err);
      }

      return {
        usuarioAlterouStatus,
        acessosMedico,
        produtividadeMedico,
        codigosMV,
      };
    },
    []
  );

  // ============================================
  // CSV Import
  // ============================================

  const validateCsvFile = useCallback(
    async (file: File, contratoId: string): Promise<CsvValidationResult> => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
          try {
            const Papa = (await import('papaparse')).default;
            const text = e.target?.result as string;
            const result = Papa.parse(text, { header: true, skipEmptyLines: true });

            if (result.errors.length > 0) {
              resolve({
                isValid: false,
                errors: result.errors.map((err) => `Linha ${err.row}: ${err.message}`),
                previewData: [],
                validatedRows: [],
                validCount: 0,
                invalidCount: 0,
              });
              return;
            }

            const rows = result.data as any[];
            const errors: string[] = [];
            const previewData: CsvPreviewRow[] = [];
            const validatedRows: CsvValidatedRow[] = [];

            // Load users for this contract to validate CPFs
            const usuariosContrato = await escalasService.loadUsuariosByContrato(contratoId);
            const cpfMap = new Map(usuariosContrato.map((u) => [u.cpf.replace(/\D/g, ''), u]));

            // Track validated rows for internal conflict detection
            const validRowsForConflictCheck: CsvValidatedRow[] = [];

            for (let i = 0; i < rows.length; i++) {
              const row = rows[i];
              const rowNum = i + 2; // Account for header row

              let rowError: string | undefined;
              let cpfLimpo = '';
              let usuario: Usuario | undefined;

              // Validate required fields
              if (!row.cpf) {
                rowError = `CPF é obrigatório`;
              } else if (!row.data_inicio) {
                rowError = `data_inicio é obrigatório`;
              } else if (!row.horario_entrada) {
                rowError = `horario_entrada é obrigatório`;
              } else if (!row.horario_saida) {
                rowError = `horario_saida é obrigatório`;
              } else {
                // Validate CPF exists in contract
                cpfLimpo = String(row.cpf).replace(/\D/g, '');
                usuario = cpfMap.get(cpfLimpo);
                if (!usuario) {
                  rowError = `CPF ${row.cpf} não encontrado no contrato`;
                } else {
                  // Validate date format
                  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
                  if (!dateRegex.test(row.data_inicio)) {
                    rowError = `data_inicio deve estar no formato YYYY-MM-DD`;
                  } else {
                    // Validate time format
                    const timeRegex = /^\d{2}:\d{2}(:\d{2})?$/;
                    if (!timeRegex.test(row.horario_entrada)) {
                      rowError = `horario_entrada deve estar no formato HH:MM`;
                    } else if (!timeRegex.test(row.horario_saida)) {
                      rowError = `horario_saida deve estar no formato HH:MM`;
                    }
                  }
                }
              }

              // If basic validation passed, check for conflicts
              if (!rowError && usuario) {
                const horarioEntrada = row.horario_entrada.substring(0, 5);
                const horarioSaida = row.horario_saida.substring(0, 5);

                // Check for internal conflict (within CSV)
                const internalConflict = validRowsForConflictCheck.find((prev) => {
                  if (prev.cpf !== cpfLimpo || prev.data_inicio !== row.data_inicio) {
                    return false;
                  }
                  return checkTimeOverlap(
                    horarioEntrada + ':00',
                    horarioSaida + ':00',
                    prev.horario_entrada + ':00',
                    prev.horario_saida + ':00'
                  );
                });

                if (internalConflict) {
                  const dataFormatada = format(parseISO(row.data_inicio), 'dd/MM/yyyy');
                  rowError = `Conflito no CSV: ${usuario.nome} já tem agendamento para ${dataFormatada} das ${internalConflict.horario_entrada} às ${internalConflict.horario_saida}`;
                } else {
                  // Check for database conflict
                  const dbConflict = await checkConflictingSchedules(
                    cpfLimpo,
                    row.data_inicio,
                    horarioEntrada + ':00',
                    horarioSaida + ':00'
                  );

                  if (dbConflict.hasConflict) {
                    rowError = dbConflict.conflictDetails || 'Conflito de horário com escala existente';
                  }
                }
              }

              // Create validated row
              const validatedRow: CsvValidatedRow = {
                lineNumber: rowNum,
                cpf: cpfLimpo || String(row.cpf || '').replace(/\D/g, ''),
                nome: usuario?.nome || '-',
                data_inicio: row.data_inicio || '',
                horario_entrada: row.horario_entrada?.substring(0, 5) || '',
                horario_saida: row.horario_saida?.substring(0, 5) || '',
                isValid: !rowError,
                error: rowError,
              };

              validatedRows.push(validatedRow);

              if (rowError) {
                errors.push(`Linha ${rowNum}: ${rowError}`);
              } else {
                previewData.push({
                  cpf: cpfLimpo,
                  nome: usuario!.nome,
                  data_inicio: row.data_inicio,
                  horario_entrada: row.horario_entrada.substring(0, 5),
                  horario_saida: row.horario_saida.substring(0, 5),
                });
                validRowsForConflictCheck.push(validatedRow);
              }
            }

            const validCount = validatedRows.filter((r) => r.isValid).length;
            const invalidCount = validatedRows.filter((r) => !r.isValid).length;

            resolve({
              isValid: errors.length === 0,
              errors,
              previewData,
              validatedRows,
              validCount,
              invalidCount,
            });
          } catch (err: any) {
            reject(err);
          }
        };
        reader.onerror = () => reject(new Error('Erro ao ler arquivo'));
        reader.readAsText(file);
      });
    },
    []
  );

  const importCsvData = useCallback(
    async (previewData: CsvPreviewRow[], contratoId: string, itemContratoId: string) => {
      try {
        setLoading(true);

        // CRITICAL: Final validation before import - NEVER allow conflicts
        const conflictErrors: string[] = [];
        const validatedRows: CsvPreviewRow[] = [];
        const alreadyValidated: CsvPreviewRow[] = []; // Track for internal conflict check

        for (const row of previewData) {
          const horarioEntrada = row.horario_entrada + ':00';
          const horarioSaida = row.horario_saida + ':00';

          // Check internal conflict (within this batch)
          const internalConflict = alreadyValidated.find((prev) => {
            if (prev.cpf !== row.cpf || prev.data_inicio !== row.data_inicio) {
              return false;
            }
            return checkTimeOverlap(
              horarioEntrada,
              horarioSaida,
              prev.horario_entrada + ':00',
              prev.horario_saida + ':00'
            );
          });

          if (internalConflict) {
            conflictErrors.push(
              `${row.nome} (${row.cpf}) - ${row.data_inicio}: conflito interno com ${internalConflict.horario_entrada}-${internalConflict.horario_saida}`
            );
            continue;
          }

          // Check database conflict
          const dbConflict = await checkConflictingSchedules(
            row.cpf,
            row.data_inicio,
            horarioEntrada,
            horarioSaida
          );

          if (dbConflict.hasConflict) {
            conflictErrors.push(
              `${row.nome} (${row.cpf}) - ${row.data_inicio}: ${dbConflict.conflictDetails || 'conflito com escala existente'}`
            );
            continue;
          }

          // No conflicts - safe to import
          validatedRows.push(row);
          alreadyValidated.push(row);
        }

        // If ALL rows have conflicts, throw error
        if (validatedRows.length === 0) {
          throw new Error(
            `Nenhuma escala pode ser importada. Todos os registros apresentam conflitos:\n${conflictErrors.join('\n')}`
          );
        }

        // Create one escala per doctor per date/time combination
        // Each escala should have exactly ONE doctor
        const escalasToCreate: Array<{
          contrato_id: string;
          item_contrato_id: string;
          data_inicio: string;
          horario_entrada: string;
          horario_saida: string;
          medicos: Array<{ nome: string; cpf: string }>;
          observacoes: string | null;
          status: StatusEscala;
        }> = [];

        // Create one escala per row (one doctor per escala) - ONLY validated rows
        for (const row of validatedRows) {
          escalasToCreate.push({
            contrato_id: contratoId,
            item_contrato_id: itemContratoId,
            data_inicio: row.data_inicio,
            horario_entrada: row.horario_entrada + ':00',
            horario_saida: row.horario_saida + ':00',
            medicos: [{ nome: row.nome, cpf: row.cpf }], // ONE doctor per escala
            observacoes: null,
            status: 'Programado',
          });
        }

        await escalasService.createEscalas(escalasToCreate);

        // Return info about what was imported
        return {
          imported: validatedRows.length,
          skipped: conflictErrors.length,
          errors: conflictErrors,
        };
      } catch (err: any) {
        throw err;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // ============================================
  // Auxiliary Data Object
  // ============================================

  const auxiliaryData: AuxiliaryData = useMemo(
    () => ({
      contratos,
      usuarios,
      unidades,
      itensContrato,
      todosItensContrato,
      contratoItens,
    }),
    [contratos, usuarios, unidades, itensContrato, todosItensContrato, contratoItens]
  );

  // ============================================
  // Return
  // ============================================

  return {
    // Data
    escalas,
    escalasFiltradas,
    auxiliaryData,
    metrics,

    // View state
    viewMode,
    setViewMode,
    currentWeekStart,
    setCurrentWeekStart,

    // Loading states
    loading,
    loadingUsuarios,
    recalculando,

    // Messages
    error,
    success,
    warning,
    setError,
    setSuccess,
    setWarning,

    // Filter hook
    filters,

    // Data actions
    buscarEscalas,
    loadUsuariosByContrato,
    loadItensContrato,

    // CRUD actions
    deleteEscala,
    updateEscalaStatus,
    bulkUpdateStatus,
    bulkUpdateStatusPagamento,
    recalcularStatus,

    // Details dialog
    loadEscalaDetails,

    // CSV Import
    validateCsvFile,
    importCsvData,

    // Bulk selection
    selectedEscalas,
    setSelectedEscalas,
    selectAll,
    deselectAll,
    toggleSelection,
  };
}
