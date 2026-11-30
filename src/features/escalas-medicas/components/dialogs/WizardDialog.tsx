/**
 * WizardDialog Component
 *
 * Multi-step dialog for creating and editing escalas.
 * Steps: Dados Básicos → Visualizar Escala → Confirmar
 */

import React, { useMemo } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Stepper,
  Step,
  StepLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Autocomplete,
  Alert,
  CircularProgress,
  Divider,
  useTheme,
} from '@mui/material';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import MultiDatePicker from 'react-multi-date-picker';
import 'react-multi-date-picker/styles/backgrounds/bg-dark.css';
import {
  ArrowBack,
  CalendarMonth,
  Check,
  Download,
  EventRepeat,
  Info,
  Person,
  Schedule,
  UploadFile,
} from '@mui/icons-material';
import { downloadEscalasModeloXlsx } from '../../../../utils/xlsxExport';
import { format } from 'date-fns';
import { gerarDatasRepetidas } from '../../hooks/useEscalaForm';
import type {
  EscalaMedica,
  Contrato,
  ItemContrato,
  Usuario,
  MedicoEscala,
  UnidadeHospitalar,
  RepeticaoFrequencia,
} from '../../types/escalas.types';

// ============================================
// Types
// ============================================

export interface WizardFormData {
  contrato_id: string;
  item_contrato_id: string;
  data_inicio: Date[];
  horario_entrada: Date | null;
  horario_saida: Date | null;
  medicos_selecionados: Usuario[];
  observacoes: string;
  repeticao: RepeticaoFrequencia | '';
  repeticao_ate: Date | null;
}

export interface PreviewData {
  contrato: Contrato | null;
  medicos: MedicoEscala[];
}

// ============================================
// Props
// ============================================

export interface WizardDialogProps {
  open: boolean;
  onClose: () => void;
  editingEscala: EscalaMedica | null;
  activeStep: number;
  setActiveStep: (step: number) => void;
  formData: WizardFormData;
  setFormData: (data: WizardFormData) => void;
  previewData: PreviewData;
  contratos: Contrato[];
  unidades: UnidadeHospitalar[];
  itensContrato: ItemContrato[];
  usuarios: Usuario[];
  loadingUsuarios: boolean;
  error: string;
  setError: (error: string) => void;
  onContratoChange: (contrato: Contrato | null) => void;
  onNext: () => void;
  onBack: () => void;
  onSave: () => void;
  onOpenCsvDialog: () => void;
  isTerceiro: boolean;
}

// ============================================
// Constants
// ============================================

const STEPS = ['Dados Básicos', 'Visualizar Escala', 'Confirmar'];

const REPETICAO_OPCOES: RepeticaoFrequencia[] = [
  'Semanalmente',
  'Quinzenalmente',
  'Mensalmente',
  'Bimestralmente',
  'Trimestralmente',
  'Semestralmente',
];

// ============================================
// Component
// ============================================

