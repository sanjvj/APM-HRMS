/**
 * Thin re-export so feature modules never import the raw integrations path.
 * All DB access goes through `src/api/*` modules.
 */
export { supabase } from "@/integrations/supabase/client";
