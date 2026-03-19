-- Migration: Milestone Tasks & Fractional Progress Tracking
-- Adds task-level tracking within milestones with auto-status advancement
-- based on field verification submission

-- ============================================================================
-- 1. CREATE MILESTONE_TASKS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.milestone_tasks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    milestone_id UUID NOT NULL REFERENCES public.contract_milestones(id) ON DELETE CASCADE,
    contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    assigned_to_user_id UUID REFERENCES auth.users(id),
    assigned_to_email VARCHAR(255),
    task_order INTEGER NOT NULL DEFAULT 0,
    
    -- Sequential status flow: pending -> evidence_submitted -> verified -> invoiced
    status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'evidence_submitted', 'verified', 'invoiced')
    ),
    
    -- Track status transitions
    evidence_submitted_at TIMESTAMP WITH TIME ZONE,
    verified_at TIMESTAMP WITH TIME ZONE,
    invoiced_at TIMESTAMP WITH TIME ZONE,
    
    -- Related records
    field_verification_id UUID REFERENCES public.field_verification(id) ON DELETE SET NULL,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_transition CHECK (
        (status = 'pending' OR evidence_submitted_at IS NOT NULL) AND
        (status IN ('pending', 'evidence_submitted') OR verified_at IS NOT NULL) AND
        (status IN ('pending', 'evidence_submitted', 'verified') OR invoiced_at IS NOT NULL)
    )
);

-- Create indexes for optimal query performance
CREATE INDEX IF NOT EXISTS idx_milestone_tasks_milestone_id 
    ON public.milestone_tasks(milestone_id);

CREATE INDEX IF NOT EXISTS idx_milestone_tasks_contract_id 
    ON public.milestone_tasks(contract_id);

CREATE INDEX IF NOT EXISTS idx_milestone_tasks_assigned_to 
    ON public.milestone_tasks(assigned_to_user_id);

CREATE INDEX IF NOT EXISTS idx_milestone_tasks_status 
    ON public.milestone_tasks(status);

CREATE INDEX IF NOT EXISTS idx_milestone_tasks_milestone_status 
    ON public.milestone_tasks(milestone_id, status);

-- Enable RLS
ALTER TABLE public.milestone_tasks ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. CREATE RLS POLICIES FOR MILESTONE_TASKS
-- ============================================================================

CREATE POLICY "Users can view tasks for their contracts"
    ON public.milestone_tasks FOR SELECT
    USING (
        contract_id IN (
            SELECT id FROM public.contracts
            WHERE contractor_id IN (
                SELECT id FROM public.contractor_profiles
                WHERE user_id = auth.uid()
            )
        )
    );

CREATE POLICY "Users can insert tasks for their contracts"
    ON public.milestone_tasks FOR INSERT
    WITH CHECK (
        contract_id IN (
            SELECT id FROM public.contracts
            WHERE contractor_id IN (
                SELECT id FROM public.contractor_profiles
                WHERE user_id = auth.uid()
            )
        )
    );

CREATE POLICY "Users can update tasks for their contracts"
    ON public.milestone_tasks FOR UPDATE
    USING (
        contract_id IN (
            SELECT id FROM public.contracts
            WHERE contractor_id IN (
                SELECT id FROM public.contractor_profiles
                WHERE user_id = auth.uid()
            )
        )
    );

CREATE POLICY "Users can delete tasks for their contracts"
    ON public.milestone_tasks FOR DELETE
    USING (
        contract_id IN (
            SELECT id FROM public.contracts
            WHERE contractor_id IN (
                SELECT id FROM public.contractor_profiles
                WHERE user_id = auth.uid()
            )
        )
    );

GRANT ALL ON TABLE public.milestone_tasks TO authenticated;
GRANT ALL ON TABLE public.milestone_tasks TO service_role;

-- ============================================================================
-- 3. AUTO-TRACKING TRIGGER
-- ============================================================================
-- When field_verification is submitted, automatically:
-- 1. Create or link to a milestone_task
-- 2. Advance task status from pending -> evidence_submitted

