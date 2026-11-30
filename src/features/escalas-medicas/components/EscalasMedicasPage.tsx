/**
 * EscalasMedicasPage Component
 *
 * Main page component - thin orchestrator that composes
 * all the extracted hooks and components.
 *
 * This replaces the original 3000+ line monolithic component.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Box, Alert, Card, Typography, IconButton, Tooltip, Button } from '@mui/material';
import { CalendarViewWeek, ViewModule, ChevronLeft, ChevronRight } from '@mui/icons-material';
import { CalendarMonth } from '@mui/icons-material';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { ptBR } from 'date-fns/locale';
import { format, startOfWeek, endOfWeek, addWeeks, subWeeks } from 'date-fns';

// Hooks
import { useAuth } from '../../../contexts/AuthContext';
import { useEscalas } from '../hooks/useEscalas';
import { useEscalaForm } from '../hooks/useEscalaForm';

// Services
import { exportToCSV, exportToPDF } from '../services/escalasExportService';

// Components
import { EscalasHeader } from './header/EscalasHeader';
import { EscalasFilterBar } from './filters/EscalasFilterBar';
import { EscalasScorecards } from './scorecards/EscalasScorecards';
import { CalendarView } from './views/CalendarView';
import { CardView } from './views/CardView';
import { BulkActionsBar } from './bulk-actions/BulkActionsBar';

// Dialogs
import { WizardDialog } from './dialogs/WizardDialog';
import { StatusDialog } from './dialogs/StatusDialog';
import { BulkStatusDialog } from './dialogs/BulkStatusDialog';
import { BulkPaymentDialog } from './dialogs/BulkPaymentDialog';
import { DeleteDialog } from './dialogs/DeleteDialog';
import { BulkDeleteDialog } from './dialogs/BulkDeleteDialog';
import { DetailsDialog } from './dialogs/DetailsDialog';
import { CsvImportDialog } from './dialogs/CsvImportDialog';
import { CsvPreviewDialog } from './dialogs/CsvPreviewDialog';

// Types
import type { EscalaMedica, StatusEscala, CsvPreviewRow, CsvValidatedRow, Usuario, Produtividade } from '../types/escalas.types';

// ============================================
// Component
// ============================================

export const EscalasMedicasPage: React.FC = () => {
  const { isAdminAgir, isAdminTerceiro, isAssistenteTerceiro, isTerceiro, isAdminAgirCorporativo, isAdminAgirPlanta, unidadeHospitalarId } = useAuth();

  // ============================================
  // Main Data Hook
  // ============================================

  const escalas = useEscalas();

  // ============================================
  // Form Hook
  // ============================================

  const form = useEscalaForm({
    contratos: escalas.auxiliaryData.contratos,
    onSaveSuccess: escalas.buscarEscalas,
    setError: escalas.setError,
    setSuccess: escalas.setSuccess,
    loadUsuariosByContrato: escalas.loadUsuariosByContrato,
    loadItensContrato: escalas.loadItensContrato,
  });

  // ============================================
  // Status Dialog State
  // ============================================

  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [escalaParaStatus, setEscalaParaStatus] = useState<EscalaMedica | null>(null);
  const [novoStatus, setNovoStatus] = useState<StatusEscala>('Programado');
  const [novaJustificativa, setNovaJustificativa] = useState('');

  // ============================================
  // Bulk Status Dialog State
  // ============================================

  const [bulkStatusDialogOpen, setBulkStatusDialogOpen] = useState(false);
  const [bulkStatus, setBulkStatus] = useState<StatusEscala>('Aprovado');
  const [bulkJustificativa, setBulkJustificativa] = useState('');

  // ============================================
  // Bulk Payment Dialog State
  // ============================================

  const [bulkPaymentDialogOpen, setBulkPaymentDialogOpen] = useState(false);
  const [bulkStatusPagamento, setBulkStatusPagamento] = useState<'Sim' | 'Não'>('Sim');

  // ============================================
  // Delete Dialog State (for terceiro/admin-terceiro)
  // ============================================

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [escalaParaExcluir, setEscalaParaExcluir] = useState<EscalaMedica | null>(null);
  const [deleteJustificativa, setDeleteJustificativa] = useState('');

  // ============================================
  // Bulk Delete Dialog State (for terceiro/admin-terceiro)
  // ============================================

  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [bulkDeleteJustificativa, setBulkDeleteJustificativa] = useState('');

  // ============================================
  // Details Dialog State
  // ============================================

  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [escalaDetalhes, setEscalaDetalhes] = useState<EscalaMedica | null>(null);
  const [usuarioAlterouStatus, setUsuarioAlterouStatus] = useState<Usuario | null>(null);
  const [acessosMedico, setAcessosMedico] = useState<any[]>([]);
  const [produtividadeMedico, setProdutividadeMedico] = useState<Produtividade[]>([]);
  const [medicosCodigosMV, setMedicosCodigosMV] = useState<Record<string, string | null>>({});
  const [loadingDetalhes, setLoadingDetalhes] = useState(false);
  const [scrollToHorario, setScrollToHorario] = useState(false);

  // ============================================
  // CSV Import State
  // ============================================

  const [csvDialogOpen, setCsvDialogOpen] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvPreviewData, setCsvPreviewData] = useState<CsvPreviewRow[]>([]);
  const [csvValidatedRows, setCsvValidatedRows] = useState<CsvValidatedRow[]>([]);
  const [csvPreviewOpen, setCsvPreviewOpen] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);

  // ============================================
  // Export Handlers
  // ============================================

  const handleExportExcel = useCallback(async () => {
    try {
      if (escalas.escalasFiltradas.length === 0) {
        escalas.setError('Nenhuma escala filtrada para exportar');
        return;
      }

      await exportToCSV({
        escalas: escalas.escalasFiltradas,
        contratos: escalas.auxiliaryData.contratos,
        unidades: escalas.auxiliaryData.unidades,
        todosItensContrato: escalas.auxiliaryData.todosItensContrato,
        contratoItens: escalas.auxiliaryData.contratoItens,
      });

      escalas.setSuccess(`${escalas.escalasFiltradas.length} escala(s) exportada(s) com sucesso!`);
    } catch (err: any) {
      escalas.setError('Erro ao exportar Excel: ' + err.message);
    }
  }, [escalas]);

  const handleExportPDF = useCallback(async () => {
    try {
      if (escalas.escalasFiltradas.length === 0) {
        escalas.setError('Nenhuma escala filtrada para exportar');
        return;
      }

      await exportToPDF({
        escalas: escalas.escalasFiltradas,
        contratos: escalas.auxiliaryData.contratos,
        unidades: escalas.auxiliaryData.unidades,
        todosItensContrato: escalas.auxiliaryData.todosItensContrato,
        contratoItens: escalas.auxiliaryData.contratoItens,
      });

      escalas.setSuccess(`PDF gerado com ${escalas.escalasFiltradas.length} escala(s)!`);
    } catch (err: any) {
      escalas.setError('Erro ao gerar PDF: ' + err.message);
    }
  }, [escalas]);

  // ============================================
  // Recalculate Status Handler
  // ============================================

  const handleRecalcularStatus = useCallback(async () => {
    if (
      !window.confirm(
        'Deseja recalcular automaticamente o status de todas as escalas não finalizadas com base nos registros de acesso?'
      )
    ) {
      return;
    }

    await escalas.recalcularStatus();
  }, [escalas]);

  // ============================================
  // Clear Filters Handler
  // ============================================

  const handleClearFilters = useCallback(() => {
    escalas.filters.clearFilters();
    escalas.setSuccess('Filtros limpos com sucesso!');
    setTimeout(() => escalas.setSuccess(''), 3000);
  }, [escalas]);

  // ============================================
  // Status Dialog Handlers
  // ============================================

  const handleOpenStatusDialog = useCallback((escala: EscalaMedica) => {
    setEscalaParaStatus(escala);
    setNovoStatus(escala.status);
    setNovaJustificativa(escala.justificativa || '');
    setStatusDialogOpen(true);
  }, []);

  const handleDeleteEscala = useCallback((escala: EscalaMedica) => {
    // Admin-agir users use the status dialog (can change to any status)
    // Terceiro/admin-terceiro users use the dedicated delete dialog (can ONLY delete)
    if (isAdminAgir) {
      setEscalaParaStatus(escala);
      setNovoStatus('Excluída');
      setNovaJustificativa('');
      setStatusDialogOpen(true);
    } else {
      setEscalaParaExcluir(escala);
      setDeleteJustificativa('');
      setDeleteDialogOpen(true);
    }
  }, [isAdminAgir]);

  const handleCloseStatusDialog = useCallback(() => {
    setStatusDialogOpen(false);
    setEscalaParaStatus(null);
    setNovoStatus('Programado');
    setNovaJustificativa('');
  }, []);

  // ============================================
  // Delete Dialog Handlers (for terceiro/admin-terceiro)
  // ============================================

  const handleCloseDeleteDialog = useCallback(() => {
    setDeleteDialogOpen(false);
    setEscalaParaExcluir(null);
    setDeleteJustificativa('');
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!escalaParaExcluir) {
      console.error('[handleConfirmDelete] escalaParaExcluir is null!');
      return;
    }

    console.log('[handleConfirmDelete] Deleting single escala:', {
      id: escalaParaExcluir.id,
      data: escalaParaExcluir.data_inicio,
      justificativa: deleteJustificativa,
    });

    try {
      await escalas.updateEscalaStatus(escalaParaExcluir.id, 'Excluída', deleteJustificativa);
      handleCloseDeleteDialog();
      escalas.setSuccess('Escala excluída com sucesso!');
      await escalas.buscarEscalas();
    } catch (err: any) {
      escalas.setError('Erro ao excluir escala: ' + err.message);
    }
  }, [escalaParaExcluir, deleteJustificativa, escalas, handleCloseDeleteDialog]);

  // ============================================
  // Bulk Delete Dialog Handlers (for terceiro/admin-terceiro)
  // ============================================

  const handleOpenBulkDeleteDialog = useCallback(() => {
    setBulkDeleteJustificativa('');
    setBulkDeleteDialogOpen(true);
  }, []);

  const handleCloseBulkDeleteDialog = useCallback(() => {
    setBulkDeleteDialogOpen(false);
    setBulkDeleteJustificativa('');
  }, []);

  const handleConfirmBulkDelete = useCallback(async () => {
    console.log('[handleConfirmBulkDelete] Bulk deleting escalas:', {
      selectedCount: escalas.selectedEscalas.size,
      selectedIds: Array.from(escalas.selectedEscalas),
      justificativa: bulkDeleteJustificativa,
    });

    try {
      await escalas.bulkUpdateStatus('Excluída', bulkDeleteJustificativa);
      handleCloseBulkDeleteDialog();
      escalas.setSuccess(`${escalas.selectedEscalas.size} escala(s) excluída(s) com sucesso!`);
      escalas.deselectAll();
      await escalas.buscarEscalas();
    } catch (err: any) {
      escalas.setError('Erro ao excluir escalas em massa: ' + err.message);
    }
  }, [bulkDeleteJustificativa, escalas, handleCloseBulkDeleteDialog]);

  const handleSaveStatus = useCallback(async () => {
    if (!escalaParaStatus) {
      console.error('[handleSaveStatus] escalaParaStatus is null!');
      return;
    }

    console.log('[handleSaveStatus] Updating single escala status:', {
      id: escalaParaStatus.id,
      data: escalaParaStatus.data_inicio,
      novoStatus,
      justificativa: novaJustificativa,
    });

    try {
      await escalas.updateEscalaStatus(escalaParaStatus.id, novoStatus, novaJustificativa);
      handleCloseStatusDialog();
      escalas.setSuccess('Status atualizado com sucesso!');
      await escalas.buscarEscalas();

      if (novoStatus === 'Aprovado com Glosa' && detailsDialogOpen) {
        // Keep DetailsDialog open, update escala status in state, then scroll to Horário de Pagamento
        setEscalaDetalhes((prev) => prev ? { ...prev, status: 'Aprovado com Glosa' } : prev);
        setScrollToHorario(true);
      } else {
        // Close DetailsDialog (same as handleCloseDetailsDialog, inlined to avoid declaration order issues)
        setDetailsDialogOpen(false);
        setEscalaDetalhes(null);
        setUsuarioAlterouStatus(null);
        setAcessosMedico([]);
        setProdutividadeMedico([]);
        setMedicosCodigosMV({});
        setScrollToHorario(false);
      }
    } catch (err: any) {
      escalas.setError('Erro ao atualizar status: ' + err.message);
    }
  }, [escalaParaStatus, novoStatus, novaJustificativa, escalas, handleCloseStatusDialog, detailsDialogOpen]);

  // ============================================
  // Bulk Status Dialog Handlers
  // ============================================

  const handleOpenBulkStatusDialog = useCallback((presetStatus?: StatusEscala) => {
    if (presetStatus) {
      setBulkStatus(presetStatus);
    }
    setBulkJustificativa('');
    setBulkStatusDialogOpen(true);
  }, []);

  const handleCloseBulkStatusDialog = useCallback(() => {
    setBulkStatusDialogOpen(false);
    setBulkStatus('Aprovado');
    setBulkJustificativa('');
  }, []);

  const handleBulkStatusUpdate = useCallback(async () => {
    console.log('[handleBulkStatusUpdate] Bulk updating escalas status:', {
      selectedCount: escalas.selectedEscalas.size,
      selectedIds: Array.from(escalas.selectedEscalas),
      bulkStatus,
      justificativa: bulkJustificativa,
    });

    try {
      await escalas.bulkUpdateStatus(bulkStatus, bulkJustificativa);
      handleCloseBulkStatusDialog();
      escalas.setSuccess(`${escalas.selectedEscalas.size} escala(s) atualizada(s) com sucesso!`);
      escalas.deselectAll();
      await escalas.buscarEscalas();
    } catch (err: any) {
      escalas.setError('Erro ao atualizar status em massa: ' + err.message);
    }
  }, [bulkStatus, bulkJustificativa, escalas, handleCloseBulkStatusDialog]);

  // ============================================
  // Bulk Payment Dialog Handlers
  // ============================================

  const handleOpenBulkPaymentDialog = useCallback(() => {
    setBulkStatusPagamento('Sim');
    setBulkPaymentDialogOpen(true);
  }, []);

  const handleCloseBulkPaymentDialog = useCallback(() => {
    setBulkPaymentDialogOpen(false);
    setBulkStatusPagamento('Sim');
  }, []);

  const handleBulkPaymentUpdate = useCallback(async () => {
    try {
      const count = await escalas.bulkUpdateStatusPagamento(bulkStatusPagamento);
      handleCloseBulkPaymentDialog();
      escalas.setSuccess(
        `${count} escala(s) ${bulkStatusPagamento === 'Sim' ? 'marcada(s) como paga(s)' : 'desmarcada(s) como paga(s)'} com sucesso!`
      );
      escalas.deselectAll();
      await escalas.buscarEscalas();
    } catch (err: any) {
      escalas.setError('Erro ao atualizar status de pagamento: ' + err.message);
    }
  }, [bulkStatusPagamento, escalas, handleCloseBulkPaymentDialog]);

  // ============================================
  // Details Dialog Handlers
  // ============================================

  const handleOpenDetailsDialog = useCallback(async (escala: EscalaMedica) => {
    setEscalaDetalhes(escala);
    setDetailsDialogOpen(true);
    setLoadingDetalhes(true);

    try {
      // Load additional details
      const details = await escalas.loadEscalaDetails(escala);
      setUsuarioAlterouStatus(details.usuarioAlterouStatus);

      // Admin-planta must only see accesses from their own unit.
      // acessos.planta stores the unit's codigo (e.g. "HMSA"), so we look up
      // the codigo from auxiliaryData.unidades using the user's unidadeHospitalarId.
      let acessosFiltrados = details.acessosMedico;
      if (isAdminAgirPlanta && unidadeHospitalarId) {
        const meuCodigo = escalas.auxiliaryData.unidades.find(
          (u) => u.id === unidadeHospitalarId,
        )?.codigo;
        if (meuCodigo) {
          acessosFiltrados = acessosFiltrados.filter(
            (a: any) => a.planta === meuCodigo,
          );
        }
      }

      setAcessosMedico(acessosFiltrados);
      setProdutividadeMedico(details.produtividadeMedico);
      setMedicosCodigosMV(details.codigosMV);
    } catch (err) {
      console.error('Error loading escala details:', err);
    } finally {
      setLoadingDetalhes(false);
    }
  }, [escalas]);

  // Keep the open dialog in sync with fresh data after any list refresh
  useEffect(() => {
    if (!escalaDetalhes) return;
    const fresh = escalas.escalasFiltradas.find((e) => e.id === escalaDetalhes.id);
    if (fresh && fresh !== escalaDetalhes) {
      setEscalaDetalhes(fresh);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escalas.escalasFiltradas]);

  const handleCloseDetailsDialog = useCallback(() => {
    setDetailsDialogOpen(false);
    setEscalaDetalhes(null);
    setUsuarioAlterouStatus(null);
    setAcessosMedico([]);
    setProdutividadeMedico([]);
    setMedicosCodigosMV({});
    setScrollToHorario(false);
  }, []);

  // ============================================
  // CSV Import Handlers
  // ============================================

  const handleOpenCsvDialog = useCallback(() => {
    setCsvFile(null);
    setCsvErrors([]);
    setCsvDialogOpen(true);
  }, []);

  const handleCloseCsvDialog = useCallback(() => {
    setCsvDialogOpen(false);
    setCsvFile(null);
    setCsvErrors([]);
  }, []);

  const handleProcessCsv = useCallback(async () => {
    if (!csvFile) return;

    setImportingCsv(true);
    try {
      const result = await escalas.validateCsvFile(csvFile, form.formData.contrato_id);

      // Check if we have any valid rows to import
      const validCount = result.validCount ?? result.previewData.length;

      if (validCount > 0) {
        // Has valid rows - show preview dialog (even if some rows have errors)
        setCsvPreviewData(result.previewData);
        setCsvValidatedRows(result.validatedRows || []);
        setCsvDialogOpen(false);
        setCsvPreviewOpen(true);
        setCsvErrors([]);
      } else {
        // No valid rows at all - show errors in current dialog
        setCsvErrors(result.errors);
      }
    } catch (err: any) {
      setCsvErrors([err.message]);
    } finally {
      setImportingCsv(false);
    }
  }, [csvFile, form.formData.contrato_id, escalas]);

  const handleConfirmCsvImport = useCallback(async () => {
    setImportingCsv(true);
    try {
      // Import with final validation - importCsvData will re-check conflicts
      const result = await escalas.importCsvData(
        csvPreviewData,
        form.formData.contrato_id,
        form.formData.item_contrato_id
      );

      setCsvPreviewOpen(false);
      setCsvPreviewData([]);
      setCsvValidatedRows([]);
      form.closeDialog();

      // Use the actual import result for accurate counts
      const imported = result?.imported ?? csvPreviewData.length;
      const skipped = result?.skipped ?? 0;

      // Show success message with info about skipped rows if any
      const successMsg = skipped > 0
        ? `${imported} escala(s) importada(s) com sucesso! (${skipped} linha(s) com conflito ignorada(s))`
        : `${imported} escala(s) importada(s) com sucesso!`;
      escalas.setSuccess(successMsg);
      await escalas.buscarEscalas();
    } catch (err: any) {
      escalas.setError('Erro ao importar CSV: ' + err.message);
    } finally {
      setImportingCsv(false);
    }
  }, [csvPreviewData, form, escalas]);

  const handleCancelCsvImport = useCallback(() => {
    setCsvPreviewOpen(false);
    setCsvPreviewData([]);
    setCsvValidatedRows([]);
    setCsvDialogOpen(true);
  }, []);

  // ============================================
  // Render
  // ============================================

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={ptBR}>
      <Box>
        {/* Header */}
        <EscalasHeader
          onExportExcel={handleExportExcel}
          onExportPDF={handleExportPDF}
          canExport={escalas.escalasFiltradas.length > 0}
          hideExports={isAssistenteTerceiro}
          onRecalcularStatus={handleRecalcularStatus}
          recalculando={escalas.recalculando}
          showRecalcular={isAdminAgir}
          onNewEscala={() => form.openDialog()}
          canCreateEscala={!isTerceiro}
        />

        {/* Messages */}
        {escalas.error && (
          <Alert severity="error" sx={{ mb: 3 }} onClose={() => escalas.setError('')}>
            {escalas.error}
          </Alert>
        )}
        {escalas.success && (
          <Alert severity="success" sx={{ mb: 3 }} onClose={() => escalas.setSuccess('')}>
            {escalas.success}
          </Alert>
        )}
        {escalas.warning && (
          <Alert severity="warning" sx={{ mb: 3 }} onClose={() => escalas.setWarning('')}>
            {escalas.warning}
          </Alert>
        )}

        {/* Filters */}
        <EscalasFilterBar
          filtroContrato={escalas.filters.filtroContrato}
          filtroItemContrato={escalas.filters.filtroItemContrato}
          filtroUnidade={escalas.filters.filtroUnidade}
          filtroNome={escalas.filters.filtroNome}
          filtroCpf={escalas.filters.filtroCpf}
          filtroStatus={escalas.filters.filtroStatus}
          filtroStatusPagamento={escalas.filters.filtroStatusPagamento}
          filtroDataInicio={escalas.filters.filtroDataInicio}
          filtroDataFim={escalas.filters.filtroDataFim}
          buscaRealizada={escalas.filters.buscaRealizada}
          contratosUnicos={escalas.filters.contratosUnicos}
          itensContratoUnicos={escalas.filters.itensContratoUnicos}
          unidadesUnicas={escalas.filters.unidadesUnicas}
          nomesUnicos={escalas.filters.nomesUnicos}
          cpfsUnicos={escalas.filters.cpfsUnicos}
          setFiltroContrato={escalas.filters.setFiltroContrato}
          setFiltroItemContrato={escalas.filters.setFiltroItemContrato}
          setFiltroUnidade={escalas.filters.setFiltroUnidade}
          setFiltroNome={escalas.filters.setFiltroNome}
          setFiltroCpf={escalas.filters.setFiltroCpf}
          setFiltroStatus={escalas.filters.setFiltroStatus}
          setFiltroStatusPagamento={escalas.filters.setFiltroStatusPagamento}
          setFiltroDataInicio={escalas.filters.setFiltroDataInicio}
          setFiltroDataFim={escalas.filters.setFiltroDataFim}
          onBuscar={escalas.buscarEscalas}
          onClearFilters={handleClearFilters}
          loading={escalas.loading}
          isAdminAgirCorporativo={isAdminAgirCorporativo}
          isAdminAgirPlanta={isAdminAgirPlanta}
        />

        {/* Content */}
        {!escalas.filters.buscaRealizada ? (
          <EmptyState />
        ) : (
          <Box>
            {/* Scorecards */}
            <EscalasScorecards
              metrics={escalas.metrics}
              isAdminAgirCorporativo={isAdminAgirCorporativo}
              isAdminAgirPlanta={isAdminAgirPlanta}
              hideMoneyValues={isAssistenteTerceiro}
            />

            {/* Bulk Actions */}
            {escalas.escalasFiltradas.length > 0 && (
              <BulkActionsBar
                selectedCount={escalas.selectedEscalas.size}
                totalSelectableCount={
                  escalas.escalasFiltradas.filter((e) => {
                    if (e.status_pagamento === 'Sim' || e.status === 'Excluída') return false;
                    if (e.status === 'Reprovado' && !isAdminAgir) return false;
                    return true;
                  }).length
                }
                onSelectAll={escalas.selectAll}
                onDeselectAll={escalas.deselectAll}
                onApproveSelected={() => handleOpenBulkStatusDialog('Aprovado')}
                onRejectSelected={() => handleOpenBulkStatusDialog('Reprovado')}
                onDeleteSelected={() => {
                  // Admin-agir uses BulkStatusDialog, others use BulkDeleteDialog
                  if (isAdminAgir) {
                    handleOpenBulkStatusDialog('Excluída');
                  } else {
                    handleOpenBulkDeleteDialog();
                  }
                }}
                onChangeStatus={() => handleOpenBulkStatusDialog()}
                onChangePayment={handleOpenBulkPaymentDialog}
                isAdminAgir={isAdminAgir}
                isAdminTerceiro={isAdminTerceiro}
                isTerceiro={isTerceiro}
              />
            )}

            {/* View Header - Always Visible */}
            <Box
              sx={{
                mb: 3,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 2,
              }}
            >
              {/* Week Label / Card Count */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="h6" fontWeight={600}>
                  {escalas.viewMode === 'calendar'
                    ? `${format(escalas.currentWeekStart, 'dd MMM', { locale: ptBR })} - ${format(
                        endOfWeek(escalas.currentWeekStart, { weekStartsOn: 0 }),
                        'dd MMM yyyy',
                        { locale: ptBR }
                      )}`
                    : `${escalas.escalasFiltradas.length} escala${escalas.escalasFiltradas.length !== 1 ? 's' : ''}`}
                </Typography>
              </Box>

              {/* Controls */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {/* Week Navigation - Only for Calendar */}
                {escalas.viewMode === 'calendar' && (
                  <>
                    <Tooltip title="Semana anterior">
                      <IconButton
                        onClick={() => escalas.setCurrentWeekStart((prev: Date) => subWeeks(prev, 1))}
                        size="small"
                      >
                        <ChevronLeft />
                      </IconButton>
                    </Tooltip>

                    <Button
                      variant="outlined"
                      size="small"
                      onClick={() => escalas.setCurrentWeekStart(startOfWeek(new Date(), { weekStartsOn: 0 }))}
                      sx={{ minWidth: 'auto', px: 2 }}
                    >
                      Hoje
                    </Button>

                    <Tooltip title="Próxima semana">
                      <IconButton
                        onClick={() => escalas.setCurrentWeekStart((prev: Date) => addWeeks(prev, 1))}
                        size="small"
                      >
                        <ChevronRight />
                      </IconButton>
                    </Tooltip>
                  </>
                )}

                {/* View Toggle - Always Visible */}
                <Box
                  sx={{
                    display: 'flex',
                    bgcolor: 'action.hover',
                    borderRadius: 1,
                    p: 0.5,
                  }}
                >
                  <Tooltip title="Visualização em calendário">
                    <IconButton
                      size="small"
                      onClick={() => escalas.setViewMode('calendar')}
                      sx={{
                        bgcolor: escalas.viewMode === 'calendar' ? 'background.paper' : 'transparent',
                        boxShadow: escalas.viewMode === 'calendar' ? 1 : 0,
                        borderRadius: 1,
                      }}
                    >
                      <CalendarViewWeek color={escalas.viewMode === 'calendar' ? 'primary' : 'inherit'} />
                    </IconButton>
                  </Tooltip>

                  <Tooltip title="Visualização em cards">
                    <IconButton
                      size="small"
                      onClick={() => escalas.setViewMode('card')}
                      sx={{
                        bgcolor: escalas.viewMode === 'card' ? 'background.paper' : 'transparent',
                        boxShadow: escalas.viewMode === 'card' ? 1 : 0,
                        borderRadius: 1,
                      }}
                    >
                      <ViewModule color={escalas.viewMode === 'card' ? 'primary' : 'inherit'} />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
            </Box>

            {/* Calendar View */}
            {escalas.viewMode === 'calendar' && (
              <CalendarView
                escalas={escalas.escalasFiltradas}
                currentWeekStart={escalas.currentWeekStart}
                onEscalaClick={handleOpenDetailsDialog}
              />
            )}

            {/* Card View */}
            {escalas.viewMode === 'card' && (
              <CardView
                escalas={escalas.escalasFiltradas}
                onEscalaClick={handleOpenDetailsDialog}
              />
            )}
          </Box>
        )}

        {/* Wizard Dialog */}
        <WizardDialog
          open={form.dialogOpen}
          onClose={form.closeDialog}
          editingEscala={form.editingEscala}
          activeStep={form.activeStep}
          setActiveStep={form.setActiveStep}
          formData={form.formData}
          setFormData={form.setFormData}
          previewData={form.previewData}
          contratos={escalas.auxiliaryData.contratos}
          unidades={escalas.auxiliaryData.unidades}
          itensContrato={escalas.auxiliaryData.itensContrato}
          usuarios={escalas.auxiliaryData.usuarios}
          loadingUsuarios={escalas.loadingUsuarios}
          error={escalas.error}
          setError={escalas.setError}
          onContratoChange={form.handleContratoChange}
          onNext={form.handleNext}
          onBack={form.handleBack}
          onSave={form.handleSave}
          onOpenCsvDialog={handleOpenCsvDialog}
          isTerceiro={isTerceiro}
        />

        {/* Status Dialog */}
        <StatusDialog
          open={statusDialogOpen}
          onClose={handleCloseStatusDialog}
          escala={escalaParaStatus}
          contratos={escalas.auxiliaryData.contratos}
          novoStatus={novoStatus}
          setNovoStatus={setNovoStatus}
          justificativa={novaJustificativa}
          setJustificativa={setNovaJustificativa}
          onSave={handleSaveStatus}
        />

        {/* Bulk Status Dialog */}
        <BulkStatusDialog
          open={bulkStatusDialogOpen}
          onClose={handleCloseBulkStatusDialog}
          selectedCount={escalas.selectedEscalas.size}
          bulkStatus={bulkStatus}
          setBulkStatus={setBulkStatus}
          justificativa={bulkJustificativa}
          setJustificativa={setBulkJustificativa}
          onSave={handleBulkStatusUpdate}
          loading={escalas.loading}
        />

        {/* Bulk Payment Dialog */}
        <BulkPaymentDialog
          open={bulkPaymentDialogOpen}
          onClose={handleCloseBulkPaymentDialog}
          selectedCount={escalas.selectedEscalas.size}
          qualifyingCount={
            bulkStatusPagamento === 'Sim'
              ? escalas.escalasFiltradas.filter(
                  (e) =>
                    escalas.selectedEscalas.has(e.id) &&
                    (e.status === 'Aprovado' || e.status === 'Aprovado com Glosa')
                ).length
              : escalas.selectedEscalas.size
          }
          statusPagamento={bulkStatusPagamento}
          setStatusPagamento={setBulkStatusPagamento}
          onSave={handleBulkPaymentUpdate}
          loading={escalas.loading}
        />

        {/* Delete Dialog (for terceiro/admin-terceiro - single escala) */}
        <DeleteDialog
          open={deleteDialogOpen}
          onClose={handleCloseDeleteDialog}
          escala={escalaParaExcluir}
          contratos={escalas.auxiliaryData.contratos}
          justificativa={deleteJustificativa}
          setJustificativa={setDeleteJustificativa}
          onConfirm={handleConfirmDelete}
          loading={escalas.loading}
        />

        {/* Bulk Delete Dialog (for terceiro/admin-terceiro - multiple escalas) */}
        <BulkDeleteDialog
          open={bulkDeleteDialogOpen}
          onClose={handleCloseBulkDeleteDialog}
          selectedCount={escalas.selectedEscalas.size}
          justificativa={bulkDeleteJustificativa}
          setJustificativa={setBulkDeleteJustificativa}
          onConfirm={handleConfirmBulkDelete}
          loading={escalas.loading}
        />

        {/* Details Dialog */}
        <DetailsDialog
          open={detailsDialogOpen}
          onClose={handleCloseDetailsDialog}
          escala={escalaDetalhes}
          contratos={escalas.auxiliaryData.contratos}
          unidades={escalas.auxiliaryData.unidades}
          todosItensContrato={escalas.auxiliaryData.todosItensContrato}
          contratoItens={escalas.auxiliaryData.contratoItens}
          usuarioAlterouStatus={usuarioAlterouStatus}
          acessosMedico={acessosMedico}
          medicosCodigosMV={medicosCodigosMV}
          produtividadeMedico={produtividadeMedico}
          loadingDetalhes={loadingDetalhes}
          isAdminAgir={isAdminAgir}
          isAdminAgirCorporativo={isAdminAgirCorporativo}
          isAdminAgirPlanta={isAdminAgirPlanta}
          isAdminTerceiro={isAdminTerceiro}
          isAssistenteTerceiro={isAssistenteTerceiro}
          isTerceiro={isTerceiro}
          onEdit={(escala) => {
            handleCloseDetailsDialog();
            form.openDialog(escala);
          }}
          onChangeStatus={(escala) => {
            handleOpenStatusDialog(escala);
          }}
          onDelete={(escala) => {
            handleCloseDetailsDialog();
            handleDeleteEscala(escala);
          }}
          onHorariosPagamentoUpdated={escalas.buscarEscalas}
          onBaseCalculoUpdated={escalas.buscarEscalas}
          scrollToHorarioPagamento={scrollToHorario}
          onScrollToHorarioDone={() => setScrollToHorario(false)}
        />

        {/* CSV Import Dialog */}
        <CsvImportDialog
          open={csvDialogOpen}
          onClose={handleCloseCsvDialog}
          csvFile={csvFile}
          setCsvFile={setCsvFile}
          csvErrors={csvErrors}
          onProcess={handleProcessCsv}
          processing={importingCsv}
        />

        {/* CSV Preview Dialog */}
        <CsvPreviewDialog
          open={csvPreviewOpen}
          onClose={handleCancelCsvImport}
          previewData={csvPreviewData}
          validatedRows={csvValidatedRows}
          contratos={escalas.auxiliaryData.contratos}
          itensContrato={escalas.auxiliaryData.itensContrato}
          contratoId={form.formData.contrato_id}
          itemContratoId={form.formData.item_contrato_id}
          onConfirm={handleConfirmCsvImport}
          importing={importingCsv}
        />
      </Box>
    </LocalizationProvider>
  );
};

