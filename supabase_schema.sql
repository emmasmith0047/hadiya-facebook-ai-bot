-- -------------------------------------------------------------
-- SQL Schema for Facebook AI Bot (হাদিয়া)
-- Run this in your Supabase SQL Editor.
-- -------------------------------------------------------------

-- 1. Create Conversations Table
CREATE TABLE IF NOT EXISTS public.conversations (
    id TEXT PRIMARY KEY, -- Facebook Page Scoped User ID (PSID)
    customer_name TEXT,
    customer_phone TEXT,
    customer_address TEXT,
    order_status TEXT NOT NULL DEFAULT 'browsing', -- 'browsing', 'providing_details', 'confirmed'
    live_agent_required BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS (Row Level Security) - Optional but good practice.
-- If using Service Role Key from backend, it bypasses RLS, but setting it up is clean.
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

-- Create policy for Service Role to access everything
CREATE POLICY "Service role full access on conversations" 
ON public.conversations 
USING (true) 
WITH CHECK (true);


-- 2. Create Messages Table (To maintain conversation context)
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    psid TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    sender TEXT NOT NULL, -- 'user', 'bot', 'agent'
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on messages" 
ON public.messages 
USING (true) 
WITH CHECK (true);


-- 3. Create Unanswered Questions Table (For FAQs that the bot couldn't answer)
CREATE TABLE IF NOT EXISTS public.unanswered_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    psid TEXT NOT NULL,
    question TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'resolved'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.unanswered_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on unanswered_questions" 
ON public.unanswered_questions 
USING (true) 
WITH CHECK (true);


-- 4. Create trigger to automatically update updated_at in conversations
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trigger_update_conversations_updated_at
BEFORE UPDATE ON public.conversations
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();