CREATE OR REPLACE FUNCTION public.on_field_verification_submitted()
RETURNS TRIGGER AS $$
BEGIN
    -- Update the first pending task for this milestone to evidence_submitted
    UPDATE public.milestone_tasks
    SET
        status = 'evidence_submitted',
        evidence_submitted_at = NOW(),
        field_verification_id = NEW.id,
        updated_at = NOW()
    WHERE
        id = (
            SELECT id FROM public.milestone_tasks
            WHERE
                milestone_id = NEW.milestone_id
                AND status = 'pending'
                AND field_verification_id IS NULL
            ORDER BY task_order ASC
            LIMIT 1
        );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger that fires AFTER field_verification insert
DROP TRIGGER IF EXISTS on_field_verification_submitted_trigger 
    ON public.field_verification;

CREATE TRIGGER on_field_verification_submitted_trigger
    AFTER INSERT ON public.field_verification
    FOR EACH ROW
    EXECUTE FUNCTION public.on_field_verification_submitted();

GRANT ALL ON FUNCTION public.on_field_verification_submitted() 
    TO authenticated, service_role;

-- ============================================================================
-- 4. VERIFICATION APPROVAL TRIGGER
-- ============================================================================
-- When field_verification status changes to 'approved', advance task to verified

CREATE OR REPLACE FUNCTION public.on_field_verification_verified()
RETURNS TRIGGER AS $$
BEGIN
    -- When verification is approved, advance task status
    IF NEW.verification_status = 'approved' AND OLD.verification_status != 'approved' THEN
        UPDATE public.milestone_tasks
        SET 
            status = 'verified',
            verified_at = NOW(),
            updated_at = NOW()
        WHERE field_verification_id = NEW.id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for verification status updates
DROP TRIGGER IF EXISTS on_field_verification_verified_trigger 
    ON public.field_verification;

CREATE TRIGGER on_field_verification_verified_trigger
    AFTER UPDATE ON public.field_verification
    FOR EACH ROW
    EXECUTE FUNCTION public.on_field_verification_verified();

GRANT ALL ON FUNCTION public.on_field_verification_verified() 
    TO authenticated, service_role;

-- ============================================================================
-- 5. INVOICE TRIGGER
-- ============================================================================
-- When an invoice is created for a milestone, advance related tasks to invoiced

CREATE OR REPLACE FUNCTION public.on_milestone_invoice_created()
RETURNS TRIGGER AS $$
BEGIN
    -- When invoice is created for a milestone, mark its tasks as invoiced
    UPDATE public.milestone_tasks
    SET 
        status = 'invoiced',
        invoiced_at = NOW(),
        updated_at = NOW()
    WHERE 
        milestone_id = NEW.milestone_id 
        AND status = 'verified';

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for invoice creation
DROP TRIGGER IF EXISTS on_milestone_invoice_created_trigger 
    ON public.invoices;

CREATE TRIGGER on_milestone_invoice_created_trigger
    AFTER INSERT ON public.invoices
    FOR EACH ROW
    WHEN (NEW.milestone_id IS NOT NULL)
    EXECUTE FUNCTION public.on_milestone_invoice_created();

GRANT ALL ON FUNCTION public.on_milestone_invoice_created() 
    TO authenticated, service_role;

-- ============================================================================
-- 6. PROGRESS CALCULATION FUNCTIONS
-- ============================================================================

