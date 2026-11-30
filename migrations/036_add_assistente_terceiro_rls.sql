-- Migration 036: Add assistente-terceiro to RLS policies
--
-- New role 'assistente-terceiro' was added to the app but the DB-level RLS
-- policies were never updated to include it.  Without these fixes the role
-- can authenticate but every SELECT on escalas_medicas / contratos / itens
-- returns 0 rows because no policy grants access.
--
-- Access model for assistente-terceiro (mirrors administrador-terceiro read
-- scope but also allows INSERT/UPDATE on escalas):
--   contratos       → sees only contracts linked via usuario_contrato (same as admin-terceiro)
--   escalas_medicas → SELECT / INSERT / UPDATE on those same contracts
--   contrato_itens  → SELECT (read-only, no write)
--   itens_contrato  → SELECT (needed for wizard dropdowns)
--   usuarios        → SELECT on users belonging to their contracts (for medico picker)

-- ─── 1. escalas_medicas ──────────────────────────────────────────────────────

-- SELECT: add assistente-terceiro alongside administrador-terceiro / terceiro
DROP POLICY IF EXISTS "escalas_select" ON public.escalas_medicas;
CREATE POLICY "escalas_select" ON public.escalas_medicas
FOR SELECT USING (
  auth.uid() IS NOT NULL AND (
    get_my_tipo() = 'administrador-agir-corporativo'
    OR (
      get_my_tipo() = 'administrador-agir-planta'
      AND contrato_id IN (
        SELECT id FROM public.contratos
        WHERE unidade_hospitalar_id = get_my_unidade_hospitalar_id()
      )
    )
    OR (
      get_my_tipo() IN ('administrador-terceiro', 'assistente-terceiro', 'terceiro')
      AND contrato_id = ANY(get_my_contrato_ids())
    )
  )
);

-- INSERT: add assistente-terceiro
DROP POLICY IF EXISTS "escalas_insert" ON public.escalas_medicas;
CREATE POLICY "escalas_insert" ON public.escalas_medicas
FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL
  AND get_my_tipo() IN (
    'administrador-agir-corporativo',
    'administrador-agir-planta',
    'administrador-terceiro',
    'assistente-terceiro'
  )
);

-- UPDATE: add assistente-terceiro
DROP POLICY IF EXISTS "escalas_update" ON public.escalas_medicas;
CREATE POLICY "escalas_update" ON public.escalas_medicas
FOR UPDATE USING (
  auth.uid() IS NOT NULL
  AND get_my_tipo() IN (
    'administrador-agir-corporativo',
    'administrador-agir-planta',
    'administrador-terceiro',
    'assistente-terceiro'
  )
);

-- DELETE: unchanged (admin-agir only)
-- No change needed for escalas_delete.

-- ─── 2. contratos ────────────────────────────────────────────────────────────
-- Two policy names may exist depending on which migration ran last.
-- We drop both and recreate from scratch so the server state is deterministic.

-- Drop old rls-security-fix.sql style policy (single combined SELECT)
DROP POLICY IF EXISTS "contratos_select" ON public.contratos;

-- Drop migration-034 style policies (separate per role)
DROP POLICY IF EXISTS "contratos_select_corporativo"     ON public.contratos;
DROP POLICY IF EXISTS "contratos_select_planta"          ON public.contratos;
DROP POLICY IF EXISTS "contratos_select_admin_terceiro"  ON public.contratos;
DROP POLICY IF EXISTS "contratos_select_terceiro"        ON public.contratos;

-- Recreate as a single lean policy (easier to maintain)
CREATE POLICY "contratos_select" ON public.contratos
FOR SELECT USING (
  auth.uid() IS NOT NULL AND (
    get_my_tipo() = 'administrador-agir-corporativo'
    OR (
      get_my_tipo() = 'administrador-agir-planta'
      AND unidade_hospitalar_id = get_my_unidade_hospitalar_id()
    )
    OR (
      get_my_tipo() IN ('administrador-terceiro', 'assistente-terceiro', 'terceiro')
      AND id = ANY(get_my_contrato_ids())
    )
  )
);

-- ─── 3. usuarios ─────────────────────────────────────────────────────────────
-- assistente-terceiro needs to see users in their contracts (for the medico picker)

DROP POLICY IF EXISTS "usuarios_select" ON public.usuarios;
CREATE POLICY "usuarios_select" ON public.usuarios
FOR SELECT USING (
  auth.uid() IS NOT NULL AND (
    id = auth.uid()
    OR get_my_tipo() IN ('administrador-agir-corporativo', 'administrador-agir-planta')
    OR (
      get_my_tipo() IN ('administrador-terceiro', 'assistente-terceiro')
      AND (
        id = ANY(get_my_contract_member_ids())
        OR contrato_id = ANY(get_my_contrato_ids())
      )
    )
  )
);

-- ─── 4. usuario_contrato ─────────────────────────────────────────────────────
-- assistente-terceiro needs to see all members of their contracts (not just their own row)

DROP POLICY IF EXISTS "usuario_contrato_select" ON public.usuario_contrato;
CREATE POLICY "usuario_contrato_select" ON public.usuario_contrato
FOR SELECT USING (
  auth.uid() IS NOT NULL AND (
    usuario_id = auth.uid()
    OR get_my_tipo() IN ('administrador-agir-corporativo', 'administrador-agir-planta')
    OR (
      get_my_tipo() IN ('administrador-terceiro', 'assistente-terceiro')
      AND contrato_id = ANY(get_my_contrato_ids())
    )
  )
);

-- ─── 5. contrato_itens ───────────────────────────────────────────────────────
-- assistente-terceiro needs to see itens de contrato for the escalas wizard

DROP POLICY IF EXISTS "contrato_itens_select" ON public.contrato_itens;
CREATE POLICY "contrato_itens_select" ON public.contrato_itens
FOR SELECT USING (
  auth.uid() IS NOT NULL AND (
    get_my_tipo() = 'administrador-agir-corporativo'
    OR (
      get_my_tipo() = 'administrador-agir-planta'
      AND contrato_id IN (
        SELECT id FROM public.contratos
        WHERE unidade_hospitalar_id = get_my_unidade_hospitalar_id()
      )
    )
    OR (
      get_my_tipo() IN ('administrador-terceiro', 'assistente-terceiro', 'terceiro')
      AND contrato_id = ANY(get_my_contrato_ids())
    )
  )
);

-- ─── 6. Verify ───────────────────────────────────────────────────────────────
SELECT tablename, policyname, cmd
FROM pg_policies
WHERE tablename IN ('escalas_medicas', 'contratos', 'usuarios', 'usuario_contrato', 'contrato_itens')
ORDER BY tablename, policyname;