export const WizardDialog: React.FC<WizardDialogProps> = ({
  open,
  onClose,
  editingEscala,
  activeStep,
  setActiveStep: _setActiveStep,
  formData,
  setFormData,
  previewData,
  contratos,
  unidades,
  itensContrato,
  usuarios,
  loadingUsuarios,
  error,
  setError,
  onContratoChange,
  onNext,
  onBack,
  onSave,
  onOpenCsvDialog,
  isTerceiro,
}) => {
  const theme = useTheme();

  // Compute all effective dates (base dates expanded by repetition) for preview
  const datasEfetivas = useMemo(
    () => gerarDatasRepetidas(formData.data_inicio, formData.repeticao, formData.repeticao_ate),
    [formData.data_inicio, formData.repeticao, formData.repeticao_ate]
  );

  const handleClose = () => {
    // Dialog will not close on backdrop click or ESC, only on Cancel button
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={(_event, reason) => {
        // Prevent closing on backdrop click or ESC key
        if (reason === 'backdropClick' || reason === 'escapeKeyDown') {
          return;
        }
        handleClose();
      }}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle sx={{ fontWeight: 700 }}>
        {editingEscala ? 'Editar Escala Médica' : 'Nova Escala Médica'}
      </DialogTitle>

      <DialogContent>
        <Stepper activeStep={activeStep} sx={{ mb: 4, mt: 2 }}>
          {STEPS.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {/* Error message inside dialog */}
        {error && (
          <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {/* Step 0: Dados Básicos */}
        {activeStep === 0 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, mt: 2 }}>
            <Autocomplete
              value={contratos.find((c) => c.id === formData.contrato_id) || null}
              onChange={(_, newValue) => onContratoChange(newValue)}
              options={contratos}
              getOptionLabel={(option) => {
                const unidade = unidades.find((u) => u.id === option.unidade_hospitalar_id);
                const prefixo = unidade ? `${unidade.codigo} - ` : '';
                return `${prefixo}${option.nome} - ${option.empresa}${option.numero_contrato ? ` - ${option.numero_contrato}` : ''}`;
              }}
              renderInput={(params) => <TextField {...params} label="Contrato" required />}
              fullWidth
            />

            <Autocomplete
              value={itensContrato.find((i) => i.id === formData.item_contrato_id) || null}
              onChange={(_, newValue) =>
                setFormData({
                  ...formData,
                  item_contrato_id: newValue?.id || '',
                })
              }
              options={itensContrato}
              getOptionLabel={(option) => {
                const unidade = Array.isArray(option.unidade_medida)
                  ? option.unidade_medida[0] || ''
                  : option.unidade_medida || '';
                return `${option.nome} (${unidade})`;
              }}
              renderOption={(props, option) => {
                const unidade = Array.isArray(option.unidade_medida)
                  ? option.unidade_medida[0] || ''
                  : option.unidade_medida || '';
                return (
                  <Box component="li" {...props}>
                    {option.codigo_corporativo && (
                      <Chip
                        label={option.codigo_corporativo}
                        size="small"
                        color="primary"
                        variant="outlined"
                        sx={{ mr: 1, fontSize: '0.7rem', height: 20 }}
                      />
                    )}
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="body2">{option.nome}</Typography>
                      {unidade && (
                        <Chip
                          label={unidade}
                          size="small"
                          variant="outlined"
                          color="default"
                          sx={{ fontSize: '0.65rem', height: 18, mt: 0.25 }}
                        />
                      )}
                    </Box>
                  </Box>
                );
              }}
              renderInput={(params) => {
                const selectedItem = itensContrato.find((i) => i.id === formData.item_contrato_id);
                return (
                  <TextField
                    {...params}
                    label="Item de Contrato"
                    required
                    helperText="Selecione o item de contrato relacionado a esta escala"
                    InputProps={{
                      ...params.InputProps,
                      startAdornment: (
                        <>
                          {selectedItem?.codigo_corporativo && (
                            <Chip
                              label={selectedItem.codigo_corporativo}
                              size="small"
                              color="primary"
                              variant="outlined"
                              sx={{ mr: 0.5, fontSize: '0.7rem', height: 20, flexShrink: 0 }}
                            />
                          )}
                          {params.InputProps.startAdornment}
                        </>
                      ),
                    }}
                  />
                );
              }}
              disabled={!formData.contrato_id}
              fullWidth
            />

            {/* CSV Import Button - Appears after selecting contract and item */}
            {!editingEscala &&
              !isTerceiro &&
              formData.contrato_id &&
              formData.item_contrato_id && (
                <Box
                  sx={{
                    p: 2,
                    borderRadius: 2,
                    bgcolor: '#f0f9ff',
                    border: '1px dashed #0ea5e9',
                  }}
                >
                  <Box display="flex" alignItems="center" justifyContent="space-between" gap={2}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <Info sx={{ color: '#0ea5e9' }} />
                      <Typography variant="body2" color="text.secondary">
                        Deseja importar múltiplas escalas de uma vez?
                      </Typography>
                    </Box>
                    <Box display="flex" gap={1}>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<Download />}
                        onClick={downloadEscalasModeloXlsx}
                        sx={{
                          borderColor: '#8b5cf6',
                          color: '#8b5cf6',
                          '&:hover': {
                            borderColor: '#7c3aed',
                            bgcolor: '#faf5ff',
                          },
                        }}
                      >
                        Baixar Modelo
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<UploadFile />}
                        onClick={onOpenCsvDialog}
                        sx={{
                          borderColor: '#0ea5e9',
                          color: '#0ea5e9',
                          '&:hover': {
                            borderColor: '#0284c7',
                            bgcolor: '#f0f9ff',
                          },
                        }}
                      >
                        Importar CSV
                      </Button>
                    </Box>
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                    Formato do CSV: cpf (11 dígitos), data_inicio (YYYY-MM-DD), horario_entrada,
                    horario_saida (HH:MM ou HH:MM:SS)
                  </Typography>
                </Box>
              )}

            {/* Multi-Date Picker */}
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" sx={{ mb: 1, fontWeight: 500 }}>
                Datas de Início *
              </Typography>
              <Box
                sx={{
                  border: '1px solid',
                  borderColor:
                    theme.palette.mode === 'dark'
                      ? 'rgba(255, 255, 255, 0.23)'
                      : 'rgba(0, 0, 0, 0.23)',
                  borderRadius: 1,
                  padding: 2,
                  '&:hover': {
                    borderColor:
                      theme.palette.mode === 'dark'
                        ? 'rgba(255, 255, 255, 0.87)'
                        : 'rgba(0, 0, 0, 0.87)',
                  },
                }}
              >
                <MultiDatePicker
                  value={formData.data_inicio}
                  onChange={(dates: any) => {
                    const dateArray = Array.isArray(dates)
                      ? dates.map((d: any) => d.toDate?.() || d)
                      : [];
                    setFormData({ ...formData, data_inicio: dateArray });
                  }}
                  multiple
                  format="DD/MM/YYYY"
                  placeholder="Selecione uma ou mais datas"
                  style={{
                    width: '100%',
                    height: '40px',
                    fontSize: '16px',
                    padding: '8px',
                    backgroundColor: theme.palette.background.paper,
                    color: theme.palette.text.primary,
                    border: 'none',
                  }}
                  containerStyle={{
                    width: '100%',
                  }}
                  calendarPosition="bottom"
                />
                {formData.data_inicio.length > 0 && (
                  <Box
                    sx={{
                      mt: 1,
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 0.5,
                    }}
                  >
                    {formData.data_inicio.map((date, index) => (
                      <Chip
                        key={index}
                        label={format(date, 'dd/MM/yyyy')}
                        size="small"
                        onDelete={() => {
                          const newDates = formData.data_inicio.filter((_, i) => i !== index);
                          setFormData({
                            ...formData,
                            data_inicio: newDates,
                          });
                        }}
                      />
                    ))}
                  </Box>
                )}
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                Clique nas datas no calendário para selecionar múltiplas datas
              </Typography>
            </Box>

            {/* Time Pickers */}
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <TimePicker
                  label="Horário de Entrada"
                  value={formData.horario_entrada}
                  onChange={(newValue) => setFormData({ ...formData, horario_entrada: newValue })}
                  slotProps={{
                    textField: { fullWidth: true, required: true },
                  }}
                  ampm={false}
                />
              </Grid>
              <Grid item xs={6}>
                <TimePicker
                  label="Horário de Saída"
                  value={formData.horario_saida}
                  onChange={(newValue) => setFormData({ ...formData, horario_saida: newValue })}
                  slotProps={{
                    textField: { fullWidth: true, required: true },
                  }}
                  ampm={false}
                />
              </Grid>
            </Grid>

            {/* Doctors Selection */}
            <Autocomplete
              multiple
              value={formData.medicos_selecionados}
              onChange={(_, newValue) => setFormData({ ...formData, medicos_selecionados: newValue })}
              options={usuarios}
              getOptionLabel={(option) => `${option.nome} - CPF: ${option.cpf}`}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              loading={loadingUsuarios}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Médicos"
                  required
                  helperText={
                    !formData.contrato_id
                      ? 'Selecione um contrato primeiro'
                      : loadingUsuarios
                        ? 'Carregando médicos...'
                        : usuarios.length === 0
                          ? 'Nenhum médico vinculado a este contrato'
                          : 'Selecione o médico vinculado a este contrato'
                  }
                  InputProps={{
                    ...params.InputProps,
                    endAdornment: (
                      <>
                        {loadingUsuarios ? <CircularProgress color="inherit" size={20} /> : null}
                        {params.InputProps.endAdornment}
                      </>
                    ),
                  }}
                />
              )}
              disabled={!formData.contrato_id || loadingUsuarios}
              noOptionsText="Nenhum médico encontrado para este contrato"
              fullWidth
            />

            {/* Repetir Escala */}
            <Box>
              <TextField
                select
                label="Repetir escala"
                value={formData.repeticao}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    repeticao: e.target.value as RepeticaoFrequencia | '',
                    repeticao_ate: null,
                  })
                }
                fullWidth
                helperText="Opcional — repete a escala com a frequência selecionada"
                InputProps={{
                  startAdornment: formData.repeticao ? (
                    <InputAdornment position="start">
                      <EventRepeat color="primary" fontSize="small" />
                    </InputAdornment>
                  ) : undefined,
                }}
              >
                <MenuItem value="">
                  <em>Não repetir</em>
                </MenuItem>
                {REPETICAO_OPCOES.map((op) => (
                  <MenuItem key={op} value={op}>
                    {op}
                  </MenuItem>
                ))}
              </TextField>

              {formData.repeticao && (
                <Box
                  sx={{
                    mt: 2,
                    pl: 2,
                    borderLeft: '3px solid',
                    borderColor: 'primary.main',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.5,
                  }}
                >
                  <DatePicker
                    label="Até quando? *"
                    value={formData.repeticao_ate}
                    onChange={(date) => setFormData({ ...formData, repeticao_ate: date })}
                    format="dd/MM/yyyy"
                    minDate={
                      formData.data_inicio.length > 0
                        ? new Date(
                            Math.max(...formData.data_inicio.map((d) => d.getTime()))
                          )
                        : undefined
                    }
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        required: true,
                        helperText: 'Data limite para a repetição (inclusive)',
                      },
                    }}
                  />

                  {/* Live preview count */}
                  {formData.repeticao_ate && formData.data_inicio.length > 0 && (
                    <Alert
                      severity="info"
                      icon={<EventRepeat fontSize="small" />}
                      sx={{ py: 0.75 }}
                    >
                      <strong>{datasEfetivas.length}</strong> data
                      {datasEfetivas.length !== 1 ? 's' : ''} serão agendadas no total
                      {datasEfetivas.length > 0 && (
                        <Box
                          component="span"
                          sx={{ color: 'text.secondary', ml: 0.5, fontSize: '0.8rem' }}
                        >
                          (de {format(datasEfetivas[0], 'dd/MM/yyyy')} até{' '}
                          {format(datasEfetivas[datasEfetivas.length - 1], 'dd/MM/yyyy')})
                        </Box>
                      )}
                    </Alert>
                  )}
                </Box>
              )}
            </Box>

            {/* Observations */}
            <TextField
              label="Observações"
              value={formData.observacoes}
              onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
              multiline
              rows={3}
              fullWidth
            />
          </Box>
        )}

        {/* Step 1: Visualizar Escala */}
        {activeStep === 1 && (
          <Box sx={{ mt: 2 }}>
            {/* Contract summary card */}
            <Card
              sx={{
                mb: 3,
                bgcolor: 'primary.50',
                borderLeft: '4px solid',
                borderColor: 'primary.main',
              }}
            >
              <CardContent>
                <Typography variant="h6" fontWeight={600} gutterBottom>
                  {previewData.contrato?.nome}
                </Typography>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  {previewData.contrato?.empresa}
                </Typography>
                <Box display="flex" gap={1.5} mt={2} flexWrap="wrap" alignItems="center">
                  <Chip
                    icon={<Schedule />}
                    label={`${
                      formData.horario_entrada ? format(formData.horario_entrada, 'HH:mm') : ''
                    } – ${formData.horario_saida ? format(formData.horario_saida, 'HH:mm') : ''}`}
                    color="primary"
                  />
                  <Chip
                    label={
                      itensContrato.find((i) => i.id === formData.item_contrato_id)?.nome ||
                      'Item não encontrado'
                    }
                    color="secondary"
                    variant="outlined"
                  />
                  {formData.repeticao && (
                    <Chip
                      icon={<EventRepeat />}
                      label={formData.repeticao}
                      color="primary"
                      variant="outlined"
                    />
                  )}
                  {formData.repeticao && formData.repeticao_ate && (
                    <Chip
                      icon={<CalendarMonth />}
                      label={`até ${format(formData.repeticao_ate, 'dd/MM/yyyy')}`}
                      color="primary"
                      variant="outlined"
                      size="small"
                    />
                  )}
                </Box>
              </CardContent>
            </Card>

            {/* Dates section */}
            <Box sx={{ mb: 3 }}>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1.5}>
                <Typography variant="h6" fontWeight={600}>
                  {formData.repeticao
                    ? `Datas Agendadas (${datasEfetivas.length})`
                    : `Datas Selecionadas (${formData.data_inicio.length})`}
                </Typography>
                {formData.repeticao && formData.data_inicio.length > 0 && (
                  <Chip
                    label={`${formData.data_inicio.length} data${formData.data_inicio.length !== 1 ? 's' : ''} base → ${datasEfetivas.length} escalas`}
                    size="small"
                    color="primary"
                    sx={{ fontWeight: 600 }}
                  />
                )}
              </Box>

              {datasEfetivas.length === 0 ? (
                <Chip icon={<CalendarMonth />} label="Nenhuma data selecionada" color="default" />
              ) : (
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    maxHeight: 220,
                    overflowY: 'auto',
                    bgcolor: theme.palette.mode === 'dark' ? 'grey.900' : 'grey.50',
                  }}
                >
                  <Box display="flex" flexWrap="wrap" gap={0.75}>
                    {datasEfetivas.map((date, index) => {
                      const isBaseDate = formData.data_inicio.some(
                        (d) => format(d, 'yyyy-MM-dd') === format(date, 'yyyy-MM-dd')
                      );
                      return (
                        <Chip
                          key={index}
                          icon={<CalendarMonth />}
                          label={format(date, 'dd/MM/yyyy')}
                          color={isBaseDate ? 'primary' : 'default'}
                          variant={isBaseDate ? 'filled' : 'outlined'}
                          size="small"
                          sx={{
                            fontWeight: isBaseDate ? 600 : 400,
                            fontSize: '0.75rem',
                          }}
                        />
                      );
                    })}
                  </Box>
                </Paper>
              )}

              {formData.repeticao && datasEfetivas.length > 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, display: 'block' }}>
                  Datas destacadas (preenchidas) são as datas base selecionadas manualmente.
                </Typography>
              )}
            </Box>

            <Divider sx={{ mb: 3 }} />

            <Typography variant="h6" fontWeight={600} gutterBottom>
              Médicos Escalados ({previewData.medicos.length})
            </Typography>

            <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid #e0e0e0' }}>
              <Table>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell>
                      <strong>Nome</strong>
                    </TableCell>
                    <TableCell>
                      <strong>CPF</strong>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {previewData.medicos.map((medico, idx) => (
                    <TableRow key={idx}>
                      <TableCell>
                        <Box display="flex" alignItems="center" gap={1}>
                          <Person color="primary" />
                          {medico.nome}
                        </Box>
                      </TableCell>
                      <TableCell>{medico.cpf}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            {/* Totals summary */}
            {formData.repeticao && (
              <Alert
                severity="success"
                icon={<EventRepeat />}
                sx={{ mt: 2 }}
              >
                Serão criadas{' '}
                <strong>
                  {datasEfetivas.length * previewData.medicos.length} escalas
                </strong>{' '}
                ao total — {datasEfetivas.length} data
                {datasEfetivas.length !== 1 ? 's' : ''} ×{' '}
                {previewData.medicos.length} médico
                {previewData.medicos.length !== 1 ? 's' : ''}, com repetição{' '}
                <strong>{formData.repeticao.toLowerCase()}</strong>.
              </Alert>
            )}

            {formData.observacoes && (
              <Box mt={3}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  <strong>Observações:</strong>
                </Typography>
                <Paper sx={{ p: 2, bgcolor: 'grey.50' }}>
                  <Typography variant="body2">{formData.observacoes}</Typography>
                </Paper>
              </Box>
            )}
          </Box>
        )}

        {/* Step 2: Confirmar */}
        {activeStep === 2 && (
          <Box sx={{ mt: 2, textAlign: 'center', py: 4 }}>
            <Check sx={{ fontSize: 64, color: 'success.main', mb: 2 }} />
            <Typography variant="h5" fontWeight={600} gutterBottom>
              Pronto para Salvar!
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Clique em "Salvar" para confirmar a criação da escala médica.
            </Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={handleClose}>Cancelar</Button>
        {activeStep > 0 && (
          <Button onClick={onBack} startIcon={<ArrowBack />}>
            Voltar
          </Button>
        )}
        {activeStep < STEPS.length - 1 && (
          <Button onClick={onNext} variant="contained">
            Próximo
          </Button>
        )}
        {activeStep === STEPS.length - 1 && (
          <Button onClick={onSave} variant="contained" color="success" startIcon={<Check />}>
            Salvar
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default WizardDialog;