// ============================================
// Empty State Component
// ============================================

const EmptyState: React.FC = () => (
  <Card
    sx={{
      textAlign: 'center',
      py: 8,
      px: 4,
      background: 'linear-gradient(135deg, #667eea15 0%, #764ba215 100%)',
    }}
  >
    <CalendarMonth sx={{ fontSize: 120, color: 'primary.main', opacity: 0.3, mb: 3 }} />
    <Typography variant="h5" fontWeight={700} gutterBottom>
      Nenhuma busca realizada
    </Typography>
    <Typography variant="body1" color="text.secondary" paragraph>
      Para visualizar as escalas médicas, selecione uma data de início e uma data de fim nos
      filtros acima e clique em "Buscar Escalas".
    </Typography>
    <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', mt: 4 }}>
      <Box
        sx={{
          bgcolor: 'background.paper',
          p: 2,
          borderRadius: 2,
          boxShadow: 1,
          flex: 1,
        }}
      >
        <Typography variant="body2" fontWeight={600} color="primary">
          Passo 1
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Selecione as datas
        </Typography>
      </Box>
      <Box
        sx={{
          bgcolor: 'background.paper',
          p: 2,
          borderRadius: 2,
          boxShadow: 1,
          flex: 1,
        }}
      >
        <Typography variant="body2" fontWeight={600} color="primary">
          Passo 2
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Clique em "Buscar Escalas"
        </Typography>
      </Box>
    </Box>
  </Card>
);

export default EscalasMedicasPage;