-- Get fractional progress for a specific milestone
CREATE OR REPLACE FUNCTION public.get_milestone_progress(
    p_milestone_id UUID
) RETURNS TABLE(
    total_tasks INTEGER,
    completed_tasks INTEGER,
    pending_tasks INTEGER,
    progress_fraction NUMERIC,
    progress_percentage NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(*)::INTEGER as total_tasks,
        COUNT(*) FILTER (WHERE status = 'invoiced')::INTEGER as completed_tasks,
        COUNT(*) FILTER (WHERE status = 'pending')::INTEGER as pending_tasks,
        CASE 
            WHEN COUNT(*) = 0 THEN 0
            ELSE COUNT(*) FILTER (WHERE status = 'invoiced')::NUMERIC / COUNT(*)::NUMERIC
        END as progress_fraction,
        CASE 
            WHEN COUNT(*) = 0 THEN 0
            ELSE ROUND((COUNT(*) FILTER (WHERE status = 'invoiced')::NUMERIC / COUNT(*)::NUMERIC) * 100, 2)
        END as progress_percentage
    FROM public.milestone_tasks
    WHERE milestone_id = p_milestone_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT ALL ON FUNCTION public.get_milestone_progress(UUID) 
    TO authenticated, service_role;

-- Get detailed progress for a contract (across all milestones)
CREATE OR REPLACE FUNCTION public.get_contract_progress(
    p_contract_id UUID
) RETURNS TABLE(
    total_milestones INTEGER,
    completed_milestones INTEGER,
    total_tasks INTEGER,
    completed_tasks INTEGER,
    overall_progress_fraction NUMERIC,
    overall_progress_percentage NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    WITH milestone_stats AS (
        SELECT
            cm.id,
            COUNT(mt.id) as tasks_count,
            COUNT(mt.id) FILTER (WHERE mt.status = 'invoiced') as completed_count
        FROM public.contract_milestones cm
        LEFT JOIN public.milestone_tasks mt ON cm.id = mt.milestone_id
        WHERE cm.contract_id = p_contract_id
        GROUP BY cm.id
    )
    SELECT
        COUNT(*)::INTEGER as total_milestones,
        COUNT(*) FILTER (WHERE completed_count = tasks_count AND tasks_count > 0)::INTEGER as completed_milestones,
        COALESCE(SUM(tasks_count), 0)::INTEGER as total_tasks,
        COALESCE(SUM(completed_count), 0)::INTEGER as completed_tasks,
        CASE 
            WHEN COALESCE(SUM(tasks_count), 0) = 0 THEN 0
            ELSE COALESCE(SUM(completed_count), 0)::NUMERIC / COALESCE(SUM(tasks_count), 0)::NUMERIC
        END as overall_progress_fraction,
        CASE 
            WHEN COALESCE(SUM(tasks_count), 0) = 0 THEN 0
            ELSE ROUND((COALESCE(SUM(completed_count), 0)::NUMERIC / COALESCE(SUM(tasks_count), 0)::NUMERIC) * 100, 2)
        END as overall_progress_percentage
    FROM milestone_stats;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT ALL ON FUNCTION public.get_contract_progress(UUID) 
    TO authenticated, service_role;

-- ============================================================================
-- 7. UTILITY: Get task status pipeline progress
-- ============================================================================
-- Shows how many tasks are in each stage of the pipeline

CREATE OR REPLACE FUNCTION public.get_milestone_status_breakdown(
    p_milestone_id UUID
) RETURNS TABLE(
    pending_count INTEGER,
    evidence_submitted_count INTEGER,
    verified_count INTEGER,
    invoiced_count INTEGER,
    total_count INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(*) FILTER (WHERE status = 'pending')::INTEGER,
        COUNT(*) FILTER (WHERE status = 'evidence_submitted')::INTEGER,
        COUNT(*) FILTER (WHERE status = 'verified')::INTEGER,
        COUNT(*) FILTER (WHERE status = 'invoiced')::INTEGER,
        COUNT(*)::INTEGER
    FROM public.milestone_tasks
    WHERE milestone_id = p_milestone_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT ALL ON FUNCTION public.get_milestone_status_breakdown(UUID) 
    TO authenticated, service_role;

-- ============================================================================
-- 8. TRIGGER FOR UPDATED_AT
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_milestone_tasks_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS milestone_tasks_updated_at_trigger 
    ON public.milestone_tasks;

CREATE TRIGGER milestone_tasks_updated_at_trigger
    BEFORE UPDATE ON public.milestone_tasks
    FOR EACH ROW
    EXECUTE FUNCTION public.update_milestone_tasks_updated_at();
