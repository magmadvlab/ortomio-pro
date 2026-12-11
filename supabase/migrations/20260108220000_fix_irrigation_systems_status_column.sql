-- ============================================
-- Migration: Fix irrigation_systems status column
-- Data: 2026-01-08 22:00:00
-- Descrizione: Aggiunge la colonna status mancante alla tabella irrigation_systems
-- ============================================

-- Add status column to irrigation_systems if it doesn't exist
DO $$ 
BEGIN
    -- Check if status column exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'irrigation_systems' 
        AND column_name = 'status'
        AND table_schema = 'public'
    ) THEN
        -- Add the status column with default value and constraint
        ALTER TABLE public.irrigation_systems 
        ADD COLUMN status TEXT DEFAULT 'active';
        
        -- Add the constraint
        ALTER TABLE public.irrigation_systems 
        ADD CONSTRAINT irrigation_systems_status_check 
        CHECK (status = ANY (ARRAY['active'::text, 'inactive'::text, 'maintenance'::text, 'broken'::text]));
        
        -- Create index if it doesn't exist
        CREATE INDEX IF NOT EXISTS idx_irrigation_systems_status_fix ON public.irrigation_systems(status);
        
        RAISE NOTICE 'Added status column to irrigation_systems table';
    ELSE
        RAISE NOTICE 'Status column already exists in irrigation_systems table';
    END IF;
END $$;
-- Also ensure user_id column exists for RLS policies
DO $$ 
BEGIN
    -- Check if user_id column exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'irrigation_systems' 
        AND column_name = 'user_id'
        AND table_schema = 'public'
    ) THEN
        -- Add the user_id column
        ALTER TABLE public.irrigation_systems 
        ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
        
        -- Update existing records to have user_id from gardens table
        UPDATE public.irrigation_systems 
        SET user_id = g.user_id 
        FROM public.gardens g 
        WHERE irrigation_systems.garden_id = g.id 
        AND irrigation_systems.user_id IS NULL;
        
        -- Make user_id NOT NULL after updating
        ALTER TABLE public.irrigation_systems 
        ALTER COLUMN user_id SET NOT NULL;
        
        RAISE NOTICE 'Added user_id column to irrigation_systems table';
    ELSE
        RAISE NOTICE 'User_id column already exists in irrigation_systems table';
    END IF;
END $$;
-- Ensure RLS is enabled and policies are correct
ALTER TABLE public.irrigation_systems ENABLE ROW LEVEL SECURITY;
-- Drop and recreate policy to ensure it works with user_id
DROP POLICY IF EXISTS "Users can only access their irrigation systems" ON public.irrigation_systems;
DROP POLICY IF EXISTS "Users can only access their own irrigation systems sync" ON public.irrigation_systems;
CREATE POLICY "Users can only access their irrigation systems" ON public.irrigation_systems
    FOR ALL USING (auth.uid() = user_id);
-- Grant permissions
GRANT ALL ON public.irrigation_systems TO authenticated;
GRANT ALL ON public.irrigation_systems TO supabase_auth_admin;
-- Notify PostgREST to reload schema
NOTIFY pgrst, 'reload schema';
